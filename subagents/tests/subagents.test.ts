import { expect, test } from 'claude-code/testing'

import type { Row } from '../types'
import { accentOf, agentPart, bandRow, INK, summaryText, widthOf } from '../hooks/band'

const row = (over: Partial<Row> = {}): Row => ({
  type: 'Explore', description: 'find RUM config', isDone: false, tools: ['Read', 'Grep'], calls: 2, detail: 'retry.ts', ...over,
})

const textOf = (segs: readonly { text: string }[]) => segs.map(s => s.text).join('')

test('the row names the tool a subagent is in and what it is on', () => {
  const line = textOf(bandRow([row()], 120))
  expect(line).toContain('Explore')
  expect(line).toContain('Grep')
  expect(line).toContain('retry.ts')
  expect(line).toContain('━━') // a cell of the strip per tool call
})

test('a narrow terminal drops detail before it drops an agent', () => {
  const all = [row(), row({ type: 'Plan', tools: ['Edit'], detail: 'rollout.md' })]
  for (const columns of [120, 80, 60, 40, 24, 12]) {
    const segs = bandRow(all, columns)
    expect(widthOf(segs)).toBeLessThanOrEqual(columns)
  }
  expect(textOf(bandRow(all, 40))).toContain('Plan')
})

test('eight agents on 80 columns keep a mark each or say how many are left', () => {
  const all = Array.from({ length: 8 }, (_, n) => row({ type: `agent-${n}` }))
  const line = textOf(bandRow(all, 80))
  expect(widthOf(bandRow(all, 80))).toBeLessThanOrEqual(80)
  expect(line).toMatch(/●|\+\d/)
})

test('a done agent is green and a running one keeps its own color', () => {
  const done = agentPart(row({ isDone: true }), 'full', accentOf(0))
  expect(done[0]?.color).toBe(INK.green)
  const running = agentPart(row(), 'full', accentOf(1))
  expect(running[0]?.color).toBe(INK.mauve)
})

test('a subagent tool call shows up on the band', async ($, on) => {
  on('agent.spawn', async () => ({ model: 'haiku', agentId: 'a1' }))
  on('tool.call', async () => ({ result: 'ok' }))
  await $.agent.spawn({
    tool_use_id: 's1', prompt: 'look', description: 'find RUM config', subagentType: 'Explore',
    provider: { plugin: 'engine', tier: 'core' }, parentModel: 'opus', background: false, fork: false,
  })
  // agentId is the engine's to stamp; the typings keep it off a caller's input.
  await $.tool.call({ tool: 'Bash', command: 'rg datadog\nmore', agentId: 'a1' } as never)

  const ui = await $.ui.mount({
    plugin: 'subagents', surface: 'terminal', component: 'AbovePrompt', requestId: 'subagents',
    props: {
      hasSurvey: false, isCollapsed: false, isWorking: true, maxRows: 10, bodyColumns: 100,
      scroll: { offset: 0, bodyRows: 10 }, view: {},
    },
  })
  expect((await ui.find({ type: 'Text', text: /rg datadog/ }))?.text).toContain('rg datadog')
  expect(await ui.find({ type: 'Text', text: /^Explore$/ })).toBeDefined()
})

test('/subagents prints the detail the row leaves out', () => {
  const text = summaryText([row(), row({ type: 'Plan', isDone: true, description: 'design the rollout' })])
  expect(text).toContain('1 running, 1 done')
  expect(text).toContain('design the rollout')
})
