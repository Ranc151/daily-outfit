<script setup lang="ts">
import { computed, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import {
  CATEGORIES,
  FITS,
  LENGTHS,
  MATERIALS,
  PATTERNS,
  SEASONS,
  WATER_RESISTANCE,
  subcategoriesOf,
} from '../domain/catalog'
import type {
  Category,
  Fit,
  GarmentLength,
  Material,
  Pattern,
  Season,
  WaterResistance,
} from '../domain/models'
import {
  COLOR_PRESETS,
  applyCategory,
  applySubcategory,
  confidenceOf,
  markManual,
  presetColor,
  type ItemDraft,
} from '../services/itemDraft'

const props = defineProps<{ draft: ItemDraft }>()

const expanded = ref(false)

const subs = computed(() => subcategoriesOf(props.draft.category))
const confidence = computed(() => confidenceOf(props.draft))
const showLength = computed(() => ['outer', 'bottom', 'dress'].includes(props.draft.category))

const WARMTH_LABEL = ['', '极薄', '薄', '常规', '偏厚', '厚']
const FORMALITY_LABEL = ['', '居家', '休闲', '智能休闲', '商务正式', '礼服']

function pickCategory(category: Category) {
  applyCategory(props.draft, category)
}

function pickSubcategory(value: string) {
  applySubcategory(props.draft, value)
}

function pickColor(name: string) {
  props.draft.color = presetColor(name)
}

function onWarmth(event: Event) {
  const value = Number((event.target as HTMLInputElement).value)
  props.draft.warmth = value
  markManual(props.draft, 'warmth')
}

function onFormality(event: Event) {
  const value = Number((event.target as HTMLInputElement).value)
  props.draft.formality = value
  markManual(props.draft, 'formality')
}

function toggleMaterial(material: Material) {
  const list = props.draft.materials
  props.draft.materials = list.includes(material)
    ? list.filter((m) => m !== material)
    : [...list, material]
}

function toggleSeason(season: Season) {
  const list = props.draft.seasons
  props.draft.seasons = list.includes(season) ? list.filter((s) => s !== season) : [...list, season]
  markManual(props.draft, 'seasons')
}

function pickWater(value: WaterResistance) {
  props.draft.waterResistance = value
  markManual(props.draft, 'waterResistance')
}

function pickFit(value: Fit) {
  props.draft.fit = value
  markManual(props.draft, 'fit')
}

function pickLength(value: GarmentLength) {
  props.draft.length = props.draft.length === value ? null : value
  markManual(props.draft, 'length')
}

function pickPattern(value: Pattern) {
  props.draft.pattern = value
}

function toggleWindproof() {
  props.draft.windproof = !props.draft.windproof
}
</script>

<template>
  <div class="form">
    <section class="block">
      <p class="block__label">类别 <span>必填</span></p>
      <div class="cats">
        <button
          v-for="category in CATEGORIES"
          :key="category.value"
          type="button"
          class="cat"
          :class="{ 'is-active': draft.category === category.value }"
          @click="pickCategory(category.value)"
        >
          {{ category.label }}
        </button>
      </div>
    </section>

    <section class="block">
      <p class="block__label">小类</p>
      <div class="chips">
        <button
          v-for="sub in subs"
          :key="sub.value"
          type="button"
          class="chip-btn"
          :class="{ 'is-active': draft.subcategory === sub.value }"
          @click="pickSubcategory(sub.value)"
        >
          {{ sub.label }}
        </button>
      </div>
    </section>

    <section class="block">
      <div class="block__head">
        <p class="block__label">颜色</p>
        <p class="block__hint">来自图片主色，可改</p>
      </div>
      <div class="color">
        <span
          class="color__preview"
          :style="{ background: `hsl(${draft.color.h} ${draft.color.s}% ${draft.color.l}%)` }"
        ></span>
        <span class="color__name">{{ draft.color.name }}</span>
        <span class="color__meta">{{ draft.color.neutral ? '中性色' : '点缀色' }}</span>
      </div>
      <div class="swatches">
        <button
          v-for="preset in COLOR_PRESETS"
          :key="preset.name"
          type="button"
          class="swatch"
          :class="{ 'is-active': draft.color.name === preset.name }"
          :title="preset.name"
          :style="{ background: `hsl(${preset.h} ${preset.s}% ${preset.l}%)` }"
          @click="pickColor(preset.name)"
        >
          <AppIcon v-if="draft.color.name === preset.name" name="check" :size="12" />
        </button>
      </div>
    </section>

    <button type="button" class="more" @click="expanded = !expanded">
      <AppIcon name="sparkle" :size="14" />
      更多属性（可选）
      <span class="more__state">{{ expanded ? '收起' : '厚度 / 材质 / 季节 / 正式度' }}</span>
      <AppIcon name="chevron" :size="13" :class="['more__chev', { 'is-open': expanded }]" />
    </button>

    <transition name="expand">
      <div v-if="expanded" class="attrs">
        <section class="block">
          <div class="block__head">
            <p class="block__label">厚度</p>
            <span class="value">{{ draft.warmth }} · {{ WARMTH_LABEL[Math.round(draft.warmth)] }}</span>
          </div>
          <input
            class="range"
            type="range"
            min="1"
            max="5"
            step="0.5"
            :value="draft.warmth"
            @input="onWarmth"
          />
          <div class="range__scale">
            <span>1 极薄</span><span>3 常规</span><span>5 厚</span>
          </div>
        </section>

        <section class="block">
          <p class="block__label">材质</p>
          <div class="chips">
            <button
              v-for="material in MATERIALS"
              :key="material.value"
              type="button"
              class="chip-btn"
              :class="{ 'is-active': draft.materials.includes(material.value) }"
              @click="toggleMaterial(material.value)"
            >
              {{ material.label }}
            </button>
          </div>
        </section>

        <section class="block">
          <p class="block__label">季节</p>
          <div class="chips">
            <button
              v-for="season in SEASONS"
              :key="season.value"
              type="button"
              class="chip-btn"
              :class="{ 'is-active': draft.seasons.includes(season.value) }"
              @click="toggleSeason(season.value)"
            >
              {{ season.label }}
            </button>
            <span class="block__hint" v-if="!draft.seasons.length">不限季节</span>
          </div>
        </section>

        <section class="block">
          <div class="block__head">
            <p class="block__label">正式度</p>
            <span class="value">{{ FORMALITY_LABEL[Math.round(draft.formality)] }}</span>
          </div>
          <input
            class="range"
            type="range"
            min="1"
            max="5"
            step="0.5"
            :value="draft.formality"
            @input="onFormality"
          />
          <div class="range__scale">
            <span>居家</span><span>智能休闲</span><span>礼服</span>
          </div>
        </section>

        <section class="block">
          <p class="block__label">防水</p>
          <div class="chips">
            <button
              v-for="option in WATER_RESISTANCE"
              :key="option.value"
              type="button"
              class="chip-btn"
              :class="{ 'is-active': draft.waterResistance === option.value }"
              @click="pickWater(option.value)"
            >
              {{ option.label }}
            </button>
            <button
              type="button"
              class="chip-btn"
              :class="{ 'is-active': draft.windproof }"
              @click="toggleWindproof"
            >
              防风
            </button>
          </div>
        </section>

        <section class="block">
          <p class="block__label">版型</p>
          <div class="chips">
            <button
              v-for="option in FITS"
              :key="option.value"
              type="button"
              class="chip-btn"
              :class="{ 'is-active': draft.fit === option.value }"
              @click="pickFit(option.value)"
            >
              {{ option.label }}
            </button>
          </div>
        </section>

        <section v-if="showLength" class="block">
          <p class="block__label">长度</p>
          <div class="chips">
            <button
              v-for="option in LENGTHS"
              :key="option.value"
              type="button"
              class="chip-btn"
              :class="{ 'is-active': draft.length === option.value }"
              @click="pickLength(option.value)"
            >
              {{ option.label }}
            </button>
          </div>
        </section>

        <section class="block">
          <p class="block__label">图案</p>
          <div class="chips">
            <button
              v-for="option in PATTERNS"
              :key="option.value"
              type="button"
              class="chip-btn"
              :class="{ 'is-active': draft.pattern === option.value }"
              @click="pickPattern(option.value)"
            >
              {{ option.label }}
            </button>
          </div>
        </section>
      </div>
    </transition>

    <p class="confidence">
      <AppIcon name="info" :size="12" />
      属性已确认 {{ Math.round(confidence * 100) }}%
      <span v-if="confidence < 1">· 展开补充厚度与防水，推荐会更准</span>
    </p>
  </div>
</template>

<style scoped>
.form {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.block__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}

.block__label {
  font-size: 12px;
  letter-spacing: 0.1em;
  color: var(--ink-faint);
  margin-bottom: 8px;
}

.block__label span {
  color: var(--clay);
  font-size: 10px;
  letter-spacing: 0.04em;
}

.block__hint {
  font-size: 10.5px;
  color: var(--ink-faint);
}

.cats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 7px;
}

