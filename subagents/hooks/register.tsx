import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Row } from '../types'
import { bandRow, summaryText, type Seg } from './band'

const rows = atom({ plugin: 'subagents', key: 'agents' } as const, {} as Record<string, Row>)
const isHidden = atom({ plugin: 'subagents', key: 'isHidden' } as const, false)

const STORE_HIDDEN = 'isHidden'

const set = (id: string, change: (row: Row) => Partial<Row>) => (all: Record<string, Row>) =>
  all[id] ? { ...all, [id]: { ...all[id], ...change(all[id]) } } : all

// Tool inputs arrive flat on the tool.call event; a path reads better as its own name.
const summary = (e: object) => {
  const i = e as Record<string, unknown>
  const path = typeof i.file_path === 'string' ? i.file_path.split('/').at(-1) : undefined
  const text = String(path ?? i.command ?? i.pattern ?? i.url ?? i.query ?? i.description ?? '')
  return (text.split('\n')[0] ?? '').slice(0, 60)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'subagents',
      description: 'What each subagent of this turn is doing (show | hide the band)',
    })
    const hidden = await $.store.get(STORE_HIDDEN)
    await update($, isHidden, () => hidden === true)
    return next(e)
  })

  // A new prompt clears the agents that finished; one still running in the
  // background outlives the turn that spawned it, so it keeps its place.
  on('prompt.submit', async ($, e, next) => {
    await update($, rows, all => Object.fromEntries(Object.entries(all).filter(([, row]) => !row.isDone)))
    return next(e)
  }).catch(($, e, next) => next(e))

  on('agent.spawn', async ($, e, next) => {
    const started = await next(e)
    if (started.agentId) {
      const row: Row = { type: e.subagentType, description: e.description, isDone: false, tools: [], calls: 0, detail: '' }
      await update($, rows, all => ({ ...all, [started.agentId!]: row }))
    }
    return started
  }).catch(($, e, next) => next(e))

  on('tool.call', async ($, e, next) => {
    if (e.agentId) {
      await update($, rows, set(e.agentId, row => ({
        tools: [...row.tools, e.tool].slice(-12), calls: row.calls + 1, detail: summary(e),
      })))
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  on('turn.complete', async ($, e, next) => {
    if (e.agentId) await update($, rows, set(e.agentId, () => ({ isDone: true })))
    return next(e)
  })

  on('command.run', { command: 'subagents' }, async ($, e) => {
    const arg = e.args.trim().toLowerCase()
    if (arg === 'hide' || arg === 'off') {
      await update($, isHidden, () => true)
      await $.store.set(STORE_HIDDEN, true)
      return { text: 'Subagents row hidden in every session. Run /subagents show to bring it back.' }
    }
    if (arg === 'show' || arg === 'on') {
      await update($, isHidden, () => false)
      await $.store.set(STORE_HIDDEN, false)
      return { text: 'Subagents row is back above the prompt.' }
    }
    return { text: summaryText(Object.values(await read($, rows))) }
  })

  // One line above the prompt, on limits-meter's and where-am-i's inks.
  // Whatever the other mods draw in the band stays: this row stacks above it.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const all = Object.values(await read($, rows))
    const rest = await next(e)
    if (all.length === 0 || (await read($, isHidden))) return rest

    const { Box, Text } = $.ui.resolve(e)
    const segs: Seg[] = bandRow(all, e.props.bodyColumns)
    return (
      <Box flexDirection="column">
        <Box key="subagents" flexDirection="row">
          {segs.map((s, i) => (
            <Text
              key={`sub-${i}`}
              {...(s.color === undefined ? {} : { color: s.color })}
              {...(s.bold === true ? { bold: true } : {})}
              {...(s.dim === true ? { dimColor: true } : {})}
            >
              {s.text}
            </Text>
          ))}
        </Box>
        {rest}
      </Box>
    )
  })
}
