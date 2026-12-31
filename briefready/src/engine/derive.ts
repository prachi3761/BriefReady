import type { Field, Item, MissingItem, Question, Source } from './types'
import { norm, overlaps, pieces, sentenceCase, type Piece } from './text'

export const live = (items: Item[]) => items.filter(i => !i.replacedBy)

export type Kind = 'bot' | 'site' | 'landing' | 'app' | 'graphic' | 'video' | 'slides' | 'other'
export function kindOf(items: Item[]): Kind {
  const d = live(items).filter(i => i.field === 'deliverable' && !i.negated).map(i => i.claim.toLowerCase()).join(' ')
  if (/chatbot/.test(d)) return 'bot'
  if (/landing/.test(d)) return 'landing'
  if (/website|store|web app/.test(d)) return 'site'
  if (/\bapp|system|chatbot|panel|dashboard/.test(d)) return 'app'
  if (/video/.test(d)) return 'video'
  if (/presentation/.test(d)) return 'slides'
  if (/logo|poster|flyer|brochure|banner|card|invitation|post/.test(d)) return 'graphic'
  return 'other'
}

export const BLOCKING: Field[] = ['deliverable', 'scope', 'features', 'deadline', 'content', 'done']
export const FIELD_NAME: Record<Field, string> = {
  deliverable: 'Deliverable', scope: 'Pages and size', features: 'Features', style: 'Look and feel', deadline: 'Deadline',
  content: 'Who provides content', done: 'Definition of done', budget: 'Budget', constraints: 'Constraints', audience: 'Who it is for'
}
const WEIGHT: Record<Field, number> = { deliverable: 100, scope: 90, features: 85, deadline: 80, content: 75, done: 70, style: 60, budget: 50, constraints: 45, audience: 30 }
const WHY: Record<Field, string> = {
  deliverable: 'Everything else depends on it', scope: 'Sets most of the effort and price', features: 'Unstated features cause the most rework',
  deadline: 'Decides the plan and what fits', content: 'Late content is a common cause of delay', done: 'Tells both sides when the work is finished',
  style: 'Two builders would make two different things', budget: 'Decides what is realistic', constraints: 'Could change how it is built', audience: 'Shapes wording and design'
}

export function scopeAsk(k: Kind) {
  return { site: 'How many pages do you need, and what are they?', landing: 'Which sections should the landing page have?', bot: 'Where should the chatbot run, and which topics must it cover?', app: 'Which screens or modules should it have?',
    graphic: 'What size and file formats do you need, and how many versions?', video: 'How long should it be, and in what format?', slides: 'How many slides do you need?', other: 'How big is this: how many pages, screens or parts?' }[k]
}
const ASK: Record<Exclude<Field, 'scope'>, string> = {
  deliverable: 'What exactly should be built or designed?', features: 'What must people be able to do with it?', deadline: 'What date do you need it by?',
  content: 'Who will provide the text and the images, and by when?', done: 'How will we agree it is finished? Who gives the final approval?',
  style: 'How should it look? Please share one or two examples you like.', budget: 'What budget should I plan for?', constraints: 'Is there any technology, language or rule I must follow?',
  audience: 'Who will use it?'
}
export function fieldAsk(f: Field, k: Kind) {
  if (f === 'scope') return scopeAsk(k)
  if (f === 'features' && (k === 'graphic' || k === 'video' || k === 'slides')) return 'What text or information must it include?'
  if (f === 'content' && (k === 'app' || k === 'bot')) return 'Who will provide the data, text and images it needs, and by when?'
  return ASK[f]
}

