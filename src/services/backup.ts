import {
  clearAllData,
  db,
  ensureProfile,
  listAllOutfits,
  listFeedbacks,
  listItems,
  updateProfile,
} from '../db'
import type { BackupFile, WardrobeItem } from '../domain/models'

export const BACKUP_VERSION = 2

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('图片读取失败'))
    reader.readAsDataURL(blob)
  })
}

async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const response = await fetch(dataUrl)
  return response.blob()
}

export async function buildBackup(includeImages: boolean): Promise<BackupFile> {
  const [profile, items, outfits, feedbacks] = await Promise.all([
    ensureProfile(),
    listItems(),
    listAllOutfits(),
    listFeedbacks(),
  ])
  const exportedItems = await Promise.all(
    items.map(async (item) => {
      const image = includeImages && item.image ? await blobToDataUrl(item.image) : null
      return { ...item, image }
    }),
  )
  return {
    app: 'daily-outfit',
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    includesImages: includeImages,
    profile,
    items: exportedItems,
    outfits,
    feedbacks,
  }
}

export async function downloadBackup(includeImages: boolean): Promise<void> {
  const backup = await buildBackup(includeImages)
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `daily-outfit-backup-${new Date().toISOString().slice(0, 10)}.json`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export interface ImportResult {
  items: number
  outfits: number
  feedbacks: number
}

export async function restoreBackup(raw: string): Promise<ImportResult> {
  let parsed: BackupFile
  try {
    parsed = JSON.parse(raw) as BackupFile
  } catch {
    throw new Error('文件不是有效的 JSON')
  }
  if (parsed.app !== 'daily-outfit' || !Array.isArray(parsed.items)) {
    throw new Error('这不是「今天穿什么」的备份文件')
  }
  await clearAllData()
  const items: WardrobeItem[] = []
  for (const entry of parsed.items) {
    const image = entry.image ? await dataUrlToBlob(entry.image) : null
    items.push({ ...entry, image } as WardrobeItem)
  }
  if (items.length) await db.items.bulkPut(items)
  if (parsed.outfits?.length) await db.outfits.bulkPut(parsed.outfits)
  if (parsed.feedbacks?.length) await db.feedbacks.bulkPut(parsed.feedbacks)
  if (parsed.profile) await updateProfile({ ...parsed.profile, id: 'default' })
  return {
    items: items.length,
    outfits: parsed.outfits?.length ?? 0,
    feedbacks: parsed.feedbacks?.length ?? 0,
  }
}

export async function resetEverything(): Promise<void> {
  await clearAllData()
}
