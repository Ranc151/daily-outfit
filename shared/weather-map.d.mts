export interface WeatherHourLike {
  hour: number
  apparent: number
  precipProbability: number
  uvIndex: number
  weatherCode: 'clear' | 'cloudy' | 'overcast' | 'fog' | 'rain' | 'snow'
}

export interface MappedWeather {
  city: string
  date: string
  latitude: number
  longitude: number
  apparentTempAm: number
  apparentTempPm: number
  tempMax: number
  tempMin: number
  precipProbability: number
  precipSum: number
  windSpeed: number
  windLevel: number
  windGust: number
  uvIndex: number
  humidity: number
  weatherCode: WeatherHourLike['weatherCode']
  weatherText: string
  sunrise: string | null
  sunset: string | null
  hours: WeatherHourLike[]
}

export function wmoToCode(code: number): MappedWeather['weatherCode']
export function beaufort(kmh: number): number
export function mean(values: Array<number | null | undefined>): number | null
export function round1(n: number | null | undefined): number | null
export function indexOfHour(times: string[], date: string, from: number, to: number): number[]
export function pick<T>(slice: T[] | undefined, indexes: number[]): Array<T | null>
export function mapWeather(raw: unknown, options: { date: string; name?: string }): MappedWeather

export const HOURLY_FIELDS: string[]
export const DAILY_FIELDS: string[]
export const WEATHER_TEXT: Record<string, string>
