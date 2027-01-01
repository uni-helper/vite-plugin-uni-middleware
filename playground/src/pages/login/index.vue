<script lang="ts" setup>
import { useAuthStore, useVipStore } from '../../store'

const authStore = useAuthStore()
const vipStore = useVipStore()
</script>

<template>
  <div>login page</div>
  <view>isLogin (reactive): {{ authStore.isLogin }}</view>
  <view>isVip (pinia): {{ vipStore.isVip }}</view>
  <button v-if="!authStore.isLogin" @click="authStore.login">
    login
  </button>
  <button v-else @click="authStore.logout">
    logout
  </button>
  <button @click="vipStore.toggleVip">
    toggle vip
  </button>
  <navigator open-type="switchTab" url="/pages/index/index">
    <button>home</button>
  </navigator>
</template>
