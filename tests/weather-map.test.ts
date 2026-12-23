import { describe, expect, it } from 'vitest'
import { mapWeather } from '../shared/weather-map.mjs'

const times = Array.from({ length: 24 }, (_, hour) => `2026-12-23T${String(hour).padStart(2, '0')}:00`)

const raw = {
  latitude: 30.29,
  longitude: 120.16,
  daily: {
    time: ['2026-12-23'],
    temperature_2m_max: [11.3],
    temperature_2m_min: [3.6],
    precipitation_probability_max: [41],
    precipitation_sum: [0.8],
    wind_speed_10m_max: [10.3],
    wind_gusts_10m_max: [18],
    uv_index_max: [3],
    sunrise: ['2026-12-23T06:52'],
    sunset: ['2026-12-23T17:03'],
    weather_code: [61],
  },
  hourly: {
    time: times,
    apparent_temperature: times.map((_, hour) => 4 + (hour % 5)),
    relative_humidity_2m: times.map(() => 80),
    precipitation_probability: times.map((_, hour) => (hour === 8 ? 40 : 10)),
    precipitation: times.map(() => 0),
    weather_code: times.map(() => 61),
    wind_speed_10m: times.map(() => 10),
    uv_index: times.map((_, hour) => (hour === 12 ? 3 : 0)),
  },
}

describe('共享天气字段映射（服务端与 APK 共用）', () => {
  it('把 Open-Meteo 原始数据映射成内部快照', () => {
    const snap = mapWeather(raw, { date: '2026-12-23', name: '杭州' })
    expect(snap.city).toBe('杭州')
    expect(snap.tempMax).toBe(11.3)
    expect(snap.tempMin).toBe(3.6)
    expect(snap.precipProbability).toBe(41)
    expect(snap.weatherCode).toBe('rain')
    expect(snap.windLevel).toBeGreaterThanOrEqual(1)
    expect(snap.uvIndex).toBe(3)
    expect(snap.hours.length).toBe(17)
    expect(snap.hours[0].hour).toBe(6)
  })

  it('出门体感取 7–9 点均值', () => {
    const snap = mapWeather(raw, { date: '2026-12-23' })
    // 7、8、9 点分别是 6、7、8 → 均值 7
    expect(snap.apparentTempAm).toBe(7)
  })
})