/** Text and images are separate promises. "I will send photos" does not settle who writes the words. */
export function contentGap(items: Item[]): 'none' | 'text' | 'images' | 'all' {
  const q = live(items).filter(i => i.field === 'content' && i.label === 'confirmed').map(i => i.quote.toLowerCase()).join(' | ')
  if (!q) return 'all'
  if (['app', 'bot'].includes(kindOf(items)) && /\b(data|details|information|info|content|everything)\b/.test(q)) return 'none'
  const all = /\b(content|materials?|everything|assets?)\b/.test(q)
  const text = all || /\b(text|copy|write-?ups?|details|information|info|menu)\b/.test(q)
  const img = all || /\b(photo\w*|images?|pictures?|pics|videos?)\b/.test(q)
  return text && img ? 'none' : text ? 'images' : img ? 'text' : 'all'
}

export type FieldState = 'confirmed' | 'unclear' | 'missing'
export function fieldState(f: Field, items: Item[]): FieldState {
  const mine = live(items).filter(i => i.field === f && !(i.negated && i.label === 'confirmed' && f !== 'features'))
  if (f === 'content') {
    if (contentGap(items) === 'none') return 'confirmed'
    return mine.length ? 'unclear' : 'missing'
  }
  if (mine.some(i => i.label === 'confirmed')) return 'confirmed'
  return mine.length ? 'unclear' : 'missing'
}

export function missingItems(items: Item[]): MissingItem[] {
  const fields: Field[] = [...BLOCKING, 'budget', 'audience']
  const k = kindOf(items)
  return fields.filter(f => fieldState(f, items) === 'missing').map(f => ({
    id: `missing:${f}`, label: 'missing', field: f, claim: fieldAsk(f, k), blocking: BLOCKING.includes(f)
  }))
}
export const blockingGaps = (items: Item[]) => BLOCKING.filter(f => fieldState(f, items) !== 'confirmed')
  .map(f => ({ field: f, state: fieldState(f, items) as 'unclear' | 'missing' }))

const ab = (r: [string, string]) => `(a) ${r[0]}, or (b) ${r[1]}`

