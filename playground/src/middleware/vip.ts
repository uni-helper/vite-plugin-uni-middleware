import { defineMiddleware } from '@uni-helper/vite-plugin-uni-middleware/runtime'
import { useVipStore } from '../store'

export default defineMiddleware((_to, _from) => {
  const store = useVipStore()

  if (!store.isVip) {
    return '/pages/auth/index'
  }
})
