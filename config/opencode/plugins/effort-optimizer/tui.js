// Terminal part of the Effort Optimizer: the suggest pop-up, the "Effort set to" toast and /effort-optimizer.

import { EffortOptimizer } from "./rpc.js"

const NAMES = { none: "None", minimal: "Minimal", low: "Low", medium: "Medium", high: "High", xhigh: "Extra high", max: "Max" }
const name = (level) => NAMES[level] ?? level

export default {
  id: "effort-optimizer.tui",
  setup(ctx) {
    const controller = new AbortController()
    const signal = controller.signal
    const rpc = () => ctx.client.rpc(EffortOptimizer)
    const at = (event) => ({ location: { directory: event.location.directory } })
    const viewing = (sessionID) => {
      const route = ctx.ui.router.current()
      return route.type === "session" && route.sessionID === sessionID
    }
    let open = ""

    rpc().events.on(
      "offer",
      async (event) => {
        const { requestID, sessionID, level, from, why } = event.data
        if (!viewing(sessionID)) return
        await rpc().ack({ requestID }, at(event))
        open = requestID
        const choice = await ctx.ui.dialog.select({
          title: `This looks like a ${name(level)} effort task`,
          placeholder: why || undefined,
          options: [
            { title: `Switch to ${name(level)}`, value: "switch", description: why || undefined },
            { title: "Switch, and auto-adjust from now", value: "auto" },
            { title: from ? `Keep ${name(from)}` : "Keep it as it is", value: "keep" },
          ],
        })
        if (open === requestID) open = ""
        // Escape keeps the level and sends the prompt.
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
        const { sessionID, level, from, why } = event.data
        if (!viewing(sessionID)) return
        ctx.ui.toast.show({
          title: "Effort Optimizer",
          message: `Effort set to ${name(level)}${from ? ` (was ${name(from)})` : ""}${why ? ` · ${why}` : ""}`,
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
        .replace(/^\/?effort-optimizer\b/, "")
        .trim()
        .toLowerCase()
      try {
        if (arg === "auto" || arg === "suggest") {
          await rpc().configure({ mode: arg }, location())
          ctx.ui.toast.show({
            title: "Effort Optimizer",
            message:
              arg === "auto"
                ? "Auto: every prompt now gets the effort level it needs, set by itself."
                : "Suggest: when a prompt needs another level, a pop-up offers to switch.",
            variant: "success",
          })
          return
        }
        if (arg === "on" || arg === "off") {
          const s = await rpc().configure({ enabled: arg === "on" }, location())
          ctx.ui.toast.show({
            title: "Effort Optimizer",
            message: s.enabled ? `On (${s.mode}).` : "Off. Type /effort-optimizer on to turn it back on.",
            variant: "success",
          })
          return
        }
        const s = await rpc().status({}, location())
        const current = ctx.ui.model.current()
        await ctx.ui.dialog.alert({
          title: "Effort Optimizer",
          message: [
            `${s.enabled ? "On" : "Off"}, mode: ${s.mode}.`,
            `This chat runs at: ${current?.variant ? name(current.variant) : "the model default"}.`,
            `Classifier: ${s.model}.`,
            "Type /effort-optimizer auto, suggest, off or on.",
          ].join("\n"),
        })
      } catch (err) {
        ctx.ui.toast.show({
          title: "Effort Optimizer",
          message: `Not reachable: ${err instanceof Error ? err.message : String(err)}`,
          variant: "error",
        })
      }
    }

    ctx.keymap.layer(() => ({
      mode: "global",
      commands: [
        {
          id: "effort-optimizer.command",
          title: "Effort Optimizer",
          description: "auto: set effort by itself. suggest: offer a switch. off or on",
          group: "Effort Optimizer",
          palette: true,
          slash: { name: "effort-optimizer", arguments: true },
          run: (input) => command(input),
        },
      ],
    }))

    return () => controller.abort()
  },
}