export function questions(items: Item[]): Question[] {
  const k = kindOf(items), all = live(items), out: Question[] = []
  const used = new Set<string>()
  const q = (id: string, field: Field, text: string, weight: number, itemIds: string[], blocking: boolean, readings?: [string, string], why = WHY[field]) => {
    out.push({ id, field, text, why, weight, itemIds, blocking, readings }); itemIds.forEach(i => used.add(i))
  }
  for (const { field: f, state } of blockingGaps(items)) {
    const un = all.filter(i => i.field === f && i.label === 'unclear' && !i.negated)
    const v = un.find(i => i.vague)
    let text = fieldAsk(f, k)
    if (f === 'content' && contentGap(items) !== 'all') text = contentGap(items) === 'text' ? 'You are sending the images. Who will write the text?' : 'The text is covered. Who will provide the photos and images?'
    else if (f === 'content' && un[0]) text = `You wrote “${un[0].quote}”. Who will provide the final text and images, and by when?`
    else if (v?.vague) text = `You wrote “${v.vague.term}”. Do you mean ${ab(v.vague.readings)}? ${f === 'deadline' ? 'If there is a fixed date, what is it?' : fieldAsk(f, k)}`
    else if (f === 'deadline' && un.length === 1 && /could be swapped/.test(un[0].reasons.join())) text = `You wrote “${un[0].quote}”. Is that day first or month first? Please write the month as a word.`
    else if (f === 'deadline' && un.length === 1 && /not as the deadline/.test(un[0].reasons.join())) text = `You mentioned “${un[0].quote}”. Is that the deadline, or do you need the work earlier?`
    else if (un.length > 1 && f === 'scope') text = `You mentioned ${un.map(i => `“${i.quote}”`).join(' and ')}. ${fieldAsk(f, k)}`
    else if (un.length > 1 && f === 'deadline') text = `You mentioned ${un.map(i => `“${i.quote}”`).join(' and ')}. Which exact date is the deadline?`
    else if (un[0]) text = f === 'deadline' ? `You wrote “${un[0].quote}”. Which exact calendar date is the deadline?`
      : f === 'scope' ? `You wrote “${un[0].quote}”. ${fieldAsk(f, k)}`
      : f === 'features' ? `You mentioned ${un.slice(0, 3).map(i => `“${i.quote}”`).join(', ')}. ${un.length > 1 ? 'Are these' : 'Is this'} definitely needed? What else must people be able to do?`
      : `You wrote “${un[0].quote}”. ${fieldAsk(f, k)}`
    q(`field:${f}`, f, text, WEIGHT[f] - (state === 'unclear' ? 1 : 0), un.map(i => i.id), true, v?.vague?.readings)
  }
  for (const i of all) {
    if (i.label !== 'unclear' || used.has(i.id)) continue
    if (i.vague) {
      const same = all.filter(o => o.vague && !used.has(o.id) && norm(o.vague.term) === norm(i.vague!.term))
      q(`vague:${norm(i.vague.term)}`, i.field, `You wrote “${i.vague.term}”. Do you mean ${ab(i.vague.readings)}? If neither, please describe it in your own words.`, Math.min(WEIGHT[i.field], 65) - (out.some(o => o.id.startsWith('vague:') && o.field === i.field) ? 18 : 0) - out.length * 0.01, same.map(s => s.id), false, i.vague.readings, WHY[i.field === 'style' ? 'style' : i.field])
    } else if (i.negated) q(`item:${i.id}`, i.field, `To be sure: you do not want ${lower(i.claim.replace(/^Not wanted: /i, ''))}. Is that right?`, 34, [i.id], false, undefined, 'Avoids building or skipping the wrong thing')
    else if (i.type === 'date') q(`item:${i.id}`, i.field, `You mentioned “${i.quote}”. Does anything have to be ready for that date?`, 33, [i.id], false)
    else if (i.field === 'budget' && /no figure/.test(i.reasons.join())) q(`item:${i.id}`, i.field, 'You have not set a budget yet. What range could you work within?', WEIGHT.budget, [i.id], false)
    else if (i.field === 'budget') q(`item:${i.id}`, i.field, `You wrote “${i.quote}”. What is the exact budget?`, WEIGHT.budget, [i.id], false)
    else q(`item:${i.id}`, i.field, `You wrote “${i.quote}”. Is this definitely part of the project?`, 55 - out.length * 0.01, [i.id], false, undefined, 'It was conditional or undecided in the request')
  }
  for (const m of missingItems(items)) if (!m.blocking) q(`field:${m.field}`, m.field, m.claim, WEIGHT[m.field], [], false)
  return out.sort((a, b) => b.weight - a.weight)
}
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)

// ---- Coverage Map ---------------------------------------------------------------------------------
const GREETING = /^(?:hi|hello|hey|dear|good (?:morning|afternoon|evening)|namaste|thanks|thank you|thx|regards|best regards|kind regards|warm regards|cheers|best|sincerely|best wishes|let me know|looking forward|hope you are)\b/i
const STOP = new Set(('a an the i we you he she it they me us my our your their his her its this that these those there here is are was were be been being am do does did have has had will would can could should must shall need needs want wants wanted like build create make design develop looking look get got give please also just really very so and or but with for to of in on at by from as about into than then too if hi hello thanks thank dear ok okay someone somebody something one new project work job help request done all any some more').split(' '))

