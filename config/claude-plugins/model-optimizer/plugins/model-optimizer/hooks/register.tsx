import type { EngineInterface, Register, SessionMessage } from 'claude-code'

import type { Band, Override, Tier } from '../types'

const BAND = { plugin: 'model-optimizer', key: 'band' } as const
const OVERRIDE = { plugin: 'model-optimizer', key: 'override' } as const

const TIERS: readonly Tier[] = ['haiku', 'sonnet', 'opus', 'fable']
const NAMES: Record<Tier, string> = { haiku: 'Haiku', sonnet: 'Sonnet', opus: 'Opus', fable: 'Fable' }
const IDS: Record<Tier, string> = {
  haiku: 'claude-haiku-5-5',
  sonnet: 'claude-sonnet-5-5',
  opus: 'claude-opus-5-5',
  fable: 'claude-fable-5-2',
}
const PICKER = 'claude-haiku-5-5'

const APPLIED_MS = 15000
const ACCENT = '#d97757'
const GOOD = '#16a34a'

// first: pick on a conversation's first prompt and hold it. suggest: ask whenever the pick differs. auto: switch on every prompt.
type Mode = 'first' | 'suggest' | 'auto'
type Pick = { tier: Tier; why: string }

// Module variables reset on a reload; the band and the override live in $.state.
let home = ''
let enabled = true
let mode: Mode = 'suggest'
// Bumped on every prompt, so a slow pick for an older prompt is dropped.
let gen = 0
let nextId = 1
// The tier the mod puts on requests, read back from $.state after a reload.
let hold: Override | null = null
let isHoldRead = false
// The model the session's last main-chat request named, before this mod touched it.
let lastModel = ''
// The prompt waiting for its pick at the turn's first request.
let held: { text: string; mine: number } | null = null

async function log($: EngineInterface, what: string, err: unknown) {
  try {
    const path = `${home}/.claude/mods-logs/model-optimizer.log`
    const old = (await $.fs.exists(path)) ? String(await $.fs.read(path)) : ''
    const msg = err instanceof Error ? err.message : String(err)
    await $.fs.write(path, `${old.slice(-20_000)}${new Date(await $.clock.now()).toISOString()} ${what}: ${msg}\n`)
  } catch {
    // Nowhere left to report it.
  }
}

function redraw($: EngineInterface) {
  try {
    $.ui.invalidate('ui.render')
  } catch {
    // The next state change redraws anyway.
  }
}

function tierOf(model: string): Tier | '' {
  const m = model.toLowerCase()
  return TIERS.find(t => m.includes(t)) ?? ''
}

function asTier(v: unknown): Tier | '' {
  if (typeof v !== 'string') return ''
  const t = v.toLowerCase().trim()
  return (TIERS as readonly string[]).includes(t) ? (t as Tier) : ''
}

// The id a request names for a tier. A session on a 1M window keeps it on the tiers that have one.
function idFor(tier: Tier, base: string) {
  const suffix = tier !== 'haiku' && /\[1m\]/i.test(base) ? '[1m]' : ''
  return `${IDS[tier]}${suffix}`
}

async function readHold($: EngineInterface) {
  if (isHoldRead) return
  isHoldRead = true
  hold = (await $.state.get(OVERRIDE)).value ?? null
}

async function setHold($: EngineInterface, h: Override | null) {
  hold = h
  isHoldRead = true
  await $.state.set(OVERRIDE, h)
  redraw($)
}

// The tier the chat runs on now: the one the mod holds, else the session's own.
function currentTier(): Tier | '' {
  return hold?.tier ?? tierOf(lastModel)
}

async function applyTier($: EngineInterface, tier: Tier) {
  // The session's own model already is this tier: nothing to hold.
  if (tierOf(lastModel) === tier) return setHold($, null)
  await setHold($, { tier, base: lastModel })
}

function cleanWhy(raw: string) {
  return raw
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^["'`\s]+|["'`\s.]+$/g, '')
    .slice(0, 90)
}

function lastAssistantText(messages: readonly SessionMessage[]) {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i]!
    if (m.role === 'assistant' && m.text.trim()) return m.text
  }
  return ''
}

