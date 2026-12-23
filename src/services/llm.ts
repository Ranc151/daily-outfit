import type { LlmConfig, WardrobeItem } from '../domain/models'
import type { GeneratedOutfit } from '../recommend/types'
import { postJson } from './http'

export interface LlmChoice {
  /** 1-based 候选序号 */
  index: number
  reasons: string[]
  confidence: number
}

export interface LlmPreset {
  id: string
  label: string
  baseUrl: string
  model: string
  /** 官方的 OpenAI 兼容说明地址，方便核对 */
  docs: string
}

/**
 * 常用平台的 OpenAI 兼容预设。只包含公开的接口地址与模型名，不包含任何 Key。
 * 信息核对时间：2026-12，来源见 docs 字段。
 */
export const LLM_PRESETS: LlmPreset[] = [
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    docs: 'https://platform.openai.com/docs/api-reference',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com',
    model: 'deepseek-flash',
    docs: 'https://api-docs.deepseek.com/',
  },
  {
    id: 'minimax-cn',
    label: 'MiniMax（国内）',
    baseUrl: 'https://api.minimax.cn/v1',
    model: 'MiniMax-M3',
    docs: 'https://platform.minimaxi.com/docs/api-reference/text-openai-api',
  },
  {
    id: 'minimax-intl',
    label: 'MiniMax（国际）',
    baseUrl: 'https://api.minimax.io/v1',
    model: 'MiniMax-M4',
    docs: 'https://platform.minimax.io/docs/api-reference/text-openai-api',
  },
]

export interface LlmRequestInput {
  date: string
  city: string
  transport: string
  occasion: string
  weather: {
    apparentTempAm: number
    apparentTempPm: number
    tempMax: number
    tempMin: number
    precipProbability: number
    windLevel: number
    uvIndex: number
    weatherText: string
  }
  profile: {
    tempBias: number
    favoriteColors: string[]
    favoriteMaterials: string[]
  }
  shortlist: GeneratedOutfit[]
  wardrobe: WardrobeItem[]
}

const TRANSPORT_LABEL: Record<string, string> = {
  walk: '步行',
  bike: '骑行',
  transit: '公共交通',
  drive: '驾车',
}

const OCCASION_LABEL: Record<string, string> = {
  workday: '工作日',
  casual: '周末休闲',
  formal: '有正式场合',
}

const ROLE_LABEL: Record<string, string> = {
  outer: '外套',
  top: '上装',
  bottom: '下装',
  dress: '连衣裙',
  shoes: '鞋',
  accessory: '配饰',
}

const MATERIAL_LABEL: Record<string, string> = {
  cotton: '棉',
  linen: '麻',
  wool: '羊毛',
  cashmere: '羊绒',
  silk: '真丝',
  polyester: '涤纶',
  nylon: '尼龙',
  leather: '皮革',
  down: '羽绒',
  denim: '牛仔',
  knit: '针织',
  blend: '混纺',
}

function describeItems(outfit: GeneratedOutfit, byId: Map<string, WardrobeItem>): string {
  return outfit.items
    .map((ref) => {
      const item = byId.get(ref.itemId)
      if (!item) return `${ROLE_LABEL[ref.slotRole] ?? ref.slotRole}：未知单品`
      const color = item.colors[0]?.name ?? '未标颜色'
      const materials = item.materials.map((m) => MATERIAL_LABEL[m] ?? m).join('/') || '材质未填'
      const water =
        item.waterResistance === 'waterproof' ? '防水' : item.waterResistance === 'slight' ? '轻微防水' : '不防水'
      return `${ROLE_LABEL[ref.slotRole] ?? ref.slotRole}：${item.name}（${color}，${materials}，保暖${item.warmth}/5，正式度${item.formality}/5，${water}）`
    })
    .join('；')
}

