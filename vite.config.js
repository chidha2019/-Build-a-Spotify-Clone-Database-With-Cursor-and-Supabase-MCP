import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { createEnterprise } from './src/server/enterprise.js'

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', (chunk) => chunks.push(chunk))
    req.on('end', () => {
      if (!chunks.length) {
        resolve({})
        return
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString()))
      } catch (error) {
        reject(error)
      }
    })
    req.on('error', reject)
  })
}

function enterpriseApi() {
  const service = createEnterprise({ env: process.env })
  const attach = (server) => {
    server.middlewares.use('/api/enterprise', async (req, res) => {
      try {
        const body = req.method === 'GET' ? {} : await readBody(req)
        const result = await service.handle(req.method, req.url || '/', body)
        res.statusCode = result.status || 200
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify(result.body))
      } catch (error) {
        res.statusCode = error.status || 500
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ error: error.message || 'Request failed' }))
      }
    })
  }
  return {
    name: 'enterprise-api',
    configureServer: attach,
    configurePreviewServer: attach,
  }
}

export default defineConfig({
  plugins: [react(), enterpriseApi()],
  server: { host: '127.0.0.1', port: 5173 },
})
