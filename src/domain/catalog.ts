import type {
  Category,
  ColorInfo,
  Fit,
  GarmentLength,
  Material,
  Occasion,
  Pattern,
  Season,
  Transport,
  WaterResistance,
} from './models'

export interface SubcategoryMeta {
  value: string
  label: string
  category: Category
  warmth: number
  formality: number
  waterResistance: WaterResistance
  length?: GarmentLength | null
}

export const CATEGORIES: Array<{ value: Category; label: string; short: string }> = [
  { value: 'outer', label: '外套', short: '外' },
  { value: 'top', label: '上装', short: '上' },
  { value: 'bottom', label: '下装', short: '下' },
  { value: 'dress', label: '连衣裙', short: '裙' },
  { value: 'shoes', label: '鞋', short: '鞋' },
  { value: 'bag', label: '包', short: '包' },
  { value: 'accessory', label: '配饰', short: '饰' },
]

export const SUBCATEGORIES: SubcategoryMeta[] = [
  { value: 'coat', label: '大衣', category: 'outer', warmth: 4, formality: 4, waterResistance: 'slight', length: 'long' },
  { value: 'down', label: '羽绒服', category: 'outer', warmth: 5, formality: 3, waterResistance: 'slight', length: 'short' },
  { value: 'trench', label: '风衣', category: 'outer', warmth: 3, formality: 3.5, waterResistance: 'slight', length: 'knee' },
  { value: 'blazer', label: '西装外套', category: 'outer', warmth: 3, formality: 4, waterResistance: 'none', length: 'short' },
  { value: 'jacket', label: '夹克', category: 'outer', warmth: 3, formality: 2.5, waterResistance: 'slight', length: 'short' },
  { value: 'denimJacket', label: '牛仔外套', category: 'outer', warmth: 3, formality: 2.5, waterResistance: 'none', length: 'short' },
  { value: 'cardigan', label: '开衫', category: 'outer', warmth: 3, formality: 3, waterResistance: 'none', length: 'short' },

  { value: 'tee', label: 'T恤', category: 'top', warmth: 2, formality: 2, waterResistance: 'none' },
  { value: 'shirt', label: '衬衫', category: 'top', warmth: 2, formality: 3.5, waterResistance: 'none' },
  { value: 'hoodie', label: '卫衣', category: 'top', warmth: 3, formality: 2, waterResistance: 'none' },
  { value: 'knit', label: '针织衫', category: 'top', warmth: 3.5, formality: 3, waterResistance: 'none' },
  { value: 'vest', label: '背心', category: 'top', warmth: 1, formality: 2, waterResistance: 'none' },
  { value: 'longSleeve', label: '长袖T', category: 'top', warmth: 2.5, formality: 2.5, waterResistance: 'none' },

  { value: 'jeans', label: '牛仔裤', category: 'bottom', warmth: 2.5, formality: 2.5, waterResistance: 'none', length: 'long' },
  { value: 'trousers', label: '西裤', category: 'bottom', warmth: 2.5, formality: 4, waterResistance: 'none', length: 'long' },
  { value: 'pants', label: '长裤', category: 'bottom', warmth: 2.5, formality: 3, waterResistance: 'none', length: 'long' },
  { value: 'skirt', label: '半裙', category: 'bottom', warmth: 2, formality: 3, waterResistance: 'none', length: 'knee' },
  { value: 'shorts', label: '短裤', category: 'bottom', warmth: 1.5, formality: 2, waterResistance: 'none', length: 'short' },
  { value: 'fleecePants', label: '加绒裤', category: 'bottom', warmth: 4, formality: 3, waterResistance: 'none', length: 'long' },
  { value: 'wideLeg', label: '阔腿裤', category: 'bottom', warmth: 2.5, formality: 3, waterResistance: 'none', length: 'long' },

  { value: 'dress', label: '连衣裙', category: 'dress', warmth: 2.5, formality: 3, waterResistance: 'none', length: 'knee' },
  { value: 'longDress', label: '长裙', category: 'dress', warmth: 2.5, formality: 3, waterResistance: 'none', length: 'long' },
  { value: 'knitDress', label: '针织连衣裙', category: 'dress', warmth: 3, formality: 3, waterResistance: 'none', length: 'knee' },

  { value: 'sneakers', label: '运动鞋', category: 'shoes', warmth: 2.5, formality: 2, waterResistance: 'none' },
  { value: 'loafers', label: '乐福鞋', category: 'shoes', warmth: 3, formality: 4, waterResistance: 'none' },
  { value: 'leatherShoes', label: '皮鞋', category: 'shoes', warmth: 3, formality: 4, waterResistance: 'slight' },
  { value: 'boots', label: '靴子', category: 'shoes', warmth: 3.5, formality: 3.5, waterResistance: 'slight' },
  { value: 'heels', label: '高跟鞋', category: 'shoes', warmth: 2, formality: 4, waterResistance: 'none' },
  { value: 'sandals', label: '凉鞋', category: 'shoes', warmth: 1, formality: 2, waterResistance: 'none' },
  { value: 'slippers', label: '拖鞋', category: 'shoes', warmth: 1, formality: 1.5, waterResistance: 'none' },

  { value: 'tote', label: '托特包', category: 'bag', warmth: 1, formality: 3, waterResistance: 'none' },
  { value: 'backpack', label: '双肩包', category: 'bag', warmth: 1, formality: 2, waterResistance: 'slight' },
  { value: 'crossbody', label: '斜挎包', category: 'bag', warmth: 1, formality: 3, waterResistance: 'none' },

  { value: 'cap', label: '帽子', category: 'accessory', warmth: 1, formality: 2, waterResistance: 'none' },
  { value: 'scarf', label: '围巾', category: 'accessory', warmth: 4, formality: 3, waterResistance: 'none' },
  { value: 'belt', label: '腰带', category: 'accessory', warmth: 1, formality: 3, waterResistance: 'none' },
  { value: 'sunglasses', label: '墨镜', category: 'accessory', warmth: 1, formality: 3, waterResistance: 'none' },
]

