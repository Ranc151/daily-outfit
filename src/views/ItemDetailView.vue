<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppIcon from '../components/AppIcon.vue'
import ItemForm from '../components/ItemForm.vue'
import {
  MATERIAL_LABEL,
  PATTERNS,
  SEASONS,
  STATUS_LABEL,
  daysBetween,
  subcategoryLabel,
  todayString,
} from '../domain/catalog'
import { draftFromItem, draftToItem, confidenceOf, type ItemDraft } from '../services/itemDraft'
import { useUiStore } from '../stores/ui'
import { useWardrobeStore } from '../stores/wardrobe'

const route = useRoute()
const router = useRouter()
const wardrobe = useWardrobeStore()
const ui = useUiStore()

const draft = ref<ItemDraft | null>(null)
const saving = ref(false)

const item = computed(() => wardrobe.byId.get(String(route.params.id)) ?? null)

watch(
  () => item.value?.id,
  () => {
    if (draft.value?.imageUrl) URL.revokeObjectURL(draft.value.imageUrl)
    draft.value = item.value ? draftFromItem(item.value) : null
  },
  { immediate: true },
)

const wear = computed(() => item.value?.wearStats ?? null)
const lastWornText = computed(() => {
  if (!wear.value?.lastWornAt) return '还没有穿着记录'
  const days = daysBetween(wear.value.lastWornAt, todayString())
  if (days <= 0) return '今天穿过'
  return `${days} 天前穿过`
})
const seasonText = computed(() => {
  if (!item.value || !item.value.seasons.length) return '不限季节'
  return item.value.seasons
    .map((s) => SEASONS.find((option) => option.value === s)?.label ?? s)
    .join(' / ')
})
const patternText = computed(() => {
  const pattern = item.value?.pattern
  return PATTERNS.find((option) => option.value === pattern)?.label ?? '纯色'
})

async function save() {
  if (!draft.value || !item.value) return
  saving.value = true
  try {
    await wardrobe.save(draftToItem(draft.value, item.value))
    ui.toast('已保存修改', 'success')
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '保存失败', 'warn')
  } finally {
    saving.value = false
  }
}

async function toggleStatus() {
  if (!item.value) return
  const nextStatus = item.value.status === 'active' ? 'stored' : 'active'
  await wardrobe.setStatus([item.value.id], nextStatus)
  ui.toast(nextStatus === 'stored' ? '已换季收纳，暂不参与推荐' : '已恢复到在用', 'success')
}

async function remove() {
  if (!item.value) return
  if (!window.confirm(`删除「${item.value.name}」？穿着记录也会一起删除。`)) return
  await wardrobe.remove(item.value.id)
  ui.toast('已删除')
  router.replace('/wardrobe')
}

function back() {
  router.push('/wardrobe')
}

onBeforeUnmount(() => {
  if (draft.value?.imageUrl) URL.revokeObjectURL(draft.value.imageUrl)
})
</script>

<template>
  <div class="page detail">
    <header class="detail__head">
      <button type="button" class="icon-btn" aria-label="返回" @click="back">
        <AppIcon name="chevron-left" :size="17" />
      </button>
      <p class="eyebrow">单品详情</p>
      <span v-if="item" class="chip">{{ STATUS_LABEL[item.status] }}</span>
    </header>

    <div v-if="!item" class="card empty">
      <p>没有找到这件衣物，可能已经删除了。</p>
      <button type="button" class="btn btn--ghost btn--sm" style="margin-top: 12px" @click="back">
        回衣柜
      </button>
    </div>

    <template v-else-if="draft">
      <div class="detail__grid">
        <div class="detail__left">
          <div class="photo card">
            <img v-if="draft.imageUrl" :src="draft.imageUrl" :alt="item.name" />
            <div v-else class="photo__empty">
              <AppIcon name="hanger" :size="34" :stroke-width="1.3" />
              <span>没有照片</span>
            </div>
          </div>

          <div class="facts card">
            <div class="fact">
              <span class="fact__label">穿着次数</span>
              <span class="fact__value amount">{{ wear?.count ?? 0 }} 次</span>
            </div>
            <div class="fact">
              <span class="fact__label">最近穿着</span>
              <span class="fact__value">{{ lastWornText }}</span>
            </div>
            <div class="fact">
              <span class="fact__label">近 14 天</span>
              <span class="fact__value amount">{{ wear?.count14d ?? 0 }} 次</span>
            </div>
            <div class="fact">
              <span class="fact__label">属性完整度</span>
              <span class="fact__value amount">{{ Math.round(confidenceOf(draft) * 100) }}%</span>
            </div>
          </div>
        </div>

        <div class="detail__right">
          <div class="title-block">
            <h1 class="detail__name">{{ item.name }}</h1>
            <p class="detail__meta">
              {{ subcategoryLabel(item.subcategory) }} · 厚度 {{ item.warmth }} · 正式度
              {{ item.formality }} · {{ seasonText }}
            </p>
            <div class="detail__tags">
              <span v-for="material in item.materials" :key="material" class="tag">
                {{ MATERIAL_LABEL[material] }}
              </span>
              <span class="tag">{{ patternText }}</span>
              <span v-if="item.windproof" class="tag">防风</span>
              <span v-if="item.waterResistance !== 'none'" class="tag">
                防水{{ item.waterResistance === 'waterproof' ? '' : '（轻微）' }}
              </span>
            </div>
          </div>

          <div class="editor card">
            <ItemForm :draft="draft" />
          </div>

          <div class="detail__actions">
            <button type="button" class="btn btn--primary" :disabled="saving" @click="save">
              <AppIcon name="check" :size="16" />
              保存修改
            </button>
            <button type="button" class="btn btn--ghost" @click="toggleStatus">
              <AppIcon name="wardrobe" :size="16" />
              {{ item.status === 'active' ? '换季收纳' : '恢复在用' }}
            </button>
            <button type="button" class="btn btn--danger" @click="remove">
              <AppIcon name="trash" :size="16" />
              删除
            </button>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.detail__head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 14px;
}

.detail__head .chip {
  margin-left: auto;
}

.detail__grid {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.detail__left {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.photo {
  overflow: hidden;
  border-radius: var(--radius-lg);
  aspect-ratio: 1;
  max-width: 300px;
  width: 100%;
  margin: 0 auto;
}

.photo img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.photo__empty {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: var(--ink-faint);
  font-size: 12px;
}

.facts {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1px;
  overflow: hidden;
  border-radius: var(--radius-lg);
}

.fact {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 12px 14px;
  background: var(--card);
}

.fact__label {
  font-size: 10.5px;
  color: var(--ink-faint);
  letter-spacing: 0.06em;
}

.fact__value {
  font-size: 13.5px;
}

.detail__name {
  font-size: 26px;
}

.detail__meta {
  margin-top: 5px;
  font-size: 12px;
  color: var(--ink-faint);
}

.detail__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 9px;
}

.editor {
  margin-top: 14px;
  padding: 16px;
  border-radius: var(--radius-lg);
}

.detail__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 9px;
  margin-top: 14px;
}

.detail__actions .btn {
  flex: 1;
  min-width: 120px;
}

@media (min-width: 900px) {
  .detail__grid {
    display: grid;
    grid-template-columns: 340px minmax(0, 1fr);
    align-items: start;
    gap: 24px;
  }

  .photo {
    margin: 0;
  }
}
</style>
