import type { Candidate, Field, Item, ItemType, Question, ReplyChange, ReplyReport, Source } from './types'
import { extract } from './extract'
import { lock, lockAll } from './lock'
import { FIELD_NAME, fieldState, live, questions } from './derive'
import { norm, overlaps } from './text'

const TYPE: Record<Field, ItemType> = { deliverable: 'deliverable', scope: 'constraint', features: 'feature', style: 'constraint', deadline: 'date', content: 'responsibility', done: 'constraint', budget: 'constraint', constraints: 'constraint', audience: 'context' }
export const typeFor = (f: Field) => TYPE[f]

export interface Answer { n: number; start: number; end: number; text: string }
/** Finds "1. ...  2) ..." answers. Numbers must rise from the first one, so "5 pages" is not an answer number. */
export function numberedAnswers(text: string): Answer[] {
  const marks: { n: number; at: number; body: number }[] = []
  for (const m of text.matchAll(/(^|\n|[.;,]\s+|\s{2,}|\s(?=\d{1,2}\)\s))\s*(?:q|a|ans(?:wer)?|question)?\s?(\d{1,2})\s?[.):-]\s*(?!\d)|(^|\n)\s*(\d{1,2})\s?[.)]\s+/gi)) {
    const n = +(m[2] ?? m[4])
    if (n < 1 || n > 15 || (marks.length && n <= marks[marks.length - 1].n)) continue
    marks.push({ n, at: m.index!, body: m.index! + m[0].length })
  }
  return marks.map((m, i) => {
    let end = i + 1 < marks.length ? marks[i + 1].at : text.length
    if (i + 1 === marks.length) { const nl = text.indexOf('\n', m.body); if (nl > 0) end = nl }
    while (end > m.body && /[\s.,;]/.test(text[end - 1])) end--
    let body = m.body
    while (body < end && /[\s.)]/.test(text[body])) body++
    m.body = body
    return { n: m.n, start: m.body, end, text: text.slice(m.body, end) }
  }).filter(a => a.text)
}

const UNDECIDED = /\b(?:not sure|you decide|up to you|your (?:choice|call)|whatever|anything|no idea|don'?t know|not decided|undecided|will (?:tell|let) you|later)\b/i
const OPTION = /^\(?(?:option\s)?([ab])\)?(?=$|[\s,.;:)-])|^(?:the\s)?(first|second)(?:\s(?:one|option))?$/i