export const SUBCATEGORY_MAP: Record<string, SubcategoryMeta> = Object.fromEntries(
  SUBCATEGORIES.map((s) => [s.value, s]),
)

export function subcategoriesOf(category: Category): SubcategoryMeta[] {
  return SUBCATEGORIES.filter((s) => s.category === category)
}

export function subcategoryLabel(value: string): string {
  return SUBCATEGORY_MAP[value]?.label ?? value
}

export const MATERIALS: Array<{ value: Material; label: string }> = [
  { value: 'cotton', label: '棉' },
  { value: 'linen', label: '麻' },
  { value: 'wool', label: '羊毛' },
  { value: 'cashmere', label: '羊绒' },
  { value: 'silk', label: '真丝' },
  { value: 'polyester', label: '涤纶' },
  { value: 'nylon', label: '尼龙' },
  { value: 'leather', label: '皮革' },
  { value: 'down', label: '羽绒' },
  { value: 'denim', label: '牛仔' },
  { value: 'knit', label: '针织' },
  { value: 'blend', label: '混纺' },
]

export const MATERIAL_LABEL: Record<string, string> = Object.fromEntries(
  MATERIALS.map((m) => [m.value, m.label]),
)

export const PATTERNS: Array<{ value: Pattern; label: string }> = [
  { value: 'solid', label: '纯色' },
  { value: 'stripe', label: '条纹' },
  { value: 'check', label: '格纹' },
  { value: 'print', label: '印花' },
  { value: 'block', label: '拼色' },
]

export const SEASONS: Array<{ value: Season; label: string }> = [
  { value: 'spring', label: '春' },
  { value: 'summer', label: '夏' },
  { value: 'autumn', label: '秋' },
  { value: 'winter', label: '冬' },
]

export const WATER_RESISTANCE: Array<{ value: WaterResistance; label: string }> = [
  { value: 'none', label: '无' },
  { value: 'slight', label: '轻微' },
  { value: 'waterproof', label: '防水' },
]

export const FITS: Array<{ value: Fit; label: string }> = [
  { value: 'slim', label: '修身' },
  { value: 'regular', label: '常规' },
  { value: 'loose', label: '宽松' },
]

export const LENGTHS: Array<{ value: GarmentLength; label: string }> = [
  { value: 'short', label: '短' },
  { value: 'knee', label: '及膝' },
  { value: 'long', label: '长' },
]

export const TRANSPORTS: Array<{ value: Transport; label: string; hint: string; adjust: number }> =
  [
    { value: 'walk', label: '步行', hint: '+1.2° 持续走动产热', adjust: 1.2 },
    { value: 'bike', label: '骑行', hint: '+2.5° 踩踏产热，注意风与安全', adjust: 2.5 },
    { value: 'transit', label: '公共交通', hint: '+0.5° 站台与车厢冷热交替', adjust: 0.5 },
    { value: 'drive', label: '驾车', hint: '±0° 车库到车库', adjust: 0 },
  ]

export const TRANSPORT_LABEL: Record<Transport, string> = {
  walk: '步行',
  bike: '骑行',
  transit: '公共交通',
  drive: '驾车',
}

export const OCCASIONS: Array<{ value: Occasion; label: string; formality: number }> = [
  { value: 'workday', label: '日常', formality: 3 },
  { value: 'casual', label: '周末', formality: 2 },
  { value: 'formal', label: '有正式场合', formality: 4 },
]

export const OCCASION_LABEL: Record<Occasion, string> = {
  workday: '日常',
  casual: '周末',
  formal: '正式场合',
}

