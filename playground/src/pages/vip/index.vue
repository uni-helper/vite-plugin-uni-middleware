<script setup lang="ts">
// Require login (auth) first, then VIP membership (vip).
definePage({
  middleware: ['auth', 'vip'],
})
</script>

<template>
  <div>vip page</div>
</template>
