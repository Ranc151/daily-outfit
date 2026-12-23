import type { FeedbackType, SlotRole } from './models'

export const ROLE_LABEL: Record<SlotRole, string> = {
  outer: '外套',
  top: '上装',
  bottom: '下装',
  dress: '连衣裙',
  shoes: '鞋',
  accessory: '配饰',
}

export const FEEDBACK_TYPES: Array<{
  value: FeedbackType
  label: string
  hint: string
  needsItem: boolean
  tone: 'cold' | 'hot' | 'neutral'
}> = [
  { value: 'cold', label: '太冷', hint: '今天会加厚，目标保暖 +0.15', needsItem: false, tone: 'cold' },
  { value: 'hot', label: '太热', hint: '今天会减薄，目标保暖 −0.15', needsItem: false, tone: 'hot' },
  { value: 'occasion', label: '场合不对', hint: '今天的目标正式度上调一档', needsItem: false, tone: 'neutral' },
  { value: 'color', label: '不喜欢颜色', hint: '7 天内不再进主推', needsItem: true, tone: 'neutral' },
  { value: 'uncomfortable', label: '不舒服', hint: '7 天内不再进主推', needsItem: true, tone: 'neutral' },
  { value: 'unwanted', label: '不想穿这件', hint: '7 天内不再进主推', needsItem: true, tone: 'neutral' },
  { value: 'like', label: '喜欢这套', hint: '会记住这类偏好', needsItem: true, tone: 'neutral' },
]

export const FEEDBACK_LABEL: Record<FeedbackType, string> = Object.fromEntries(
  FEEDBACK_TYPES.map((t) => [t.value, t.label]),
) as Record<FeedbackType, string>
