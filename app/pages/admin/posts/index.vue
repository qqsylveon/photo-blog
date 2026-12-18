<script setup lang="ts">
import { thumbnailSrc } from '#shared/media'
import JournalDoodle from '~/components/ui/JournalDoodle.vue'
import { formatPostDate, topicLabel } from '#shared/notebook'
import JournalFilters from '~/components/admin/JournalFilters.vue'
import MomentBodyPreview from '~/components/notebook/MomentBodyPreview.vue'
import MomentBodyWidth from '~/components/notebook/MomentBodyWidth.vue'
import { useLikeUpdates } from '~/composables/useLikeUpdates'
import { onPageActive } from '~/utils/active-page'
import type { AdminPost } from '../../../../shared/types/notebook'
defineOptions({ name: 'AdminPostLibrary' })
definePageMeta({ layout: 'admin', middleware: 'admin', keepalive: true, scrollToTop: false })
const { data: posts,pending:loadPending, refresh, error: loadError } = await useFetch<AdminPost[]>('/api/admin/posts',{key:'admin-posts',lazy:true})
useLikeUpdates('post', (id, { likeCount }) => {
  if (posts.value) posts.value = posts.value.map(post => post.id === id ? { ...post, likeCount } : post)
})
// A like can arrive between SSR and hydration, or on a different device.
// Reconcile totals only, without replacing the feed or disturbing its scroll.
onPageActive(() => {
  const controller = new AbortController()
  let request = 0
  async function syncCounts() {
    const snapshot = posts.value
    if (!snapshot?.length) return
    const current = ++request
    try {
      const counts = await $fetch<Record<string, number>>('/api/admin/post-likes', { signal: controller.signal })
      if (controller.signal.aborted || current !== request || posts.value !== snapshot) return
      if (snapshot.every(post => post.likeCount === (counts[post.id] ?? 0))) return
      posts.value = snapshot.map(post => {
        const likeCount = counts[post.id] ?? 0
        return post.likeCount === likeCount ? post : { ...post, likeCount }
      })
    } catch { /* Leave the last confirmed numbers visible until the next visit. */ }
  }
  void syncCounts()
  window.addEventListener('focus', syncCounts)
  return () => { controller.abort(); window.removeEventListener('focus', syncCounts) }
})
const message = ref(''), error = ref(''), pendingDelete = ref(''), busy = ref(false)
const preview = ref<{ images: AdminPost['images']; index: number } | null>(null)
const labels = { all: '全部', public: '公开', private: '私密', draft: '草稿' }
type PostFilter = keyof typeof labels
const filter = ref<PostFilter>('all')
const postGroup = (post: AdminPost) => post.status === 'draft' ? 'draft' : post.visibility
const options = computed(() => {
  const counts = { all: posts.value?.length ?? 0, public: 0, private: 0, draft: 0 }
  for (const post of posts.value ?? []) counts[postGroup(post)]++
  return (Object.keys(labels) as PostFilter[]).map(value => ({ value, label: labels[value], count: counts[value] }))
})
const visiblePosts = computed(() => (posts.value ?? [])
  .filter(post => filter.value === 'all' || filter.value === postGroup(post)))
function chooseGroup(value: PostFilter) {
  pendingDelete.value = ''
  filter.value = value
}
onDeactivated(() => { pendingDelete.value = ''; preview.value = null })
async function remove(id: string) {
  busy.value = true; error.value = ''
  try { await $fetch(`/api/admin/posts/${id}`, { method: 'DELETE' }); pendingDelete.value = ''; await refresh(); message.value = '动态已移除，公开页面与配图入口已关闭' }
  catch { error.value = '移除失败，请重试' }
  finally { busy.value = false }
}
useAdminFeedback(message,error)
</script>
<template>
  <section>
    <div class="admin-heading">
      <div>
        <h1>动态<JournalDoodle kind="puppy" /></h1>
        <p class="admin-description">公开的动态会出现在「关于我」，私密动态和草稿只留在这里。</p>
      </div>
      <NuxtLink to="/admin/posts/new" class="admin-primary"><UiIcon name="plus"/>写一条动态</NuxtLink>
    </div>
    <p v-if="error" role="alert" class="admin-error">{{ error }}</p>
    <UiSkeleton v-if="loadPending && !posts" variant="list" label="正在加载动态档案"/>
    <UiEmptyState v-else-if="loadError" art="error" title="动态档案暂未加载。" description="重新加载，继续整理自己的记录。">
      <button class="admin-secondary" @click="refresh()">重新加载动态档案</button>
    </UiEmptyState>
    <template v-else-if="posts?.length">
      <JournalFilters aria-label="筛选动态" :model-value="filter" :options="options" :disabled="busy" @update:model-value="chooseGroup"/>
      <MomentBodyWidth v-if="visiblePosts.length" v-slot="{ width }" class="admin-moment-list">
        <article v-for="post in visiblePosts" :key="post.id" class="admin-moment-item" :data-post-id="post.id" :data-audience="postGroup(post)">
          <header>
            <span class="admin-photo-status" :data-status="postGroup(post) === 'public' ? 'published' : postGroup(post)">{{ labels[postGroup(post)] }}</span>
            <span class="post-topic">{{ post.topicLabel || topicLabel(post.topic) }}</span>
            <time v-if="post.updatedAt" :datetime="post.updatedAt">{{ formatPostDate(post.updatedAt) }}</time>
          </header>
          <div class="post-preview">
            <h2 v-if="post.title || !post.body">{{ post.title || '图片动态' }}</h2>
            <MomentBodyPreview v-if="post.body" :body="post.body" :document="post.bodyDoc" :width="width" />
            <div v-if="post.images.length" class="post-strip" :class="{ 'post-strip--single': post.images.length === 1 }">
              <button v-for="(asset, index) in post.images" :key="asset.id" type="button"
                :aria-label="`查看第${index + 1}张图片`" @click="preview = { images: post.images, index }">
                <img :src="thumbnailSrc(asset.image)" :width="asset.image.width" :height="asset.image.height"
                  alt="" loading="lazy" fetchpriority="low" decoding="async">
              </button>
            </div>
          </div>
          <footer class="admin-row-actions">
            <span class="post-stats">
              <span class="post-views"><UiIcon name="eye"/>{{ post.viewCount }} 次浏览</span>
              <span data-post-likes><UiIcon name="heart"/>{{ post.likeCount ?? 0 }} 赞</span>
            </span>
            <template v-if="pendingDelete === post.id">
              <span>确认移除此动态？</span>
              <button class="admin-secondary" :disabled="busy" @click="remove(post.id)">确认移除</button>
              <button class="admin-quiet" :disabled="busy" @click="pendingDelete = ''">取消</button>
            </template>
            <template v-else>
              <button class="admin-quiet" :disabled="busy" @click="pendingDelete = post.id"><UiIcon name="trash"/>移除</button>
              <NuxtLink :to="`/admin/posts/${post.id}`" class="admin-action-link"><UiIcon name="edit"/>编辑动态</NuxtLink>
            </template>
          </footer>
        </article>
      </MomentBodyWidth>
      <UiEmptyState v-else art="note" :title="filter === 'draft' ? '还没有草稿。' : `还没有${labels[filter]}动态。`" description="切换到全部，看看其他记录。">
        <button class="admin-secondary" @click="chooseGroup('all')">查看全部动态</button>
      </UiEmptyState>
    </template>
    <UiEmptyState v-else art="note" title="第一条记录，从此刻开始。" description="日常、骑行、器材或一句随想，都可以写在这里。">
      <NuxtLink to="/admin/posts/new" class="admin-secondary"><UiIcon name="edit"/>开始写一条</NuxtLink>
    </UiEmptyState>
    <NotebookImageViewer v-if="preview" :images="preview.images" :initial-index="preview.index" @close="preview = null" />
  </section>
