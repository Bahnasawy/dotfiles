// Model Optimizer, ported from the Claude Code mod in config/claude-plugins/model-optimizer.
// Before a prompt is admitted, a quick classifier call picks the Claude tier it needs (haiku, sonnet,
// opus or fable), then the session is switched to the newest model of that tier in its own provider
// (auto mode), or the terminal asks first (suggest mode). first mode only picks on a chat's first prompt.
// Options: { model: "provider/model#variant" } for the classifier.
// The prompt only goes to the session's own provider: the classifier is options.model when it is from
// that provider, otherwise the provider's smallest tier. Providers without tiers are left alone.

import { ModelOptimizer } from "./rpc.js"

const TIERS = ["haiku", "sonnet", "opus", "fable"]
const NAMES = { haiku: "Haiku", sonnet: "Sonnet", opus: "Opus", fable: "Fable" }
const MODES = ["suggest", "auto", "first"]

const PICK_TIMEOUT_MS = 20_000
const ACK_TIMEOUT_MS = 3_000
const ANSWER_TIMEOUT_MS = 120_000

function parseModel(ref) {
  const [path, variant] = ref.split("#")
  const slash = path.indexOf("/")
  if (slash < 1) return undefined
  return { providerID: path.slice(0, slash), id: path.slice(slash + 1), ...(variant ? { variant } : {}) }
}

function tierOf(id) {
  const m = String(id ?? "").toLowerCase()
  return TIERS.find((t) => m.includes(t)) ?? ""
}

// claude-opus-5-5 -> 505, claude-haiku-4-5-20251001 -> 405, bare aliases ("opus") -> 0.
function versionOf(id) {
  const m = /(?:haiku|sonnet|opus|fable)-(\d+)(?:-(\d{1,2})(?!\d))?/.exec(String(id).toLowerCase())
  return m ? Number(m[1]) * 100 + Number(m[2] ?? 0) : 0
}

// The newest model of each tier among one provider's models. Ties go to the shorter id, which is the undated one.
function newestByTier(models, providerID) {
  const best = {}
  for (const m of models) {
    if (m.providerID !== providerID) continue
    const tier = tierOf(m.id)
    if (!tier) continue
    const cur = best[tier]
    const v = versionOf(m.id)
    if (!cur || v > cur.v || (v === cur.v && m.id.length < cur.model.id.length)) best[tier] = { v, model: m }
  }
  return Object.fromEntries(Object.entries(best).map(([tier, { model }]) => [tier, model]))
}

function asTier(value) {
  const t = String(value ?? "").toLowerCase().trim()
  return TIERS.includes(t) ? t : t === "keep" ? "keep" : ""
}

