<script setup lang="ts">
import type { AdminPhotoPublication } from '~/composables/useAdminPhotoPublication'

const props = defineProps<{ batch: AdminPhotoPublication }>()
const emit = defineEmits<{ dismiss: [] }>()

const total = computed(() => props.batch.items.length)
const processed = computed(() => props.batch.items.filter(item => ['ready', 'skipped', 'published'].includes(item.status)).length)
const skipped = computed(() => props.batch.items.filter(item => item.status === 'skipped').length)
const finished = computed(() => ['done', 'failed', 'unconfirmed'].includes(props.batch.phase))
const summary = computed(() => {
  const { phase, current } = props.batch
  if (phase === 'waiting') return '等待发布'
  if (phase === 'done') return `已发布 ${total.value - skipped.value} 张，跳过 ${skipped.value} 张`
  if (phase === 'failed') return '批量发布失败'
  if (phase === 'unconfirmed') return '发布状态待确认'
  if (phase === 'committing') return '正在提交发布'
  return current ? `正在准备「${current.title}」的展示图（${current.copied} / ${current.variants}）` : '正在准备照片'
})

const captions = { waiting: '等待发布', preparing: '正在准备', ready: '已就绪，等待提交', skipped: '已发布，已跳过', published: '已发布' }

function itemCaption(item: AdminPhotoPublication['items'][number]) {
  if (item.status !== 'skipped') {
    if (props.batch.phase === 'unconfirmed') return '待核对'
    if (props.batch.phase === 'failed') return item.status === 'preparing' ? '处理失败' : '本次未发布'
  }
  return captions[item.status]
}
</script>

<template>
  <section class="publish-progress" aria-labelledby="publish-progress-title">
    <div class="publish-progress__heading">
      <h2 id="publish-progress-title">发布进度</h2>
      <button v-if="finished" class="admin-quiet" type="button" @click="emit('dismiss')">关闭发布进度</button>
    </div>
    <div class="publish-progress__summary">
      <p role="status">{{ summary }}</p>
      <span class="admin-meta">已处理 {{ processed }} / {{ total }} 张</span>
    </div>
    <progress aria-label="照片发布准备进度" :value="processed" :max="total" />
    <p v-if="batch.message" role="alert" class="admin-error">{{ batch.message }}</p>
    <ul class="publish-progress__queue" aria-label="本批照片">
      <li v-for="item in batch.items" :key="item.id" :data-processing="item === batch.current && !finished">
        <span>{{ item.title }}</span><span class="admin-meta">{{ itemCaption(item) }}</span>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.publish-progress {
  display: grid;
  gap: .7rem;
  margin: 0 0 1rem;
  padding: 1rem 1.2rem;
  background: var(--glass-fill);
  border: 1px solid var(--color-line);
  border-radius: 16px;
}
.publish-progress__heading,
.publish-progress__summary,
.publish-progress__queue li {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: .4rem 1rem;
  flex-wrap: wrap;
}
.publish-progress__heading h2 { font-size: 1rem; font-weight: 600; }
.publish-progress__heading h2, .publish-progress p { margin: 0; overflow-wrap: anywhere; }
.publish-progress progress { width: 100%; accent-color: var(--color-accent); }
.publish-progress__queue { max-height: 12rem; overflow: auto; list-style: none; margin: 0; padding: 0; }
.publish-progress__queue li { padding: .45rem 0; border-top: 1px solid var(--color-line); overflow-wrap: anywhere; }
.publish-progress__queue li[data-processing='true'] { color: var(--color-accent); }
</style>
