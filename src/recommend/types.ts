import type {
  Category,
  ColorInfo,
  GarmentLength,
  Material,
  Occasion,
  OutfitStatus,
  OutfitSlot,
  Pattern,
  ScoreBreakdown,
  Season,
  SlotRole,
  Transport,
  WaterResistance,
} from '../domain/models'

export interface EngineItem {
  id: string
  name: string
  category: Category
  subcategory: string
  warmth: number
  materials: Material[]
  colors: ColorInfo[]
  pattern: Pattern
  seasons: Season[]
  formality: number
  waterResistance: WaterResistance
  windproof: boolean
  length: GarmentLength | null
  fit: string
  status: string
  wearCount14d: number
  lastWornAt: string | null
  attributeConfidence: number
  inferred: string[]
}

export interface EngineWeather {
  apparentTempAm: number
  apparentTempPm: number
  tempMax: number
  tempMin: number
  precipProbability: number
  precipSum: number
  windLevel: number
  windGust: number
  uvIndex: number
  humidity: number
  weatherCode: string
}

export interface EngineContext {
  date: string
  city: string
  weather: EngineWeather
  transport: Transport
  occasion: Occasion
  weatherDegraded: boolean
}

export interface EngineProfile {
  tempBias: number
  favoriteColors: string[]
  favoriteMaterials: Material[]
  avoidColors: string[]
  avoidMaterials: Material[]
  avoidItemIds: string[]
  itemPenalties: Record<string, number>
  likedItemIds: string[]
}

export interface RecentOutfit {
  date: string
  signature: string
  status: OutfitStatus
}

export interface EngineHistory {
  recentOutfits: RecentOutfit[]
  /** 近 7 天被整套换掉的组合，参与 −0.4 降权 */
  dismissedSignatures: string[]
  yesterdayTopId: string | null
  coldFeedbackCount: number
  hotFeedbackCount: number
}

export interface GenerateInput {
  context: EngineContext
  profile: EngineProfile
  wardrobe: EngineItem[]
  history: EngineHistory
  lockedItemIds?: string[]
  wAdjust?: number
  formalityAdjust?: number
  /** 用于「照这身穿」：以给定单品为基础，只补齐其余槽位 */
  baseItemIds?: string[]
  /** 整套换时跳过的组合签名 */
  skipSignatures?: string[]
}

export interface GenerationTargets {
  tEffAm: number
  tEffPm: number
  tEffLow: number
  tEffHigh: number
  warmthLo: number
  warmthHi: number
  warmthCenter: number
  targetFormality: number
  tempDiff: number
  needOuter: boolean
  overheatRisk: boolean
  transportAdjust: number
  uvHigh: boolean
  precipShoes: boolean
  precipOuter: boolean
  windy: boolean
}

export interface OutfitItemRef {
  slotRole: SlotRole
  itemId: string
}

export interface EngineReason {
  rule: string
  text: string
  evidence: Record<string, number | string | boolean | null>
}

export interface GeneratedOutfit {
  slot: OutfitSlot
  label: string | null
  score: number
  scoreBreakdown: ScoreBreakdown
  items: OutfitItemRef[]
  reasons: EngineReason[]
  warmth: number
  avgFormality: number
}

export interface ExcludedItem {
  itemId: string
  role: SlotRole | 'combo'
  rule: string
  reason: string
}

export interface LockConflict {
  itemId: string
  rule: string
  reason: string
}

export interface GenerateResult {
  outfits: GeneratedOutfit[]
  excluded: ExcludedItem[]
  conflicts: LockConflict[]
  degraded: string | null
  degradedFlags: string[]
  targets: GenerationTargets
  strategyVersion: string
  durationMs: number
  comboCount: number
  /** 按分数排序的前几套组合，供大模型在合规候选中选择 */
  shortlist?: GeneratedOutfit[]
}

export interface CandidateDiff {
  itemId: string
  score: number
  tags: string[]
  note: string
}

export interface CandidateList {
  candidates: CandidateDiff[]
  excluded: ExcludedItem[]
  currentItemId: string | null
  role: SlotRole
}
