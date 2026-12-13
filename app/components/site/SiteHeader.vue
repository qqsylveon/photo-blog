<script setup lang="ts">
const galleryLink = inject('galleryLink', '/gallery')
const route = useRoute()
const scrolled = ref(false)
function updateScroll() {
  scrolled.value = window.scrollY > 4
}
onMounted(() => {
  updateScroll()
  window.addEventListener('scroll', updateScroll, { passive: true })
})
onBeforeUnmount(() => window.removeEventListener('scroll', updateScroll))
</script>

<template>
  <header class="site-header" :class="{ 'site-header--scrolled': scrolled }">
    <NuxtLink class="site-brand" to="/" aria-label="摄影日志首页">
      <UiJournalMark />PHOTO<span>JOURNAL</span>
    </NuxtLink>

    <nav class="site-nav" aria-label="主导航">
      <UiLiquidIndicator :index="['/', '/gallery', '/about'].indexOf(route.path)" />
      <NuxtLink to="/">首页</NuxtLink>
      <NuxtLink :to="galleryLink">摄影集</NuxtLink>
      <NuxtLink to="/about">关于我</NuxtLink>
    </nav>

    <div class="site-controls"><SiteBackgroundToggle /><SiteThemeSelector /></div>
  </header>
</template>
