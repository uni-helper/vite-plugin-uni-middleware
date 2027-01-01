import { defineStore } from 'pinia'
import { ref } from 'vue'

// Store built with Pinia.
export const useVipStore = defineStore('vip', () => {
  const isVip = ref(false)

  function toggleVip(): void {
    isVip.value = !isVip.value
  }

  return {
    isVip,
    toggleVip,
  }
})