export interface Coverage { uncited: Piece[]; cited: number; total: number }
export function coverage(source: Source, items: Item[], dismissed: string[]): Coverage {
  const mine = items.filter(i => i.source === source.id && i.replacedBy !== 'user')
  const ps = pieces(source.text).filter(p => {
    if (GREETING.test(p.text) && p.text.split(/\s+/).length <= 5) return false
    if (/^(?:maybe|(?:i am |i'm )?not sure(?: yet)?|if possible|optional|later)$/i.test(p.text)) return false
    if (p.start === 0 && /^[A-Z][\w']+(?:\s[A-Z][\w']+)?$/.test(p.text) && source.text[p.end] === ',') return false
    return norm(p.text).split(' ').some(w => w && !STOP.has(w) && (w.length > 1 || /\d/.test(w)))
  })
  const uncited = ps.filter(p => !mine.some(i => overlaps(i, p)) && !dismissed.includes(pieceKey(source.id, p)))
  return { uncited, cited: ps.length - uncited.length, total: ps.length }
}
export const pieceKey = (sourceId: string, p: { start: number; end: number }) => `${sourceId}@${p.start}-${p.end}`

// ---- Brief ----------------------------------------------------------------------------------------
export const TBC = 'To be confirmed'
export type BriefKey = Field | 'excluded'
export const BRIEF_ORDER: BriefKey[] = ['deliverable', 'audience', 'scope', 'features', 'style', 'deadline', 'content', 'constraints', 'budget', 'excluded', 'done']
export const BRIEF_NAME: Record<BriefKey, string> = { ...FIELD_NAME, content: 'Content and responsibilities', excluded: 'Not included' }

/** Uses Confirmed items only. Unclear wording is quoted as open; readings and guesses never appear. */
export function buildBrief(items: Item[]): Record<BriefKey, string> {
  const all = live(items)
  const out = {} as Record<BriefKey, string>
  for (const f of BRIEF_ORDER) {
    if (f === 'excluded') {
      const no = all.filter(i => i.negated && i.label === 'confirmed')
      const maybe = all.filter(i => i.negated && i.label === 'unclear')
      const name = (i: Item) => sentenceCase(i.claim.replace(/^Not wanted: /i, ''))
      out.excluded = [...no.map(name), ...maybe.map(i => `${name(i)}: ${TBC} (client wrote “${i.quote}”)`)].join('\n')
      continue
    }
    const mine = all.filter(i => i.field === f)
    const yes = mine.filter(i => i.label === 'confirmed' && !i.negated)
    const open = mine.filter(i => i.label === 'unclear' && !i.negated)
    const lines = [...new Set(yes.map(i => i.vague ? `“${i.vague.term}” (client’s word, not defined)` : i.claim))]
    const wrote = open.length ? `${TBC} (client wrote ${[...new Set(open.map(i => `“${i.quote}”`))].join(', ')})` : ''
    if (f === 'content' && yes.length) {
      const g = contentGap(items)
      if (g === 'text') lines.push(`Text: ${TBC}`); else if (g === 'images') lines.push(`Images: ${TBC}`); else if (g === 'all') lines.push(`Text and images: ${TBC}`)
    }
    if (wrote) lines.push(wrote)
    out[f] = lines.length ? lines.join('\n') : f === 'constraints' ? 'None stated' : TBC
  }
  return out
}

export interface CheckRow { id: string; text: string; tbc: boolean }
export function buildChecklist(items: Item[]): CheckRow[] {
  const all = live(items).filter(i => !i.negated)
  const rows: CheckRow[] = all.filter(i => ['deliverable', 'scope', 'features'].includes(i.field) && i.label === 'confirmed')
    .sort((a, b) => ['deliverable', 'scope', 'features'].indexOf(a.field) - ['deliverable', 'scope', 'features'].indexOf(b.field))
    .map(i => ({ id: i.id, text: i.claim, tbc: false }))
  for (const f of ['deliverable', 'scope', 'features'] as Field[])
    if (fieldState(f, items) !== 'confirmed') rows.push({ id: `tbc:${f}`, text: `${FIELD_NAME[f]}: ${TBC}`, tbc: true })
  all.filter(i => i.field === 'features' && i.label === 'unclear' && !i.vague && fieldState('features', items) === 'confirmed')
    .forEach(i => rows.push({ id: `tbc:${i.id}`, text: `${sentenceCase(i.quote)}: ${TBC}`, tbc: true }))
  return rows
}