export function applyReply(items: Item[], reply: Source, asked: Question[], extra: Candidate[] = []): { items: Item[]; report: ReplyReport } {
  const next = items.map(i => ({ ...i }))
  const before = live(next).map(i => ({ ...i }))
  const wasOpen = new Set((['deliverable', 'scope', 'features', 'deadline', 'content', 'done', 'budget', 'audience', 'style', 'constraints'] as Field[]).filter(f => fieldState(f, before) !== 'confirmed'))
  const answers = numberedAnswers(reply.text)
  const changes: ReplyChange[] = []
  let serial = 0
  const newId = () => `${reply.id}:a${serial++}`
  const fresh: { item: Item; question?: Question }[] = []

  // 1. Numbered answers belong to the question with that number.
  for (const a of answers) {
    const q = asked[a.n - 1]
    if (!q) continue
    const opt = a.text.match(OPTION)
    const picks = opt && q.readings
    const undecided = UNDECIDED.test(a.text)
    const inner = extract(a.text, { deadlineHint: q.field === 'deadline' })
    const own = inner.find(c => c.field === q.field && !c.vague)
    let c: Candidate
    if (picks) {
      const first = /^(a|first)$/i.test(opt[1] ?? opt[2])
      const tail = a.text.slice(opt[0].length).replace(/^[\s,.;:)-]+/, '')
      c = { type: TYPE[q.field], field: q.field, claim: q.readings![first ? 0 : 1] + (tail && !undecided ? ` (${tail})` : ''), quote: a.text, at: a.start, origin: 'answer' }
      // A picked reading for a date is still not a date.
      if (q.field === 'deadline' && !own) { c.suggested = 'unclear'; c.reason = 'An option was picked, but there is still no calendar date.' }
      if (q.field === 'deadline' && own) c = { ...own, claim: own.claim, quote: own.quote, at: a.start + own.at!, origin: 'answer' }
    } else if (own && ['deadline', 'budget'].includes(q.field)) c = { ...own, at: a.start + (own.at ?? 0), origin: 'answer' }
    else c = { type: TYPE[q.field], field: q.field, claim: a.text.charAt(0).toUpperCase() + a.text.slice(1), quote: a.text, at: a.start, origin: 'answer',
      ...(own?.suggested === 'unclear' && q.field !== 'features' && q.field !== 'content' ? { suggested: 'unclear' as const, reason: own.reason } : {}) }
    if (q.id.startsWith('item:') && /^(?:yes|yep|yeah|correct|right|sure|no|nope)\b/i.test(a.text)) {
      const target = next.find(i => i.id === q.itemIds[0])
      if (target) {
        const yes = !/^no/i.test(a.text)
        c = { type: target.type, field: target.field, claim: target.claim.replace(/^Not wanted: /i, ''), quote: a.text, at: a.start, origin: 'answer' }
        const it = lockAnswer(c, reply, newId(), undecided)
        if (it) { it.negated = target.negated ? yes : !yes; if (it.negated) it.claim = `Not wanted: ${it.claim}`; fresh.push({ item: it, question: q }) }
        continue
      }
    }
    if (q.field === 'deadline' && !own && !undecided) { c.suggested = 'unclear'; c.reason = 'No calendar date in this answer.' }
    const it = lockAnswer(c, reply, newId(), undecided, !!picks)
    if (it) fresh.push({ item: it, question: q })
  }

  // 2. The client defines a vague word: "by modern we mean ..."
  for (const v of live(next).filter(i => i.vague && i.label === 'unclear')) {
    const word = v.vague!.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const m = reply.text.match(new RegExp(`(?:by\\s)?["“']?${word}["”']?\\s*(?:,?\\s?(?:i|we)\\smean|means?|=|:|as in|is)\\s+([^.\\n;]+)`, 'i'))
    if (!m || fresh.some(f => overlaps(f.item, { start: m.index!, end: m.index! + m[0].length }))) continue
    const it = lockAnswer({ type: v.type, field: v.field, claim: `“${v.vague!.term}” means ${m[1].trim()}`, quote: m[0].trim(), at: m.index!, origin: 'answer' }, reply, newId(), UNDECIDED.test(m[0]), true)
    if (it) fresh.push({ item: it, question: { id: `vague:${norm(v.vague!.term)}`, field: v.field, text: '', why: '', weight: 0, blocking: false, itemIds: [v.id] } })
  }

  // 3. Everything else in the reply goes through the same extractor and the same lock as the request.
  const { items: found } = lockAll([...extract(reply.text), ...extra], reply)
  for (const f of found) {
    if (fresh.some(x => overlaps(x.item, f) && (x.item.field === f.field || f.vague || f.type === 'context' || x.item.field !== 'features' ))) continue
    if (f.vague && live(next).some(i => i.vague && norm(i.vague.term) === norm(f.vague!.term))) { f.replacedBy = f.id; next.push(f); continue }
    fresh.push({ item: f })
  }

  // 4. Merge, one at a time, recording what each quote did.
  for (const { item, question } of fresh) {
    const f = item.field
    const cur = live(next).filter(i => i.field === f)
    const confirmed = cur.filter(i => i.label === 'confirmed')
    const log = (kind: ReplyChange['kind'], title: string, after: string, prev?: string) => changes.push({ kind, title, quote: item.quote, after, before: prev, itemId: item.id })
    const twin = cur.find(i => !i.vague && same(i.claim, item.claim)) ?? (f === 'features' ? cur.find(i => !i.vague && within(i.claim, item.claim)) : undefined)
    next.push(item)
    const retire = (list: Item[]) => list.forEach(i => { i.replacedBy = item.id })

    if (item.negated && !question && ['scope', 'deadline', 'budget'].includes(f)) { item.replacedBy = item.id; continue } // "instead of 5 pages"
    if (item.negated && !question) {
      if (twin && !twin.negated) {
        twin.replacedBy = item.id
        log('changed', twin.claim, `${item.claim}. Please review.`, `${twin.claim} (“${twin.quote}”)`)
      } else log('still-unclear', item.claim, item.reasons.join(' '))
      continue
    }
    if (item.label === 'unclear') {
      if (twin && twin.label === 'confirmed') { item.replacedBy = twin.id; continue }
      // Newer unclear wording replaces older unclear wording for the same question, so the next question quotes the latest words.
      if (question) retire(next.filter(i => question.itemIds.includes(i.id) && i.label === 'unclear'))
      log('still-unclear', question ? titleOf(question, items) : FIELD_NAME[f], item.reasons[0] ?? 'Still not specific.')
      continue
    }
    if (question) {
      const openOnes = next.filter(i => question.itemIds.includes(i.id) && i.id !== item.id && !i.replacedBy)
      const changedOne = !openOnes.length && ['scope', 'deadline', 'budget'].includes(f) ? confirmed[0] : undefined
      retire(openOnes); if (changedOne) retire([changedOne])
      if (twin && twin.id !== changedOne?.id && !twin.replacedBy) retire([twin])
      if (changedOne) log('changed', FIELD_NAME[f], item.claim, `${changedOne.claim} (“${changedOne.quote}”)`)
      else log('resolved', titleOf(question, items), item.claim)
      continue
    }
    if (['scope', 'deadline', 'budget'].includes(f)) {
      const value = f !== 'scope' || /\d|one|two|three|four|five|six|seven|eight|nine|ten/i.test(item.quote)
      const old = confirmed.filter(i => f !== 'scope' || /\d|one|two|three|four|five|six|seven|eight|nine|ten/i.test(i.quote))
      if (twin?.label === 'confirmed') { item.replacedBy = twin.id; continue }
      const open = cur.filter(i => i.label === 'unclear')
      if (value && old.length) { retire([...old, ...open]); log('changed', FIELD_NAME[f], item.claim, `${old[0].claim} (“${old[0].quote}”)`) }
      else { retire(open); log(confirmed.length ? 'new' : 'resolved', FIELD_NAME[f], item.claim) }
      continue
    }
    if (twin) {
      if (twin.label === 'confirmed' && !twin.negated) { item.replacedBy = twin.id; continue }
      retire([twin]); log('resolved', twin.claim, item.claim); continue
    }
    if (f === 'content') { retire(cur.filter(i => i.label === 'unclear')) }
    log(wasOpen.has(f) && f !== 'constraints' && !item.vague ? 'resolved' : 'new', FIELD_NAME[f], item.claim)
  }

  const still = questions(next).filter(q => q.blocking || q.id.startsWith('vague:')).map(q => titleOf(q, next))
  return { items: next, report: { sourceId: reply.id, changes, stillOpen: [...new Set(still)] } }
}

