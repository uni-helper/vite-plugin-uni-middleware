<script setup lang="ts">
import { useAuthStore, useVipStore } from '../../store'

const authStore = useAuthStore()
const vipStore = useVipStore()
const pages = [
  {
    path: '/pages/auth/index',
    name: 'Auth Page',
  },
  {
    path: '/pages/login/index',
    name: 'Login Page',
  },
]
</script>

<template>
  <view>
    <view>index page</view>
    <view>isLogin (reactive): {{ authStore.isLogin }}</view>
    <view>isVip (pinia): {{ vipStore.isVip }}</view>
    <navigator
      v-for="nav in pages"
      :key="nav.path"
      :url="nav.path"
      hover-class="navigator-hover"
    >
      <button>{{ nav.name }}</button>
    </navigator>
  </view>
</template>
