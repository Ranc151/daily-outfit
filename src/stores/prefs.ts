import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { ensureProfile, estimateStorage, updateProfile } from '../db'
import type { PreferenceProfile, SavedCity } from '../domain/models'

export const usePrefsStore = defineStore('prefs', () => {
  const profile = ref<PreferenceProfile | null>(null)
  const loading = ref(false)
  const storage = ref<{ usage: number; quota: number } | null>(null)

  const activeCity = computed<SavedCity | null>(() => {
    if (!profile.value) return null
    return (
      profile.value.cities.find((c) => c.id === profile.value?.activeCityId) ??
      profile.value.cities[0] ??
      null
    )
  })

  async function load() {
    loading.value = true
    try {
      profile.value = await ensureProfile()
      storage.value = await estimateStorage()
    } finally {
      loading.value = false
    }
  }

  async function patch(change: Partial<PreferenceProfile>) {
    profile.value = await updateProfile(change)
    storage.value = await estimateStorage()
  }

  async function setActiveCity(id: string) {
    await patch({ activeCityId: id })
  }

  async function addCity(city: Omit<SavedCity, 'id'>, makeActive = true) {
    if (!profile.value) await load()
    const current = profile.value!
    const id = `city_${Date.now().toString(36)}`
    const cities = [...current.cities, { ...city, id }]
    await patch({ cities, ...(makeActive ? { activeCityId: id } : {}) })
    return id
  }

  async function removeCity(id: string) {
    if (!profile.value) return
    const cities = profile.value.cities.filter((c) => c.id !== id)
    if (!cities.length) return
    const activeCityId = profile.value.activeCityId === id ? cities[0].id : profile.value.activeCityId
    await patch({ cities, activeCityId })
  }

  async function renameCity(id: string, label: string) {
    if (!profile.value) return
    const cities = profile.value.cities.map((c) => (c.id === id ? { ...c, label } : c))
    await patch({ cities })
  }

  async function refreshStorage() {
    storage.value = await estimateStorage()
  }

  return {
    profile,
    loading,
    storage,
    activeCity,
    load,
    patch,
    setActiveCity,
    addCity,
    removeCity,
    renameCity,
    refreshStorage,
  }
})