function pickPrompt(text: string, lastReply: string, now: Tier | '') {
  return `You pick which Claude model should handle one prompt in a coding assistant. Bigger models are smarter but slower and cost more. Pick the smallest one that will do the job well.

- haiku: trivial work. Simple questions, lookups, quick rewrites, formatting, renames, one-line or mechanical edits.
- sonnet: everyday work. Well-scoped code changes, bug fixes with a clear cause, writing tests, summaries, explaining code, routine writing.
- opus: hard work. Features across several files, tricky debugging, refactors, design decisions, code review, anything where a hidden mistake is costly.
- fable: the hardest work. Long jobs handed off to run alone, architecture across systems, subtle bugs with no known cause, deep research, or a prompt that asks for the best possible result.

If you are not sure between two, pick the bigger one.
If the prompt only approves, answers a question, or says to go on with earlier work (yes, go, ok, do it, option 2), answer keep.

The chat runs on: ${now || 'unknown'}

Claude's last reply (first 600 characters, for context):
<reply>
${lastReply || '(none, this is the first prompt)'}
</reply>

The new prompt:
<prompt>
${text}
</prompt>

Reply with JSON only: {"model": "haiku|sonnet|opus|fable|keep", "why": "the reason in under 12 plain words"}`
}

function parsePick(text: string): Pick | null {
  const m = /\{[\s\S]*\}/.exec(text)
  if (!m) return null
  try {
    const j = JSON.parse(m[0]) as { model?: unknown; why?: unknown }
    const tier = asTier(j.model)
    if (!tier) return null
    return { tier, why: cleanWhy(typeof j.why === 'string' ? j.why : '') }
  } catch {
    return null
  }
}

async function pick($: EngineInterface, text: string, now: Tier | ''): Promise<Pick | null> {
  try {
    await $.ui.status('picking model…')
  } catch {
    // The status line is a nicety.
  }
  try {
    const messages = await $.session.messages()
    const r = await $.model.complete({
      model: PICKER,
      prompt: pickPrompt(text.slice(0, 4000), lastAssistantText(messages).slice(0, 600), now),
      maxTokens: 120,
      timeoutMs: 20_000,
    })
    if (!r.isAnswered) throw new Error(`pick failed: ${r.reason}`)
    return parsePick(r.text)
  } finally {
    try {
      await $.ui.status(undefined)
    } catch {
      // Nothing to clear.
    }
  }
}

async function hideLater($: EngineInterface, id: number) {
  await $.clock.sleep(APPLIED_MS)
  const b = (await $.state.get(BAND)).value
  if (b && b.id === id) await $.state.set(BAND, null)
}

async function showApplied($: EngineInterface, p: Pick, from: Tier | '') {
  const id = nextId++
  const band: Band = { id, tier: p.tier, from, why: p.why }
  await $.state.set(BAND, band)
  void hideLater($, id).catch(err => log($, 'hide', err))
}

