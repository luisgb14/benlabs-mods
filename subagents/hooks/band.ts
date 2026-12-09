import type { Row } from '../types'

/**
 * The band's colors: limits-meter's and where-am-i's deep, saturated inks, the
 * same on dark and light themes, so the three mods' rows read as one family.
 * Nothing here needs a theme: what is faint is dim, not a gray of its own.
 */
export type Palette = {
  blue: string
  mauve: string
  sky: string
  peach: string
  green: string
  yellow: string
  red: string
}

export const INK: Palette = {
  blue: '#1e66f5',
  mauve: '#8839ef',
  sky: '#04a5e5',
  peach: '#fe640b',
  green: '#40a02b',
  yellow: '#df8e1d',
  red: '#d20f39',
}

/** A run of text in one style. */
export type Seg = { text: string; color?: string; bold?: boolean; dim?: boolean }

/** One agent's color, by the order it was spawned; red stays with the alarms. */
export const accentOf = (n: number, p: Palette = INK): string =>
  [p.blue, p.mauve, p.sky, p.peach, p.green, p.yellow][n % 6] as string

/** A tool's color in the strip, on limits-meter's inks: reads blue, writes peach, shells green. */
export function toolColor(tool: string, p: Palette = INK): string | undefined {
  if (tool === 'Bash' || tool === 'BashOutput' || tool === 'KillShell') return p.green
  if (tool === 'Read' || tool === 'NotebookRead') return p.blue
  if (tool === 'Grep' || tool === 'Glob' || tool === 'LS') return p.mauve
  if (tool === 'Edit' || tool === 'Write' || tool === 'NotebookEdit') return p.peach
  if (tool === 'WebFetch' || tool === 'WebSearch') return p.sky
  if (tool === 'Task' || tool === 'Agent') return p.yellow
  return undefined // anything else draws dim
}

export const MARGIN = 1
/** limits-meter's bar character, one cell per tool call. */
const SPARK = '━'
const RUNNING = '●'
const DONE = '✓'

/** How much of each agent a row shows, widest first. */
export const TIERS = ['full', 'brief', 'tool', 'spark', 'name', 'short', 'mark'] as const
export type Tier = (typeof TIERS)[number]

type Cut = { type: number; spark: number; tool: boolean; detail: number; sep: string }

const CUTS: Record<Tier, Cut> = {
  full: { type: 16, spark: 6, tool: true, detail: 60, sep: '  ·  ' },
  brief: { type: 16, spark: 6, tool: true, detail: 10, sep: '  ·  ' },
  tool: { type: 16, spark: 6, tool: true, detail: 0, sep: '  ·  ' },
  spark: { type: 12, spark: 4, tool: false, detail: 0, sep: ' · ' },
  name: { type: 8, spark: 3, tool: false, detail: 0, sep: ' · ' },
  short: { type: 5, spark: 0, tool: false, detail: 0, sep: ' · ' },
  mark: { type: 0, spark: 0, tool: false, detail: 0, sep: ' ' },
}

export const widthOf = (segs: readonly Seg[]) => segs.reduce((n, s) => n + s.text.length, 0)

/** A type cut to `max`: at a word boundary where there is one (`general-purpose` → `general`). */
export function shortType(type: string, max: number): string {
  if (type.length <= max) return type
  const head = type.split(/[-_ ]/)[0] ?? type
  return head.length <= max && head.length > 0 ? head : `${type.slice(0, Math.max(max - 1, 1))}…`
}

/** `segs` cut to `n` cells, with an ellipsis where it was cut. */
export function clip(segs: readonly Seg[], n: number): Seg[] {
  if (widthOf(segs) <= n) return [...segs]
  const out: Seg[] = []
  let left = Math.max(n - 1, 0)
  for (const s of segs) {
    if (left <= 0) break
    if (s.text.length <= left) {
      out.push(s)
      left -= s.text.length
      continue
    }
    out.push({ ...s, text: s.text.slice(0, left) })
    left = 0
  }
  if (n > 0) out.push({ text: '…', dim: true })
  return out
}

