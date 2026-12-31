import { useEffect, useRef, useState } from 'react'
import { MAX_CHARS } from '../schema'
import { SAMPLES } from '../samples'
import { blockingGaps, FIELD_NAME } from '../engine/derive'
import { SourceView } from './Source'
import { Review } from './Review'
import { Brief } from './Brief'
import { addFromText, addReply, callAi, chosen, copy, copyBrief, copyQuestions, keepOriginal, removeItem, setLabel, start, type Ai, type State } from './store'

const KEY = 'briefready-draft-v1'
const load = (): State | null => { try { return JSON.parse(sessionStorage.getItem(KEY) ?? 'null') } catch { return null } }
type Tab = 'request' | 'review' | 'brief'

export function App() {
  const [state, setState] = useState<State | null>(load)
  const [past, setPast] = useState<State[]>([])
  const [ai, setAi] = useState<Ai>({ enabled: false })
  const [useAi, setUseAi] = useState(true)
  const [toast, setToast] = useState<{ text: string; undo?: boolean } | null>(null)
  const timer = useRef(0)
  useEffect(() => { if (!__STATIC__) fetch('/api/extract').then(r => r.ok ? r.json() : null).then(j => j && setAi(j)).catch(() => {}) }, [])
  useEffect(() => { try { state ? sessionStorage.setItem(KEY, JSON.stringify(state)) : sessionStorage.removeItem(KEY) } catch { /* private mode */ } }, [state])
  const say = (text: string, undo = false) => { setToast({ text, undo }); clearTimeout(timer.current); timer.current = window.setTimeout(() => setToast(null), 6000) }

  /** Runs AI only when it is configured and allowed. If it fails, the rule engine still gives a full result. */
  const read = async (text: string) => {
    if (!ai.enabled || !useAi) return { r: null, engine: 'Rule engine' }
    try { return { r: await callAi(text), engine: `Rule engine and ${ai.provider}` } }
    catch (e) { say(`${(e as Error).message}. The rule engine read the text instead.`); return { r: null, engine: `Rule engine (${ai.provider} did not answer)` } }
  }
  const act = (f: (s: State) => State, msg: string) => { if (!state) return; setPast(p => [...p.slice(-20), state]); setState(f(state)); say(msg, true) }
  const undo = () => { const last = past.at(-1); if (last) { setState(last); setPast(p => p.slice(0, -1)); setToast(null) } }

  return <>
    {state ? <Workspace state={state} set={f => setState(s => s && f(s))} act={act} say={say} read={read} restart={() => { setPast([]); setToast(null); setState(null) }} />
      : <Landing ai={ai} useAi={useAi} setUseAi={setUseAi} go={async (text, reply) => { const { r, engine } = await read(text); setState(start(text, reply, r, engine)); window.scrollTo(0, 0) }} />}
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center px-4 lg:bottom-6">
      {toast && <p className="pointer-events-auto flex items-center gap-4 rounded-md bg-navy px-4 py-3 text-white shadow-lg ring-1 ring-white/40">{toast.text}{toast.undo && past.length > 0 && <button className="btn-text text-mint" onClick={undo}>Undo</button>}</p>}
    </div>
  </>
}

function Logo() { return <span className="text-[19px] font-bold tracking-[-0.01em]">Brief<span className="rounded-[3px] bg-mint px-1 text-navy">Ready</span></span> }