function cleanWhy(raw) {
  return String(raw ?? "")
    .replace(/\s*[—–]\s*/g, ", ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^["'`\s]+|["'`\s.]+$/g, "")
    .slice(0, 90)
}

function lastAssistantText(messages) {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i]
    if (m.type !== "assistant") continue
    const text = m.content
      .filter((part) => part.type === "text")
      .map((part) => part.text)
      .join("\n")
      .trim()
    if (text) return text
  }
  return ""
}

function pickPrompt(text, lastReply, now, offered) {
  return `You pick which Claude model should handle one prompt in a coding assistant. Bigger models are smarter but slower and cost more. Pick the smallest one that will do the job well.

${offered.map((t) => `- ${t}: ${DESCRIPTIONS[t]}`).join("\n")}

If you are not sure between two, pick the bigger one.
If the prompt only approves, answers a question, or says to go on with earlier work (yes, go, ok, do it, option 2), answer keep.

The chat runs on: ${now || "unknown"}

Claude's last reply (first 600 characters, for context):
<reply>
${lastReply || "(none, this is the first prompt)"}
</reply>

The new prompt:
<prompt>
${text}
</prompt>

Reply with JSON only: {"model": "${[...offered, "keep"].join("|")}", "why": "the reason in under 12 plain words"}`
}

const DESCRIPTIONS = {
  haiku: "trivial work. Simple questions, lookups, quick rewrites, formatting, renames, one-line or mechanical edits.",
  sonnet: "everyday work. Well-scoped code changes, bug fixes with a clear cause, writing tests, summaries, explaining code, routine writing.",
  opus: "hard work. Features across several files, tricky debugging, refactors, design decisions, code review, anything where a hidden mistake is costly.",
  fable: "the hardest work. Long jobs handed off to run alone, architecture across systems, subtle bugs with no known cause, deep research, or a prompt that asks for the best possible result.",
}

function parsePick(text, offered) {
  const m = /\{[\s\S]*\}/.exec(text)
  if (!m) return undefined
  try {
    const j = JSON.parse(m[0])
    const tier = asTier(j.model)
    if (!tier || (tier !== "keep" && !offered.includes(tier))) return undefined
    return { tier, why: cleanWhy(j.why) }
  } catch {
    return undefined
  }
}

function within(ms, promise) {
  let timer
  return Promise.race([
    promise.finally(() => clearTimeout(timer)),
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms)
    }),
  ])
}

export default {
  id: "model-optimizer",
  async setup(ctx) {
    const configured = typeof ctx.options.model === "string" ? parseModel(ctx.options.model) : undefined
    const log = (what, err) => console.error(`[model-optimizer] ${what}: ${err instanceof Error ? err.message : String(err)}`)

    async function settings() {
      const mode = await ctx.storage.get("mode")
      return {
        enabled: (await ctx.storage.get("enabled")) !== false,
        mode: MODES.includes(mode) ? mode : "suggest",
        model: typeof ctx.options.model === "string" ? ctx.options.model : "the provider's smallest tier",
      }
    }

    // Offers waiting for the terminal: requestID -> { ack, settle }.
    const offers = new Map()

    const registration = await ctx.rpc.register(ModelOptimizer, {
      status: async () => settings(),
      configure: async (input) => {
        if (typeof input.enabled === "boolean") await ctx.storage.set("enabled", input.enabled)
        if (input.mode) {
          await ctx.storage.set("mode", input.mode)
          await ctx.storage.set("enabled", true)
        }
        return settings()
      },
      ack: async ({ requestID }) => {
        offers.get(requestID)?.ack()
        return {}
      },
      answer: async ({ requestID, choice }) => {
        offers.get(requestID)?.settle(choice)
        return {}
      },
    })

    // Emits an offer and waits for a terminal to answer it. Without a terminal (desktop, `opencode run`),
    // nobody acks and the model stays as it is.
    async function ask(sessionID, tier, from, why, cost) {
      const requestID = `${sessionID}:${Date.now()}`
      let ack
      let settle
      const acked = new Promise((resolve) => (ack = () => resolve(true)))
      const answered = new Promise((resolve) => (settle = resolve))
      offers.set(requestID, { ack, settle })
      try {
        await registration.events.emit("offer", { requestID, sessionID, tier, from, why, cost })
        const seen = await Promise.race([acked, new Promise((r) => setTimeout(() => r(false), ACK_TIMEOUT_MS))])
        if (!seen) return "keep"
        return await Promise.race([answered, new Promise((r) => setTimeout(() => r("keep"), ANSWER_TIMEOUT_MS))])
      } finally {
        offers.delete(requestID)
        await registration.events.emit("resolved", { requestID }).catch(() => undefined)
      }
    }

    await ctx.session.hook("prompt", async (event) => {
      const text = event.prompt.text.trim()
      if (!text || text.startsWith("/")) return
      const config = await settings()
      if (!config.enabled) return
      const sessionID = event.sessionID
      try {
        const session = await ctx.session.get({ sessionID })
        // Subagent sessions follow their parent.
        if (session.parentID) return
        const selected = session.model ?? (await ctx.model.default()).data
        if (!selected) return
        const { providerID } = selected
        const all = (await ctx.model.list()).data
        const tiers = newestByTier(all, providerID)
        const offered = TIERS.filter((t) => tiers[t])
        // A provider with fewer than two Claude tiers has nothing to choose between.
        if (offered.length < 2) return
        const now = tierOf(selected.id)

        const messages = await ctx.session.context({ sessionID }).catch(() => [])
        const isFirst = !messages.some((m) => m.type === "assistant")
        if (config.mode === "first" && !isFirst) return

        const smallest = tiers[offered[0]]
        const classifier = configured?.providerID === providerID ? configured : { providerID, id: smallest.id }
        const reply = await within(
          PICK_TIMEOUT_MS,
          ctx.experimental.generate.text({
            model: classifier,
            prompt: pickPrompt(text.slice(0, 4000), lastAssistantText(messages).slice(0, 600), now, offered),
          }),
        )
        const pick = parsePick(reply.text, offered)
        if (!pick || pick.tier === "keep" || pick.tier === now) return
        const target = tiers[pick.tier]

        if (config.mode === "suggest") {
          // Switching mid-chat re-reads the whole conversation once at full price: the prompt cache is per model.
          const choice = await ask(sessionID, pick.tier, now, pick.why, !isFirst)
          if (choice === "keep") return
          if (choice === "auto") await ctx.storage.set("mode", "auto")
        }
        // Keep the effort level when the new model has it.
        const variant = session.model?.variant
        const keeps = variant && (all.find((m) => m.providerID === providerID && m.id === target.id)?.variants ?? []).some((v) => v.id === variant)
        await ctx.session.switchModel({ sessionID, model: { providerID, id: target.id, ...(keeps ? { variant } : {}) } })
        await registration.events.emit("applied", { sessionID, tier: pick.tier, from: now, why: pick.why, model: target.id })
      } catch (err) {
        // A failed pick never blocks the prompt.
        log("pick", err)
      }
    })

    return () => {
      for (const offer of offers.values()) offer.settle("keep")
    }
  },
}