/**
 * One agent on the row: its mark, its type in its own color, a cell of the
 * strip per recent tool call, then the tool it is in and what that tool is on.
 */
export function agentPart(row: Row, tier: Tier, accent: string, p: Palette = INK): Seg[] {
  const cut = CUTS[tier]
  const segs: Seg[] = [
    row.isDone ? { text: DONE, color: p.green, bold: true } : { text: RUNNING, color: accent, bold: true },
  ]
  if (cut.type === 0) return segs
  segs.push({ text: ' ' }, { text: shortType(row.type, cut.type), color: accent, bold: true })

  const strip = cut.spark > 0 ? row.tools.slice(-cut.spark) : [] // slice(-0) would keep them all
  if (strip.length > 0) {
    segs.push({ text: ' ' })
    for (const tool of strip) {
      const color = toolColor(tool, p)
      segs.push(color === undefined ? { text: SPARK, dim: true } : { text: SPARK, color })
    }
  }
  if (!cut.tool) return segs

  const last = row.tools.at(-1)
  if (last === undefined) {
    segs.push({ text: ' starting…', dim: true })
    return segs
  }
  const color = toolColor(last, p)
  segs.push({ text: ' ' }, color === undefined ? { text: last, dim: true } : { text: last, color })
  if (cut.detail > 0 && row.detail !== '') {
    const detail = row.detail.length > cut.detail ? `${row.detail.slice(0, cut.detail)}…` : row.detail
    segs.push({ text: ` ${detail}`, dim: true })
  }
  return segs
}

const joinParts = (parts: readonly Seg[][], sep: string): Seg[] =>
  parts.flatMap((part, i) => (i === 0 ? part : [{ text: sep, dim: true }, ...part]))

/** The head of the row: a dim label and how many agents there are, yellow while any runs. */
export function headOf(all: readonly Row[], p: Palette = INK): Seg[] {
  const running = all.filter(r => !r.isDone).length
  return [
    { text: ' '.repeat(MARGIN) },
    { text: 'agents', dim: true },
    { text: ' ' },
    { text: String(all.length), color: running > 0 ? p.yellow : p.green, bold: true },
    { text: '  ' },
  ]
}

/**
 * The whole row in `columns` cells: every agent at the most detail that fits,
 * and where even their marks do not fit, the first of them and `+n` for the rest.
 */
export function bandRow(all: readonly Row[], columns: number, p: Palette = INK): Seg[] {
  const head = headOf(all, p)
  const parts = (tier: Tier) => all.map((row, i) => agentPart(row, tier, accentOf(i, p), p))
  for (const tier of TIERS) {
    const segs = [...head, ...joinParts(parts(tier), CUTS[tier].sep)]
    if (widthOf(segs) <= columns) return segs
  }
  const marks = parts('mark')
  for (let kept = marks.length - 1; kept >= 1; kept -= 1) {
    const segs = [
      ...head,
      ...joinParts(marks.slice(0, kept), CUTS.mark.sep),
      { text: ` +${marks.length - kept}`, dim: true },
    ]
    if (widthOf(segs) <= columns) return segs
  }
  return clip([...head, ...joinParts(marks, CUTS.mark.sep)], columns)
}

/** What `/subagents` prints: a line per agent, for the detail the row leaves out. */
export function summaryText(all: readonly Row[]): string {
  if (all.length === 0) return 'No subagents have run this turn.'
  const lines = all.map(row => {
    const last = row.tools.at(-1)
    const where = last === undefined ? 'starting' : `${last}${row.detail === '' ? '' : ` ${row.detail}`}`
    return `  ${row.isDone ? '✓' : '●'} ${row.type}  ${row.description}\n      ${row.calls} calls · ${where}`
  })
  const running = all.filter(r => !r.isDone).length
  return [`${running} running, ${all.length - running} done`, ...lines].join('\n')
}
