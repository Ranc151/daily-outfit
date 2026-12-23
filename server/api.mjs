import { getWeather, searchCity, clearWeatherCache } from './weather.mjs'

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  })
  res.end(body)
}

/**
 * 轻量天气代理：屏蔽上游细节、统一字段、做一层短缓存。
 * 同时被 Vite 开发服务器（中间件）和 server/index.mjs（生产预览）复用。
 */
export async function handleApi(req, res) {
  const url = new URL(req.url, 'http://localhost')
  if (!url.pathname.startsWith('/api/')) return false

  if (url.pathname === '/api/health') {
    sendJson(res, 200, { ok: true, now: new Date().toISOString() })
    return true
  }

  try {
    if (url.pathname === '/api/weather') {
      const data = await getWeather({
        lat: url.searchParams.get('lat'),
        lon: url.searchParams.get('lon'),
        date: url.searchParams.get('date'),
        name: url.searchParams.get('name') || '',
      })
      sendJson(res, 200, data)
      return true
    }
    if (url.pathname === '/api/geocode') {
      const results = await searchCity(url.searchParams.get('q'))
      sendJson(res, 200, { results })
      return true
    }
    if (url.pathname === '/api/cache/weather' && req.method === 'DELETE') {
      clearWeatherCache()
      sendJson(res, 200, { ok: true })
      return true
    }
    sendJson(res, 404, { error: '未知接口' })
    return true
  } catch (error) {
    sendJson(res, error.status || 500, {
      error: error.message || '天气代理请求失败',
    })
    return true
  }
}

/** Vite 插件：开发与预览时挂载 /api，无需额外启动第二个进程 */
export function weatherProxyPlugin() {
  const mount = (server) => {
    server.middlewares.use(async (req, res, next) => {
      if (!req.url?.startsWith('/api/')) return next()
      const handled = await handleApi(req, res)
      if (!handled) next()
    })
  }
  return {
    name: 'daily-outfit-weather-proxy',
    configureServer: mount,
    configurePreviewServer: mount,
  }
}
