export interface Span { start: number; end: number }
/** The smallest unit of meaning we reason about. Clause and sentence numbers let rules spread across lists. */
export interface Piece extends Span { sentence: number; clause: number; text: string; joiner: string }

const ABBR = /(?:\b(?:rs|e\.g|i\.e|etc|approx|no|vs|mr|mrs|ms|dr)|\d)\.$/i

export function sentences(text: string): Span[] {
  const out: Span[] = []
  let start = 0
  const push = (end: number) => { const s = trim(text, start, end); if (s) out.push(s); start = end }
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === '\n') { push(i); start = i + 1; continue }
    if (c === '!' || c === '?') { if (!/[!?]/.test(text[i + 1] ?? '')) push(i + 1); continue }
    if (c === '.') {
      const next = text[i + 1] ?? ' '
      if (!/\s/.test(next)) continue
      const after = text.slice(i + 1).trimStart()[0] ?? ''
      const before = text.slice(Math.max(0, i - 8), i + 1)
      // "Rs. 5000", "etc. and", list markers like "1. Home"
      if (ABBR.test(before)) {
        const marker = /(?:^|\n)\s*\d{1,2}\.$/.test(text.slice(Math.max(0, i - 5), i + 1)) || /^\s*\d{1,2}\.$/.test(text.slice(start, i + 1))
        if (marker || !/[A-Z]/.test(after) || /\brs\.$/i.test(before)) continue
      }
      push(i + 1)
    }
  }
  push(text.length)
  return out
}

function trim(text: string, start: number, end: number): Span | null {
  while (start < end && /[\s,;:.!?•*()\u2013\u2014-]/.test(text[start])) start++
  while (end > start && /[\s,;:.!?()\u2013\u2014-]/.test(text[end - 1])) end--
  return end > start ? { start, end } : null
}

const CLAUSE = /[;]|,(?!\d{2,3}\b)|\s(?=but\s|however\s|instead of\s|rather than\s)|\s[-\u2013\u2014]\s/gi
const JOIN = /\s(?:and|with|plus|also|because|so that|&)\s/gi

export function pieces(text: string): Piece[] {
  const out: Piece[] = []
  let clause = 0
  sentences(text).forEach((s, si) => {
    split(text, s, CLAUSE).forEach(c => {
      split(text, c, JOIN).forEach(p => {
        const t = trim(text, p.start, p.end)
        if (t) out.push({ ...t, sentence: si, clause, text: text.slice(t.start, t.end), joiner: p.joiner })
      })
      clause++
    })
  })
  return out
}

function split(text: string, span: Span, re: RegExp): (Span & { joiner: string })[] {
  const body = text.slice(span.start, span.end)
  const out: (Span & { joiner: string })[] = []
  let from = 0, joiner = ''
  for (const m of body.matchAll(re)) {
    out.push({ start: span.start + from, end: span.start + m.index!, joiner })
    from = m.index! + m[0].length
    joiner = m[0].trim().toLowerCase()
  }
  out.push({ start: span.start + from, end: span.end, joiner })
  return out.filter(p => p.end > p.start)
}

export const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end
export const norm = (s: string) =>
  s.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
export const sentenceCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