// Picks before the turn's first request goes out, and switches, asks, or leaves it, by mode.
async function decide($: EngineInterface, text: string, mine: number) {
  const now = currentTier()
  const isFirst = (await $.session.turns()) <= 1
  if (mode === 'first' && !isFirst) return
  const p = await pick($, text, now)
  if (!p || mine !== gen || p.tier === now) return

  if (mode === 'suggest') {
    const go = `Switch to ${NAMES[p.tier]}`
    const auto = 'Switch, and auto-pick from now'
    const keep = now ? `Keep ${NAMES[now]}` : 'Keep it as it is'
    const cost = isFirst ? '' : ' Switching mid-chat re-reads the whole conversation once at full price.'
    let answer = ''
    try {
      answer = await $.ui.ask(`This looks like a ${NAMES[p.tier]} task${p.why ? `: ${p.why}` : ''}.${cost} Switch before Claude starts?`, {
        options: [go, auto, keep],
        header: 'Model',
      })
    } catch {
      // A dismissed dialog keeps the model and sends the prompt.
      return
    }
    if (answer !== go && answer !== auto) return
    if (answer === auto) {
      mode = 'auto'
      await $.store.set('mode', mode)
    }
  }
  await applyTier($, p.tier)
  await showApplied($, p, now)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    home = $.plugin.root.split('/.claude/')[0] ?? ''
    await $.command.register({
      name: 'model-optimizer',
      description: 'Model Optimizer. suggest: offer a switch. auto: switch on every prompt. first: pick once per chat. reset, off or on',
      argumentHint: '[suggest|auto|first|reset|off|on]',
    })
    enabled = (await $.store.get('enabled')) !== false
    const m = await $.store.get('mode')
    mode = m === 'auto' || m === 'first' ? m : 'suggest'
    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    if (!enabled) return next(e)
    if (e.origin.kind !== 'composer' && e.origin.kind !== 'bridge') return next(e)
    const text = e.text.trim()
    if (!text || text.startsWith('/')) return next(e)
    gen += 1
    // The pick waits for the turn's first request, which names the model the chat really runs on.
    held = { text, mine: gen }
    return next(e)
  }).catch(($, e, next) => next(e))

  // Every main-chat request: note its model, and name the chosen one on it while the mod holds a tier.
  on('turn.step', async function* ($, e, next) {
    if (e.agentId !== undefined) return yield* next(e)
    await readHold($)
    lastModel = e.model
    // The session's model changed (by /model, or a fallback): the mod lets go.
    if (hold && e.model !== hold.base) await setHold($, null)
    if (held && e.index === 0 && enabled) {
      const h = held
      held = null
      await decide($, h.text, h.mine).catch(err => log($, 'decide', err))
    }
    if (!enabled || !hold) return yield* next(e)
    const want = idFor(hold.tier, e.model)
    if (want === e.model) return yield* next(e)
    if (e.index === 0) void log($, 'request', `${e.model} -> ${want}`)
    return yield* next({ ...e, model: want })
  })

  on('command.run', { command: 'model-optimizer' }, async ($, e) => {
    const arg = e.args.trim().toLowerCase()
    if (arg === 'auto' || arg === 'suggest' || arg === 'first') {
      mode = arg
      enabled = true
      await $.store.set('mode', mode)
      await $.store.set('enabled', true)
      const says: Record<Mode, string> = {
        auto: 'Model Optimizer: auto. Every prompt runs on the model it needs. Each switch re-reads the conversation once at full price.',
        suggest: 'Model Optimizer: suggest. When a prompt needs another model, a question asks before Claude starts.',
        first: "Model Optimizer: first. The first prompt of each chat picks the model, and the chat stays on it.",
      }
      return { text: says[mode] }
    }
    if (arg === 'reset') {
      await setHold($, null)
      await $.state.set(BAND, null)
      return { text: 'Model Optimizer let go. The chat is back on the model /model shows.' }
    }
    if (arg === 'off' || arg === 'on') {
      enabled = arg === 'on'
      await $.store.set('enabled', enabled)
      if (!enabled) {
        await setHold($, null)
        await $.state.set(BAND, null)
      }
      return { text: enabled ? `Model Optimizer is on (${mode}).` : 'Model Optimizer is off. Type /model-optimizer on to turn it back on.' }
    }
    await readHold($)
    const own = await $.session.model().catch(() => lastModel)
    return {
      text: [
        `Model Optimizer is ${enabled ? 'on' : 'off'}, mode: ${mode}.`,
        hold ? `This chat runs on: ${idFor(hold.tier, hold.base)} (held by the mod; /model shows ${own}).` : `This chat runs on: ${own} (the mod holds nothing).`,
        'Type /model-optimizer suggest, auto, first, reset, off or on.',
      ].join('\n'),
    }
  })

  // The app's model menu keeps showing the session's own model, so the footer names the one the mod really sends.
  on('ui.render', { component: 'SessionMode' }, async ($, e, next) => {
    if (!enabled) return next(e)
    const { value } = await $.state.get(OVERRIDE)
    if (!value) return next(e)
    const label = `Model ${NAMES[value.tier]}`
    if (e.surface === 'desktop' || e.surface === 'vscode') {
      const { Text } = $.ui.resolve(e)
      return <Text color={ACCENT}>{label}</Text>
    }
    return next({ ...e, props: { ...e.props, modes: [...e.props.modes, label] } })
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (!enabled || e.props.hasSurvey) return next(e)
    const b = (await $.state.get(BAND)).value
    if (!b) return next(e)
    const rest = await next(e)
    const { Box, Text } = $.ui.resolve(e)
    return (
      <Box flexDirection="column">
        {rest}
        <Text wrap="truncate-end">
          <Text color={GOOD}>✓</Text>
          <Text> Model set to </Text>
          <Text bold>{NAMES[b.tier]}</Text>
          {b.from ? <Text dimColor> (was {NAMES[b.from]})</Text> : null}
          {b.why ? <Text dimColor> · {b.why}</Text> : null}
          <Text dimColor> · /model-optimizer reset to undo</Text>
        </Text>
      </Box>
    )
  })
}
