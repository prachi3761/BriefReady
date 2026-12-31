import type { Item, ReplyReport } from '../engine/types'
import { BRIEF_NAME, live, missingItems } from '../engine/derive'
import { norm } from '../engine/text'
import type { State } from './store'

interface P { state: State; active: string | null; onPick(id: string): void; onLabel(id: string, l: 'confirmed' | 'unclear'): void; onRemove(id: string): void; onKeep(id: string): void }

export function Review(p: P) {
  const items = live(p.state.items)
  const yes = items.filter(i => i.label === 'confirmed'), un = items.filter(i => i.label === 'unclear'), miss = missingItems(p.state.items)
  const report = p.state.reports.at(-1)
  const jump = (t: string) => document.getElementById(`group-${t}`)?.scrollIntoView({ behavior: 'smooth' })
  return <><div className="sticky top-0 z-10 flex min-h-[65px] items-center gap-2 border-b border-rule bg-white px-5 py-2.5 lg:px-6">
    {([['Confirmed', yes.length, 'bg-teal-soft text-teal'], ['Unclear', un.length, 'bg-plum-soft text-plum'], ['Missing', miss.length, 'bg-mist text-navy']] as const).map(([t, n, c]) =>
      <button key={t} className={`min-h-11 grow rounded-md px-2 font-semibold ${c}`} onClick={() => jump(t)}>{n} {t.toLowerCase()}</button>)}
  </div><div className="space-y-8 px-5 py-6 lg:px-6">
    {report && <Report r={report} items={p.state.items} onPick={p.onPick} onLabel={p.onLabel} onKeep={p.onKeep} />}
    <Group title="Confirmed" n={yes.length} tone="text-teal" note="The client said it, and nothing in the wording casts doubt on it.">
      {yes.map(i => <Row key={i.id} i={i} {...p} />)}
    </Group>
    <Group title="Unclear" n={un.length} tone="text-plum" note="The client said it, but the wording leaves room for two results.">
      {un.map(i => <Row key={i.id} i={i} {...p} />)}
    </Group>
    <Group title="Missing" n={miss.length} tone="text-navy" note="The request does not settle these.">
      {miss.map(m => <li key={m.id} className="py-3">
        <p className="font-semibold">{BRIEF_NAME[m.field]}{m.blocking && <span className="ml-2 rounded bg-navy px-1.5 py-0.5 text-[13px] font-semibold text-white">Blocking</span>}</p>
        <p className="text-[15px] text-slate">{m.claim}</p></li>)}
    </Group>
  </div></>
}

function Group(p: { title: string; n: number; tone: string; note: string; children: React.ReactNode }) {
  return <section id={`group-${p.title}`} aria-label={p.title} className="scroll-mt-20">
    <h3 className={`text-[21px] font-bold leading-tight ${p.tone}`}>{p.title} <span className="font-medium tabular-nums">({p.n})</span></h3>
    <p className="text-[15px] text-slate">{p.n ? p.note : p.title === 'Missing' ? 'Nothing is missing from the fixed list.' : 'None.'}</p>
    <ul className="mt-2 divide-y divide-rule border-y border-rule empty:hidden">{p.children}</ul>
  </section>
}

