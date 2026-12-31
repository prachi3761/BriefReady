import type { Item, Question, ReplyReport, Source, Field, Candidate } from '../engine/types'
import { extract } from '../engine/extract'
import { lock, lockAll } from '../engine/lock'
import { applyReply, typeFor } from '../engine/reply'
import { BRIEF_NAME, BRIEF_ORDER, blockingGaps, buildBrief, buildChecklist, live, questions, type BriefKey, type CheckRow } from '../engine/derive'
import { aiCandidates } from '../engine/merge'
import { AiResponse } from '../schema'

export interface State {
  sources: Source[]; items: Item[]; dismissed: string[]; reports: ReplyReport[]
  brief: Partial<Record<BriefKey, { text: string; base: string }>>
  checked: string[]; rowText: Record<string, string>; rowsRemoved: string[]; rowsAdded: CheckRow[]
  qText: Record<string, string>; qOn: Record<string, boolean>; qAdded: Question[]
  /** The numbered list as last copied, so "3." in a reply means the question the client actually saw. */
  asked: Question[] | null
  engine: string; dropped: number; sampleReply: string
}
export interface Ai { enabled: boolean; provider?: string; model?: string }
export const TOP = 5

export async function callAi(text: string): Promise<AiResponse> {
  const r = await fetch('/api/extract', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }), signal: AbortSignal.timeout(45_000) })
  if (!r.ok) throw new Error((await r.json().catch(() => ({})) as { error?: string }).error ?? `Error ${r.status}`)
  return AiResponse.parse(await r.json())
}

export function start(text: string, sampleReply: string, ai: AiResponse | null, engine: string): State {
  const src: Source = { id: 'request', name: 'Original request', text }
  const rules = extract(text)
  const { items, rejected } = lockAll([...rules, ...(ai ? aiCandidates(ai, rules, text) : [])], src)
  return { sources: [src], items, dismissed: [], reports: [], brief: {}, checked: [], rowText: {}, rowsRemoved: [], rowsAdded: [], qText: {}, qOn: {}, qAdded: [], asked: null, engine, dropped: rejected.length, sampleReply }
}

export function addReply(s: State, text: string, ai: AiResponse | null): State {
  const n = s.sources.length
  const src: Source = { id: `reply-${n}`, name: n === 1 ? 'Client reply' : `Client reply ${n}`, text }
  const extra: Candidate[] = ai ? aiCandidates(ai, extract(text), text) : []
  const { items, report } = applyReply(s.items, src, s.asked ?? chosen(s), extra)
  return { ...s, sources: [...s.sources, src], items, reports: [...s.reports, report], asked: null, sampleReply: '' }
}

/** A person turns unread text into an item. The quote is still the client's own words. */
export function addFromText(s: State, sourceId: string, start: number, end: number, field: Field, confirm: boolean): State {
  const src = s.sources.find(x => x.id === sourceId)!
  const quote = src.text.slice(start, end)
  const it = lock({ type: typeFor(field), field, claim: quote.charAt(0).toUpperCase() + quote.slice(1), quote, at: start, origin: 'user' }, src, `user:${sourceId}:${start}`)
  if (!it) return s
  it.label = confirm ? 'confirmed' : 'unclear'; it.confirmedByUser = confirm
  if (!confirm && !it.reasons.length) it.reasons.push('You marked this as a question for the client.')
  return { ...s, items: [...s.items.filter(i => i.id !== it.id), it] }
}
export const setLabel = (s: State, id: string, label: 'confirmed' | 'unclear'): State =>
  ({ ...s, items: s.items.map(i => i.id === id ? { ...i, label, confirmedByUser: label === 'confirmed', reasons: label === 'unclear' && !i.reasons.length ? ['You marked this unclear.'] : i.reasons } : i) })
export const removeItem = (s: State, id: string): State => ({ ...s, items: s.items.map(i => i.id === id ? { ...i, replacedBy: 'user' } : i) })
/** The reply asked to drop something. Going back restores what it replaced. */
export const keepOriginal = (s: State, id: string): State =>
  ({ ...s, items: s.items.map(i => i.id === id ? { ...i, replacedBy: `kept:${id}` } : i.replacedBy === id ? { ...i, replacedBy: undefined } : i) })

export function allQuestions(s: State): (Question & { on: boolean })[] {
  const qs = questions(s.items)
  return [...qs.map((q, i) => ({ ...q, text: s.qText[q.id] ?? q.text, on: s.qOn[q.id] ?? i < TOP })), ...s.qAdded.map(q => ({ ...q, text: s.qText[q.id] ?? q.text, on: s.qOn[q.id] ?? true }))]
}
export const chosen = (s: State) => allQuestions(s).filter(q => q.on && q.text.trim())
export function rows(s: State): CheckRow[] {
  return [...buildChecklist(s.items), ...s.rowsAdded].filter(r => !s.rowsRemoved.includes(r.id)).map(r => ({ ...r, text: s.rowText[r.id] ?? r.text }))
}
export function briefText(s: State) {
  const auto = buildBrief(s.items)
  return BRIEF_ORDER.map(k => ({ key: k, name: BRIEF_NAME[k], auto: auto[k], text: s.brief[k]?.text ?? auto[k], edited: !!s.brief[k], stale: !!s.brief[k] && s.brief[k]!.base !== auto[k] }))
}
export function copyQuestions(s: State) {
  return `Thanks for the request. Before I start, could you answer these? Short answers are fine, and please keep the numbers.\n\n${chosen(s).map((q, i) => `${i + 1}. ${q.text}`).join('\n')}`
}
export function copyBrief(s: State) {
  const gaps = blockingGaps(s.items).length
  const quote = (t: string) => t.trim().split('\n').map(l => `> ${l}`).join('\n')
  const ev = live(s.items).filter(i => i.label === 'confirmed').map(i => `- ${i.claim}: “${i.quote}”${i.source === 'request' ? '' : ` (${s.sources.find(x => x.id === i.source)?.name.toLowerCase()})`}${i.confirmedByUser ? ' (confirmed by reviewer)' : ''}`)
  return [`PROJECT BRIEF`, gaps ? `Status: draft, not ready. ${gaps} blocking ${gaps === 1 ? 'gap' : 'gaps'}.` : 'Status: no blocking gaps. Review before you start.', '',
    ...s.sources.flatMap(x => [x.name, quote(x.text), '']),
    ...briefText(s).filter(f => f.text.trim()).flatMap(f => [f.name, f.text.trim(), '']),
    'Deliverables checklist', ...rows(s).map(r => `[${s.checked.includes(r.id) ? 'x' : ' '}] ${r.text}`), '',
    'Evidence for confirmed points', ...ev].join('\n')
}
export async function copy(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true } catch { /* fall through */ }
  const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0'
  document.body.append(t); t.select()
  try { return document.execCommand('copy') } catch { return false } finally { t.remove() }
}