function lockAnswer(c: Candidate, reply: Source, id: string, undecided: boolean, picked = false): Item | null {
  const it = lock(c, reply, id)
  if (!it) return null
  if (picked) { // the words of a picked option come from our question, so only the letter needs a quote
    it.reasons = it.reasons.filter(r => !r.startsWith('Detail check') && !r.startsWith('Vague check')); it.label = it.reasons.length ? 'unclear' : 'confirmed'
  }
  if (/^(?:no|none|nothing)\b/i.test(c.quote) && it.negated && c.field === 'features') { /* "no login" as an answer is an exclusion */ }
  if (undecided) { it.label = 'unclear'; it.negated = false; it.claim = c.claim; it.reasons = ['The client has not decided this yet.'] }
  return it
}
const titleOf = (q: Question, items: Item[]) => {
  const v = items.find(i => q.itemIds.includes(i.id) && i.vague)
  return q.id.startsWith('vague:') && v ? `“${v.vague!.term}”` : FIELD_NAME[q.field]
}
/** "gallery" in a reply refers to the "photo gallery" in the request. */
const within = (a: string, b: string) => {
  const w = (s: string) => norm(s.replace(/^Not wanted: /i, '')).split(' ').map(x => x.replace(/s$/, ''))
  const [A, B] = [w(a), w(b)]
  if (Math.max(A.length, B.length) > 4) return false
  return A.at(-1) === B.at(-1) && (A.every(x => B.includes(x)) || B.every(x => A.includes(x)))
}
const same = (a: string, b: string) => {
  const c = (s: string) => norm(s.replace(/^Not wanted: /i, '')).replace(/\b(?:a|an|the|online|page|system|button)\b/g, '').replace(/s\b/g, '').replace(/\s+/g, '')
  return c(a) === c(b)
}