function Row({ i, ...p }: P & { i: Item }) {
  const on = p.active === i.id
  const conf = i.label === 'confirmed'
  const same = norm(i.claim) === norm(i.quote)
  const src = i.source === 'request' ? '' : p.state.sources.find(s => s.id === i.source)?.name
  return <li id={`item-${i.id}`} className={`py-3 ${on ? (conf ? 'bg-teal-soft' : 'bg-plum-soft') + ' -mx-3 px-3' : ''}`}>
    <button className="block w-full text-left" onClick={() => p.onPick(i.id)} title="Show these words in the request">
      <span className="block text-[14px] text-slate">{BRIEF_NAME[i.negated ? 'excluded' : i.field]}</span>
      {!same && <span className="font-semibold">{i.claim}</span>}
      <span className="mt-0.5 block font-client text-[17px]"><span className={conf ? 'bg-teal-soft' : 'bg-plum-soft'}>“{i.quote}”</span>{src && <span className="font-sans text-[14px] text-slate"> from {src.toLowerCase()}</span>}</span>
    </button>
    {i.vague && !conf && <div className="mt-2 grid grid-cols-2 gap-px overflow-hidden rounded-md bg-pink text-[15px]">
      {i.vague.readings.map((r, n) => <p key={n} className="bg-plum-soft p-2.5"><b className="block text-[14px] text-plum">Builder {n ? 'B' : 'A'} would think</b>{r}</p>)}
    </div>}
    {!conf && !i.vague && i.reasons.length > 0 && <p className="mt-1 text-[15px] text-plum">{i.reasons.join(' ')}</p>}
    {conf && i.confirmedByUser && <p className="mt-1 text-[14px] text-slate">You confirmed this.</p>}
    <p className="mt-1 flex flex-wrap gap-x-4">
      {conf ? <button className="btn-text" onClick={() => p.onLabel(i.id, 'unclear')}>Mark unclear</button>
        : <button className="btn-text" onClick={() => p.onLabel(i.id, 'confirmed')}>{i.negated ? 'Confirm it is not wanted' : i.vague ? 'Accept the wording as it is' : 'Mark confirmed'}</button>}
      <button className="btn-text" onClick={() => p.onRemove(i.id)}>Remove</button>
    </p>
  </li>
}

const KIND = { resolved: ['Resolved', 'text-teal'], changed: ['Changed', 'text-plum'], new: ['New', 'text-teal'], 'still-unclear': ['Answered, still unclear', 'text-plum'] } as const
function Report({ r, items, onPick, onLabel, onKeep }: { r: ReplyReport; items: Item[]; onPick(id: string): void; onLabel: P['onLabel']; onKeep(id: string): void }) {
  return <section aria-label="What the reply changed" className="rounded-md bg-mist p-4">
    <h3 className="text-[21px] font-bold leading-tight">What the reply changed</h3>
    {!r.changes.length && <p className="mt-1 text-[15px]">Nothing in this reply answers an open point. Check the dashed text in the reply.</p>}
    {(['resolved', 'changed', 'new', 'still-unclear'] as const).map(k => {
      const list = r.changes.filter(c => c.kind === k)
      return list.length > 0 && <div key={k} className="mt-3">
        <h4 className={`font-bold ${KIND[k][1]}`}>{KIND[k][0]} ({list.length})</h4>
        <ul>{list.map((c, n) => {
          const it = items.find(i => i.id === c.itemId)
          const review = k === 'changed' && it?.negated && it.label === 'unclear' && !it.replacedBy
          return <li key={n} className="border-t border-rule py-2 first:border-0">
            <button className="block w-full text-left" onClick={() => onPick(c.itemId)}>
              {k === 'changed' ? <><b>{c.title}.</b> <s className="text-slate">{c.before}</s> <span className="block font-semibold">Now: {c.after}</span></> : <><b>{c.title}.</b> {c.after}</>}
              <span className="block font-client text-[16px]">Reply: “{c.quote}”</span>
            </button>
            {it?.replacedBy?.startsWith('kept:') && <p className="mt-1 text-[15px]">You kept the original.</p>}
            {review && <p className="mt-2 flex flex-wrap gap-2"><button className="btn btn-main" onClick={() => onLabel(c.itemId, 'confirmed')}>Accept removal</button><button className="btn btn-line" onClick={() => onKeep(c.itemId)}>Keep original</button></p>}
          </li>
        })}</ul></div>
    })}
    <p className="mt-3 border-t border-rule pt-3 text-[15px]"><b>Still open ({r.stillOpen.length}).</b> {r.stillOpen.join(', ') || 'Nothing.'}</p>
  </section>
}
