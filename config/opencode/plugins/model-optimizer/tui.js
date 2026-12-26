// Terminal part of the Model Optimizer: the suggest pop-up, the "Model set to" toast and /model-optimizer.

import { ModelOptimizer } from "./rpc.js"

const NAMES = { haiku: "Haiku", sonnet: "Sonnet", opus: "Opus", fable: "Fable" }
const name = (tier) => NAMES[tier] ?? tier

export default {
  id: "model-optimizer.tui",
  setup(ctx) {
    const controller = new AbortController()
    const signal = controller.signal
    const rpc = () => ctx.client.rpc(ModelOptimizer)
    const at = (event) => ({ location: { directory: event.location.directory } })
    const viewing = (sessionID) => {
      const route = ctx.ui.router.current()
      return route.type === "session" && route.sessionID === sessionID
    }
    let open = ""

    rpc().events.on(
      "offer",
      async (event) => {
        const { requestID, sessionID, tier, from, why, cost } = event.data
        if (!viewing(sessionID)) return
        await rpc().ack({ requestID }, at(event))
        open = requestID
        const note = [why, cost ? "Switching mid-chat re-reads the conversation once at full price." : ""].filter(Boolean).join(" ")
        const choice = await ctx.ui.dialog.select({
          title: `This looks like a ${name(tier)} task`,
          placeholder: note || undefined,
          options: [
            { title: `Switch to ${name(tier)}`, value: "switch", description: note || undefined },
            { title: "Switch, and auto-pick from now", value: "auto" },
            { title: from ? `Keep ${name(from)}` : "Keep it as it is", value: "keep" },
          ],
        })
        if (open === requestID) open = ""
        // Escape keeps the model and sends the prompt.
        await rpc().answer({ requestID, choice: choice ?? "keep" }, at(event)).catch(() => undefined)
      },
      { signal },
    )

    // Another terminal answered first, or the offer timed out.
    rpc().events.on(
      "resolved",
      (event) => {
        if (open && open === event.data.requestID) {
          open = ""
          ctx.ui.dialog.clear()
        }
      },
      { signal },
    )

    rpc().events.on(
      "applied",
      (event) => {
        const { sessionID, tier, from, why, model } = event.data
        if (!viewing(sessionID)) return
        ctx.ui.toast.show({
          title: "Model Optimizer",
          message: `Model set to ${name(tier)} (${model})${from ? ` (was ${name(from)})` : ""}${why ? ` · ${why}` : ""}`,
          variant: "info",
          duration: 6000,
        })
      },
      { signal },
    )

    const location = () => {
      const loc = ctx.location ?? ctx.data.location.default()
      return loc?.directory ? { location: { directory: loc.directory } } : undefined
    }

    async function command(input) {
      const arg = String(input ?? "")
        .replace(/^\/?model-optimizer\b/, "")
        .trim()
        .toLowerCase()
      try {
        const says = {
          auto: "Auto: every prompt now runs on the model it needs. Each switch re-reads the conversation once at full price.",
          suggest: "Suggest: when a prompt needs another model, a pop-up asks before the prompt starts.",
          first: "First: the first prompt of each chat picks the model, and the chat stays on it.",
        }
        if (says[arg]) {
          await rpc().configure({ mode: arg }, location())
          ctx.ui.toast.show({ title: "Model Optimizer", message: says[arg], variant: "success" })
          return
        }
        if (arg === "on" || arg === "off") {
          const s = await rpc().configure({ enabled: arg === "on" }, location())
          ctx.ui.toast.show({
            title: "Model Optimizer",
            message: s.enabled ? `On (${s.mode}).` : "Off. Type /model-optimizer on to turn it back on.",
            variant: "success",
          })
          return
        }
        const s = await rpc().status({}, location())
        const current = ctx.ui.model.current()
        await ctx.ui.dialog.alert({
          title: "Model Optimizer",
          message: [
            `${s.enabled ? "On" : "Off"}, mode: ${s.mode}.`,
            `This chat runs on: ${current ? `${current.providerID}/${current.id ?? current.modelID ?? ""}` : "the default model"}.`,
            `Classifier: ${s.model}.`,
            "Type /model-optimizer suggest, auto, first, off or on.",
          ].join("\n"),
        })
      } catch (err) {
        ctx.ui.toast.show({
          title: "Model Optimizer",
          message: `Not reachable: ${err instanceof Error ? err.message : String(err)}`,
          variant: "error",
        })
      }
    }

    ctx.keymap.layer(() => ({
      mode: "global",
      commands: [
        {
          id: "model-optimizer.command",
          title: "Model Optimizer",
          description: "auto: switch on every prompt. suggest: offer a switch. first: pick once per chat. off or on",
          group: "Model Optimizer",
          palette: true,
          slash: { name: "model-optimizer", arguments: true },
          run: (input) => command(input),
        },
      ],
    }))

    return () => controller.abort()
  },
}
