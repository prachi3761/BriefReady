import { describe, expect, it, vi } from 'vitest'
import { config, extractWithLlm } from '../api/_llm'
import { allowed } from '../api/extract'
const cfg = { baseUrl: 'https://x.test/v1', key: 'k', model: 'm', provider: 'X' }
const answer = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content } }] }))
const good = JSON.stringify({ items: [{ type: 'feature', field: 'features', claim: 'Map', quote: 'map', label: 'confirmed' }] })

describe('LLM client', () => {
  it('is off without settings', () => expect(config({} as NodeJS.ProcessEnv)).toBeNull())
  it('retries once after invalid output', async () => {
    const f = vi.fn().mockResolvedValueOnce(answer('sorry')).mockResolvedValueOnce(answer(good))
    expect((await extractWithLlm('a map', cfg, f as never)).items).toHaveLength(1); expect(f).toHaveBeenCalledTimes(2)
  })
  it('gives up after the retry', async () =>
    expect(extractWithLlm('a', cfg, vi.fn().mockImplementation(async () => answer('{"items":[{}]}')) as never)).rejects.toThrow('one retry'))
  it('limits each visitor to 10 calls a minute', () => {
    const r = Array.from({ length: 11 }, () => allowed('1.1.1.1', 1000))
    expect(r.filter(Boolean)).toHaveLength(10); expect(allowed('1.1.1.1', 70_000)).toBe(true)
  })
})
