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
    <header class="admin-header">
      <NuxtLink class="site-brand" to="/admin"><UiJournalMark />PHOTO<span>WORKSPACE</span></NuxtLink>
      <nav aria-label="管理导航">
        <UiLiquidIndicator :index="active" />
        <NuxtLink v-for="(tab, index) in tabs" :key="tab.path" :to="tab.path" :data-selected="active === index">
          <UiIcon :name="tab.icon" />{{ tab.label }}
        </NuxtLink>
        <NuxtLink to="/" target="_blank" class="visit-journal">查看网站 ↗</NuxtLink>
      </nav>
      <SiteThemeSelector />
      <button class="admin-quiet" type="button" @click="logout">退出</button>
    </header>
    <main class="admin-main"><slot /></main>
    <UiToastHost />
  </div>
</template>
