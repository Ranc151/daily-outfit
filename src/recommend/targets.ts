import { OCCASIONS, TRANSPORTS } from '../domain/catalog'
import type { Occasion, Transport } from '../domain/models'
import type { EngineContext, EngineProfile, GenerationTargets } from './types'

export const STRATEGY_VERSION = '2026.12.2'

/** 五维权重，首版取值，后续按一次通过率调整 */
export const WEIGHTS = {
  weather: 0.32,
  occasion: 0.2,
  color: 0.2,
  novelty: 0.14,
  preference: 0.14,
} as const

/** 出行方式的产热修正（假设值，可通过使用反馈校准） */
export const TRANSPORT_ADJUST: Record<Transport, number> = {
  walk: 1.2,
  bike: 2.5,
  transit: 0.5,
  drive: 0,
}

export const OCCASION_FORMALITY: Record<Occasion, number> = {
  workday: 3,
  casual: 2,
  formal: 4,
}

/** PRD 第一步的保暖目标表：体感温度 → 目标保暖总值 W */
const WARMTH_BANDS: Array<{ min: number; max: number; lo: number; hi: number }> = [
  { min: 28, max: Infinity, lo: 1.0, hi: 1.6 },
  { min: 24, max: 28, lo: 1.4, hi: 2.0 },
  { min: 20, max: 24, lo: 1.9, hi: 2.5 },
  { min: 16, max: 20, lo: 2.4, hi: 3.0 },
  { min: 12, max: 16, lo: 2.9, hi: 3.5 },
  { min: 8, max: 12, lo: 3.4, hi: 4.0 },
  { min: 3, max: 8, lo: 3.9, hi: 4.5 },
  { min: -Infinity, max: 3, lo: 4.3, hi: 5.0 },
]

export function warmthBand(tEff: number): { lo: number; hi: number } {
  const band = WARMTH_BANDS.find((b) => tEff >= b.min && tEff < b.max) ?? WARMTH_BANDS[0]
  return { lo: band.lo, hi: band.hi }
}

export function clamp(value: number, min = 0, max = 1): number {
  return Math.min(max, Math.max(min, value))
}

export function round(value: number, digits = 2): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

/**
 * 第一步：天气 + 出行 + 场景 → 量化穿衣目标。
 * 体感温度已包含风冷与湿度，出行修正只表达产热差异。
 */
export function buildTargets(
  context: EngineContext,
  profile: EngineProfile,
  wAdjust = 0,
  formalityAdjust = 0,
): GenerationTargets {
  const adjust = TRANSPORT_ADJUST[context.transport] ?? 0
  const tEffAm = round(context.weather.apparentTempAm + adjust + profile.tempBias, 1)
  const tEffPm = round(context.weather.apparentTempPm + adjust + profile.tempBias, 1)
  const tEffLow = Math.min(tEffAm, tEffPm)
  const tEffHigh = Math.max(tEffAm, tEffPm)
  const band = warmthBand(tEffLow)
  const lo = round(Math.max(1, band.lo + wAdjust), 2)
  const hi = round(Math.min(5, Math.max(lo + 0.2, band.hi + wAdjust)), 2)
  const tempDiff = round(context.weather.tempMax - context.weather.tempMin, 1)
  return {
    tEffAm,
    tEffPm,
    tEffLow,
    tEffHigh,
    warmthLo: lo,
    warmthHi: hi,
    warmthCenter: round((lo + hi) / 2, 2),
    targetFormality: round(
      clamp((OCCASION_FORMALITY[context.occasion] ?? 3) + formalityAdjust, 1, 5),
      1,
    ),
    tempDiff,
    needOuter: tempDiff >= 8 || tEffLow <= 20,
    overheatRisk: tEffHigh >= 26,
    transportAdjust: adjust,
    uvHigh: context.weather.uvIndex >= 6,
    precipShoes: context.weather.precipProbability >= 50,
    precipOuter: context.weather.precipProbability >= 70,
    windy: context.weather.windLevel >= 5,
  }
}

export const TRANSPORT_HINT: Record<Transport, string> = Object.fromEntries(
  TRANSPORTS.map((t) => [t.value, t.hint]),
) as Record<Transport, string>

export const OCCASION_TARGET: Record<Occasion, number> = Object.fromEntries(
  OCCASIONS.map((o) => [o.value, o.formality]),
) as Record<Occasion, number>
