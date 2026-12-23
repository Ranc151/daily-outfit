<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    name: string
    size?: number | string
    strokeWidth?: number
  }>(),
  { size: 20, strokeWidth: 1.7 },
)

interface IconDef {
  paths: string[]
  circles?: Array<{ cx: number; cy: number; r: number }>
  rects?: Array<{ x: number; y: number; w: number; h: number; rx: number }>
  dots?: Array<{ cx: number; cy: number; r: number }>
}

const ICONS: Record<string, IconDef> = {
  today: {
    paths: ['M12 7.2a4.8 4.8 0 1 0 0 9.6 4.8 4.8 0 0 0 0-9.6Z'],
    circles: [],
    dots: [],
  },
  sun: {
    paths: [
      'M12 4.6a5.4 5.4 0 1 0 0 10.8 5.4 5.4 0 0 0 0-10.8Z',
      'M12 1.9v2.1M12 16v2.1M1.9 12H4M20 12h2.1M4.9 4.9l1.5 1.5M17.6 17.6l1.5 1.5M19.1 4.9l-1.5 1.5M6.4 17.6l-1.5 1.5',
    ],
  },
  'cloud-sun': {
    paths: [
      'M6.4 5.4a3.6 3.6 0 1 0 0 7.2',
      'M6.4 1.6v1.5M1.6 5.4h1.5M2.9 1.9l1 1',
      'M9.6 19.6h8.2a3.4 3.4 0 0 0 .5-6.8A4.6 4.6 0 0 0 9.5 11a3.7 3.7 0 0 0 .1 8.6Z',
    ],
  },
  cloud: {
    paths: ['M7 18.4h10a3.8 3.8 0 0 0 .6-7.6A5.2 5.2 0 0 0 7.1 9.6 4.2 4.2 0 0 0 7 18.4Z'],
  },
  rain: {
    paths: [
      'M7 15.4h10a3.8 3.8 0 0 0 .6-7.6A5.2 5.2 0 0 0 7.1 6.6 4.2 4.2 0 0 0 7 15.4Z',
      'M8.4 19.4l-.9 2M12.4 19.4l-.9 2M16.4 19.4l-.9 2',
    ],
  },
  snow: {
    paths: [
      'M7 14.8h10a3.8 3.8 0 0 0 .6-7.6A5.2 5.2 0 0 0 7.1 6 4.2 4.2 0 0 0 7 14.8Z',
      'M8.6 18.2v3M7.3 19.7h2.6M15.4 18.2v3M14.1 19.7h2.6',
    ],
  },
  fog: {
    paths: ['M4 9.6h13.4M4 13.6h16M4 17.6h11.6'],
  },
  wind: {
    paths: ['M3 8.4h10.6a2.8 2.8 0 1 0-2.8-2.8', 'M3 12.4h15', 'M3 16.4h8.6a2.8 2.8 0 1 1-2.8 2.8'],
  },
  drop: {
    paths: ['M12 3.2s5.4 6 5.4 10a5.4 5.4 0 0 1-10.8 0c0-4 5.4-10 5.4-10Z'],
  },
  'uv-index': {
    paths: ['M12 5.4a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z', 'M12 2v1.6M12 20.4V22M2 12h1.6M20.4 12H22'],
  },
  humidity: {
    paths: ['M12 3.6s5 5.6 5 9.2a5 5 0 0 1-10 0c0-3.6 5-9.2 5-9.2Z', 'M9.4 14.4a2.6 2.6 0 0 0 2.6 2.4'],
  },
  walk: {
    paths: ['M13 6.4l-1.6 4.2 2.2 2.4-.8 5.6', 'M10.4 12.6L8 18.4', 'M13.6 10.6l3 2.2 1.4 4.4'],
    circles: [{ cx: 14.4, cy: 4.4, r: 1.8 }],
  },
  bike: {
    paths: ['M6.6 18.6a3.4 3.4 0 1 0 0-6.8 3.4 3.4 0 0 0 0 6.8Z', 'M17.4 18.6a3.4 3.4 0 1 0 0-6.8 3.4 3.4 0 0 0 0 6.8Z', 'M6.6 15.2l3.4-5.6h4l3.4 5.6', 'M9.4 9.6h5.4', 'M13.4 7.2h3'],
  },
  transit: {
    rects: [{ x: 5, y: 3.6, w: 14, h: 12.4, rx: 3 }],
    paths: ['M5 11.4h14', 'M8.4 16l-1.6 4M15.6 16l1.6 4'],
    dots: [
      { cx: 9, cy: 13.8, r: 0.7 },
      { cx: 15, cy: 13.8, r: 0.7 },
    ],
  },
  drive: {
    paths: ['M4.4 15.6l1.4-4.8h12.4l1.4 4.8', 'M3.6 15.6h16.8v3.2H3.6z', 'M6.4 18.8v1.4M17.6 18.8v1.4'],
    circles: [
      { cx: 7.4, cy: 17.2, r: 0.8 },
      { cx: 16.6, cy: 17.2, r: 0.8 },
    ],
  },
  wardrobe: {
    paths: ['M4 4.4h16v15.2H4z', 'M12 4.4v15.2', 'M7.6 9.6v2.6M16.4 9.6v2.6'],
  },
  hanger: {
    paths: ['M12 3.8a2 2 0 1 1 2.2 2c-1.4.3-2.2 1-2.2 2.2', 'M12 8.6 3.4 14.8a2 2 0 0 0 1.1 3.6h15a2 2 0 0 0 1.1-3.6L12 8.6Z'],
  },
  settings: {
    paths: [
      'M12 8.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8Z',
      'M19.4 14.4a7.6 7.6 0 0 0 0-4.8l1.8-1.2-1.8-3.2-2 .8a7.8 7.8 0 0 0-4.2-2.4L12.8 1.4h-3.6l-.4 2.2a7.8 7.8 0 0 0-4.2 2.4l-2-.8L1 8.4l1.8 1.2a7.6 7.6 0 0 0 0 4.8L1 15.6l1.6 3.2 2-.8a7.8 7.8 0 0 0 4.2 2.4l.4 2.2h3.6l.4-2.2a7.8 7.8 0 0 0 4.2-2.4l2 .8 1.8-3.2-1.8-1.2Z',
    ],
  },
  plus: { paths: ['M12 5.4v13.2M5.4 12h13.2'] },
  check: { paths: ['M4.8 12.6l4.6 4.4 9.8-10'] },
  close: { paths: ['M6 6l12 12M18 6L6 18'] },
  lock: {
    rects: [{ x: 5.4, y: 10.4, w: 13.2, h: 9.2, rx: 2.4 }],
    paths: ['M8.6 10.4V7.8a3.4 3.4 0 0 1 6.8 0v2.6'],
  },
  unlock: {
    rects: [{ x: 5.4, y: 10.4, w: 13.2, h: 9.2, rx: 2.4 }],
    paths: ['M8.6 10.4V7.8a3.4 3.4 0 0 1 6.6-1.2'],
  },
  swap: { paths: ['M4.4 8.6h14.2l-2.8-3M19.6 15.4H5.4l2.8 3'] },
  refresh: { paths: ['M19.6 12a7.6 7.6 0 1 1-2.6-5.7', 'M19.8 4.6v4.2h-4.2'] },
  camera: {
    paths: ['M4.4 7.6h3l1.4-2h6.4l1.4 2h3v11H4.4z'],
    circles: [{ cx: 12, cy: 13, r: 3.4 }],
  },
  trash: { paths: ['M4.8 6.6h14.4', 'M9 6.6V4.8h6v1.8', 'M6.6 6.6l.9 13h9l.9-13', 'M10 10.4v6M14 10.4v6'] },
  download: { paths: ['M12 3.6v11.2', 'M7.4 10.6l4.6 4.4 4.6-4.4', 'M4.4 19.6h15.2'] },
  upload: { paths: ['M12 15.4V4.2', 'M7.4 8.6L12 4l4.6 4.6', 'M4.4 19.6h15.2'] },
  edit: { paths: ['M15.4 4.6l4 4L8 20H4v-4L15.4 4.6Z', 'M13.4 6.6l4 4'] },
  chevron: { paths: ['M9.4 5.6l6.4 6.4-6.4 6.4'] },
  'chevron-left': { paths: ['M14.6 5.6L8.2 12l6.4 6.4'] },
  sparkle: {
    paths: ['M12 3.4l1.8 5.4 5.4 1.8-5.4 1.8L12 17.8l-1.8-5.4-5.4-1.8 5.4-1.8L12 3.4Z', 'M18.6 16.6l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2Z'],
  },
  info: { paths: ['M12 10.6v6', 'M12 7.2v.2'], circles: [{ cx: 12, cy: 12, r: 9 }] },
  grid: {
    paths: [],
    rects: [
      { x: 4, y: 4, w: 6.6, h: 6.6, rx: 1.6 },
      { x: 13.4, y: 4, w: 6.6, h: 6.6, rx: 1.6 },
      { x: 4, y: 13.4, w: 6.6, h: 6.6, rx: 1.6 },
      { x: 13.4, y: 13.4, w: 6.6, h: 6.6, rx: 1.6 },
    ],
  },
  bell: { paths: ['M6.6 16.4V10a5.4 5.4 0 0 1 10.8 0v6.4l1.6 2H5l1.6-2Z', 'M10 20.4h4'] },
  location: { paths: ['M12 21s6.4-6.2 6.4-11a6.4 6.4 0 1 0-12.8 0C5.6 14.8 12 21 12 21Z'], circles: [{ cx: 12, cy: 10, r: 2.4 }] },
}

const def = computed<IconDef>(() => ICONS[props.name] ?? ICONS.sparkle)
const sizeValue = computed(() => (typeof props.size === 'number' ? `${props.size}px` : props.size))
</script>

<template>
  <svg
    :width="sizeValue"
    :height="sizeValue"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    :stroke-width="strokeWidth"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path v-for="(d, index) in def.paths" :key="`p-${index}`" :d="d" />
    <circle
      v-for="(circle, index) in def.circles ?? []"
      :key="`c-${index}`"
      :cx="circle.cx"
      :cy="circle.cy"
      :r="circle.r"
    />
    <rect
      v-for="(rect, index) in def.rects ?? []"
      :key="`r-${index}`"
      :x="rect.x"
      :y="rect.y"
      :width="rect.w"
      :height="rect.h"
      :rx="rect.rx"
    />
    <circle
      v-for="(dot, index) in def.dots ?? []"
      :key="`d-${index}`"
      :cx="dot.cx"
      :cy="dot.cy"
      :r="dot.r"
      fill="currentColor"
      stroke="none"
    />
  </svg>
</template>

<style scoped>
svg {
  flex-shrink: 0;
}
</style>