function Landing(p: { ai: Ai; useAi: boolean; setUseAi(b: boolean): void; go(text: string, reply: string): Promise<void> }) {
  const [text, setText] = useState(''), [reply, setReply] = useState(''), [busy, setBusy] = useState(false)
  const over = text.length > MAX_CHARS
  const submit = async () => { if (!text.trim() || over || busy) return; setBusy(true); await p.go(text.trim(), reply); setBusy(false) }
  return <main className="grid min-h-dvh lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
    <section className="flex flex-col bg-navy px-5 py-6 text-white sm:px-10 lg:px-14">
      <Logo />
      <h1 className="mt-10 max-w-[18ch] text-[36px] font-bold leading-[1.06] tracking-[-0.02em] sm:text-[46px]">Paste what the client wrote</h1>
      <p className="mt-3 max-w-[54ch] text-[17px] text-[#c9d3e6]">You get a draft brief, a checklist and questions to send back. Nothing is marked confirmed without the client’s exact words behind it.</p>
      <form className="mt-6 flex grow flex-col" onSubmit={e => { e.preventDefault(); submit() }}>
        <label htmlFor="request" className="sr-only">Client request</label>
        <textarea id="request" value={text} onChange={e => { setText(e.target.value); setReply('') }} autoFocus placeholder="Build a modern website quickly"
          onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit() }}
          className="min-h-[190px] w-full grow rounded-md bg-white p-5 font-client text-[20px] leading-[1.6] text-navy placeholder:text-[#75819a] lg:max-h-[380px]" />
        <p className="mt-2 text-[15px] text-[#c9d3e6]">Remove phone numbers, passwords and other private details first. {p.ai.enabled && p.useAi ? `The text goes to ${p.ai.provider} for reading. Check its data terms.` : 'The text is read in this browser tab and is not sent anywhere.'}</p>
        {p.ai.enabled && <label className="mt-2 flex min-h-11 items-center gap-2 text-[15px]"><input type="checkbox" className="size-5 accent-mint" checked={p.useAi} onChange={e => p.setUseAi(e.target.checked)} />Also read it with AI ({p.ai.provider})</label>}
        {over && <p role="alert" className="mt-2 font-semibold text-amber">This is {text.length - MAX_CHARS} characters too long. The limit is {MAX_CHARS}.</p>}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button className="btn min-h-12 bg-mint px-6 text-[17px] text-navy hover:bg-white" disabled={!text.trim() || over || busy}>{busy ? 'Reading the request' : 'Review this request'}</button>
          <span className="text-[15px] text-[#c9d3e6]">or try a sample:</span>
          {SAMPLES.map(s => <button type="button" key={s.name} className="btn-text text-mint" onClick={() => { setText(s.text); setReply(s.reply) }}>{s.name}</button>)}
        </div>
      </form>
    </section>
    <aside className="flex flex-col justify-center px-5 py-10 sm:px-10">
      <h2 className="text-[24px] font-bold leading-tight">How five words get read</h2>
      <p className="mt-5 font-client text-[27px] leading-[1.5]">Build a <span className="bg-pink px-0.5">modern</span> <span className="bg-mint px-0.5">website</span> <span className="bg-pink px-0.5">quickly</span></p>
      <dl className="mt-6 divide-y divide-rule border-y border-rule">
        {[['Confirmed', 'text-teal', 'A website. The client used the word.'], ['Unclear', 'text-plum', '“Modern” and “quickly”. Two builders would deliver two different things.'], ['Missing', 'text-navy', 'Pages, features, who sends the content, and what counts as done.']].map(([a, c, b]) =>
          <div key={a} className="py-3.5"><dt className={`text-[18px] font-bold ${c}`}>{a}</dt><dd>{b}</dd></div>)}
      </dl>
      <p className="mt-5 text-slate">Send the questions, paste the reply, and the brief updates with the new quotes.</p>
    </aside>
  </main>
}

