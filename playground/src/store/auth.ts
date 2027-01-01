import { computed, reactive, ref } from 'vue'

// Singleton store built with Vue ref, computed, and reactive.
const token = ref('')
const isLogin = computed(() => !!token.value)

function login(): void {
  token.value = '233'
}

function logout(): void {
  token.value = ''
}

const store = reactive({
  token,
  isLogin,
  login,
  logout,
})

export function useAuthStore(): typeof store {
  return store
}
