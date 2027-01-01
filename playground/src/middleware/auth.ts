import { defineMiddleware } from '@uni-helper/vite-plugin-uni-middleware/runtime'
import { useAuthStore } from '../store'

export default defineMiddleware((_to, _from) => {
  const store = useAuthStore()

  if (!store.isLogin) {
    return '/pages/login/index'
  }
})
