<script setup lang="ts">
import { computed, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import { WEATHER_ICON, WEATHER_TEXT } from '../domain/catalog'
import type { WeatherSnapshot } from '../domain/models'

const props = defineProps<{
  snapshot: WeatherSnapshot | null
  cityName: string
  cityBadge: string
  stale: boolean
  degraded: boolean
  error: string | null
  ageLabel: string
  loading: boolean
  tomorrow: boolean
}>()

defineEmits<{ (e: 'open-city'): void; (e: 'refresh'): void }>()

const diff = computed(() =>
  props.snapshot ? Math.round(props.snapshot.tempMax - props.snapshot.tempMin) : 0,
)
const expanded = ref(false)
const hours = computed(() => props.snapshot?.hours ?? [])
const uvHours = computed(() => hours.value.filter((h) => h.uvIndex >= 6).map((h) => h.hour))
const icon = computed(() => (props.snapshot ? WEATHER_ICON[props.snapshot.weatherCode] : 'cloud'))
const text = computed(() =>
  props.snapshot ? WEATHER_TEXT[props.snapshot.weatherCode] ?? props.snapshot.weatherText : '',
)
</script>

<template>
  <section class="weather card">
    <div class="weather__head">
      <button class="weather__city" type="button" @click="$emit('open-city')">
        <AppIcon name="location" :size="15" />
        <span>{{ cityName || '选择城市' }}</span>
        <span class="weather__badge" v-if="cityBadge">{{ cityBadge }}</span>
        <AppIcon name="chevron" :size="13" />
      </button>
      <div class="weather__tags">
        <span v-if="tomorrow" class="chip">明天</span>
        <span v-if="degraded" class="chip chip--clay">季节性估算</span>
        <span v-else-if="stale" class="chip chip--clay">缓存</span>
      </div>
    </div>

    <div v-if="!snapshot" class="weather__loading">
      <div class="skeleton" style="width: 108px; height: 54px"></div>
      <div class="skeleton" style="width: 100%; height: 14px; margin-top: 16px"></div>
      <div class="skeleton" style="width: 80%; height: 14px; margin-top: 8px"></div>
    </div>

    <template v-else>
      <div class="weather__main">
        <div class="weather__now">
          <div class="weather__figure">
            <span class="weather__temp amount">{{ Math.round(snapshot.apparentTempAm) }}</span>
            <span class="weather__deg">°</span>
          </div>
          <div class="weather__cap">
            <span class="weather__label">出门体感</span>
            <span class="weather__text">
              <AppIcon :name="icon" :size="16" />
              {{ text }} · {{ Math.round(snapshot.tempMin) }}–{{ Math.round(snapshot.tempMax) }}°
            </span>
          </div>
        </div>
        <div class="weather__pm">
          <span class="weather__label">返程体感</span>
          <span class="weather__pm-value amount">{{ Math.round(snapshot.apparentTempPm) }}°</span>
          <span class="weather__diff">温差 {{ diff }}°</span>
        </div>
      </div>

      <div class="weather__meta">
        <div class="weather__meta-item">
          <AppIcon name="drop" :size="15" />
          <span>降水 {{ snapshot.precipProbability }}%</span>
        </div>
        <div class="weather__meta-item">
          <AppIcon name="wind" :size="15" />
          <span>风 {{ snapshot.windLevel }} 级</span>
        </div>
        <div class="weather__meta-item">
          <AppIcon name="uv-index" :size="15" />
          <span>紫外线 {{ snapshot.uvIndex }}</span>
        </div>
        <div class="weather__meta-item">
          <AppIcon name="humidity" :size="15" />
          <span>湿度 {{ snapshot.humidity }}%</span>
        </div>
      </div>

      <div class="weather__hours" v-if="expanded && hours.length">
        <div
          v-for="h in hours"
          :key="h.hour"
          class="weather__hour"
          :class="{ 'is-uv': h.uvIndex >= 6 }"
        >
          <span class="weather__hour-time">{{ h.hour }}时</span>
          <AppIcon :name="WEATHER_ICON[h.weatherCode]" :size="15" />
          <span class="weather__hour-temp">{{ Math.round(h.apparent) }}°</span>
          <span v-if="h.precipProbability >= 30" class="weather__hour-tag">
            {{ h.precipProbability }}%
          </span>
          <span v-else-if="h.uvIndex >= 6" class="weather__hour-tag weather__hour-tag--uv">
            UV{{ h.uvIndex }}
          </span>
        </div>
      </div>

      <div class="weather__foot">
        <span v-if="error" class="weather__warn">
          <AppIcon name="info" :size="13" />
          {{ error }}
        </span>
        <span v-else class="weather__time">{{ ageLabel }} · Open-Meteo</span>
        <div class="weather__foot-actions">
          <button
            v-if="hours.length"
            type="button"
            class="weather__refresh"
            :title="uvHours.length ? `紫外线较强时段 ${uvHours[0]}–${uvHours[uvHours.length - 1]} 时` : '逐时天气'"
            @click="expanded = !expanded"
          >
            逐时<AppIcon name="chevron" :size="12" :class="expanded ? 'is-up' : ''" />
          </button>
          <button type="button" class="weather__refresh" @click="$emit('refresh')">
            <AppIcon name="refresh" :size="13" />
            刷新
          </button>
        </div>
      </div>
    </template>
  </section>
</template>

<style scoped>
.weather {
  padding: 14px 16px 10px;
}

.weather__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.weather__city {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 13.5px;
  color: var(--ink-soft);
  padding: 4px 8px 4px 6px;
  border-radius: 999px;
  transition: background 0.16s ease;
}

.weather__city:hover {
  background: var(--paper-deep);
}

.weather__badge {
  font-size: 10.5px;
  padding: 1px 6px;
  border-radius: 5px;
  background: var(--olive-soft);
  color: var(--olive-deep);
}

.weather__tags {
  display: flex;
  gap: 6px;
}

.weather__main {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 14px;
  margin-top: 8px;
}

.weather__now {
  display: flex;
  align-items: flex-end;
  gap: 12px;
}

.weather__figure {
  display: flex;
  align-items: flex-start;
  line-height: 0.9;
}

.weather__temp {
  font-family: var(--font-display);
  font-size: 46px;
  font-weight: 500;
  letter-spacing: -0.03em;
}

.weather__deg {
  font-family: var(--font-display);
  font-size: 24px;
  margin-top: 6px;
  color: var(--ink-soft);
}

.weather__cap {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding-bottom: 7px;
}

.weather__label {
  font-size: 11px;
  letter-spacing: 0.14em;
  color: var(--ink-faint);
}

.weather__text {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 13px;
  color: var(--ink-soft);
}

.weather__pm {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  padding-bottom: 8px;
}

.weather__pm-value {
  font-family: var(--font-display);
  font-size: 22px;
}

.weather__diff {
  font-size: 11px;
  color: var(--ink-faint);
}

.weather__meta {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
  margin-top: 10px;
  padding-top: 9px;
  border-top: 1px dashed var(--line);
}

.weather__meta-item {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 11.5px;
  color: var(--ink-soft);
}

.weather__meta-item :deep(svg) {
  color: var(--olive);
  flex-shrink: 0;
}

.weather__foot-actions {
  display: inline-flex;
  align-items: center;
  gap: 12px;
}

.weather__refresh :deep(svg) {
  transition: transform 0.18s ease;
}

.weather__refresh :deep(svg.is-up) {
  transform: rotate(180deg);
}

.weather__hours {
  display: flex;
  gap: 8px;
  margin-top: 8px;
  padding-bottom: 4px;
  overflow-x: auto;
  scrollbar-width: none;
}

.weather__hours::-webkit-scrollbar {
  display: none;
}

.weather__hour {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  min-width: 46px;
  padding: 6px 4px;
  border-radius: 10px;
  background: var(--paper-deep);
  font-size: 11px;
  color: var(--ink-soft);
}

.weather__hour.is-uv {
  background: #f3e9d7;
}

.weather__hour-time {
  font-size: 10px;
  color: var(--ink-faint);
}

.weather__hour-temp {
  font-family: var(--font-display);
  font-size: 13px;
  color: var(--ink);
}

.weather__hour-tag {
  font-size: 9.5px;
  color: #5b6f8a;
}

.weather__hour-tag--uv {
  color: var(--clay);
}

.weather__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 8px;
  font-size: 11px;
  color: var(--ink-faint);
}

.weather__warn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--clay);
}

.weather__refresh {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--ink-soft);
  font-size: 11.5px;
}

.weather__loading {
  padding: 18px 0 8px;
}

@media (max-width: 380px) {
  .weather__temp {
    font-size: 46px;
  }

  .weather__meta {
    grid-template-columns: repeat(2, 1fr);
    row-gap: 8px;
  }
}
</style>
