<script setup lang="ts">
import { provideAdminPhotoUploads } from '~/composables/useAdminPhotoUploads'
import { usePagePositions } from '~/composables/usePagePositions'
import { initializeAdminViewPreference } from '~/utils/view-preference'

provideAdminPhotoUploads()
usePagePositions()
useSeoMeta({ robots: 'noindex, nofollow', title: '管理工作台 — PHOTO JOURNAL' })
const ready = ref(false)
const route = useRoute()
const tabs = [
  { path: '/admin', label: '照片', icon: 'camera' },
  { path: '/admin/posts', label: '动态', icon: 'edit' },
  { path: '/admin/categories', label: '分类', icon: 'flower' },
  { path: '/admin/settings', label: '文案设置', icon: 'sparkles' }
]
const active = computed(() => tabs.findLastIndex(tab => route.path === tab.path || route.path.startsWith(tab.path + '/')))
onMounted(() => {
  initializeAdminViewPreference()
  ready.value = true
})
const logout = async () => { await $fetch('/api/admin/auth/logout', { method: 'POST' }); await navigateTo('/admin/login') }
</script>
<template>
  <div class="admin-shell" :inert="!ready">
    <header class="admin-header" :class="{ 'admin-header--library': route.path === '/admin' || route.path === '/admin/' }">
      <NuxtLink class="site-brand" to="/admin"><UiJournalMark />PHOTO<span>WORKSPACE</span></NuxtLink>
      <nav aria-label="管理导航">
        <UiLiquidIndicator :index="active" />
        <NuxtLink v-for="(tab, index) in tabs" :key="tab.path" :to="tab.path" :data-selected="active === index">
          <UiIcon :name="tab.icon" />{{ tab.label }}
        </NuxtLink>
        <NuxtLink to="/" target="_blank" class="visit-journal">查看网站 ↗</NuxtLink>
      </nav>
      <div id="admin-photo-tools"></div>
      <SiteThemeSelector />
      <button class="admin-quiet" type="button" @click="logout">退出</button>
    </header>
    <main class="admin-main"><slot /></main>
    <UiToastHost />
  </div>
</template>

<style scoped>
/* The photo grid scrolls behind this header. Keep it opaque so it doesn't
   have to resample a changing strip of thumbnails on every frame. */
.admin-shell .admin-header--library {
  background: var(--color-bg);
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}
#admin-photo-tools { display: none; }
@media (min-width: 901px) {
  .admin-header--library #admin-photo-tools {
    display: flex;
    flex: 1 1 0;
    align-items: center;
    min-width: 0;
    height: 0;
    container: photo-tools / inline-size;
  }
}
@media (min-width: 901px) and (max-width: 1879px) {
  .admin-shell .admin-header--library { gap: .75rem; padding-inline: 2vw; }
  .admin-header--library :deep(.theme-selector__label) { display: none; }
  .admin-header--library :deep(.theme-selector__choice) { padding-inline: .52rem; }
}
@media (min-width: 901px) and (max-width: 1579px) {
  .admin-header--library .site-brand { font-size: 0; }
  .admin-header--library .site-brand span { margin: 0; }
  .admin-header--library :deep(.journal-mark) { margin: 0; }
  .admin-header--library nav a { padding-inline: .65rem; }
}
@media (min-width: 901px) and (max-width: 1399px) {
  .admin-header--library nav a .ui-icon { display: none; }
}
@media (min-width: 901px) and (max-width: 1100px) {
  .admin-shell .admin-header--library { gap: .45rem; }
  .admin-header--library nav a { padding-inline: .48rem; font-size: .86rem; }
  .admin-header--library .admin-quiet { padding-inline: .45rem; }
}
</style>
