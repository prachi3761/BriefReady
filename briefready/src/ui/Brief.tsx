import { useState } from 'react'
import type { BriefKey } from '../engine/derive'
import { allQuestions, briefText, rows, TOP, type State } from './store'

export function Brief({ s, set }: { s: State; set(f: (s: State) => State): void }) {
  const [more, setMore] = useState(false)
  const qs = allQuestions(s), shown = more ? qs : qs.filter((q, i) => i < TOP || q.on)
  const edit = (k: BriefKey, text: string, auto: string) => set(x => ({ ...x, brief: { ...x.brief, [k]: { text, base: x.brief[k]?.base ?? auto } } }))
  const reset = (k: BriefKey) => set(x => { const b = { ...x.brief }; delete b[k]; return { ...x, brief: b } })
  let n = 0
  return <div className="space-y-10">
    <section id="brief" className="scroll-mt-20">
      <h3 className="text-[21px] font-bold leading-tight">Brief</h3>
      <p className="text-[15px] text-slate">Built from confirmed points only. Click any line to edit it.</p>
      <dl className="mt-2 divide-y divide-rule border-y border-rule">
        {briefText(s).filter(f => f.key !== 'excluded' || f.text || f.edited).map(f => <div key={f.key} className="py-2.5">
          <dt className="flex items-baseline justify-between gap-3 text-[14px] font-semibold text-slate"><label htmlFor={`b-${f.key}`}>{f.name}</label>
            {f.edited && !f.stale && <button className="btn-text" style={{ minHeight: 0 }} onClick={() => reset(f.key)}>Undo my edit</button>}</dt>
          <dd><textarea id={`b-${f.key}`} rows={Math.max(1, f.text.split('\n').length)} value={f.text} onChange={e => edit(f.key, e.target.value, f.auto)}
            className={`field ${/^To be confirmed/.test(f.text) ? 'italic text-plum' : ''}`} />
            {f.stale && <p className="mt-1 rounded bg-amber-soft p-2 text-[15px] text-amber-ink">The evidence changed after your edit. New text: “{f.auto.replace(/\n/g, '; ')}” <button className="btn-text" onClick={() => reset(f.key)}>Use new text</button> <button className="btn-text ml-2" onClick={() => set(x => ({ ...x, brief: { ...x.brief, [f.key]: { text: f.text, base: f.auto } } }))}>Keep mine</button></p>}
          </dd></div>)}
      </dl>
    </section>

    <section id="checklist" className="scroll-mt-20">
      <h3 className="text-[21px] font-bold leading-tight">Deliverables checklist</h3>
      <ul className="mt-2 divide-y divide-rule border-y border-rule">
        {rows(s).map(r => { const done = s.checked.includes(r.id); return <li key={r.id} className="flex items-start gap-3 py-1.5">
          {r.tbc ? <span aria-hidden className="mt-2.5 size-5 shrink-0 rounded border-2 border-dashed border-plum" /> :
            <input type="checkbox" aria-label={`Done: ${r.text}`} checked={done} className="mt-2.5 size-5 shrink-0 accent-teal" onChange={() => set(x => ({ ...x, checked: done ? x.checked.filter(c => c !== r.id) : [...x.checked, r.id] }))} />}
          <textarea aria-label="Checklist item" rows={1} value={r.text} onChange={e => set(x => ({ ...x, rowText: { ...x.rowText, [r.id]: e.target.value } }))} className={`field !m-0 grow ${r.tbc ? 'italic text-plum' : ''} ${done ? 'line-through text-slate' : ''}`} />
          <button className="btn-text mt-1.5 shrink-0" aria-label={`Remove ${r.text}`} onClick={() => set(x => ({ ...x, rowsRemoved: [...x.rowsRemoved, r.id] }))}>Remove</button></li> })}
      </ul>
      <button className="btn-text mt-2" onClick={() => set(x => ({ ...x, rowsAdded: [...x.rowsAdded, { id: `row:${Date.now()}`, text: 'New item', tbc: false }] }))}>Add an item</button>
    </section>

    <section id="questions" className="scroll-mt-20">
      <h3 className="text-[21px] font-bold leading-tight">Questions for the client</h3>
      <p className="text-[15px] text-slate">{qs.length ? 'Most important first. Ticked questions are copied.' : 'No open questions.'}</p>
      <ol className="mt-2 divide-y divide-rule border-y border-rule empty:hidden">
        {shown.map(q => { if (q.on) n++; return <li key={q.id} className={`flex items-start gap-3 py-2 ${q.on ? '' : 'text-slate'}`}>
          <input type="checkbox" aria-label={`Ask: ${q.text}`} checked={q.on} className="mt-2.5 size-5 shrink-0 accent-teal" onChange={() => set(x => ({ ...x, qOn: { ...x.qOn, [q.id]: !q.on } }))} />
          <span className="mt-1.5 w-4 shrink-0 font-semibold tabular-nums">{q.on ? n : ''}</span>
          <div className="grow"><textarea aria-label="Question" rows={2} value={q.text} onChange={e => set(x => ({ ...x, qText: { ...x.qText, [q.id]: e.target.value } }))} className="field !m-0" />
            {q.why && <p className="px-2 text-[14px] text-slate">{q.blocking && <b className="text-plum">Blocking. </b>}{q.why}.</p>}</div></li> })}
      </ol>
      <p className="mt-2 flex flex-wrap gap-x-5">
        {qs.length > shown.length && <button className="btn-text" onClick={() => setMore(true)}>Show {qs.length - shown.length} more</button>}
        {more && <button className="btn-text" onClick={() => setMore(false)}>Show fewer</button>}
        <button className="btn-text" onClick={() => set(x => ({ ...x, qAdded: [...x.qAdded, { id: `q:${Date.now()}`, field: 'features', text: 'Your question', why: '', weight: 0, blocking: false, itemIds: [] }] }))}>Add a question</button>
      </p>
    </section>
  </div>
}
