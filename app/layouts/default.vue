<script setup lang="ts">
import { usePagePositions } from '~/composables/usePagePositions'

const route = useRoute()
usePagePositions()
const galleryLink = ref('/gallery')
watchEffect(() => {
  if (route.path !== '/gallery') return
  const category = route.query.category
  galleryLink.value = typeof category === 'string' && category
    ? '/gallery?category=' + encodeURIComponent(category)
    : '/gallery'
})
provide('galleryLink', galleryLink)
</script>
<template>
  <div class="site-shell" :class="{'site-shell--notebook':route.path==='/about','site-shell--home':route.path==='/'}">
    <SiteAmbientBackground />
    <SiteHeader />
    <main id="main-content" class="site-main">
      <slot />
    </main>
    <SiteFooter :show-registration="route.path === '/'" />
    <SiteRouteCurtain />
  </div>
</template>
