<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppIcon from '../components/AppIcon.vue'
import ItemForm from '../components/ItemForm.vue'
import { makeId } from '../domain/catalog'
import type { ColorInfo } from '../domain/models'
import { createDraft, draftToItem, inheritMaterials, type ItemDraft } from '../services/itemDraft'
import { isNativeApp } from '../services/http'
import { processPhoto } from '../services/photo'
import { takePhoto } from '../services/photoCapture'
import { useUiStore } from '../stores/ui'
import { useWardrobeStore } from '../stores/wardrobe'

interface QueueEntry {
  id: string
  previewUrl: string
  draft: ItemDraft
  processing: boolean
  failed: boolean
}

const router = useRouter()
const wardrobe = useWardrobeStore()
const ui = useUiStore()

const queue = ref<QueueEntry[]>([])
const currentIndex = ref(0)
const saving = ref(false)
const inherit = ref(true)
const fileInput = ref<HTMLInputElement | null>(null)
const cameraInput = ref<HTMLInputElement | null>(null)

const current = computed(() => queue.value[currentIndex.value] ?? null)
const total = computed(() => queue.value.length)
const progress = computed(() => (total.value ? `${currentIndex.value + 1} / ${total.value}` : ''))
const processedCount = computed(() => queue.value.filter((entry) => entry.draft.image).length)

const pending: Array<{ entry: QueueEntry; file: File }> = []
let activeJobs = 0

function enqueue(entry: QueueEntry, file: File) {
  pending.push({ entry, file })
  void drain()
}

async function drain() {
  if (activeJobs >= 2) return
  const job = pending.shift()
  if (!job) return
  activeJobs += 1
  try {
    await enrich(job.entry, job.file)
  } finally {
    activeJobs -= 1
    void drain()
  }
}

function addFiles(files: FileList | File[] | null) {
  if (!files?.length) return
  const list = Array.from(files).slice(0, 20)
  if (files.length > 20) ui.toast('单次最多 20 张，已取前 20 张', 'warn')
  for (const file of list) {
    if (!file.type.startsWith('image/')) continue
    const entry = reactive<QueueEntry>({
      id: makeId('photo'),
      previewUrl: URL.createObjectURL(file),
      draft: createDraft(),
      processing: true,
      failed: false,
    })
    queue.value.push(entry)
    enqueue(entry, file)
  }
  if (fileInput.value) fileInput.value.value = ''
  if (cameraInput.value) cameraInput.value.value = ''
}

async function enrich(entry: QueueEntry, file: File) {
  try {
    const processed = await processPhoto(file)
    entry.draft.image = processed.blob
    entry.draft.imageFallback = processed.fallback
    entry.draft.color = processed.color as ColorInfo
    URL.revokeObjectURL(entry.previewUrl)
    entry.previewUrl = URL.createObjectURL(processed.blob)
    if (processed.fallback) entry.failed = true
  } catch {
    entry.failed = true
  } finally {
    entry.processing = false
  }
}

function pickFiles() {
  fileInput.value?.click()
}

function pickCamera() {
  if (!isNativeApp()) {
    cameraInput.value?.click()
    return
  }
  void (async () => {
    try {
      const file = await takePhoto()
      if (file) addFiles([file])
    } catch (error) {
      ui.toast(error instanceof Error ? error.message : '打开相机失败', 'warn')
    }
  })()
}

function removeEntry(index: number) {
  const entry = queue.value[index]
  if (entry) URL.revokeObjectURL(entry.previewUrl)
  queue.value.splice(index, 1)
  if (currentIndex.value >= queue.value.length) {
    currentIndex.value = Math.max(0, queue.value.length - 1)
  }
}

