<script setup lang="ts">
import JournalDoodle from '~/components/ui/JournalDoodle.vue'
import NotebookCats from '~/components/notebook/NotebookCats.vue'
import { useLikeUpdates } from '~/composables/useLikeUpdates'
import type { PostImage, PostPage, PublicPost } from '../../shared/types/notebook'
definePageMeta({ keepalive: true, scrollToTop: false })
const galleryLink = inject('galleryLink', '/gallery')
const { data: copy } = await useSiteCopy()
const { data: feed, pending:feedPending, error: loadError, refresh } = await useFetch<PostPage>('/api/public/posts', { lazy:true, default: () => ({ items: [], nextCursor: null }) })
const updateLike = useLikeUpdates('post', (id, state) => {
  const items = feed.value.items.map(post => post.id === id ? { ...post, ...state } : post)
  feed.value = { ...feed.value, items }
})
const loadingMore = ref(false), moreError = ref(''), selected = ref<{ images: PostImage[]; index: number } | null>(null)
const paragraphs = computed(() => copy.value.aboutBody.split(/\n\s*\n/).filter(Boolean))
const readable = useReadingVisibility()
const feedScroller=ref<HTMLElement|null>(null)
useNotebookScroll(feedScroller)
onDeactivated(() => { selected.value = null })
async function more() {
  if (!feed.value.nextCursor || loadingMore.value) return
  loadingMore.value = true; moreError.value = ''
  try {
    const next = await $fetch<PostPage>('/api/public/posts', { query: { cursor: feed.value.nextCursor } })
    const known = new Set(feed.value.items.map(post => post.id))
    feed.value = { items: [...feed.value.items, ...next.items.filter(post => !known.has(post.id))], nextCursor: next.nextCursor }
  } catch { moreError.value = '加载失败，可以再试一次。' }
  finally { loadingMore.value = false }
}
function showImages(post: PublicPost, index: number) { selected.value = { images: post.images, index } }
useSeoMeta({
  title: '关于我 — PHOTO JOURNAL',
  description: '关于这册个人摄影日志，以及我观看日常的方式。'
})
</script>

<template>
  <article class="about-page about-page--feed">
    <div class="about-notebook-layout">
      <header class="about-page__header">
        <h1>{{ copy.aboutTitle }}<JournalDoodle kind="bike" /></h1>
        <p v-if="copy.aboutStatement" class="about-page__statement">{{ copy.aboutStatement }}</p>
      </header>
      <aside class="about-profile" data-native-scroll><div class="about-profile__identity"><UiAuthorAvatar class="profile-avatar" :name="copy.authorName" :src="copy.authorAvatar"/><div><h2>{{ copy.authorName }}</h2><p>{{ copy.authorTagline }}</p></div></div><div class="about-page__body"><p v-for="(paragraph, index) in paragraphs" :key="index">{{ paragraph }}</p></div></aside>
      <section class="moments-feed" aria-labelledby="moments-title">
        <header class="moments-feed__heading">
          <div><h2 id="moments-title">近况与记录</h2><p>照片之外，也有一些想留下的话。</p></div>
          <NotebookCats />
        </header>
        <div ref="feedScroller" class="moments-feed__list" data-native-scroll role="region" aria-label="动态列表" tabindex="0">
          <UiSkeleton v-if="feedPending&&!feed.items.length" variant="feed" label="正在加载动态"/>
          <UiEmptyState v-else-if="loadError" art="error" title="动态暂时没有加载出来。" description="稍等一下，或重新加载试试。"><button class="admin-secondary" @click="refresh()">重新加载</button></UiEmptyState>
          <template v-else>
            <NotebookMomentCard v-for="post in feed.items" :key="post.id" :post="post" :author="copy.authorName" :avatar="copy.authorAvatar" :readable="readable" @images="showImages" @like="updateLike"/>
            <UiEmptyState v-if="!feed.items.length" class="moments-empty" title="留一处地方，给正在发生的生活。" description="新的记录，会慢慢写在这里。"><NuxtLink :to="galleryLink" class="admin-secondary">先看看照片</NuxtLink></UiEmptyState>
            <UiSkeleton v-if="loadingMore" variant="feed" label="正在加载更早的动态" :count="1"/>
            <button v-if="feed.nextCursor" class="moments-more" :disabled="loadingMore" @click="more">{{ loadingMore ? '正在翻阅…' : '看看更早的记录' }}</button><p v-if="moreError" role="alert">{{ moreError }}</p>
          </template>
        </div>
      </section>
    </div>
    <NotebookImageViewer v-if="selected" :images="selected.images" :initial-index="selected.index" @close="selected = null" />
  </article>
</template>
