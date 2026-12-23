// Open-Meteo 字段映射（服务端代理与 App 原生请求共用，换源只改这里）

export const HOURLY_FIELDS = [
  'apparent_temperature',
  'relative_humidity_2m',
  'precipitation_probability',
  'precipitation',
  'weather_code',
  'wind_speed_10m',
  'uv_index',
]

export const DAILY_FIELDS = [
  'temperature_2m_max',
  'temperature_2m_min',
  'precipitation_probability_max',
  'precipitation_sum',
  'wind_speed_10m_max',
  'wind_gusts_10m_max',
  'uv_index_max',
  'sunrise',
  'sunset',
  'weather_code',
]

export const WEATHER_TEXT = {
  clear: '晴',
  cloudy: '多云',
  overcast: '阴',
  fog: '雾',
  rain: '雨',
  snow: '雪',
}

export function wmoToCode(code) {
  if (code === 0) return 'clear'
  if (code === 1 || code === 2) return 'cloudy'
  if (code === 3) return 'overcast'
  if (code === 45 || code === 48) return 'fog'
  if (code >= 51 && code <= 57) return 'rain'
  if (code >= 61 && code <= 67) return 'rain'
  if (code >= 71 && code <= 77) return 'snow'
  if (code >= 80 && code <= 82) return 'rain'
  if (code === 85 || code === 86) return 'snow'
  if (code >= 95) return 'rain'
  return 'cloudy'
}

/** 蒲福风级（输入 km/h） */
export function beaufort(kmh) {
  const table = [1, 6, 12, 20, 29, 39, 50, 62, 75, 89, 103, 118]
  let level = 0
  while (level < table.length && kmh >= table[level]) level += 1
  return level
}

export function mean(values) {
  const nums = values.filter((v) => typeof v === 'number' && Number.isFinite(v))
  if (!nums.length) return null
  return nums.reduce((a, b) => a + b, 0) / nums.length
}

export function round1(n) {
  return n === null ? null : Math.round(n * 10) / 10
}

export function indexOfHour(times, date, from, to) {
  const picks = []
  times.forEach((time, index) => {
    if (typeof time !== 'string' || !time.startsWith(date)) return
    const hour = Number(time.slice(11, 13))
    if (hour >= from && hour <= to) picks.push(index)
  })
  return picks
}

export function pick(slice, indexes) {
  return indexes.map((i) => (slice ? slice[i] : null))
}

/**
 * 把 Open-Meteo 的原始返回映射成内部统一快照。
 * 字段名与单位固定在这里，服务端与 App 原生请求都用同一份实现。
 */
export function mapWeather(raw, { date, name }) {
  const daily = raw.daily || {}
  const hourly = raw.hourly || {}
  const times = hourly.time || []
  const targetDate = date
  let dayIndex = (daily.time || []).indexOf(targetDate)
  if (dayIndex < 0) dayIndex = 0
  const day = targetDate === daily.time?.[dayIndex] ? targetDate : (daily.time?.[0] ?? targetDate)

  const amIdx = indexOfHour(times, day, 7, 9)
  const pmIdx = indexOfHour(times, day, 17, 19)
  const dayIdx = indexOfHour(times, day, 6, 22)

  const apparentAm = round1(mean(pick(hourly.apparent_temperature, amIdx)))
  const apparentPm = round1(mean(pick(hourly.apparent_temperature, pmIdx)))
  const tempMax = daily.temperature_2m_max?.[dayIndex] ?? null
  const tempMin = daily.temperature_2m_min?.[dayIndex] ?? null

  const hourlyPrecip = pick(hourly.precipitation_probability, dayIdx).filter(
    (v) => typeof v === 'number',
  )
  const precipProbability = Math.max(
    daily.precipitation_probability_max?.[dayIndex] ?? 0,
    hourlyPrecip.length ? Math.max(...hourlyPrecip) : 0,
  )
  const windSpeed = daily.wind_speed_10m_max?.[dayIndex] ?? 0
  const windGustKmh = daily.wind_gusts_10m_max?.[dayIndex] ?? 0

  const code = wmoToCode(daily.weather_code?.[dayIndex] ?? 3)
  const hours = dayIdx
    .map((index) => {
      const time = times[index]
      const hour = typeof time === 'string' ? Number(time.slice(11, 13)) : -1
      return {
        hour,
        apparent: round1(hourly.apparent_temperature?.[index] ?? null),
        precipProbability: Math.round(hourly.precipitation_probability?.[index] ?? precipProbability ?? 0),
        uvIndex: Math.round(hourly.uv_index?.[index] ?? 0),
        weatherCode: wmoToCode(hourly.weather_code?.[index] ?? 3),
      }
    })
    .filter((h) => h.hour >= 6 && h.hour <= 22 && h.apparent !== null)

  return {
    city: name || '',
    date: day,
    latitude: round1(Number(raw.latitude ?? 0)),
    longitude: round1(Number(raw.longitude ?? 0)),
    apparentTempAm: apparentAm ?? round1(Number(tempMin ?? 15)),
    apparentTempPm: apparentPm ?? round1(Number(tempMax ?? 18)),
    tempMax: round1(Number(tempMax ?? 18)),
    tempMin: round1(Number(tempMin ?? 12)),
    precipProbability: Math.round(precipProbability),
    precipSum: round1(Number(daily.precipitation_sum?.[dayIndex] ?? 0)),
    windSpeed: round1(Number(windSpeed)),
    windLevel: beaufort(Number(windSpeed)),
    windGust: round1(Number(windGustKmh) / 3.6),
    uvIndex: Math.round(Number(daily.uv_index_max?.[dayIndex] ?? 0)),
    humidity: Math.round(mean(pick(hourly.relative_humidity_2m, dayIdx)) ?? 60),
    weatherCode: code,
    weatherText: WEATHER_TEXT[code],
    sunrise: daily.sunrise?.[dayIndex] ?? null,
    sunset: daily.sunset?.[dayIndex] ?? null,
    hours,
  }
}
