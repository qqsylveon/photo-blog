<script setup lang="ts">
import { nextTick } from 'vue'
import JournalDoodle from '~/components/ui/JournalDoodle.vue'
import { useCategoryDrag } from '~/composables/useCategoryDrag'
import { announceGalleryOrder } from '~/utils/gallery'
import type { AdminCategory } from '../../../shared/types/admin'

definePageMeta({ layout: 'admin', middleware: 'admin', keepalive: true, scrollToTop: false })

const { data: categories, pending: loadPending, error: loadError, refresh } = await useFetch<AdminCategory[]>('/api/admin/categories', { lazy: true })
const name = ref(''), slug = ref(''), error = ref(''), message = ref('')
const nameInput = ref<HTMLInputElement | null>(null)
const saving = ref<'create' | 'all' | null>(null)
const locked = computed(() => Boolean(saving.value || loadPending.value || loadError.value))
const drafts = ref<AdminCategory[]>([])
const duplicate = computed(() => drafts.value.some(row => row.slug === slug.value))
const visible = computed(() => drafts.value.filter(row => row.active))
const announcement = ref('')
const { drag, rowStyle, beginDrag } = useCategoryDrag(move)

function changed(row: AdminCategory, index: number) {
  const saved = categories.value?.[index]
  return !saved || row.slug !== saved.slug || row.name.trim() !== saved.name || row.active !== saved.active
}
const canSave = computed(() => !locked.value && !drag.value && drafts.value.some(changed) &&
  drafts.value.every(row => row.name.trim()))

watch(categories, incoming => {
  // Adding a new category must not publish or reset edits in the list.
  if (saving.value === 'create' && incoming?.length) drafts.value.push({ ...incoming.at(-1)! })
  else drafts.value = (incoming ?? []).map(row => ({ ...row }))
}, { immediate: true, flush: 'sync' })

function move(from: number, to: number) {
  if (locked.value || drag.value || from === to || to < 0 || to >= drafts.value.length) return
  const row = drafts.value.splice(from, 1)[0]!
  drafts.value.splice(to, 0, row)
  announcement.value = row.name + ' 已移到第 ' + (to + 1) + ' 位'
}
async function moveWithKey(event: KeyboardEvent, from: number, step: number) {
  const handle = event.currentTarget as HTMLButtonElement
  move(from, from + step)
  await nextTick()
  handle.focus({ preventScroll: true })
  handle.scrollIntoView({ block: 'nearest' })
}

function focusCategory(id: string) {
  const input = document.getElementById('category-name-' + id)
  input?.focus({ preventScroll: true })
  input?.scrollIntoView({ block: 'center' })
}

async function saveAll() {
  if (!canSave.value) return
  saving.value = 'all'
  error.value = message.value = ''
  try {
    categories.value = await $fetch<AdminCategory[]>('/api/admin/categories/bulk', {
      method: 'PUT',
      body: drafts.value.map(({ slug, name, active }) => ({ slug, name: name.trim(), active }))
    })
    announceGalleryOrder()
    message.value = '分类和顺序已保存'
    await refreshNuxtData('photo-category-options')
  } catch (cause: any) {
    error.value = cause.data?.statusMessage || '保存失败，修改已保留，请重试'
  } finally {
    saving.value = null
  }
}

async function create() {
  if (locked.value || drag.value || !name.value.trim() || !slug.value || duplicate.value) return
  const position = (categories.value ?? []).reduce((next, row) => Math.max(next, row.position + 1), 0)
  saving.value = 'create'
  error.value = message.value = ''
  try {
    const created = await $fetch<AdminCategory>('/api/admin/categories', {
      method: 'PUT', body: { name: name.value.trim(), slug: slug.value, active: true, position: Math.min(position, 1000) }
    })
    categories.value = [...(categories.value ?? []), created]
    name.value = slug.value = ''
    announceGalleryOrder()
    message.value = '分类已新增'
    await refreshNuxtData('photo-category-options')
  } catch (cause: any) {
    error.value = cause.data?.statusMessage || '新增失败，请重试'
  } finally {
    saving.value = null
  }
}

