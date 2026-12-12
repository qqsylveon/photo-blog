<script setup lang="ts">
import JournalDoodle from '~/components/ui/JournalDoodle.vue'
import type { AdminCategory } from '../../../shared/types/admin'

definePageMeta({ layout: 'admin', middleware: 'admin', keepalive: true, scrollToTop: false })

const { data: categories, pending: loadPending, error: loadError, refresh } = await useFetch<AdminCategory[]>('/api/admin/categories', { lazy: true })
const name = ref(''), slug = ref(''), error = ref(''), message = ref('')
const nameInput = ref<HTMLInputElement | null>(null)
const savingSlug = ref('')
const locked = computed(() => Boolean(savingSlug.value || loadPending.value || loadError.value))
const drafts = ref<AdminCategory[]>([])
const existing = computed(() => new Map(categories.value?.map(item => [item.slug, item])))
const duplicate = computed(() => existing.value.has(slug.value))
const visible = computed(() => drafts.value.filter(item => item.active).sort((a, b) => a.position - b.position))

function changed(row: AdminCategory, original = existing.value.get(row.slug)) {
  return original && (row.name !== original.name || row.position !== original.position || row.active !== original.active)
}

// A save refreshes the whole list. Keep unfinished edits in the other rows.
watch(categories, (incoming, previous) => {
  const before = new Map(previous?.map(item => [item.slug, item]))
  const edited = drafts.value.filter(row => row.slug !== savingSlug.value && changed(row, before.get(row.slug)))
  const pending = new Map(edited.map(row => [row.slug, row]))
  drafts.value = (incoming ?? []).map(row => pending.get(row.slug) ?? { ...row })
}, { immediate: true })

function focusCategory(id: string) {
  const input = document.getElementById('category-name-' + id)
  input?.focus({ preventScroll: true })
  input?.scrollIntoView({ block: 'center' })
}

async function save(category: AdminCategory) {
  if (locked.value) return false
  savingSlug.value = category.slug
  error.value = ''
  message.value = ''
  try {
    await $fetch('/api/admin/categories', { method: 'PUT', body: category })
    await Promise.all([refresh(), refreshNuxtData('photo-category-options')])
    message.value = '分类已保存'
    return true
  } catch (cause: any) {
    error.value = cause.data?.statusMessage || '保存失败，请重新登录'
    return false
  } finally {
    savingSlug.value = ''
  }
}

async function create() {
  if (!name.value.trim() || !slug.value || duplicate.value) return
  const position = (categories.value ?? []).reduce((next, row) => Math.max(next, row.position + 1), 0)
  if (await save({ name: name.value.trim(), slug: slug.value, active: true, position: Math.min(position, 1000) })) {
    name.value = ''
    slug.value = ''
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
      <section v-else class="admin-category-list">
        <header>
          <h2>全部分类 <span>{{ drafts.length }}</span></h2>
          <p>顺序数字越小，显示越靠前。每行单独保存。</p>
        </header>
        <div class="category-columns" aria-hidden="true">
          <span>名称</span><span>英文标识</span><span>顺序</span><span>启用</span>
        </div>
        <form v-for="row in drafts" :key="row.slug" class="admin-category-row admin-form"
          :class="{ 'is-edited': changed(row) }" :aria-label="'编辑分类 ' + row.slug" @submit.prevent="save(row)">
          <label class="row-name">
            <span class="admin-sort-instructions">名称</span>
            <input :id="'category-name-' + row.slug" v-model="row.name" maxlength="40" required :disabled="locked">
          </label>
          <span class="row-slug">{{ row.slug }}</span>
          <label class="row-position">
            <span>顺序</span>
            <input v-model.number="row.position" type="number" min="0" max="1000" required :disabled="locked">
          </label>
          <label class="row-toggle">
            <input v-model="row.active" type="checkbox" :disabled="locked">
            <span>启用</span>
          </label>
          <button :class="changed(row) ? 'admin-primary' : 'admin-secondary'" :disabled="locked || !row.name.trim()">
            {{ savingSlug === row.slug ? '保存中' : '保存' }}
          </button>
        </form>
      </section>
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
.admin-category-list { padding-block-end: .55rem; }
.admin-category-list h2 span {
  padding: .13rem .6rem;
  border-radius: 99px;
  background: color-mix(in srgb, var(--journal-blossom, #dc9a9e) 22%, var(--color-surface));
  font-size: .85rem;
}
.category-preview p, .admin-category-list header p, .category-columns, .row-slug {
  margin: 0;
  font-size: .84rem;
  color: var(--color-muted);
  line-height: 1.65;
}
.category-columns, .admin-category-list .admin-category-row {
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr) 5.5rem 3rem 5rem;
  gap: clamp(.7rem, 1.5vw, 1.25rem);
  align-items: center;
}
.category-columns { margin: 1.6rem 0 .6rem; }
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
  .row-toggle span, .row-position span {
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
  .admin-category-list header { margin-bottom: 1rem; }
  .admin-category-list .admin-category-row {
    grid-template-columns: minmax(0, 1fr) auto auto;
    grid-template-areas: "name name name" "slug slug slug" "position switch save";
    gap: .55rem;
    padding-block: 1.1rem;
  }
  .row-name { grid-area: name; }
  .row-slug { grid-area: slug; }
  .admin-category-row .row-position { grid-area: position; display: flex; gap: .4rem; align-items: center; }
  .row-position span { flex: none; }
  .admin-category-row .row-position input { max-width: 5rem; }
  .admin-category-row .row-toggle { grid-area: switch; }
  .admin-category-row button { grid-area: save; }
}
@media (max-width: 390px) {
  .admin-category-row .row-toggle { flex-direction: column; gap: .15rem; font-size: .8rem; }
}
</style>
