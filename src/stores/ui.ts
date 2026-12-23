import { defineStore } from 'pinia'
import { ref } from 'vue'
import { makeId } from '../domain/catalog'

export interface ToastItem {
  id: string
  text: string
  tone: 'default' | 'success' | 'warn'
}

export const useUiStore = defineStore('ui', () => {
  const toasts = ref<ToastItem[]>([])

  function toast(text: string, tone: ToastItem['tone'] = 'default', duration = 2600) {
    const id = makeId('toast')
    toasts.value.push({ id, text, tone })
    window.setTimeout(() => {
      toasts.value = toasts.value.filter((t) => t.id !== id)
    }, duration)
  }

  function dismiss(id: string) {
    toasts.value = toasts.value.filter((t) => t.id !== id)
  }

  return { toasts, toast, dismiss }
})
