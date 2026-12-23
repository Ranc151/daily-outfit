/** 衣柜与推荐共用的领域类型，字段口径见 PRD v0.2《衣柜与穿搭的数据模型》 */

export type Category = 'outer' | 'top' | 'bottom' | 'dress' | 'shoes' | 'bag' | 'accessory'
export type Season = 'spring' | 'summer' | 'autumn' | 'winter'
export type Material =
  | 'cotton'
  | 'linen'
  | 'wool'
  | 'cashmere'
  | 'silk'
  | 'polyester'
  | 'nylon'
  | 'leather'
  | 'down'
  | 'denim'
  | 'knit'
  | 'blend'
export type Pattern = 'solid' | 'stripe' | 'check' | 'print' | 'block'
export type WaterResistance = 'none' | 'slight' | 'waterproof'
export type GarmentLength = 'short' | 'knee' | 'long'
export type Fit = 'slim' | 'regular' | 'loose'
export type ItemStatus = 'draft' | 'active' | 'stored' | 'retired'
export type Transport = 'walk' | 'bike' | 'transit' | 'drive'
export type Occasion = 'workday' | 'casual' | 'formal'
export type SlotRole = 'outer' | 'top' | 'bottom' | 'dress' | 'shoes' | 'accessory'
export type OutfitStatus = 'generated' | 'presented' | 'edited' | 'accepted' | 'dismissed' | 'worn'
export type WeatherCode = 'clear' | 'cloudy' | 'overcast' | 'fog' | 'rain' | 'snow'

export interface ColorInfo {
  name: string
  h: number
  s: number
  l: number
  neutral: boolean
}

export interface WearStats {
  count: number
  lastWornAt: string | null
  count14d: number
}

export interface WardrobeItem {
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
  fit: Fit
  status: ItemStatus
  image: Blob | null
  wearStats: WearStats
  attributeConfidence: number
  inferred: string[]
  note: string
  createdAt: string
  updatedAt: string
}

export interface WeatherHour {
  hour: number
  apparent: number
  precipProbability: number
  uvIndex: number
  weatherCode: WeatherCode
}

export interface WeatherSnapshot {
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
  weatherCode: WeatherCode
  weatherText: string
  sunrise: string | null
  sunset: string | null
  hours?: WeatherHour[]
  fetchedAt: string
  source: string
}

export interface DailyContext {
  date: string
  city: string
  cityId: string
  latitude: number
  longitude: number
  weather: WeatherSnapshot
  transport: Transport
  occasion: Occasion
  weatherStale: boolean
  weatherDegraded: boolean
}

export interface ScoreBreakdown {
  weather: number
  occasion: number
  color: number
  novelty: number
  preference: number
  penalty: number
}

export interface OutfitReason {
  rule: string
  text: string
  evidence: Record<string, number | string | boolean | null>
}

export interface OutfitSlotItem {
  slotRole: SlotRole
  itemId: string
}

export type OutfitSlot = 'primary' | 'alt1' | 'alt2'

export interface Outfit {
  id: string
  date: string
  slot: OutfitSlot
  status: OutfitStatus
  items: OutfitSlotItem[]
  score: number
  scoreBreakdown: ScoreBreakdown
  warmth: number
  avgFormality: number
  reasons: OutfitReason[]
  label: string | null
  strategyVersion: string
  context: DailyContext
  lockedItemIds: string[]
  degraded: string | null
  createdAt: string
  acceptedAt: string | null
  /** 主推来源：规则引擎或大模型 */
  source?: 'rule' | 'ai'
  aiModel?: string | null
}

/** OpenAI 兼容接口配置，只保存在本机 meta 表，不进入导出备份 */
export interface LlmConfig {
  enabled: boolean
  baseUrl: string
  apiKey: string
  model: string
}

export type LlmStatus = 'off' | 'applied' | 'fallback' | 'error'

export interface DayAiState {
  enabled: boolean
  status: LlmStatus
  model: string | null
  notice: string | null
}

export type FeedbackType =
  | 'cold'
  | 'hot'
  | 'occasion'
  | 'color'
  | 'uncomfortable'
  | 'unwanted'
  | 'like'

export interface Feedback {
  id: string
  date: string
  outfitId: string
  itemId: string | null
  type: FeedbackType
  note: string
  createdAt: string
}

export interface SavedCity {
  id: string
  name: string
  label: string
  lat: number
  lon: number
}

export interface PreferenceProfile {
  id: 'default'
  cities: SavedCity[]
  activeCityId: string
  defaultTransport: Transport
  defaultOccasion: Occasion
  tempBias: number
  favoriteColors: string[]
  favoriteMaterials: Material[]
  avoidColors: string[]
  avoidMaterials: Material[]
  avoidItemIds: string[]
  createdAt: string
  updatedAt: string
}

export interface DayState {
  date: string
  transport: Transport
  occasion: Occasion
  cityOverride: SavedCity | null
  lockedItemIds: string[]
  wAdjust: number
  formalityAdjust: number
  activeOutfitId: string | null
  acceptedAt: string | null
  wardrobeStamp: string
  generatedAt: string | null
  ai?: DayAiState | null
}

export interface CachedWeather {
  key: string
  cityId: string
  date: string
  snapshot: WeatherSnapshot
  fetchedAt: number
}

export interface BackupFile {
  app: 'daily-outfit'
  version: number
  exportedAt: string
  includesImages: boolean
  profile: PreferenceProfile
  items: Array<Omit<WardrobeItem, 'image'> & { image: string | null }>
  outfits: Outfit[]
  feedbacks: Feedback[]
}
