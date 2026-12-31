import { useEffect, useRef, useState } from 'react'
import type { Field, Item, Source } from '../engine/types'
import { BRIEF_NAME, coverage, pieceKey } from '../engine/derive'
import type { Piece } from '../engine/text'

type Mark = { start: number; end: number; item?: Item; piece?: Piece }
function layout(text: string, items: Item[], uncited: Piece[]): Mark[] {
  const spans: Mark[] = [...uncited.map(p => ({ start: p.start, end: p.end, piece: p })), ...items.map(i => ({ start: i.start, end: i.end, item: i }))]
  const cuts = [...new Set([0, text.length, ...spans.flatMap(s => [s.start, s.end])])].sort((a, b) => a - b)
  const rank = (m: Mark) => (m.item?.replacedBy ? 1e6 : 0) + (m.end - m.start)
  const out: Mark[] = []
  for (let i = 0; i + 1 < cuts.length; i++) {
    const [a, b] = [cuts[i], cuts[i + 1]]
    const top = spans.filter(s => s.start <= a && s.end >= b).sort((x, y) => rank(x) - rank(y))[0]
    const prev = out.at(-1)
    if (prev && prev.item === top?.item && prev.piece === top?.piece) prev.end = b
    else out.push({ start: a, end: b, item: top?.item, piece: top?.piece })
  }
  return out
}

export function SourceView(p: { source: Source; items: Item[]; dismissed: string[]; active: string | null; onPick(id: string): void
  onAdd(start: number, end: number, field: Field, confirm: boolean): void; onDismiss(key: string): void }) {
  const mine = p.items.filter(i => i.source === p.source.id && i.replacedBy !== 'user')
  const cov = coverage(p.source, p.items, p.dismissed)
  const [open, setOpen] = useState<Piece | null>(null)
  const [field, setField] = useState<Field>('features')
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { if (p.active) box.current?.querySelector('.mark-active')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, [p.active])
  useEffect(() => { if (open && !cov.uncited.some(u => u.start === open.start)) setOpen(null) })
  const pick = (m: Mark) => m.item ? p.onPick(m.item.id) : m.piece && setOpen(m.piece)
  return <section ref={box}>
    <h3 className="mb-2 text-[15px] font-semibold text-mint">{p.source.name}</h3>
    <p className="font-client text-[20px] leading-[1.65] whitespace-pre-wrap [overflow-wrap:anywhere]">
      {layout(p.source.text, mine, cov.uncited).map(m => {
        const t = p.source.text.slice(m.start, m.end)
        if (!m.item && !m.piece) return <span key={m.start}>{t}</span>
        const cls = m.piece ? 'mark-uncited' : m.item!.replacedBy ? 'mark-old' : `mark-${m.item!.label}`
        const on = m.item ? m.item.id === p.active : open?.start === m.piece!.start
        const say = m.piece ? 'Not reviewed. Press to decide.' : m.item!.replacedBy ? 'Replaced by a later answer' : m.item!.label === 'confirmed' ? 'Confirmed' : 'Unclear'
        return <span key={m.start} role="button" tabIndex={0} title={say} aria-label={`${t}. ${say}`} className={`mark ${cls} ${on ? 'mark-active' : ''}`}
          onClick={() => pick(m)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(m) } }}>{t}</span>
      })}
    </p>
    <p className="mt-3 text-[15px] text-[#c9d3e6]" data-testid="coverage">
      {cov.uncited.length ? <><b className="text-amber">{cov.uncited.length} {cov.uncited.length === 1 ? 'part' : 'parts'} not reviewed.</b> No item cites the dashed text. Press it to decide.</> : 'Every part of this text is covered.'}
    </p>
    {open && <div className="mt-3 rounded-md bg-white p-4 text-navy" role="group" aria-label="Unreviewed text">
      <p className="font-client text-[17px]">“{open.text}”</p>
      <label className="mt-3 block text-[15px]">This is about
        <select value={field} onChange={e => setField(e.target.value as Field)} className="mt-1 block h-11 w-full rounded-md border border-rule bg-white px-2 text-[16px]">
          {(['features', 'deliverable', 'scope', 'style', 'deadline', 'content', 'constraints', 'budget', 'audience', 'done'] as Field[]).map(f => <option key={f} value={f}>{BRIEF_NAME[f]}</option>)}
        </select></label>
      <div className="mt-3 flex flex-wrap gap-2">
        <button className="btn btn-main" onClick={() => { p.onAdd(open.start, open.end, field, true); setOpen(null) }}>Add as confirmed</button>
        <button className="btn btn-line" onClick={() => { p.onAdd(open.start, open.end, field, false); setOpen(null) }}>Ask the client</button>
        <button className="btn btn-line" onClick={() => { p.onDismiss(pieceKey(p.source.id, open)); setOpen(null) }}>Not relevant</button>
      </div>
    </div>}
  </section>
}
