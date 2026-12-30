import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const PORT = Number(process.env.API_PORT || 3001)
const API_DIR = path.resolve(process.cwd(), 'api')

function enhanceRes(res) {
  res.status = (code) => {
    res.statusCode = code
    return res
  }
  res.json = (data) => {
    if (!res.headersSent) {
      res.setHeader('Content-Type', 'application/json')
    }
    res.end(JSON.stringify(data))
    return res
  }
  res.send = (data) => {
    if (typeof data === 'object' && data !== null && !Buffer.isBuffer(data)) {
      return res.json(data)
    }
    res.end(data)
    return res
  }
  return res
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', (chunk) => chunks.push(chunk))
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8')
      if (!raw) return resolve(undefined)
      try {
        resolve(JSON.parse(raw))
      } catch {
        resolve(raw)
      }
    })
    req.on('error', reject)
  })
}

const server = http.createServer(async (req, res) => {
  enhanceRes(res)
  const url = new URL(req.url || '/', `http://localhost:${PORT}`)
  const routeName = url.pathname.replace(/^\/api\/?/, '').replace(/\/+$/, '')

  if (!routeName || routeName.includes('..')) {
    return res.status(404).json({ error: 'API route not found' })
  }

  const handlerPath = path.join(API_DIR, `${routeName}.js`)
  if (!fs.existsSync(handlerPath)) {
    return res.status(404).json({ error: `No handler for /api/${routeName}` })
  }

  try {
    req.query = Object.fromEntries(url.searchParams.entries())
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      req.body = await readBody(req)
    }
    const mod = await import(`${pathToFileURL(handlerPath).href}?t=${Date.now()}`)
    const handler = mod.default
    if (typeof handler !== 'function') {
      return res.status(500).json({ error: `Handler /api/${routeName} has no default export` })
    }
    await handler(req, res)
  } catch (err) {
    console.error(`[api] Error in /api/${routeName}:`, err)
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error' })
    }
  }
})

server.listen(PORT, () => {
  console.log(`Local API server listening on http://localhost:${PORT}`)
})