.cat {
  padding: 12px 4px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: var(--card);
  font-size: 13px;
  color: var(--ink-soft);
  transition:
    background 0.16s ease,
    color 0.16s ease,
    border-color 0.16s ease;
}

.cat.is-active {
  background: var(--olive);
  border-color: var(--olive);
  color: #faf7ee;
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

.chip-btn {
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid var(--line);
  font-size: 12px;
  color: var(--ink-soft);
  transition:
    background 0.16s ease,
    border-color 0.16s ease,
    color 0.16s ease;
}

.chip-btn.is-active {
  background: var(--olive-soft);
  border-color: var(--olive);
  color: var(--olive-deep);
}

.color {
  display: flex;
  align-items: center;
  gap: 9px;
  margin-bottom: 9px;
}

.color__preview {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  border: 2px solid #fff;
  box-shadow: 0 0 0 1px var(--line-strong);
}

.color__name {
  font-size: 14px;
}

.color__meta {
  font-size: 10.5px;
  color: var(--ink-faint);
}

.swatches {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}

.swatch {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  border: 2px solid #fff;
  box-shadow: 0 0 0 1px var(--line-strong);
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  transition: transform 0.14s ease;
}

.swatch:hover {
  transform: scale(1.08);
}

.swatch.is-active {
  box-shadow: 0 0 0 2px var(--ink);
}

.more {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 11px 13px;
  border-radius: 12px;
  background: var(--paper-deep);
  font-size: 12.5px;
  color: var(--ink-soft);
}

.more__state {
  margin-left: auto;
  font-size: 10.5px;
  color: var(--ink-faint);
}

.more__chev {
  transition: transform 0.2s ease;
}

.more__chev.is-open {
  transform: rotate(90deg);
}

.attrs {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 4px 2px 0;
}

.value {
  font-size: 12px;
  color: var(--olive-deep);
}

.range {
  width: 100%;
  accent-color: var(--olive);
}

.range__scale {
  display: flex;
  justify-content: space-between;
  margin-top: 2px;
  font-size: 9.5px;
  color: var(--ink-faint);
}

.confidence {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 10.5px;
  color: var(--ink-faint);
}

.expand-enter-active,
.expand-leave-active {
  transition: all 0.2s ease;
}

.expand-enter-from,
.expand-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
