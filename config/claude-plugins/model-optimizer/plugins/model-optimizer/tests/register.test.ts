import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

const USAGE = { input_tokens: 1, output_tokens: 1 }

// Stands for the engine beneath the mod. Returns the models the engine was asked for, one per request.
function engine(on: On, opts: { pick: string; answer?: string; turns?: number }) {
  const sent: string[] = []
  const asked: string[] = []
  mock.clock(on)
  on('command.register', () => ({ value: { command: 'model-optimizer' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('prompt.submit', (_, e) => ({ text: e.text }) as never)
  on('session.messages', () => ({ value: [] }))
  on('session.turns', () => ({ value: opts.turns ?? 1 }))
  on('ui.status', () => ({ value: undefined }) as never)
  on('ui.invalidate', () => ({ value: undefined }) as never)
  on('fs.exists', () => ({ value: false }))
  on('fs.write', () => ({ value: undefined }) as never)
  on('tool.call', { tool: 'AskUserQuestion' }, (_, e) => {
    const q = e.questions[0]?.question ?? ''
    asked.push(q)
    return { result: { questions: e.questions, answers: { [q]: opts.answer ?? '' } } } as never
  })
  on('model.complete', () => ({ value: { isAnswered: true, text: `{"model":"${opts.pick}","why":"test"}`, usage: USAGE, model: 'claude-haiku-5-5' } }) as never)
  on('turn.step', async function* (_, e) {
    sent.push(e.model)
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn', usage: null }
  })
  return { sent, asked }
}

async function drain(stream: AsyncIterable<unknown>) {
  for await (const _ of stream) void _
}

const step = (model: string, index = 0, agentId?: string) => ({ turnId: 't', index, model, messageCount: 1, ...(agentId ? { agentId } : {}) })

test('auto mode names the picked model on every request, until /model moves', async ($, on) => {
  mock.store(on, { mode: 'auto' })
  const { sent } = engine(on, { pick: 'haiku' })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.prompt.submit({ text: 'rename foo to bar', origin: { kind: 'composer' } } as never)
  await drain($.turn.step(step('claude-fable-5-2')))
  await drain($.turn.step(step('claude-fable-5-2', 1)))
  // A subagent's request is left alone.
  await drain($.turn.step(step('claude-sonnet-5-5', 0, 'a1')))
  // The person ran /model: the mod lets go.
  await drain($.turn.step(step('claude-opus-5-5', 2)))
  expect(sent).toEqual(['claude-haiku-5-5', 'claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5'])
})

test('a 1M session keeps its window on the tiers that have one', async ($, on) => {
  mock.store(on, { mode: 'auto' })
  const { sent } = engine(on, { pick: 'sonnet' })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.prompt.submit({ text: 'add a test for the parser', origin: { kind: 'composer' } } as never)
  await drain($.turn.step(step('claude-fable-5-2[1m]')))
  expect(sent).toEqual(['claude-sonnet-5-5[1m]'])
})

test('suggest mode asks, and Keep leaves the model alone', async ($, on) => {
  mock.store(on, { mode: 'suggest' })
  const { sent, asked } = engine(on, { pick: 'haiku', answer: 'Keep Fable', turns: 4 })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.prompt.submit({ text: 'what does this flag do', origin: { kind: 'composer' } } as never)
  await drain($.turn.step(step('claude-fable-5-2')))
  expect(sent).toEqual(['claude-fable-5-2'])
  expect(asked).toHaveLength(1)
})

test('suggest mode switches on yes', async ($, on) => {
  mock.store(on, { mode: 'suggest' })
  const { sent } = engine(on, { pick: 'opus', answer: 'Switch to Opus' })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.prompt.submit({ text: 'refactor the sync layer', origin: { kind: 'composer' } } as never)
  await drain($.turn.step(step('claude-sonnet-5-5')))
  expect(sent).toEqual(['claude-opus-5-5'])
})

test('first mode leaves a chat that is already going alone', async ($, on) => {
  mock.store(on, { mode: 'first' })
  const { sent } = engine(on, { pick: 'haiku', turns: 3 })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.prompt.submit({ text: 'rename foo to bar', origin: { kind: 'composer' } } as never)
  await drain($.turn.step(step('claude-fable-5-2')))
  expect(sent).toEqual(['claude-fable-5-2'])
})
