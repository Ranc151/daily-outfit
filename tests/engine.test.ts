import { describe, expect, it } from 'vitest'
import { generateOutfits, rankCandidates } from '../src/recommend/engine'
import { deriveTempBias } from '../src/recommend/profile'
import type { EngineContext, EngineItem, EngineProfile } from '../src/recommend/types'
import type { Category, Feedback, Material, WaterResistance } from '../src/domain/models'

let seq = 0
function item(partial: {
  category: Category
  name: string
  subcategory: string
  warmth: number
  formality: number
  colors?: string[]
  materials?: Material[]
  waterResistance?: WaterResistance
  windproof?: boolean
  length?: EngineItem['length']
  fit?: EngineItem['fit']
  seasons?: EngineItem['seasons']
  lastWornAt?: string | null
  status?: EngineItem['status']
}): EngineItem {
  seq += 1
  const colorName = partial.colors?.[0] ?? '黑'
  return {
    id: `itm_${seq}`,
    name: partial.name,
    category: partial.category,
    subcategory: partial.subcategory,
    warmth: partial.warmth,
    materials: partial.materials ?? ['cotton'],
    colors: [
      {
        name: colorName,
        h: colorName === '藏青' ? 220 : colorName === '燕麦' ? 38 : 0,
        s: colorName === '黑' ? 0 : 30,
        l: colorName === '黑' ? 12 : 60,
        neutral: ['黑', '白', '灰', '藏青', '米'].includes(colorName),
      },
    ],
    pattern: 'solid',
    seasons: partial.seasons ?? [],
    formality: partial.formality,
    waterResistance: partial.waterResistance ?? 'none',
    windproof: partial.windproof ?? false,
    length: partial.length ?? null,
    fit: partial.fit ?? 'regular',
    status: partial.status ?? 'active',
    wearCount14d: 0,
    lastWornAt: partial.lastWornAt ?? null,
    attributeConfidence: 1,
    inferred: [],
  }
}

const profile: EngineProfile = {
  tempBias: 0,
  favoriteColors: [],
  favoriteMaterials: [],
  avoidColors: [],
  avoidMaterials: [],
  avoidItemIds: [],
  itemPenalties: {},
  likedItemIds: [],
}

const history = {
  recentOutfits: [],
  dismissedSignatures: [],
  yesterdayTopId: null,
  coldFeedbackCount: 0,
  hotFeedbackCount: 0,
}

function ctx(overrides: Partial<EngineContext['weather']> = {}, extra: Partial<EngineContext> = {}): EngineContext {
  return {
    date: '2026-12-22',
    city: '杭州',
    transport: 'transit',
    occasion: 'workday',
    weatherDegraded: false,
    weather: {
      apparentTempAm: 9,
      apparentTempPm: 13,
      tempMax: 15,
      tempMin: 7,
      precipProbability: 10,
      precipSum: 0,
      windLevel: 2,
      windGust: 4,
      uvIndex: 2,
      humidity: 60,
      weatherCode: 'cloudy',
      ...overrides,
    },
    ...extra,
  }
}

const wardrobe: EngineItem[] = [
  item({ category: 'outer', name: '藏青大衣', subcategory: 'coat', warmth: 4, formality: 4, colors: ['藏青'], length: 'long' }),
  item({ category: 'outer', name: '卡其风衣', subcategory: 'trench', warmth: 3, formality: 3.5, colors: ['米'], length: 'knee', waterResistance: 'slight' }),
  item({ category: 'outer', name: '黑色短羽绒', subcategory: 'down', warmth: 5, formality: 3, colors: ['黑'] }),
  item({ category: 'top', name: '燕麦针织', subcategory: 'knit', warmth: 3.5, formality: 3, colors: ['燕麦'] }),
  item({ category: 'top', name: '白衬衫', subcategory: 'shirt', warmth: 2, formality: 3.5, colors: ['白'] }),
  item({ category: 'top', name: '灰卫衣', subcategory: 'hoodie', warmth: 3, formality: 2, colors: ['灰'] }),
  item({ category: 'bottom', name: '深灰西裤', subcategory: 'trousers', warmth: 2.5, formality: 4, colors: ['深灰'] }),
  item({ category: 'bottom', name: '直筒牛仔', subcategory: 'jeans', warmth: 2.5, formality: 2.5, colors: ['藏青'] }),
  item({ category: 'shoes', name: '黑乐福', subcategory: 'loafers', warmth: 3, formality: 4, colors: ['黑'] }),
  item({ category: 'shoes', name: '运动鞋', subcategory: 'sneakers', warmth: 2.5, formality: 2, colors: ['白'] }),
  item({ category: 'shoes', name: '皮靴', subcategory: 'boots', warmth: 3.5, formality: 3.5, colors: ['棕'], waterResistance: 'waterproof' }),
]