useAdminFeedback(message, error)
</script>

<template>
  <section class="category-studio">
    <div class="admin-heading">
      <div>
        <h1>分类管理<JournalDoodle kind="paws" /></h1>
        <p class="admin-description">启用的分类会出现在摄影集顶部。停用后，照片仍保留原来的分类。</p>
      </div>
    </div>
    <p v-if="error" class="admin-error" role="alert">{{ error }}</p>
    <div class="category-layout">
      <aside class="category-tools">
        <section v-if="categories && !loadError" class="category-preview">
          <h2><UiIcon name="eye" />摄影集预览</h2>
          <div class="category-chips" role="group" aria-label="摄影集分类预览">
            <span>全部</span>
            <button v-for="category in visible" :key="category.slug" type="button" :disabled="locked"
              @click="focusCategory(category.slug)">
              <UiCategoryLabel :name="category.name || category.slug" />
            </button>
          </div>
          <p>{{ visible.length ? '点选分类名，直接编辑这一项。' : '启用分类后，可在这里预览。' }}</p>
        </section>
        <form class="admin-category-new admin-form" @submit.prevent="create">
          <header>
            <h2><UiIcon name="leaf" />新建分类</h2>
            <span v-if="name.trim()" class="category-sample"><UiCategoryLabel :name="name.trim()" /></span>
          </header>
          <label>分类名称
            <input ref="nameInput" v-model="name" maxlength="40" required placeholder="例如：城市" :disabled="locked">
          </label>
          <label>英文标识
            <input v-model.trim="slug" pattern="(?:[a-z0-9]|-)+" maxlength="80" required placeholder="例如：city"
              :disabled="locked" :aria-invalid="duplicate" aria-describedby="slug-help" autocapitalize="none" spellcheck="false">
          </label>
          <small id="slug-help" :class="{ 'slug-error': duplicate }" aria-live="polite">
            {{ duplicate ? '这个英文标识已使用，请换一个。' : '用于分类链接，可用小写字母、数字和短横线。' }}
          </small>
          <button class="admin-primary" :disabled="locked || duplicate || !name.trim() || !slug">
            <UiIcon name="plus" />新增分类
          </button>
        </form>
      </aside>
      <UiSkeleton v-if="loadPending && !categories" variant="list" label="正在加载分类" />
      <UiEmptyState v-else-if="loadError" art="error" title="分类暂未加载。" description="重新加载后即可继续修改，原有分类会保留。">
        <button class="admin-secondary" @click="refresh()">重新加载分类</button>
      </UiEmptyState>
      <UiEmptyState v-else-if="!drafts.length" art="category" title="给照片一个小小的归处。" description="为第一个分类起个名字，就能按主题整理照片。">
        <button class="admin-secondary" @click="nameInput?.focus()">添加第一个分类</button>
      </UiEmptyState>
      <form v-else class="admin-category-list" :class="{ sorting: drag }" @submit.prevent="saveAll">
        <header>
          <h2>全部分类 <span>{{ drafts.length }}</span></h2>
          <button type="submit" class="admin-primary" :disabled="!canSave">
            <UiIcon name="save" />{{ saving === 'all' ? '保存中' : '保存全部' }}
          </button>
        </header>
        <p id="category-help">拖动左侧手柄调整顺序，也可选中手柄后按 ↑ ↓ 移动。</p>
        <span class="admin-sort-instructions" role="status">{{ announcement }}</span>
        <div class="category-columns" aria-hidden="true">
          <span></span><span>名称</span><span>英文标识</span><span>启用</span>
        </div>
        <div v-for="(row, index) in drafts" :key="row.slug" class="admin-category-row admin-form"
          :class="{ 'is-edited': changed(row, index), 'is-dragging': drag?.from === index }" :style="rowStyle(index)"
          role="group" :aria-label="'编辑分类 ' + row.slug">
          <button type="button" class="category-grip" :disabled="locked" :aria-label="'调整顺序 ' + row.name"
            aria-describedby="category-help" aria-keyshortcuts="ArrowUp ArrowDown"
            @pointerdown="beginDrag($event, index)" @keydown.up.prevent="moveWithKey($event, index, -1)"
            @keydown.down.prevent="moveWithKey($event, index, 1)">
            <svg viewBox="0 0 20 24" width="20" height="24" fill="currentColor" aria-hidden="true">
              <g v-for="y in [5, 12, 19]" :key="y"><circle cx="6.5" :cy="y" r="1.8"/><circle cx="13.5" :cy="y" r="1.8"/></g>
            </svg>
          </button>
          <label class="row-name">
            <span class="admin-sort-instructions">名称</span>
            <input :id="'category-name-' + row.slug" v-model="row.name" maxlength="40" required :disabled="locked">
          </label>
          <span class="row-slug">{{ row.slug }}</span>
          <label class="row-toggle">
            <input v-model="row.active" type="checkbox" :disabled="locked">
            <span>启用</span>
          </label>
        </div>
      </form>
    </div>
  </section>