async function saveCurrent() {
  const entry = current.value
  if (!entry || saving.value) return
  if (entry.processing) {
    ui.toast('图片还在压缩，稍等一下')
    return
  }
  saving.value = true
  try {
    const item = draftToItem(entry.draft)
    await wardrobe.save(item)
    const next = queue.value[currentIndex.value + 1]
    if (inherit.value && next) inheritMaterials(next.draft, entry.draft)
    URL.revokeObjectURL(entry.previewUrl)
    queue.value.splice(currentIndex.value, 1)
    if (!queue.value.length) {
      ui.toast('已保存，衣柜里见', 'success')
      router.replace('/wardrobe')
    } else {
      currentIndex.value = Math.min(currentIndex.value, queue.value.length - 1)
      ui.toast(`已保存「${item.name}」`, 'success')
    }
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '保存失败', 'warn')
  } finally {
    saving.value = false
  }
}

function goBack() {
  router.push('/wardrobe')
}

onBeforeUnmount(() => {
  queue.value.forEach((entry) => URL.revokeObjectURL(entry.previewUrl))
})
</script>

<template>
  <div class="page new">
    <header class="new__head">
      <button type="button" class="icon-btn" aria-label="返回衣柜" @click="goBack">
        <AppIcon name="chevron-left" :size="17" />
      </button>
      <div class="new__title-wrap">
        <p class="eyebrow">{{ progress || '批量录入' }}</p>
        <h1 class="new__title">添加到衣柜</h1>
      </div>
      <span v-if="queue.length" class="new__saved">可稍后补全</span>
    </header>

    <input
      ref="fileInput"
      class="hidden-input"
      type="file"
      accept="image/*"
      multiple
      @change="addFiles(($event.target as HTMLInputElement).files)"
    />
    <input
      ref="cameraInput"
      class="hidden-input"
      type="file"
      accept="image/*"
      capture="environment"
      @change="addFiles(($event.target as HTMLInputElement).files)"
    />

    <section v-if="!queue.length" class="upload card">
      <div class="upload__art">
        <span class="upload__ring"></span>
        <AppIcon name="camera" :size="30" :stroke-width="1.4" />
      </div>
      <h2 class="upload__title">拍一张，或从相册选 5–10 张</h2>
      <p class="upload__text">
        手机内可直接调起相机，也能从相册多选。照片会在本机压缩到长边 1024 并裁成方形，自动取主色，不上传服务器。单次最多 20 张，随时退出，已保存的不丢。
      </p>
      <div class="upload__actions">
        <button type="button" class="btn btn--primary" @click="pickFiles">
          <AppIcon name="upload" :size="16" />
          从相册选择
        </button>
        <button type="button" class="btn btn--ghost" @click="pickCamera">
          <AppIcon name="camera" :size="16" />
          拍照
        </button>
      </div>
    </section>

    <template v-else>
      <div class="strip">
        <button
          v-for="(entry, index) in queue"
          :key="entry.id"
          type="button"
          class="strip__item"
          :class="{ 'is-active': index === currentIndex }"
          @click="currentIndex = index"
        >
          <img :src="entry.previewUrl" alt="待录入照片" />
          <span v-if="entry.processing" class="strip__loading">压缩中</span>
          <span v-else-if="entry.failed" class="strip__fail">原图</span>
        </button>
        <button type="button" class="strip__add" @click="pickFiles">
          <AppIcon name="plus" :size="16" />
        </button>
      </div>

      <div v-if="current" class="entry">
        <div class="entry__photo card">
          <img :src="current.previewUrl" alt="当前照片" />
          <button type="button" class="entry__remove" @click="removeEntry(currentIndex)">
            <AppIcon name="trash" :size="14" />
            移除
          </button>
          <span v-if="current.failed" class="entry__fallback">
            压缩失败，已保留原图，可直接保存
          </span>
        </div>

        <div class="entry__form">
          <ItemForm :draft="current.draft" />
        </div>

        <div class="entry__actions">
          <label class="inherit">
            <input v-model="inherit" type="checkbox" />
            沿用上一件的材质与季节
          </label>
          <div class="entry__buttons">
            <button type="button" class="btn btn--ghost" @click="pickFiles">
              继续添加
            </button>
            <button
              type="button"
              class="btn btn--primary"
              :disabled="saving || current.processing"
              @click="saveCurrent"
            >
              <AppIcon name="check" :size="16" />
              {{ current.processing ? '压缩中…' : '保存并下一件' }}
            </button>
          </div>
        </div>

        <p class="entry__meta">
          已保存 {{ wardrobe.items.length }} 件 · 本批已处理 {{ processedCount }} / {{ total }} 张
        </p>
      </div>
    </template>
  </div>
