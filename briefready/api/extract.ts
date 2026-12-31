import type { IncomingMessage, ServerResponse } from 'node:http'
import { ExtractRequest } from '../src/schema.js'
import { config, extractWithLlm } from './_llm.js'

// Per-instance limit. Enough to stop one visitor using up the key; a shared store would be needed at scale.
const hits = new Map<string, number[]>()
const LIMIT = 10, WINDOW = 60_000
export function allowed(ip: string, now = Date.now()) {
  const recent = (hits.get(ip) ?? []).filter(t => now - t < WINDOW)
  if (recent.length >= LIMIT) return false
  hits.set(ip, [...recent, now]); if (hits.size > 5000) hits.clear()
  return true
}

type Req = IncomingMessage & { body?: unknown }
type Res = ServerResponse & { status(c: number): Res; json(b: unknown): void }

/** GET: which provider would see the text. POST { text }: structured candidates. The key never leaves the server. */
export default async function handler(req: Req, res: Res) {
  res.setHeader('cache-control', 'no-store')
  const cfg = config()
  if (req.method === 'GET') return res.status(200).json(cfg ? { enabled: true, provider: cfg.provider, model: cfg.model } : { enabled: false })
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' })
  if (!cfg) return res.status(503).json({ error: 'AI extraction is not configured' })
  const ip = String(req.headers['x-forwarded-for'] ?? 'local').split(',')[0].trim()
  if (!allowed(ip)) return res.status(429).json({ error: 'Too many requests. Try again in a minute.' })
  const input = ExtractRequest.safeParse(req.body)
  if (!input.success) return res.status(400).json({ error: 'Send { text } with 1 to 8000 characters' })
  try { return res.status(200).json(await extractWithLlm(input.data.text, cfg)) }
  catch (e) { console.error('extract failed:', (e as Error).message); return res.status(502).json({ error: 'AI extraction failed' }) }
}