describe('推荐引擎', () => {
  it('同一输入连续计算两次结果完全一致', () => {
    const input = { context: ctx(), profile, wardrobe, history }
    const a = generateOutfits(input)
    const b = generateOutfits(input)
    expect(a.outfits).toEqual(b.outfits)
    expect(a.strategyVersion).toBe('2026.12.2')
  })

  it('冷天把保暖更好的一套排到主推，并给出至少两条理由', () => {
    const result = generateOutfits({ context: ctx(), profile, wardrobe, history })
    expect(result.outfits).toHaveLength(3)
    const primary = result.outfits[0]
    expect(primary.warmth).toBeGreaterThanOrEqual(result.targets.warmthLo - 0.5)
    expect(primary.reasons.length).toBeGreaterThanOrEqual(2)
    expect(primary.reasons.every((r) => r.rule && r.text)).toBe(true)
  })

  it('降水 65% 时排除不防水的鞋，并在排除清单里说明原因', () => {
    const result = generateOutfits({
      context: ctx({ precipProbability: 65 }),
      profile,
      wardrobe,
      history,
    })
    const shoeIds = result.outfits[0].items
      .filter((i) => i.slotRole === 'shoes')
      .map((i) => i.itemId)
    const nonWaterproof = wardrobe
      .filter((i) => i.category === 'shoes' && i.waterResistance === 'none')
      .map((i) => i.id)
    expect(shoeIds.some((id) => nonWaterproof.includes(id))).toBe(false)
    expect(result.excluded.some((e) => e.rule === 'H4')).toBe(true)
  })

  it('骑行排除长裙，并给出骑行理由', () => {
    const wardrobeBike = [
      ...wardrobe,
      item({ category: 'dress', name: '长裙', subcategory: 'longDress', warmth: 3, formality: 3, length: 'long' }),
    ]
    const result = generateOutfits({
      context: ctx({}, { transport: 'bike' }),
      profile,
      wardrobe: wardrobeBike,
      history,
    })
    const ids = result.outfits[0].items.map((i) => i.itemId)
    expect(ids).not.toContain(wardrobeBike[wardrobeBike.length - 1].id)
    expect(result.outfits[0].reasons.some((r) => r.rule === 'T1')).toBe(true)
  })

  it('备选与主推有明显差异', () => {
    const result = generateOutfits({ context: ctx(), profile, wardrobe, history })
    const primary = result.outfits[0]
    const alt = result.outfits[1]
    const shared = alt.items.filter((i) => primary.items.some((p) => p.itemId === i.itemId)).length
    expect(shared).toBeLessThanOrEqual(2)
    const warmthDiff = Math.abs(alt.warmth - primary.warmth)
    const formalityDiff = Math.abs(alt.avgFormality - primary.avgFormality)
    expect(warmthDiff >= 0.4 || formalityDiff >= 0.7 || alt.items[0].itemId !== primary.items[0].itemId).toBe(true)
  })

  it('连续两次偏冷反馈把温度偏移上调', () => {
    const feedbacks: Feedback[] = [
      { id: 'f1', date: '2026-12-21', outfitId: 'o1', itemId: null, type: 'cold', note: '', createdAt: '2026-12-21T08:00:00Z' },
      { id: 'f2', date: '2026-12-22', outfitId: 'o2', itemId: null, type: 'cold', note: '', createdAt: '2026-12-22T08:00:00Z' },
    ]
    expect(deriveTempBias(0, feedbacks, '2026-12-22')).toBe(0.5)
  })

  it('锁定单品与天气冲突时返回冲突提示而不是静默替换', () => {
    const sneakers = wardrobe.find((i) => i.subcategory === 'sneakers')!
    const result = generateOutfits({
      context: ctx({ precipProbability: 80 }),
      profile,
      wardrobe,
      history,
      lockedItemIds: [sneakers.id],
    })
    expect(result.conflicts.some((c) => c.itemId === sneakers.id)).toBe(true)
    const ids = result.outfits[0].items.map((i) => i.itemId)
    expect(ids).toContain(sneakers.id)
  })

  it('替换候选按适配度排序并标注差异', () => {
    const result = generateOutfits({ context: ctx(), profile, wardrobe, history })
    const primary = result.outfits[0]
    const list = rankCandidates(
      { context: ctx(), profile, wardrobe, history },
      primary.items,
      'outer',
    )
    expect(list.candidates.length).toBeGreaterThan(0)
    expect(list.candidates[0].score).toBeGreaterThanOrEqual(
      list.candidates[list.candidates.length - 1].score,
    )
    expect(list.candidates[0].tags.length).toBeGreaterThan(0)
  })
})
