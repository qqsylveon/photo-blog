<script setup lang="ts">
defineProps<{ name: string }>()
</script>

<template>
  <span class="category-label">{{ name }}</span>
</template>