function Workspace({ state: s, set, act, say, read, restart }: { state: State; set(f: (s: State) => State): void; act(f: (s: State) => State, msg: string): void; say(t: string): void
  read(t: string): Promise<{ r: Parameters<typeof addReply>[2] }>; restart(): void }) {
  const [active, setActive] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('review')
  const [reply, setReply] = useState(''), [busy, setBusy] = useState(false), [sure, setSure] = useState(false)
  const [manual, setManual] = useState<string | null>(null)
  const gaps = blockingGaps(s.items)
  const review = useRef<HTMLDivElement>(null)
  const pickFromText = (id: string) => { setActive(id); setTab('review'); setTimeout(() => document.getElementById(`item-${id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 30) }
  const pickFromItem = (id: string) => { setActive(id); if (window.innerWidth < 1024) setTab('request') }
  const doCopy = async (what: 'brief' | 'questions') => {
    const t = what === 'brief' ? copyBrief(s) : copyQuestions(s)
    if (what === 'questions') set(x => ({ ...x, asked: chosen(x) }))
    if (await copy(t)) say(what === 'brief' ? 'Brief copied' : 'Questions copied. Paste them to your client.'); else setManual(t)
  }
  const send = async () => {
    if (!reply.trim() || busy) return
    setBusy(true); const { r } = await read(reply.trim()); setBusy(false)
    act(x => addReply(x, reply.trim(), r), 'Reply read. The brief is updated.'); setReply(''); setTab('review'); setActive(null)
    setTimeout(() => { review.current?.scrollTo({ top: 0 }); if (window.innerWidth < 1024) window.scrollTo(0, 0) }, 30)
  }
  const pane = (t: Tab) => `${tab === t ? 'block' : 'hidden'} lg:block lg:h-full lg:overflow-y-auto`
  return <div className="flex min-h-dvh flex-col lg:h-dvh">
    <header className="flex flex-wrap items-center gap-x-6 gap-y-1 bg-navy px-4 py-2 text-white lg:px-6">
      <Logo />
      <p className="order-3 w-full text-[15px] sm:order-none sm:w-auto sm:grow" data-testid="status">
        {gaps.length ? <><b className="text-pink">Draft, not ready.</b> {gaps.length} blocking {gaps.length === 1 ? 'gap' : 'gaps'}: {gaps.map(g => FIELD_NAME[g.field].toLowerCase()).join(', ')}</> : <><b className="text-mint">No blocking gaps.</b> Read it through before you start work.</>}
      </p>
      <span className="ml-auto">{sure ? <span className="flex items-center gap-3 text-[15px]">Clear this draft? <button className="btn-text" onClick={restart}>Clear it</button><button className="btn-text" onClick={() => setSure(false)}>Keep it</button></span>
        : <button className="btn-text" onClick={() => setSure(true)}>New request</button>}</span>
    </header>
    <main className="grow pb-16 lg:grid lg:min-h-0 lg:grid-cols-[minmax(0,31fr)_minmax(0,33fr)_minmax(0,36fr)] lg:pb-0">
      <div className={`${pane('request')} bg-navy-2 px-5 py-6 text-white lg:px-6`} aria-label="Original request">
        <div className="space-y-8">
          {s.sources.map(src => <SourceView key={src.id} source={src} items={s.items} dismissed={s.dismissed} active={active} onPick={pickFromText}
            onAdd={(a, b, f, c) => act(x => addFromText(x, src.id, a, b, f, c), c ? 'Added as confirmed' : 'Added to the questions')}
            onDismiss={k => act(x => ({ ...x, dismissed: [...x.dismissed, k] }), 'Marked not relevant')} />)}
          <form className="border-t border-white/25 pt-5" onSubmit={e => { e.preventDefault(); send() }}>
            <label htmlFor="reply" className="text-[18px] font-bold">Paste the client’s reply</label>
            <p className="text-[15px] text-[#c9d3e6]">Numbered answers match the numbered questions{s.asked ? ' you copied' : ''}. Free text works too.</p>
            <textarea id="reply" rows={5} value={reply} maxLength={MAX_CHARS} onChange={e => setReply(e.target.value)} className="mt-2 w-full rounded-md bg-white p-3 font-client text-[17px] text-navy" />
            <div className="mt-2 flex flex-wrap items-center gap-4"><button className="btn bg-mint text-navy hover:bg-white" disabled={!reply.trim() || busy}>{busy ? 'Reading the reply' : 'Update the brief'}</button>
              {s.sampleReply && !reply && <button type="button" className="btn-text text-mint" onClick={() => setReply(s.sampleReply)}>Use the sample reply</button>}</div>
          </form>
          <p className="text-[14px] text-[#c9d3e6]">Read by: {s.engine}.{s.dropped > 0 && ` ${s.dropped} AI ${s.dropped === 1 ? 'item' : 'items'} dropped because the quote is not in the request.`}</p>
        </div>
      </div>
      <div ref={review} className={pane('review')} aria-label="Review">
        <Review state={s} active={active} onPick={pickFromItem} onLabel={(id, l) => act(x => setLabel(x, id, l), l === 'confirmed' ? 'Marked confirmed' : 'Marked unclear')} onRemove={id => act(x => removeItem(x, id), 'Removed')} onKeep={id => act(x => keepOriginal(x, id), 'Original kept')} />
      </div>
      <div className={`${pane('brief')} border-rule lg:border-l`} aria-label="Editable brief">
        <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-rule bg-white px-5 py-2.5 lg:px-6">
          <button className="btn btn-main" onClick={() => doCopy('brief')}>Copy brief</button>
          <button className="btn btn-main" onClick={() => doCopy('questions')} disabled={!chosen(s).length}>Copy questions</button>
          <button className="btn-text ml-auto" onClick={() => document.getElementById('questions')?.scrollIntoView({ behavior: 'smooth' })}>See questions</button>
        </div>
        <div className="px-5 py-6 lg:px-6"><Brief s={s} set={set} /></div>
      </div>
    </main>
    <nav aria-label="Panels" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-3 border-t border-rule bg-white lg:hidden">
      {(['request', 'review', 'brief'] as Tab[]).map(t => <button key={t} aria-current={tab === t} onClick={() => { setTab(t); window.scrollTo(0, 0) }} className={`min-h-14 font-semibold ${tab === t ? 'bg-navy text-white' : ''}`}>{{ request: 'Request', review: 'Review', brief: 'Brief' }[t]}</button>)}
    </nav>
    {manual && <div role="dialog" aria-modal="true" aria-label="Copy by hand" className="fixed inset-0 z-50 grid place-items-center bg-navy/70 p-4"><div className="w-full max-w-xl rounded-md bg-white p-5">
      <p className="font-bold">Your browser blocked copying. Select the text and copy it.</p>
      <textarea readOnly autoFocus value={manual} onFocus={e => e.target.select()} className="mt-3 h-72 w-full rounded border border-rule p-3" /><button className="btn btn-line mt-3" onClick={() => setManual(null)}>Close</button></div></div>}
  </div>
}
