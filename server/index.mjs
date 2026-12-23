import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { handleApi } from './api.mjs'

const ROOT = resolve(fileURLToPath(new URL('../', import.meta.url)))
const DIST = join(ROOT, 'dist')
const PORT = Number(process.env.PORT || 4173)
const HOST = process.env.HOST || '0.0.0.0'

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
}

async function serveStatic(pathname, res) {
  const clean = normalize(decodeURIComponent(pathname)).replace(/^(\.\.[/\\])+/, '')
  let filePath = join(DIST, clean)
  if (!filePath.startsWith(DIST)) filePath = join(DIST, 'index.html')
  try {
    const info = await stat(filePath)
    if (info.isDirectory()) filePath = join(filePath, 'index.html')
  } catch {
    filePath = join(DIST, 'index.html')
  }
  try {
    const body = await readFile(filePath)
    const ext = extname(filePath)
    const isHtml = ext === '.html'
    const base = filePath.split('/').pop() ?? ''
    const noStore = isHtml || base === 'sw.js' || base.endsWith('.webmanifest')
    res.writeHead(200, {
      'content-type': MIME[ext] || 'application/octet-stream',
      'cache-control': noStore ? 'no-cache' : 'public, max-age=31536000, immutable',
    })
    res.end(body)
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
    res.end('尚未构建前端，请先执行 npm run build，或用 npm run dev 启动开发服务器。')
  }
}

const server = createServer(async (req, res) => {
  if (await handleApi(req, res)) return
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'content-type': 'text/plain; charset=utf-8' })
    res.end('Method Not Allowed')
    return
  }
  await serveStatic(new URL(req.url || '/', 'http://localhost').pathname, res)
})

server.listen(PORT, HOST, () => {
  console.log(`今天穿什么 · 本地服务已启动`)
  console.log(`  前端与天气代理同源：http://localhost:${PORT}/`)
  console.log(`  开发入口（热更新）：http://localhost:5173/  (npm run dev)`)
})
