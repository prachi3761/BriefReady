import type { AiResponse } from '../schema'
import type { Candidate } from './types'
import { locate } from './lock'

/** Turn LLM output into candidates. Items the rules already found with the same field and words are skipped. */
export function aiCandidates(ai: AiResponse, rules: Candidate[], text: string): Candidate[] {
  return ai.items.flatMap((i): Candidate[] => {
    const at = locate(text, i.quote)
    const hit = (c: Candidate) => c.at !== undefined && at >= 0 && c.at < at + i.quote.length && at < c.at + c.quote.length
    if (rules.some(c => hit(c) && (c.field === i.field || !!c.vague))) return []
    const vague = i.readings ? { term: i.quote, readings: i.readings as [string, string] } : undefined
    return [{ type: i.type, field: i.field, claim: vague ? `“${i.quote}”` : i.claim, quote: i.quote, origin: 'ai', vague,
      ...(i.label === 'unclear' || vague ? { suggested: 'unclear' as const, reason: vague ? 'Two builders could read this differently.' : 'The AI extractor marked this unclear.' } : {}) }]
  })
}
