import {
  classifyColor,
  defaultLength,
  defaultSeasons,
  itemDisplayName,
  makeId,
  SUBCATEGORY_MAP,
  subcategoriesOf,
} from '../domain/catalog'
import type {
  Category,
  ColorInfo,
  Fit,
  GarmentLength,
  Material,
  Pattern,
  Season,
  WardrobeItem,
  WaterResistance,
} from '../domain/models'

export interface ItemDraft {
  category: Category
  subcategory: string
  warmth: number
  materials: Material[]
  color: ColorInfo
  pattern: Pattern
  seasons: Season[]
  formality: number
  waterResistance: WaterResistance
  windproof: boolean
  length: GarmentLength | null
  fit: Fit
  inferred: string[]
  image: Blob | null
  imageUrl: string
  imageFallback: boolean
}

const TRACKED_FIELDS = ['warmth', 'seasons', 'formality', 'waterResistance', 'fit'] as const

export const COLOR_PRESETS: Array<{ name: string; h: number; s: number; l: number }> = [
  { name: '黑', h: 0, s: 0, l: 12 },
  { name: '白', h: 40, s: 6, l: 95 },
  { name: '浅灰', h: 40, s: 6, l: 72 },
  { name: '深灰', h: 40, s: 6, l: 32 },
  { name: '米', h: 38, s: 20, l: 87 },
  { name: '驼', h: 32, s: 28, l: 57 },
  { name: '棕', h: 24, s: 32, l: 34 },
  { name: '卡其', h: 42, s: 26, l: 55 },
  { name: '藏青', h: 222, s: 30, l: 24 },
  { name: '蓝', h: 212, s: 45, l: 52 },
  { name: '绿', h: 130, s: 26, l: 38 },
  { name: '红', h: 4, s: 55, l: 46 },
  { name: '粉', h: 340, s: 46, l: 76 },
  { name: '黄', h: 48, s: 62, l: 62 },
  { name: '橙', h: 40, s: 66, l: 54 },
  { name: '紫', h: 272, s: 30, l: 46 },
]

export function presetColor(name: string): ColorInfo {
  const preset = COLOR_PRESETS.find((c) => c.name === name)
  if (!preset) return classifyColor(0, 0, 50)
  return { name: preset.name, h: preset.h, s: preset.s, l: preset.l, neutral: classifyColor(preset.h, preset.s, preset.l).neutral }
}

export function createDraft(): ItemDraft {
  const sub = subcategoriesOf('top')[0]
  return {
    category: 'top',
    subcategory: sub.value,
    warmth: sub.warmth,
    materials: [],
    color: classifyColor(0, 0, 50),
    pattern: 'solid',
    seasons: defaultSeasons(sub.value, sub.warmth),
    formality: sub.formality,
    waterResistance: sub.waterResistance,
    windproof: false,
    length: null,
    fit: 'regular',
    inferred: [...TRACKED_FIELDS],
    image: null,
    imageUrl: '',
    imageFallback: false,
  }
}

export function draftFromItem(item: WardrobeItem): ItemDraft {
  return {
    category: item.category,
    subcategory: item.subcategory,
    warmth: item.warmth,
    materials: [...item.materials],
    color: item.colors[0] ?? classifyColor(0, 0, 50),
    pattern: item.pattern,
    seasons: [...item.seasons],
    formality: item.formality,
    waterResistance: item.waterResistance,
    windproof: item.windproof,
    length: item.length,
    fit: item.fit,
    inferred: [...item.inferred],
    image: item.image,
    imageUrl: item.image ? URL.createObjectURL(item.image) : '',
    imageFallback: false,
  }
}

export function markManual(draft: ItemDraft, field: string): void {
  draft.inferred = draft.inferred.filter((f) => f !== field)
}

export function applySubcategory(draft: ItemDraft, subcategory: string): void {
  const meta = SUBCATEGORY_MAP[subcategory]
  draft.subcategory = subcategory
  if (!meta) return
  draft.warmth = meta.warmth
  draft.formality = meta.formality
  draft.waterResistance = meta.waterResistance
  draft.length = meta.length ?? null
  draft.seasons = defaultSeasons(meta.value, meta.warmth)
  draft.inferred = [...TRACKED_FIELDS]
}

export function applyCategory(draft: ItemDraft, category: Category): void {
  draft.category = category
  const first = subcategoriesOf(category)[0]
  if (!first) return
  draft.subcategory = first.value
  draft.warmth = first.warmth
  draft.formality = first.formality
  draft.waterResistance = first.waterResistance
  draft.length = first.length ?? defaultLength(category)
  draft.seasons = defaultSeasons(first.value, first.warmth)
  draft.inferred = [...TRACKED_FIELDS]
}

export function confidenceOf(draft: ItemDraft): number {
  const tracked: string[] = (TRACKED_FIELDS as readonly string[]).filter(
    (field) => field !== 'length' || draft.length !== null,
  )
  const inferred = draft.inferred.filter((field) => tracked.includes(field))
  return Math.max(0.4, Math.round((1 - inferred.length / tracked.length) * 100) / 100)
}

export function inheritMaterials(target: ItemDraft, source: ItemDraft): void {
  target.materials = [...source.materials]
  target.seasons = [...source.seasons]
  target.inferred = target.inferred.filter((f) => f !== 'seasons')
}

export function draftToItem(draft: ItemDraft, existing?: WardrobeItem): WardrobeItem {
  const now = new Date().toISOString()
  return {
    id: existing?.id ?? makeId('itm'),
    name: itemDisplayName({ colors: [draft.color], subcategory: draft.subcategory }),
    category: draft.category,
    subcategory: draft.subcategory,
    warmth: draft.warmth,
    materials: [...draft.materials],
    colors: [draft.color],
    pattern: draft.pattern,
    seasons: [...draft.seasons],
    formality: draft.formality,
    waterResistance: draft.waterResistance,
    windproof: draft.windproof,
    length: draft.length,
    fit: draft.fit,
    status: existing?.status ?? 'active',
    image: draft.image,
    wearStats: existing?.wearStats ?? { count: 0, lastWornAt: null, count14d: 0 },
    attributeConfidence: confidenceOf(draft),
    inferred: [...draft.inferred],
    note: existing?.note ?? '',
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  }
}
