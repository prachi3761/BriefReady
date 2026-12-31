import { z } from 'zod'
export const MAX_CHARS = 8000

/** What the LLM must return. Labels it suggests can only lower confidence; the Evidence Lock decides. */
export const AiItem = z.object({
  type: z.enum(['deliverable', 'feature', 'constraint', 'date', 'responsibility', 'context']),
  field: z.enum(['deliverable', 'scope', 'features', 'style', 'deadline', 'content', 'done', 'budget', 'constraints', 'audience']),
  claim: z.string().min(1).max(200),
  quote: z.string().min(1).max(400),
  label: z.enum(['confirmed', 'unclear']),
  readings: z.tuple([z.string().min(1).max(160), z.string().min(1).max(160)]).nullish()
})
export const AiResponse = z.object({ items: z.array(AiItem).max(60) })
export type AiResponse = z.infer<typeof AiResponse>
export const ExtractRequest = z.object({ text: z.string().trim().min(1).max(MAX_CHARS) })
