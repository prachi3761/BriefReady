import type { Candidate, Item } from './types'
import { overlaps, pieces, type Piece } from './text'
import { VAGUE } from './vague'

/**
 * Evidence Lock. Nothing becomes Confirmed unless every check passes:
 *  1. Quote check    the quote exists, character for character, in the source; code finds the position
 *  2. Detail check   numbers and names in the claim also exist in the quote
 *  3. Meaning check  no negation, condition or hedge applies to the quoted words
 *  4. Vague check    no term that two builders could read differently
 * A quote that cannot be found is dropped, because an item without evidence must not exist.
 */

const HEDGE_AFTER = /(?<![\w-])(?:maybe|perhaps|shayad|possibly|probably|might|may(?!\s\d)|not sure(?: about)?|i think|i guess|thinking (?:of|about)|considering|ideally|hopefully|tentatively|unless|depending on|if|would be nice|nice to have|around|approximately|approx|roughly|about(?=\s\d)|you decide|you can decide|up to you|your choice|your call|whatever|anything|no idea|don't know|do not know|not decided|undecided|to be decided|tbd|will let you know|later)(?![\w-])/gi
const HEDGE_WHOLE = /(?<![\w-])(?:if possible|if you can|if budget allows|if time permits|optional(?:ly)?|either|or|not sure|could be|would be nice|nice to have|good to have)(?![\w-])/gi
const NEGATE = /(?<![\w-])(?:no|not|don't|dont|do not|doesn't|does not|won't|will not|without|never|avoid|none|can't|cannot|isn't|aren't|skip|drop|remove|exclude|forget|instead of|rather than|no longer)(?![\w-])/gi
const NEGATE_WHOLE = /(?<![\w-])(?:(?:is|are|'s|isn't|aren't) (?:not )?(?:needed|required|necessary)|not (?:needed|required|necessary)|can wait|isn't needed|aren't needed|nahi|nahin|nhi|mat)(?![\w-])/gi
const SAFE_NEG = /(?<![\w-])(?:no later than|not later than|no more than|not more than|not only|no problem|no worries|not sure|why not|no idea|not decided|if not|do not know|don't know|not (?:too )?expensive)(?![\w-])/gi

export interface Flags { hedge?: string; negation?: string }

/** Work out which negations and hedges apply to which character ranges, spreading along lists. */
export function meaningAt(text: string, span: { start: number; end: number }, ps: Piece[] = pieces(text)): Flags {
  const t = text.replace(/[\u2018\u2019]/g, "'")
  const flags: Flags = {}
  const hits = ps.filter(p => overlaps(p, span))
  for (const p of hits) {
    const idx = ps.indexOf(p)
    // look back through the same list for something that still applies
    for (let i = idx; i >= 0 && ps[i].sentence === p.sentence; i--) {
      const q = ps[i]
      const body = mask(t.slice(q.start, q.end))
      const own = i === idx
      const neg = last(body, NEGATE, own ? span.start - q.start : Infinity)
      if (neg !== null && !flags.negation) flags.negation = neg
      const h = last(t.slice(q.start, q.end), HEDGE_AFTER, own ? Math.max(span.end - q.start, 0) : Infinity)
      if (h !== null && !flags.hedge) flags.hedge = h
      if (own) {
        const w = last(t.slice(q.start, q.end), HEDGE_WHOLE, Infinity)
        if (w !== null && !flags.hedge) flags.hedge = w
        const nw = body.match(NEGATE_WHOLE)
        if (nw && /not|n't|wait|nah|nhi|mat/i.test(nw[0]) && !flags.negation) flags.negation = nw[0]
        // trailing ", if possible" belongs to what came before it
        const next = ps[idx + 1]
        if (next && next.sentence === p.sentence) {
          const lead = t.slice(next.start, next.end).match(/^(?:if possible|if you can|if budget allows|if time permits|optional(?:ly)?|maybe(?: later)?|(?:but )?(?:i am |i'm |we are |we're )?not sure(?: yet| about (?:it|that))?|(?:would be )?nice to have|but that can wait)$/i)
          if (lead && !flags.hedge) flags.hedge = lead[0]
        }
      }
      if (startsFresh(t.slice(q.start, q.end), q.joiner)) break
    }
  }
  return flags
}
const mask = (s: string) => s.replace(SAFE_NEG, m => 'x'.repeat(m.length))
function startsFresh(body: string, joiner: string) {
  return joiner === 'but' || /^(?:but|however|also|please|instead|just|only|otherwise|i|we|you|it|they|he|she|the (?:site|app|website)|this|that|there|customers?|users?|people|my|our)\b/i.test(body)
}
function last(s: string, re: RegExp, limit: number): string | null {
  let hit: string | null = null
  for (const m of s.matchAll(new RegExp(re.source, re.flags))) if (m.index! < limit) hit = m[0]
  return hit
}

/** Exact match only. Curly quotes are treated as straight so pasted text still matches; length never changes. */
export function locate(text: string, quote: string, at?: number): number {
  const f = (s: string) => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"')
  const T = f(text), q = f(quote)
  if (!q.trim()) return -1
  if (at !== undefined && T.startsWith(q, at)) return at
  return T.indexOf(q)
}

const WORDNUM: Record<string, string> = { one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10' }
export function missingDetails(claim: string, quote: string): string[] {
  const nums = (s: string) => new Set((s.toLowerCase().match(/\d[\d,.]*|\b(?:one|two|three|four|five|six|seven|eight|nine|ten)\b/g) ?? []).map(n => WORDNUM[n] ?? n.replace(/,/g, '').replace(/\.$/, '')))
  const have = nums(quote)
  const lost = [...nums(claim)].filter(n => !have.has(n))
  // Names: capitalised words that do not start the claim
  const q = quote.toLowerCase()
  const names = (claim.match(/(?<=[a-z,)]\s)[A-Z][\w-]{2,}/g) ?? []).filter(n => !q.includes(n.toLowerCase()))
  return [...lost, ...names]
}

export function lock(c: Candidate, source: { id: string; text: string }, id: string, ps?: Piece[]): Item | null {
  const start = locate(source.text, c.quote, c.at)
  if (start < 0) return null
  const end = start + c.quote.length
  const item: Item = { ...c, id, source: source.id, start, end, quote: source.text.slice(start, end), label: 'confirmed', reasons: [], negated: false }

  const lost = missingDetails(c.claim, c.quote)
  if (lost.length) item.reasons.push(`Detail check: “${lost.join('”, “')}” is not in the quote.`)

  const f = meaningAt(source.text, { start, end }, ps)
  // Inside a definition of done, "when/if" is the point of the sentence, not a doubt.
  const hedge = c.field === 'done' && /^(?:if|or|around)$/i.test(f.hedge ?? '') ? undefined : f.hedge
  const negatable = !c.vague && c.field !== 'done' && c.type !== 'context' && !(c.type === 'responsibility' && c.suggested === 'unclear')
  if (f.negation && negatable) {
    item.negated = true
    item.reasons.push(`Meaning check: “${f.negation}” applies to these words.`)
  } else if (hedge && c.type !== 'context') item.reasons.push(`Meaning check: “${hedge}” makes this conditional or undecided.`)

  if (!c.vague) {
    const v = VAGUE.find(v => { v.re.lastIndex = 0; return v.re.test(c.quote) })
    if (v && c.type !== 'context' && !(c.type === 'deliverable' && c.origin === 'rules') && c.field !== 'done') item.reasons.push('Vague check: the quote contains a word with two readings.')
  }
  if (c.suggested === 'unclear') item.reasons.unshift(c.reason ?? 'Marked unclear by the extractor.')
  if (item.reasons.length) item.label = 'unclear'
  if (item.negated) { // show the word that negates it, so the evidence is visible in the quote itself
    const lead = source.text.slice(Math.max(0, start - 24), start)
    const at = lead.toLowerCase().lastIndexOf(f.negation!.toLowerCase().replace(/'/g, lead.includes('\u2019') ? '\u2019' : "'"))
    if (at >= 0 && !/[.!?\n]/.test(lead.slice(at))) { item.start = start - (lead.length - at); item.quote = source.text.slice(item.start, end) }
  }
  if (item.negated && !/^not wanted/i.test(item.claim)) item.claim = `Not wanted: ${c.claim.charAt(0).toLowerCase()}${c.claim.slice(1)}`
  return item
}

const SINGLE = ['deadline', 'budget'] as const
/** Run the lock over many candidates, then compare them with each other. */
export function lockAll(cands: Candidate[], source: { id: string; text: string }): { items: Item[]; rejected: Candidate[] } {
  const ps = pieces(source.text)
  // Compare the words the extractor pointed at, not quotes widened to show a negation.
  const at = (i: Item) => ({ start: i.at ?? i.start, end: i.end })
  const items: Item[] = [], rejected: Candidate[] = []
  cands.forEach((c, i) => {
    const it = lock(c, source, `${source.id}:${i}`, ps)
    if (!it) { rejected.push(c); return }
    const twin = items.find(o => o.field === it.field && !!o.vague === !!it.vague && (overlaps(at(o), at(it)) || (!it.vague && o.negated === it.negated && o.claim.toLowerCase() === it.claim.toLowerCase())))
    if (!twin) items.push(it)
  })
  for (const f of SINGLE) {
    const same = items.filter(i => i.field === f && i.label === 'confirmed')
    if (new Set(same.map(i => i.claim.toLowerCase())).size > 1)
      same.forEach(i => { i.label = 'unclear'; i.reasons.push('Conflict check: the text gives more than one value.') })
  }
  const counts = items.filter(i => i.field === 'scope' && i.label === 'confirmed' && /\d|one|two|three|four|five|six|seven|eight|nine|ten/i.test(i.quote) && /page|screen|slide/i.test(i.quote))
  if (counts.length > 1 && new Set(counts.map(i => i.claim.toLowerCase())).size > 1)
    counts.forEach(i => { i.label = 'unclear'; i.reasons.push('Conflict check: the text gives more than one value.') })
  // "5 pages. Actually maybe 7 pages." The doubt reaches the first number too.
  const doubt = items.find(i => i.field === 'scope' && i.label === 'unclear' && !i.negated && /\d/.test(i.quote) && /page|screen|slide/i.test(i.quote))
  if (doubt) counts.filter(i => i.label === 'confirmed').forEach(i => { i.label = 'unclear'; i.reasons.push(`Conflict check: the text also says “${doubt.quote}”.`) })
  return { items, rejected }
}