</template>

<style scoped>
.category-layout {
  display: grid;
  grid-template-columns: minmax(17rem, .85fr) minmax(0, 2fr);
  align-items: start;
  gap: clamp(1rem, 2vw, 1.8rem);
}
.category-tools {
  position: sticky;
  top: var(--workspace-sticky, 102px);
  display: grid;
  gap: 1rem;
}
.category-studio h2 {
  display: flex;
  align-items: center;
  gap: .55rem;
  margin: 0;
  font-size: 1.15rem;
  font-weight: 650;
  white-space: nowrap;
}
.category-studio h2 .ui-icon { color: var(--color-accent); }
.category-studio header {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: .7rem;
}
.category-preview, .category-tools .admin-category-new, .admin-category-list {
  --inset: clamp(1.1rem, 2vw, 1.7rem);
  min-width: 0;
  padding: var(--inset);
  border: 1px solid var(--color-line);
  border-radius: 24px;
  background: var(--glass-fill);
  box-shadow: inset 0 1px 0 var(--glass-edge), var(--card-shadow);
}
.category-preview { background: color-mix(in srgb, var(--ui-success) 9%, var(--color-surface)); }
.category-chips {
  display: flex;
  gap: .55rem;
  flex-wrap: wrap;
  max-height: 12rem;
  padding: .35rem;
  margin: .85rem -.35rem .5rem;
  overflow: auto;
}
.category-chips > *, .category-sample {
  max-width: 100%;
  padding: .5rem .85rem;
  border: 1px solid var(--color-line);
  border-radius: 99px;
  font: inherit;
  font-size: .92rem;
  line-height: 1.5;
  overflow-wrap: anywhere;
  color: var(--color-text);
  background: var(--glass-fill);
}
.category-chips button { cursor: pointer; }
.category-chips > span, .category-chips button:hover {
  background: var(--color-elevated);
  border-color: color-mix(in srgb, var(--ui-success) 44%, var(--color-line));
}
.category-tools .admin-category-new {
  margin: 0;
  grid-template-columns: minmax(0, 1fr);
  gap: 1rem;
}
.category-sample {
  font-size: .83rem;
  padding: .3rem .7rem;
  background: color-mix(in srgb, var(--journal-honey, #eeca76) 20%, var(--color-surface));
}
.admin-category-new small { margin-top: -.65rem; }
.admin-category-new .slug-error { color: var(--ui-danger); }
.admin-category-list { padding-block: 0 .55rem; }
.admin-category-list header {
  position: sticky;
  top: var(--workspace-sticky);
  z-index: 2;
  margin-inline: calc(-1 * var(--inset));
  padding: 1rem var(--inset);
  border-radius: 23px 23px 12px 12px;
  background: color-mix(in srgb, var(--color-surface) 96%, transparent);
  border-bottom: 1px solid var(--color-line);
}
.admin-category-list #category-help { margin-block: 1rem .7rem; }
.admin-category-list h2 span {
  padding: .13rem .6rem;
  border-radius: 99px;
  background: color-mix(in srgb, var(--journal-blossom, #dc9a9e) 22%, var(--color-surface));
  font-size: .85rem;
}
.category-preview p, .admin-category-list p, .category-columns, .row-slug {
  margin: 0;
  font-size: .84rem;
  color: var(--color-muted);
  line-height: 1.65;
}
.category-columns, .admin-category-list .admin-category-row {
  display: grid;
  grid-template-columns: 44px minmax(0, 1.5fr) minmax(0, 1fr) 3rem;
  gap: clamp(.7rem, 1.5vw, 1.25rem);
  align-items: center;
}
.category-columns { margin-bottom: .6rem; }
.category-columns span:nth-child(4) { text-align: center; }
.admin-category-list .admin-category-row {
  margin: 0;
  padding: .9rem 0;
  border: 0;
  border-top: 1px solid var(--color-line);
  border-radius: 0;
  background: none;
  box-shadow: none;
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}
.category-grip {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  scroll-margin-block: calc(var(--workspace-sticky) + 7rem) 3rem;
  color: var(--color-muted);
  background: transparent;
  border: 0;
  border-radius: 12px;
  cursor: grab;
  touch-action: none;
  user-select: none;
  -webkit-touch-callout: none;
}
.category-grip:is(:hover, :focus-visible), .is-dragging .category-grip {
  color: var(--color-text);
  background: color-mix(in srgb, var(--ui-success) 12%, transparent);
}
.is-dragging .category-grip { cursor: grabbing; }
.admin-category-list .is-dragging {
  position: relative;
  z-index: 1;
  background: var(--color-elevated);
  border-radius: 16px;
  box-shadow: 0 8px 25px color-mix(in srgb, var(--color-text) 14%, transparent);
  outline: 1px solid color-mix(in srgb, var(--ui-success) 40%, var(--color-line));
}
@media (prefers-reduced-motion: no-preference) {
  .sorting .admin-category-row:not(.is-dragging) { transition: transform .17s ease-out; }
}
.admin-category-row label, .admin-category-row input { min-width: 0; }
.admin-category-row.is-edited .row-slug { color: var(--color-accent); }
.row-slug { overflow-wrap: anywhere; }
.admin-category-row .row-toggle {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 44px;
  cursor: pointer;
}
.admin-category-row .row-toggle input[type="checkbox"] {
  width: 2.6rem;
  height: 1.55rem;
  border-radius: 3rem;
  background: color-mix(in srgb, var(--color-muted) 24%, var(--color-surface));
  border: 1px solid var(--color-line);
}
.admin-category-row .row-toggle input[type="checkbox"]::after {
  content: "";
  position: absolute;
  inset: 50% auto auto .19rem;
  width: 1.08rem;
  height: 1.08rem;
  border: 0;
  border-radius: 50%;
  background: var(--color-elevated);
  box-shadow: 0 1px 3px #0002;
  transform: translateY(-50%);
}
.admin-category-row .row-toggle input[type="checkbox"]:checked { background: var(--ui-success); }
.admin-category-row .row-toggle input[type="checkbox"]:checked::after { transform: translate(1rem, -50%); }
@media (min-width: 701px) {
  .row-toggle span {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
}
@media (max-height: 820px) { .category-tools { position: static; } }
@media (max-width: 1020px) {
  .category-layout { grid-template-columns: minmax(0, 1fr); }
  .category-tools { position: static; grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 700px) {
  .category-tools { grid-template-columns: minmax(0, 1fr); }
  .category-columns { display: none; }
  .admin-category-list { --inset: .85rem; }
  .admin-category-list header { gap: .35rem; padding-block: .65rem; }
  .admin-category-list header button { padding-inline: .8rem; }
  .admin-category-list h2 { gap: .3rem; font-size: 1rem; }
  .admin-category-list .admin-category-row {
    grid-template-columns: 44px minmax(0, 1fr) 3rem;
    grid-template-areas: "grip name switch" "grip slug switch";
    gap: .2rem .55rem;
    padding-block: .8rem;
  }
  .category-grip { grid-area: grip; }
  .row-name { grid-area: name; }
  .row-slug { grid-area: slug; padding-left: .35rem; }
  .admin-category-row .row-toggle { grid-area: switch; flex-direction: column; gap: .15rem; font-size: .8rem; }
}
</style>
