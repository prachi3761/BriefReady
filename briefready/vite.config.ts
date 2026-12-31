import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

/** Serves api/extract.ts during `npm run dev`, the way Vercel does in production. */
const devApi: Plugin = {
  name: 'dev-api', apply: 'serve',
  configureServer(server) {
    Object.assign(process.env, loadEnv('', process.cwd(), 'LLM_'))
    server.middlewares.use('/api/extract', async (req, res) => {
      const chunks: Buffer[] = []; for await (const c of req) chunks.push(c as Buffer)
      let body: unknown; try { body = JSON.parse(Buffer.concat(chunks).toString() || 'null') } catch { body = null }
      const out = Object.assign(res, { status(c: number) { res.statusCode = c; return out }, json(b: unknown) { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(b)) } })
      const mod = await server.ssrLoadModule('/api/extract.ts')
      await mod.default(Object.assign(req, { body }), out)
    })
  }
}

// VITE_STATIC=1 builds one HTML file with no server, for static hosts.
export default defineConfig({
  plugins: [react(), tailwindcss(), devApi, ...(process.env.VITE_STATIC ? [viteSingleFile()] : [])],
  define: { __STATIC__: JSON.stringify(!!process.env.VITE_STATIC) }
})
