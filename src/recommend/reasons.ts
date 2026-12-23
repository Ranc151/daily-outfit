import { daysBetween } from '../domain/catalog'
import type { EngineContext, EngineHistory, EngineProfile, EngineReason, GenerationTargets } from './types'
import type { Combo } from './scoring'

/**
 * 第四步的一部分：理由不是装饰文案，而是打分规则的副产物。
 * 每条理由绑定规则 ID 与真实数值，可在界面展开核对。
 */
export function buildReasons(
  combo: Combo,
  context: EngineContext,
  targets: GenerationTargets,
  history: EngineHistory,
  profile: EngineProfile,
): EngineReason[] {
  const reasons: EngineReason[] = []
  const outer = combo.items.find((i) => i.role === 'outer')?.item
  const shoes = combo.items.find((i) => i.role === 'shoes')?.item
  const weather = context.weather

  if (targets.precipShoes && shoes) {
    reasons.push({
      rule: 'W3',
      text:
        shoes.waterResistance === 'none'
          ? `降水概率 ${weather.precipProbability}%，已避开不防水的鞋`
          : `降水概率 ${weather.precipProbability}%，鞋选了防水的`,
      evidence: {
        precipProbability: weather.precipProbability,
        shoeWaterResistance: shoes.waterResistance,
      },
    })
  }

  if (targets.tempDiff >= 8 && outer) {
    reasons.push({
      rule: 'W1',
      text: `早晚温差 ${Math.round(targets.tempDiff)}°，外套选了可以脱的`,
      evidence: { tempDiff: Math.round(targets.tempDiff), outer: outer.name },
    })
  }

  if (targets.windy && outer) {
    reasons.push({
      rule: 'W4',
      text: `风 ${weather.windLevel} 级，外套优先防风`,
      evidence: { windLevel: weather.windLevel, windproof: outer.windproof },
    })
  }

  if (targets.tEffLow <= 8) {
    reasons.push({
      rule: 'W2',
      text: `通勤体感 ${targets.tEffLow.toFixed(1)}°，上装按保暖优先级选的`,
      evidence: { apparentTemp: targets.tEffLow },
    })
  }

  if (targets.uvHigh) {
    reasons.push({
      rule: 'W5',
      text: `紫外线指数 ${weather.uvIndex}，优先长袖与浅色`,
      evidence: { uvIndex: weather.uvIndex },
    })
  }

  if (context.transport === 'bike') {
    reasons.push({
      rule: 'T1',
      text: '骑车通勤，长裙和长围巾已排除',
      evidence: { transport: context.transport },
    })
  } else if (context.transport === 'transit' && outer) {
    reasons.push({
      rule: 'T2',
      text: '车厢里会热，外套方便脱',
      evidence: { transport: context.transport },
    })
  }

  const coldSignal =
    profile.tempBias > 0 || (history.coldFeedbackCount > 0 && history.hotFeedbackCount === 0)
  const hotSignal =
    profile.tempBias < 0 || (history.hotFeedbackCount > 0 && history.coldFeedbackCount === 0)
  if (coldSignal || hotSignal) {
    const cold = coldSignal
    const count = cold ? history.coldFeedbackCount : history.hotFeedbackCount
    const text = count > 0
      ? cold
        ? `你最近 ${count} 次反馈偏冷，整体加厚了一点`
        : `你最近 ${count} 次反馈偏热，整体穿薄了一点`
      : cold
        ? '按你的温度偏好，整体加厚了一点'
        : '按你的温度偏好，整体穿薄了一点'
    reasons.push({
      rule: 'P2',
      text,
      evidence: { tempBias: profile.tempBias, feedbackCount: count },
    })
  }

  const stale = combo.items
    .map((i) => i.item)
    .filter((item) => {
      if (!item.lastWornAt) return true
      return daysBetween(item.lastWornAt, context.date) >= 30
    })
    .map((item) => ({
      item,
      days: item.lastWornAt ? daysBetween(item.lastWornAt, context.date) : null,
    }))
    .sort((a, b) => (b.days ?? 999) - (a.days ?? 999))[0]
  if (stale) {
    reasons.push({
      rule: 'P1',
      text:
        stale.days === null
          ? `${stale.item.name} 还没有穿着记录，今天安排上`
          : `${stale.days} 天没穿这件了，今天安排上`,
      evidence: { item: stale.item.name, days: stale.days },
    })
  }

  const PRIORITY = ['W3', 'W1', 'P2', 'W4', 'W2', 'W5', 'T1', 'T2', 'P1']
  const ordered = [...reasons].sort(
    (a, b) => PRIORITY.indexOf(a.rule) - PRIORITY.indexOf(b.rule),
  )
  const picked = ordered.slice(0, 3)
  if (picked.length < 2) {
    const uncertain = combo.items.some((i) => i.item.attributeConfidence < 0.7)
    picked.push({
      rule: 'F1',
      text: uncertain
        ? '属性不全，补充厚度后理由会更具体'
        : '按当前天气与衣柜，这套的保暖最接近目标',
      evidence: { targetWarmth: targets.warmthCenter, actualWarmth: combo.warmth },
    })
  }
  if (picked.length < 2) {
    picked.push({
      rule: 'F2',
      text: `目标保暖 ${targets.warmthLo}–${targets.warmthHi}，这套为 ${combo.warmth}`,
      evidence: { targetLow: targets.warmthLo, targetHigh: targets.warmthHi },
    })
  }
  return picked
}
