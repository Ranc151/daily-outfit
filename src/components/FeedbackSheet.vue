<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import BaseSheet from './BaseSheet.vue'
import ItemThumb from './ItemThumb.vue'
import AppIcon from './AppIcon.vue'
import { FEEDBACK_TYPES, ROLE_LABEL } from '../domain/labels'
import type { FeedbackType, Outfit, WardrobeItem } from '../domain/models'

const props = defineProps<{
  open: boolean
  outfit: Outfit | null
  itemMap: Map<string, WardrobeItem>
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'submit', payload: { type: FeedbackType; itemId: string | null; note: string }): void
}>()

const type = ref<FeedbackType | null>(null)
const itemId = ref<string | null>(null)
const note = ref('')

watch(
  () => props.open,
  (open) => {
    if (open) {
      type.value = null
      itemId.value = null
      note.value = ''
    }
  },
)

const selected = computed(() => FEEDBACK_TYPES.find((t) => t.value === type.value) ?? null)
const items = computed(() => {
  const rows: Array<{ entry: Outfit['items'][number]; item: WardrobeItem }> = []
  for (const entry of props.outfit?.items ?? []) {
    const item = props.itemMap.get(entry.itemId)
    if (item) rows.push({ entry, item })
  }
  return rows
})

function submit() {
  if (!type.value) return
  emit('submit', { type: type.value, itemId: itemId.value, note: note.value.trim() })
}
</script>

<template>
  <BaseSheet :open="open" title="这套穿得怎么样？" @close="emit('close')">
    <template #subtitle>
      <p class="sub">反馈会写进本地偏好，明天推荐里能看到变化</p>
    </template>

    <div class="types">
      <button
        v-for="option in FEEDBACK_TYPES"
        :key="option.value"
        type="button"
        class="type"
        :class="[
          { 'is-active': type === option.value },
          option.tone === 'cold' ? 'type--cold' : '',
          option.tone === 'hot' ? 'type--hot' : '',
        ]"
        @click="type = option.value"
      >
        {{ option.label }}
      </button>
    </div>

    <p v-if="selected" class="hint">
      <AppIcon name="info" :size="12" />
      {{ selected.hint }}
    </p>

    <div v-if="selected?.needsItem" class="pick">
      <p class="pick__title">是哪一件？</p>
      <div class="pick__row">
        <button
          v-for="row in items"
          :key="row.item.id"
          type="button"
          class="pick__item"
          :class="{ 'is-active': itemId === row.item.id }"
          @click="itemId = itemId === row.item.id ? null : row.item.id"
        >
          <ItemThumb :item="row.item" class="pick__thumb" />
          <span>{{ row.item.name }}</span>
          <small>{{ ROLE_LABEL[row.entry.slotRole] }}</small>
        </button>
      </div>
    </div>

    <label class="note">
      <span class="note__label">补充说明（可选）</span>
      <textarea
        v-model="note"
        class="input"
        rows="2"
        maxlength="120"
        placeholder="比如：外套有点短，风一吹就凉"
      ></textarea>
    </label>

    <button type="button" class="btn btn--primary btn--block" :disabled="!type" @click="submit">
      提交反馈
    </button>
  </BaseSheet>
</template>

<style scoped>
.sub {
  margin-top: 4px;
  font-size: 12px;
  color: var(--ink-faint);
}

.types {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}

.type {
  padding: 8px 14px;
  border-radius: 999px;
  border: 1px solid var(--line-strong);
  font-size: 13px;
  color: var(--ink-soft);
  transition:
    background 0.16s ease,
    color 0.16s ease,
    border-color 0.16s ease;
}

.type.is-active {
  background: var(--ink);
  border-color: var(--ink);
  color: #f7f2e6;
}

.type--cold.is-active {
  background: #5c7893;
  border-color: #5c7893;
}

.type--hot.is-active {
  background: var(--clay);
  border-color: var(--clay);
}

.hint {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-top: 11px;
  font-size: 11.5px;
  color: var(--olive-deep);
}

.pick {
  margin-top: 14px;
}

.pick__title {
  font-size: 12px;
  color: var(--ink-faint);
  margin-bottom: 7px;
}

.pick__row {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

.pick__item {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 6px;
  border-radius: 13px;
  border: 1px solid transparent;
  font-size: 11.5px;
  text-align: left;
  color: var(--ink-soft);
}

.pick__item small {
  font-size: 9.5px;
  color: var(--ink-faint);
}

.pick__item.is-active {
  border-color: var(--olive);
  background: var(--olive-soft);
}

.pick__thumb {
  width: 100%;
  border-radius: 10px;
}

.note {
  display: block;
  margin: 16px 0 14px;
}

.note__label {
  display: block;
  font-size: 11.5px;
  color: var(--ink-faint);
  margin-bottom: 6px;
}
</style>