</template>

<style scoped>
.new__head {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
}

.new__title-wrap {
  flex: 1;
}

.new__title {
  font-size: 24px;
}

.new__saved {
  font-size: 10.5px;
  color: var(--ink-faint);
}

.hidden-input {
  display: none;
}

.upload {
  padding: 32px 22px;
  text-align: center;
}

.upload__art {
  position: relative;
  width: 74px;
  height: 74px;
  margin: 0 auto 16px;
  border-radius: 50%;
  background: var(--olive-soft);
  color: var(--olive-deep);
  display: flex;
  align-items: center;
  justify-content: center;
}

.upload__ring {
  position: absolute;
  inset: -7px;
  border-radius: 50%;
  border: 1px dashed var(--line-strong);
}

.upload__title {
  font-size: 18px;
}

.upload__text {
  max-width: 380px;
  margin: 9px auto 0;
  font-size: 12px;
  line-height: 1.75;
  color: var(--ink-soft);
}

.upload__actions {
  display: flex;
  justify-content: center;
  gap: 9px;
  margin-top: 18px;
  flex-wrap: wrap;
}

.strip {
  display: flex;
  gap: 7px;
  overflow-x: auto;
  padding-bottom: 6px;
  margin-bottom: 12px;
  scrollbar-width: none;
}

.strip::-webkit-scrollbar {
  display: none;
}

.strip__item {
  position: relative;
  flex: 0 0 64px;
  height: 64px;
  border-radius: 12px;
  overflow: hidden;
  border: 2px solid transparent;
  opacity: 0.62;
}

.strip__item.is-active {
  border-color: var(--olive);
  opacity: 1;
}

.strip__item img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.strip__loading,
.strip__fail {
  position: absolute;
  inset: auto 0 0;
  font-size: 8.5px;
  text-align: center;
  padding: 2px 0;
  background: rgba(34, 37, 31, 0.6);
  color: #fff;
}

.strip__add {
  flex: 0 0 64px;
  height: 64px;
  border-radius: 12px;
  border: 1.5px dashed var(--line-strong);
  color: var(--ink-faint);
  display: flex;
  align-items: center;
  justify-content: center;
}

.entry {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.entry__photo {
  position: relative;
  overflow: hidden;
  border-radius: var(--radius-lg);
  aspect-ratio: 1;
  max-width: 240px;
  margin: 0 auto;
  width: 100%;
}

.entry__photo img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.entry__remove {
  position: absolute;
  top: 10px;
  right: 10px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 10px;
  border-radius: 999px;
  background: rgba(34, 37, 31, 0.58);
  color: #f8f4e8;
  font-size: 11px;
  backdrop-filter: blur(4px);
}

.entry__fallback {
  position: absolute;
  left: 10px;
  bottom: 10px;
  padding: 4px 9px;
  border-radius: 6px;
  background: rgba(178, 100, 67, 0.92);
  color: #fff;
  font-size: 10px;
}

.entry__form {
  padding: 16px;
  border-radius: var(--radius-lg);
  background: var(--card);
  border: 1px solid var(--line);
}

.entry__actions {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.inherit {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
  color: var(--ink-soft);
}

.inherit input {
  accent-color: var(--olive);
}

.entry__buttons {
  display: flex;
  gap: 9px;
}

.entry__buttons .btn {
  flex: 1;
}

.entry__meta {
  text-align: center;
  font-size: 10.5px;
  color: var(--ink-faint);
}

@media (min-width: 900px) {
  .entry {
    display: grid;
    grid-template-columns: 300px minmax(0, 1fr);
    align-items: start;
    gap: 20px;
  }

  .entry__photo {
    position: sticky;
    top: 24px;
    margin: 0;
  }

  .entry__form,
  .entry__actions,
  .entry__meta {
    grid-column: 2;
  }

  .entry__actions {
    margin-top: -6px;
  }
}
</style>