/** 组装提示词：只给候选，要求模型在候选中选一套并解释 */
export function buildLlmMessages(input: LlmRequestInput): Array<{ role: string; content: string }> {
  const byId = new Map(input.wardrobe.map((item) => [item.id, item]))
  const candidateLines = input.shortlist.map((outfit, index) => {
    const score = Math.round(outfit.score * 100)
    return `${index + 1}. 适配度 ${score}｜${describeItems(outfit, byId)}`
  })
  const weather = input.weather
  const system =
    '你是一位务实的通勤穿搭顾问。你只能从给定的候选搭配中挑选一套，绝不能新增、删除或替换任何单品，也不能编造候选之外的衣物。' +
    '请结合体感温度、降水、风、出行方式与场合做判断，用中文给出 1-3 条简短理由，每条不超过 32 个字，理由要引用具体天气或通勤条件。' +
    '只输出一个 JSON 对象，格式为 {"pick": 1, "reasons": ["理由1", "理由2"]}，其中 pick 是候选序号（从 1 开始）。'
  const user = [
    `日期：${input.date}，城市：${input.city}，天气：${weather.weatherText}`,
    `体感：出门 ${weather.apparentTempAm}°，返程 ${weather.apparentTempPm}°，气温 ${Math.round(weather.tempMin)}–${Math.round(weather.tempMax)}°`,
    `降水概率：${weather.precipProbability}%，风：${weather.windLevel} 级，紫外线：${weather.uvIndex}`,
    `出行方式：${TRANSPORT_LABEL[input.transport] ?? input.transport}，场景：${OCCASION_LABEL[input.occasion] ?? input.occasion}`,
    `个人偏好：温度偏移 ${input.profile.tempBias > 0 ? '+' : ''}${input.profile.tempBias}°，偏好色 ${input.profile.favoriteColors.join('、') || '无'}，偏好材质 ${input.profile.favoriteMaterials.join('、') || '无'}`,
    '',
    '候选搭配（只能从中选择一套）：',
    ...candidateLines,
    '',
    '请选择最适合今天的一套，并按指定 JSON 输出。',
  ].join('\n')
  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ]
}

function extractContent(payload: unknown): string {
  const choice = (payload as { choices?: Array<{ message?: { content?: unknown } }> })?.choices?.[0]
  const content = choice?.message?.content
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === 'string' ? part : (part as { text?: string })?.text ?? ''))
      .join('')
  }
  throw new Error('大模型没有返回内容')
}

/** 解析并校验模型输出：必须是合法 JSON、序号在范围内、理由 1-3 条 */
export function parseLlmReply(text: string, count: number): LlmChoice {
  const cleaned = text
    .replace(/^```(?:json)?/i, '')
    .replace(/```$/i, '')
    .trim()
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start < 0 || end <= start) throw new Error('大模型输出不是 JSON')
  let parsed: unknown
  try {
    parsed = JSON.parse(cleaned.slice(start, end + 1))
  } catch {
    throw new Error('大模型输出 JSON 解析失败')
  }
  const record = parsed as { pick?: unknown; reasons?: unknown; confidence?: unknown }
  const rawPick =
    typeof record.pick === 'number'
      ? record.pick
      : typeof record.pick === 'string'
        ? Number(record.pick.replace(/[^\d]/g, ''))
        : NaN
  if (!Number.isInteger(rawPick) || rawPick < 1 || rawPick > count) {
    throw new Error(`大模型返回的候选序号无效（${String(record.pick)}）`)
  }
  const reasons = Array.isArray(record.reasons)
    ? record.reasons
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.trim())
        .filter(Boolean)
        .slice(0, 3)
        .map((item) => (item.length > 40 ? `${item.slice(0, 40)}…` : item))
    : []
  if (!reasons.length) throw new Error('大模型没有给出理由')
  const confidence =
    typeof record.confidence === 'number' && Number.isFinite(record.confidence)
      ? Math.min(1, Math.max(0, record.confidence))
      : 0.7
  return { index: rawPick, reasons, confidence }
}

/** 调用 OpenAI 兼容接口选一套搭配；失败抛出，由调用方降级 */
export async function chooseOutfitWithLlm(
  config: LlmConfig,
  input: LlmRequestInput,
  timeoutMs = 9000,
): Promise<LlmChoice> {
  const base = config.baseUrl.trim().replace(/\/+$/, '')
  if (!/^https?:\/\//.test(base)) throw new Error('Base URL 需要以 http(s):// 开头')
  const url = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`
  const payload = await postJson<unknown>(
    url,
    {
      model: config.model,
      messages: buildLlmMessages(input),
      temperature: 0.4,
      max_tokens: 400,
    },
    {
      headers: { authorization: `Bearer ${config.apiKey}` },
      timeoutMs,
    },
  )
  const content = extractContent(payload)
  const choice = parseLlmReply(content, input.shortlist.length)
  return choice
}

/** 测试连接：发一条最小请求，确认 Base URL / Key / 模型可用 */
export async function testLlmConnection(config: LlmConfig, timeoutMs = 9000): Promise<string> {
  const base = config.baseUrl.trim().replace(/\/+$/, '')
  if (!/^https?:\/\//.test(base)) throw new Error('Base URL 需要以 http(s):// 开头')
  const url = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`
  const payload = await postJson<unknown>(
    url,
    { model: config.model, messages: [{ role: 'user', content: '回复"ok"两个字符即可' }], max_tokens: 10 },
    { headers: { authorization: `Bearer ${config.apiKey}` }, timeoutMs },
  )
  const content = extractContent(payload)
  return content.slice(0, 30) || 'ok'
}
