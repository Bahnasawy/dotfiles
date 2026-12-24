// Effort Optimizer, ported from the Claude Code mod in config/claude-plugins/benai-effort-optimizer.
// Before a prompt is admitted, a quick classifier call picks the effort it needs with Ben's four
// questions, then the session's model variant is switched to that level (auto mode), or the
// terminal asks first (suggest mode). Options: { model: "provider/model#variant" }.
// The prompt only goes to the session's own provider: the classifier is options.model when it is
// from that provider, otherwise the session's model at its lowest variant.

import { EffortOptimizer } from "./rpc.js"

const ORDER = ["none", "minimal", "low", "medium", "high", "xhigh", "max"]
const PICKS = ["low", "medium", "high", "xhigh", "max"]

const PICK_TIMEOUT_MS = 20_000
const ACK_TIMEOUT_MS = 3_000
const ANSWER_TIMEOUT_MS = 120_000

function parseModel(ref) {
  const [path, variant] = ref.split("#")
  const slash = path.indexOf("/")
  if (slash < 1) return undefined
  return { providerID: path.slice(0, slash), id: path.slice(slash + 1), ...(variant ? { variant } : {}) }
}

// "Extra high", "x-high" and "xhigh" all read as xhigh.
function norm(value) {
  const t = String(value ?? "").toLowerCase().replace(/[^a-z]/g, "")
  return t === "extrahigh" ? "xhigh" : t
}

// The model's variant closest to the picked level; ties go to the higher one.
function nearest(level, variants) {
  const want = ORDER.indexOf(level)
  let best
  let gap = Infinity
  for (const v of variants) {
    const rank = ORDER.indexOf(v)
    if (rank < 0) continue
    const d = Math.abs(rank - want)
    if (d < gap || (d === gap && rank > ORDER.indexOf(best))) {
      best = v
      gap = d
    }
  }
  return best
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

// Ben's framework from the effort levels video: four questions, stop at the first yes.
function pickPrompt(text, lastReply, now) {
  return `You pick the effort level an AI assistant should use for one prompt. Effort sets how much time, reading and checking the assistant spends, and how many decisions it makes alone. It is not how smart the assistant is.

Ask these four questions in this order and stop at the first yes:

1. Will the person go back and forth with the assistant on this, or is it a simple task? Then low.
   Examples: brainstorming options, quick rewrites (friendlier, shorter), sorting or tagging items, short summaries, rough first drafts or outlines, small tweaks to something already made, simple questions.
2. Would a hidden mistake cost money, a client, trust or a wrong decision? Then high.
   Examples: checking numbers across sources, open-ended analysis with no set path (why did churn go up), reviewing a contract for risk, fact-checking, going through long documents, verifying and testing work made at a lower level, building or fixing a skill.
3. Is the person handing off a long, hard and critical job and walking away, with no time to answer questions? All three must be true. Then xhigh.
   Examples: a full research report from a year of calls and tickets, reviewing a 50 page agreement before signing, an investor pitch deck as the best one shot. Answer max only when the prompt asks for the deepest possible work and says it is critical; otherwise xhigh.
4. Everything else is medium: everyday writing, repurposing content, meeting summaries with decisions and next steps, standard reports in a set format, quick research before a call. If you are not sure, medium.

A task being long does not make it high. Rule-following work stays low or medium.
If the prompt only approves, answers a question, or says to go on with earlier work (yes, go, ok, do it, option 2), answer keep.

The chat runs at: ${now || "unknown"}

The assistant's last reply (first 600 characters, for context):
<reply>
${lastReply || "(none, this is the first prompt)"}
</reply>

The new prompt:
<prompt>
${text}
</prompt>

Reply with JSON only: {"level": "low|medium|high|xhigh|max|keep", "why": "the reason in under 12 plain words"}`
}

function parsePick(text) {
  const m = /\{[\s\S]*\}/.exec(text)
  if (!m) return undefined
  try {
    const j = JSON.parse(m[0])
    const level = norm(j.level)
    if (level !== "keep" && !PICKS.includes(level)) return undefined
    return { level, why: cleanWhy(j.why) }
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
  id: "effort-optimizer",
  async setup(ctx) {
    const configured = typeof ctx.options.model === "string" ? parseModel(ctx.options.model) : undefined
    const log = (what, err) => console.error(`[effort-optimizer] ${what}: ${err instanceof Error ? err.message : String(err)}`)

    async function settings() {
      return {
        enabled: (await ctx.storage.get("enabled")) !== false,
        mode: (await ctx.storage.get("mode")) === "auto" ? "auto" : "suggest",
        model: typeof ctx.options.model === "string" ? ctx.options.model : "session model, lowest variant",
      }
    }

    // Offers waiting for the terminal: requestID -> { ack, settle }.
    const offers = new Map()

    const registration = await ctx.rpc.register(EffortOptimizer, {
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
    // nobody acks and the level stays as it is.
    async function ask(sessionID, level, from, why) {
      const requestID = `${sessionID}:${Date.now()}`
      let ack
      let settle
      const acked = new Promise((resolve) => (ack = () => resolve(true)))
      const answered = new Promise((resolve) => (settle = resolve))
      offers.set(requestID, { ack, settle })
      try {
        await registration.events.emit("offer", { requestID, sessionID, level, from, why })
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
        const providerID = selected.providerID
        const modelID = selected.id
        const info = (await ctx.model.list()).data.find((m) => m.providerID === providerID && m.id === modelID)
        const variants = (info?.variants ?? []).map((v) => v.id)
        if (variants.length === 0) return
        const current = session.model?.variant
        const now = current && ORDER.includes(current) ? current : ""

        const messages = await ctx.session.context({ sessionID }).catch(() => [])
        const lastReply = lastAssistantText(messages).slice(0, 600)
        const lowest = [...variants].filter((v) => ORDER.includes(v)).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b))[0]
        const classifier =
          configured?.providerID === providerID
            ? configured
            : { providerID, id: modelID, ...(lowest ? { variant: lowest } : {}) }
        const reply = await within(
          PICK_TIMEOUT_MS,
          ctx.experimental.generate.text({ model: classifier, prompt: pickPrompt(text.slice(0, 4000), lastReply, now) }),
        )
        const pick = parsePick(reply.text)
        if (!pick || pick.level === "keep") return
        const target = nearest(pick.level, variants)
        if (!target || target === current) return

        if (config.mode === "suggest") {
          const choice = await ask(sessionID, target, now, pick.why)
          if (choice === "keep") return
          if (choice === "auto") await ctx.storage.set("mode", "auto")
        }
        await ctx.session.switchModel({ sessionID, model: { providerID, id: modelID, variant: target } })
        await registration.events.emit("applied", { sessionID, level: target, from: now, why: pick.why })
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
