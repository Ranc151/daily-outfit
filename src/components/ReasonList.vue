<script setup lang="ts">
import { ref } from 'vue'
import AppIcon from './AppIcon.vue'
import type { OutfitReason } from '../domain/models'

defineProps<{ reasons: OutfitReason[] }>()

const openIndex = ref<number | null>(null)

const EVIDENCE_LABEL: Record<string, string> = {
  tempDiff: '温差',
  apparentTemp: '体感',
  precipProbability: '降水概率',
  windLevel: '风级',
  uvIndex: '紫外线',
  transport: '出行方式',
  item: '单品',
  days: '未穿天数',
  tempBias: '温度偏移',
  feedbackCount: '反馈次数',
  targetWarmth: '目标保暖',
  actualWarmth: '实际保暖',
  targetLow: '目标下界',
  targetHigh: '目标上界',
  outer: '外套',
  shoeWaterResistance: '鞋防水',
  windproof: '防风',
}

const TRANSPORT_TEXT: Record<string, string> = {
  walk: '步行',
  bike: '骑行',
  transit: '公共交通',
  drive: '驾车',
}

const WATER_TEXT: Record<string, string> = {
  none: '无',
  slight: '轻微',
  waterproof: '防水',
}

function formatValue(key: string, value: number | string | boolean | null): string {
  if (value === null || value === undefined) return '—'
  if (key === 'transport' && typeof value === 'string') return TRANSPORT_TEXT[value] ?? value
  if (key === 'shoeWaterResistance' && typeof value === 'string') return WATER_TEXT[value] ?? value
  if (key === 'windproof') return value ? '是' : '否'
  if (key === 'precipProbability') return `${value}%`
  if (key === 'tempBias') return `${Number(value) > 0 ? '+' : ''}${value}°C`
  if (key === 'uvIndex' || key === 'windLevel') return String(value)
  return String(value)
}
</script>

<template>
  <ul class="reasons">
    <li
      v-for="(reason, index) in reasons"
      :key="`${reason.rule}-${index}`"
      class="reason"
      :class="{ 'is-open': openIndex === index }"
    >
      <button type="button" class="reason__row" @click="openIndex = openIndex === index ? null : index">
        <span class="reason__rule">{{ reason.rule }}</span>
        <span class="reason__text">{{ reason.text }}</span>
        <AppIcon name="chevron" :size="13" class="reason__chevron" />
      </button>
      <transition name="expand">
        <div v-if="openIndex === index" class="reason__evidence">
          <span v-for="(value, key) in reason.evidence" :key="key" class="reason__pill">
            {{ EVIDENCE_LABEL[key] ?? key }} · {{ formatValue(String(key), value) }}
          </span>
        </div>
      </transition>
    </li>
  </ul>
</template>

<style scoped>
.reasons {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
}

.reason {
  border-top: 1px dashed var(--line);
}

.reason__row {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  padding: 8px 2px;
  text-align: left;
}

.reason__rule {
  flex-shrink: 0;
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--olive-soft);
  color: var(--olive-deep);
  font-size: 10px;
  letter-spacing: 0.06em;
}

.reason__text {
  flex: 1;
  font-size: 13px;
  color: var(--ink-soft);
  line-height: 1.5;
}

.reason__chevron {
  color: var(--ink-faint);
  transition: transform 0.2s ease;
  flex-shrink: 0;
}

.reason.is-open .reason__chevron {
  transform: rotate(90deg);
}

.reason__evidence {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 0 2px 11px 34px;
}

.reason__pill {
  padding: 2px 8px;
  border-radius: 5px;
  background: var(--paper-deep);
  font-size: 11px;
  color: var(--ink-soft);
  font-variant-numeric: tabular-nums;
}

.expand-enter-active,
.expand-leave-active {
  transition: all 0.18s ease;
}

.expand-enter-from,
.expand-leave-to {
  opacity: 0;
  transform: translateY(-3px);
}
</style>