</template>

<style scoped>
.admin-moment-list {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin-top: 1.25rem;
  gap: clamp(1rem, 2vw, 1.5rem);
}
.admin-moment-item {
  --bookmark: #81b8a5;
  position: relative;
  flex-direction: column;
  gap: 1rem;
  padding: 1.4rem 1.5rem 1rem;
  border-radius: 1.65rem;
  background: var(--color-surface);
  min-width: 0;
}
.admin-moment-item[data-audience="draft"] { --bookmark: var(--journal-honey, #e6af61); }
.admin-moment-item[data-audience="private"] { --bookmark: var(--journal-blossom, #df90a4); }
.admin-moment-item::after {
  content: '';
  position: absolute;
  inset: -1px 1.65rem auto auto;
  width: 1.2rem;
  height: 2.1rem;
  background: var(--bookmark);
  clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 78%, 0 100%);
}
.admin-moment-item header {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: .45rem .8rem;
  padding-right: 2rem;
  font-size: .86rem;
  color: var(--color-muted);
}
.post-topic { overflow-wrap: anywhere; font-weight: 600; }
.admin-moment-item time { margin-left: auto; font-size: .8rem; }
.admin-photo-status[data-status="private"] {
  background: color-mix(in srgb, var(--bookmark) 20%, var(--color-surface));
  color: color-mix(in srgb, var(--color-text) 80%, #b54b75);
}
.post-preview { display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; gap: .75rem; }
.post-preview h2 { margin: 0; font-size: 1.24rem; font-weight: 650; }
.post-strip {
  display: grid;
  width: min(100%, 22rem);
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: .45rem;
}
.post-strip:has(button:nth-child(2):last-child) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.post-strip button {
  min-width: 0;
  padding: 0;
  cursor: zoom-in;
  aspect-ratio: 1;
  border: 1px solid var(--color-line);
  border-radius: .9rem;
  background: color-mix(in srgb, var(--color-bg) 65%, transparent);
  overflow: hidden;
}
.post-strip img { display: block; width: 100%; height: 100%; object-fit: contain; }
.post-strip--single { display: block; }
.post-strip--single button { display: block; max-width: 100%; aspect-ratio: auto; }
.post-strip--single img { width: auto; max-width: 100%; height: auto; max-height: min(55svh, 26rem); }
.admin-moment-item footer {
  justify-content: flex-end;
  padding-top: .75rem;
  border-top: 1px solid var(--color-line);
  margin-top: auto;
}
.post-stats, .post-stats > span {
  display: inline-flex;
  align-items: center;
  gap: .35rem;
}
.post-stats {
  flex-wrap: wrap;
  gap: .25rem .9rem;
  margin-right: auto;
  color: var(--color-muted);
  font-size: .84rem;
  font-variant-numeric: tabular-nums;
}
.post-stats [data-post-likes] .ui-icon { color: color-mix(in srgb, var(--journal-blossom) 65%, var(--color-text)); fill: currentColor; }
@media (max-width: 940px) {
  .admin-moment-list { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 560px) {
  .admin-moment-item { padding: 1rem; }
  .admin-moment-item time { margin: 0; }
  .admin-moment-item header { gap: .5rem; }
  .admin-moment-item footer { gap: .25rem; }
  .post-stats { flex-basis: 100%; margin-bottom: .3rem; }
  .admin-moment-item footer :is(a, button) { padding-inline: .6rem; }
}
</style>
