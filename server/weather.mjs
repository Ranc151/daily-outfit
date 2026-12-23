const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast'
const GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search'

import http from 'node:http'
import https from 'node:https'
import tls from 'node:tls'
import { DAILY_FIELDS, HOURLY_FIELDS, mapWeather, round1 } from '../shared/weather-map.mjs'

const PROXY_URL =
  process.env.HTTPS_PROXY ||
  process.env.https_proxy ||
  process.env.HTTP_PROXY ||
  process.env.http_proxy ||
  ''

/** 通过 HTTP 代理的 CONNECT 隧道取数据（本地开发环境常需要） */
function fetchViaProxy(urlString, timeoutMs) {
  const target = new URL(urlString)
  const proxy = new URL(PROXY_URL)
  return new Promise((resolve, reject) => {
    const connectReq = http.request({
      host: proxy.hostname,
      port: proxy.port || 80,
      method: 'CONNECT',
      path: `${target.hostname}:${target.port || 443}`,
      headers: { host: `${target.hostname}:${target.port || 443}` },
      timeout: timeoutMs,
    })
    const fail = (error) => {
      connectReq.destroy()
      reject(error)
    }
    connectReq.on('error', fail)
    connectReq.on('timeout', () => fail(new Error('代理连接超时')))
    connectReq.on('connect', (res, socket) => {
      if (res.statusCode !== 200) {
        socket.destroy()
        reject(new Error(`代理 CONNECT 失败 ${res.statusCode}`))
        return
      }
      const secure = tls.connect({ socket, servername: target.hostname }, () => {
        const req = https.request(
          {
            host: target.hostname,
            path: `${target.pathname}${target.search}`,
            method: 'GET',
            headers: {
              host: target.hostname,
              accept: 'application/json',
              'user-agent': 'daily-outfit/0.2 (+local proxy)',
            },
            createConnection: () => secure,
            timeout: timeoutMs,
          },
          (response) => {
            let body = ''
            response.setEncoding('utf8')
            response.on('data', (chunk) => {
              body += chunk
            })
            response.on('end', () => {
              secure.destroy()
              if (response.statusCode && response.statusCode >= 400) {
                reject(new Error(`上游接口 ${response.statusCode}`))
                return
              }
              try {
                resolve(JSON.parse(body))
              } catch {
                reject(new Error('上游返回的不是有效 JSON'))
              }
            })
          },
        )
        req.on('error', reject)
        req.on('timeout', () => req.destroy(new Error('上游请求超时')))
        req.end()
      })
      secure.on('error', reject)
    })
    connectReq.end()
  })
}

async function fetchJson(urlString, timeoutMs = 12000) {
  if (PROXY_URL) {
    try {
      return await fetchViaProxy(urlString, timeoutMs)
    } catch {
      // 代理不可用时退回直连
    }
  }
  const response = await fetch(urlString, { signal: AbortSignal.timeout(timeoutMs) })
  if (!response.ok) throw new Error(`上游接口 ${response.status}`)
  return response.json()
}


const cache = new Map()
const CACHE_TTL = 15 * 60 * 1000

function isoDate(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000)
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(d)
}

/**
 * 拉取并映射 Open-Meteo 数据。字段名与单位在这里统一，换源只改本文件。
 */
export async function getWeather({ lat, lon, date, name }) {
  const latitude = Number(lat)
  const longitude = Number(lon)
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    throw Object.assign(new Error('缺少有效的经纬度'), { status: 400 })
  }
  const targetDate = /^\d{4}-\d{2}-\d{2}$/.test(date || '') ? date : isoDate(0)
  const key = `${latitude.toFixed(1)},${longitude.toFixed(1)},${targetDate}`
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < CACHE_TTL) return { ...hit.data, cached: true }

  const url = new URL(FORECAST_URL)
  url.searchParams.set('latitude', String(latitude))
  url.searchParams.set('longitude', String(longitude))
  url.searchParams.set('timezone', 'auto')
  url.searchParams.set('forecast_days', '4')
  url.searchParams.set('daily', DAILY_FIELDS.join(','))
  url.searchParams.set('hourly', HOURLY_FIELDS.join(','))

  let raw
  try {
    raw = await fetchJson(url.toString())
  } catch (error) {
    throw Object.assign(new Error(error.message || '上游天气接口不可用'), { status: 502 })
  }
  const mapped = mapWeather(raw, { date: targetDate, name })
  if (
    mapped.apparentTempAm !== null &&
    (mapped.apparentTempAm < -60 ||
      mapped.apparentTempAm > 60 ||
      Number(mapped.tempMax) > 60 ||
      Number(mapped.tempMin) < -60)
  ) {
    throw Object.assign(new Error('天气数据超出合理范围，已拒绝使用'), { status: 502 })
  }
  const snapshot = {
    ...mapped,
    latitude: round1(Number(raw.latitude ?? latitude)),
    longitude: round1(Number(raw.longitude ?? longitude)),
    fetchedAt: new Date().toISOString(),
    source: 'open-meteo',
  }
  cache.set(key, { at: Date.now(), data: snapshot })
  return { ...snapshot, cached: false }
}

export async function searchCity(query) {
  const q = String(query || '').trim()
  if (!q) return []
  const url = new URL(GEOCODE_URL)
  url.searchParams.set('name', q)
  url.searchParams.set('count', '8')
  url.searchParams.set('language', 'zh')
  url.searchParams.set('format', 'json')
  let data
  try {
    data = await fetchJson(url.toString())
  } catch (error) {
    throw Object.assign(new Error(error.message || '城市搜索失败'), { status: 502 })
  }
  return (data.results || []).map((r) => ({
    name: r.name,
    admin1: r.admin1 || '',
    country: r.country || '',
    latitude: Math.round(r.latitude * 100) / 100,
    longitude: Math.round(r.longitude * 100) / 100,
    label: [r.name, r.admin1, r.country].filter(Boolean).join(' · '),
  }))
}

export function clearWeatherCache() {
  cache.clear()
}