export const STATUS_LABEL: Record<string, string> = {
  draft: '草稿',
  active: '在用',
  stored: '换季收纳',
  retired: '停用',
}

const NEUTRAL_NAMES = new Set(['黑', '白', '灰', '浅灰', '深灰', '米', '驼', '卡其', '棕', '藏青'])

/** 由 HSL 得到中文色名与中性色判定（PRD：S < 12 视为中性色） */
export function classifyColor(h: number, s: number, l: number): ColorInfo {
  const hue = ((h % 360) + 360) % 360
  let name = '灰'
  if (l <= 12) name = '黑'
  else if (l >= 93 && s < 18) name = '白'
  else if (s < 10) name = l > 70 ? '浅灰' : l < 35 ? '深灰' : '灰'
  else if (hue < 15 || hue >= 345) name = l < 35 ? '深红' : '红'
  else if (hue < 45) {
    if (l < 30) name = '棕'
    else if (l < 62) name = s < 40 ? '驼' : '棕'
    else name = s < 35 ? '米' : '橙'
  } else if (hue < 70) name = s < 35 && l > 55 ? '卡其' : '黄'
  else if (hue < 160) name = s < 22 ? '灰绿' : '绿'
  else if (hue < 200) name = '青'
  else if (hue < 250) {
    if (l < 32) name = '藏青'
    else name = '蓝'
  } else if (hue < 290) name = '紫'
  else if (hue < 330) name = '紫红'
  else name = '粉'
  return { name, h: Math.round(hue), s: Math.round(s), l: Math.round(l), neutral: NEUTRAL_NAMES.has(name) || s < 12 }
}

export function seasonOf(date: string): Season {
  const month = Number(date.slice(5, 7))
  if (month >= 3 && month <= 5) return 'spring'
  if (month >= 6 && month <= 8) return 'summer'
  if (month >= 9 && month <= 11) return 'autumn'
  return 'winter'
}

/** 四季通用的小类：季节只做排除不打分，缺失时不排除 */
const FOUR_SEASON = new Set(['shirt', 'jeans', 'trousers', 'pants', 'sneakers', 'loafers', 'tote', 'crossbody'])

export function defaultSeasons(subcategory: string, warmth: number): Season[] {
  if (FOUR_SEASON.has(subcategory)) return []
  if (warmth <= 2) return ['summer']
  if (warmth <= 3) return ['spring', 'autumn']
  return ['winter']
}

export function inferWaterResistance(materials: Material[], subcategory: string): WaterResistance {
  const meta = SUBCATEGORY_MAP[subcategory]
  if (materials.includes('leather') || materials.includes('nylon') || subcategory === 'trench') {
    return 'slight'
  }
  if (meta?.category === 'shoes' && materials.some((m) => ['leather', 'nylon'].includes(m))) {
    return 'slight'
  }
  return meta?.waterResistance ?? 'none'
}

export function defaultLength(category: Category): GarmentLength | null {
  if (category === 'outer') return 'short'
  if (category === 'bottom' || category === 'dress') return 'knee'
  return null
}

export function itemDisplayName(input: {
  name?: string
  colors: ColorInfo[]
  subcategory: string
}): string {
  const color = input.colors[0]?.name ?? ''
  const sub = subcategoryLabel(input.subcategory)
  const base = input.name?.trim()
  if (base) return base
  return `${color}${sub}`.trim() || sub
}

export const WEATHER_TEXT: Record<string, string> = {
  clear: '晴',
  cloudy: '多云',
  overcast: '阴',
  fog: '雾',
  rain: '雨',
  snow: '雪',
}

export const WEATHER_ICON: Record<string, string> = {
  clear: 'sun',
  cloudy: 'cloud-sun',
  overcast: 'cloud',
  fog: 'fog',
  rain: 'rain',
  snow: 'snow',
}

export function formatDateCN(date: string): string {
  const [, m, d] = date.split('-')
  return `${Number(m)} 月 ${Number(d)} 日`
}

export function weekdayCN(date: string): string {
  const names = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
  const [y, m, d] = date.split('-').map(Number)
  return names[new Date(y, m - 1, d).getDay()]
}

export function todayString(): string {
  const now = new Date()
  const offset = now.getTimezoneOffset() * 60000
  return new Date(now.getTime() - offset).toISOString().slice(0, 10)
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const next = new Date(y, m - 1, d + days)
  const offset = next.getTimezoneOffset() * 60000
  return new Date(next.getTime() - offset).toISOString().slice(0, 10)
}

export function daysBetween(from: string, to: string): number {
  const [y1, m1, d1] = from.split('-').map(Number)
  const [y2, m2, d2] = to.split('-').map(Number)
  const a = Date.UTC(y1, m1 - 1, d1)
  const b = Date.UTC(y2, m2 - 1, d2)
  return Math.round((b - a) / 86400000)
}

export function clockNow(): string {
  const now = new Date()
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
}

export function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
}
