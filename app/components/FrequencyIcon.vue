<script setup lang="ts">
import type { FrequencyKey } from '~/composables/useService'

defineProps<{ type: FrequencyKey }>()
</script>

<template>
  <svg class="frequency-icon" :class="`frequency-icon--${type}`" viewBox="0 0 32 32" fill="none" aria-hidden="true">
    <template v-if="type === 'adults' || type === 'visitors'">
      <circle cx="11" cy="9" r="3.5" fill="currentColor" />
      <circle cx="22" cy="10" r="3" fill="currentColor" opacity="0.72" />
      <path d="M4.5 24.5c0-4 2.7-6.5 6.5-6.5s6.5 2.5 6.5 6.5" fill="currentColor" />
      <path d="M17 24.5c.2-3 2-5 5-5 3.1 0 5 1.9 5.5 5" fill="currentColor" opacity="0.72" />
    </template>
    <template v-else>
      <circle cx="12" cy="10" r="3" fill="currentColor" />
      <circle cx="21" cy="11" r="2.5" fill="currentColor" opacity="0.72" />
      <path d="M7 24.5c0-3.7 2-6 5-6s5 2.3 5 6" fill="currentColor" />
      <path d="M16.5 24.5c.2-2.6 1.8-4.3 4.5-4.3 2.4 0 4 1.6 4.5 4.3" fill="currentColor" opacity="0.72" />
    </template>
    <path v-if="type === 'visitors' || type === 'visitingChildren'" d="M25.5 3v5.5M22.75 5.75h5.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
  </svg>
</template>
