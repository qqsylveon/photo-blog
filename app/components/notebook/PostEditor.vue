<script setup lang="ts">
import JournalMark from '~/components/ui/JournalMark.vue'
import JournalDoodle from '~/components/ui/JournalDoodle.vue'
import { postTopics } from '#shared/notebook'
import type { AdminPost, PostImage } from '../../../shared/types/notebook'
import { MAX_PHOTO_BYTES, PHOTO_ACCEPT, PHOTO_FORMATS, thumbnailSrc } from '#shared/media'
import { MAX_POST_BODY, plainPostDocument, postDocumentText } from '#shared/post-document'
import RichPostEditor from './RichPostEditor.vue'
const props = defineProps<{ postId?: string }>()
const { data: existing,pending:loadPending, error: loadError } = props.postId ? await useFetch<AdminPost>(`/api/admin/posts/${props.postId}`,{lazy:true}) : { data: ref<AdminPost | null>(null),pending:ref(false), error: ref(null) }
const {data:topics,pending:topicsPending,error:topicError}=await useFetch<Record<string,string>>('/api/admin/post-topics',{lazy:true,default:()=>({...postTopics})})
const form = reactive({ title: existing.value?.title ?? '', topic: existing.value?.topic ?? 'life', visibility: existing.value?.visibility ?? 'public' })
const bodyDoc = shallowRef(existing.value?.bodyDoc ?? plainPostDocument(existing.value?.body ?? ''))
const body = computed(() => postDocumentText(bodyDoc.value))
const overLimit = computed(() => body.value.length > MAX_POST_BODY)
const options=computed(()=>({...topics.value,...(existing.value?{[existing.value.topic]:existing.value.topicLabel||existing.value.topic}:{})}))
const images = ref<PostImage[]>(existing.value?.images ?? []), busy = ref(false), uploading = ref(false), error = ref('')
const editorReady=computed(()=>!loadPending.value&&!loadError.value&&(!props.postId||Boolean(existing.value)))
watch(existing, value => {
  if (!value) return
  Object.assign(form, { title: value.title, topic: value.topic, visibility: value.visibility })
  bodyDoc.value = value.bodyDoc ?? plainPostDocument(value.body)
  images.value = value.images
})
const newTopic=ref(''), addingTopic=ref(false), creatingTopic=ref(false)
const notices=useAdminNotice()
watch(error,value=>{if(value)notices.show(value,'error')})
async function createTopic(){
  if(creatingTopic.value||topicsPending.value||!newTopic.value.trim())return
  creatingTopic.value=true;error.value=''
  try{
    const topic=await $fetch<{id:string;label:string}>('/api/admin/post-topics',{method:'POST',body:{label:newTopic.value}})
    topics.value={...topics.value,[topic.id]:topic.label};form.topic=topic.id
    newTopic.value='';addingTopic.value=false;notices.show('话题已添加')
  }catch(cause:any){error.value=cause.data?.statusMessage||'话题添加失败，请重试'}
  finally{creatingTopic.value=false}
}
async function upload(event: Event) {
  if(!editorReady.value)return
  const input = event.target as HTMLInputElement, files = Array.from(input.files || []), remaining = 9 - images.value.length
  error.value = ''; uploading.value = true
  if (files.length > remaining) error.value = `最多9张图片，本次仅添加前${remaining}张`
  for (const file of files.slice(0, remaining)) {
    try {
      if (file.size > MAX_PHOTO_BYTES) throw new Error('单张图片最大40MB')
      const asset = await $fetch<PostImage>('/api/admin/post-media', { method: 'POST', body: file, headers: { 'x-file-name': encodeURIComponent(file.name), 'content-type': file.type || 'application/octet-stream' } })
      images.value.push(asset)
    } catch (cause: any) { error.value = `${file.name}：${cause.data?.statusMessage || cause.message || '上传失败，请重试'}` }
  }
  input.value = ''; uploading.value = false
}
async function save(status: 'draft' | 'published') {
  if(busy.value||uploading.value||creatingTopic.value||!editorReady.value)return
  if (overLimit.value) { error.value = '正文最多 10000 字，请缩短后再保存。'; return }
  if (!body.value && !images.value.length) { error.value = '请填写正文或添加图片。'; return }
  busy.value = true; error.value = ''
  try {
    const result = await $fetch<AdminPost>(props.postId ? `/api/admin/posts/${props.postId}` : '/api/admin/posts', {
      method: props.postId ? 'PUT' : 'POST',
      body: { ...form, body: body.value, bodyDoc: bodyDoc.value, imageIds: images.value.map(image => image.id), status }
    })
    await refreshNuxtData('admin-posts')
    if(status==='published'){
      const message=form.visibility==='private'?'动态已保存，仅在后台可见':'动态已保存，已在关于我公开展示'
      await navigateTo('/admin/posts');notices.show(message)
    }else{
      if(!props.postId)await navigateTo(`/admin/posts/${result.id}`)
      notices.show('草稿已保存，不会在前台展示')
    }
  } catch (cause: any) { error.value = cause.data?.statusMessage || '保存失败，请检查正文或图片并重试' }
  finally { busy.value = false }
}
</script>
<template>
  <section>
    <NuxtLink class="admin-back" to="/admin/posts">← 所有动态</NuxtLink>
    <div class="admin-heading">
      <div>
        <h1>{{ postId ? '编辑动态' : '写一条动态' }}<JournalDoodle kind="tulips" /></h1>
        <p class="admin-description">几句话、几张照片，也是一条记录。</p>
      </div>
    </div>
    <UiSkeleton v-if="loadPending" variant="form" label="正在加载这条动态" :count="2"/>
    <p v-else-if="loadError" role="alert" class="admin-error">动态加载失败，请返回列表重试。</p>
    <form v-else class="admin-form admin-notebook-editor" @submit.prevent="save('published')">
      <fieldset class="post-paper" :disabled="busy || uploading" aria-label="编辑内容">
        <label class="post-title">
          <span>标题（可选）</span>
          <input v-model="form.title" maxlength="120" placeholder="给今天起个名字，也可以留空">
        </label>
        <RichPostEditor v-model="bodyDoc" :disabled="busy || uploading" />
        <p v-if="overLimit" role="alert" class="admin-error">正文最多 10000 字，请缩短后再保存。</p>
        <section class="post-media">
          <header>
            <h2><UiIcon name="image"/>配图</h2>
            <span class="admin-meta">{{ images.length }} / 9 张</span>
          </header>
          <div class="post-thumbnails">
            <div v-for="(asset, index) in images" :key="asset.id" class="post-image" data-post-upload>
              <img :src="thumbnailSrc(asset.image)" alt="动态配图预览" decoding="async">
              <button type="button" :aria-label="`移除第${index + 1}张图片`" @click="images.splice(index, 1)"><UiIcon name="close"/></button>
            </div>
            <label v-show="images.length < 9" class="admin-post-upload" :class="{ 'has-images': images.length }">
              <span class="upload-print" aria-hidden="true"><JournalMark/><JournalDoodle kind="kitten"/></span>
              <strong><UiIcon name="plus"/>{{ uploading ? '正在处理图片…' : '添加动态图片' }}</strong>
              <input aria-label="添加动态图片" type="file" :accept="PHOTO_ACCEPT" multiple :disabled="images.length >= 9" @change="upload">
            </label>
          </div>
          <small>每张最大40MB · {{ PHOTO_FORMATS }}</small>
        </section>
      </fieldset>
      <aside class="admin-post-publish" aria-label="发布设置">
        <div class="admin-publish-heading">
          <h2>发布设置</h2>
          <svg viewBox="0 0 102 52" width="93" height="48" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">
            <path d="M1 37C13 47 33 43 30 29C28 17 9 26 20 34Q34 43 56 20" stroke="#79a998" stroke-width="1.6"/>
            <g transform="rotate(-12 71 25)" stroke="#53887d" stroke-width="1.5">
              <rect x="47" y="9" width="45" height="32" rx="5" fill="#fff8e8"/>
              <path d="m48 37 18-15q3-3 7 0l18 15" fill="#e0efe7"/>
              <path d="M48 12 66 27q3 3 7 0l18-15" fill="#a9d6c2"/>
              <path d="M69 24c-6-8-15 2 0 9 15-8 6-17 0-9Z" fill="#ec9ca1" stroke="#b36f78"/>
            </g>
            <path d="M38 3q0 7 7 7-7 0-7 7 0-7-7-7 7 0 7-7Zm54 30q0 6 6 6-6 0-6 6 0-6-6-6 6 0 6-6Z" fill="#eec47c"/>
          </svg>
        </div>
        <div class="post-topic">
          <div>
            <label for="post-topic">话题</label>
            <button v-if="!addingTopic" class="admin-quiet admin-add-topic" type="button" :disabled="busy || uploading || topicsPending" @click="addingTopic = true">
              <UiIcon name="plus"/>添加话题
            </button>
          </div>
          <select id="post-topic" v-model="form.topic" aria-label="话题" :disabled="busy || uploading || creatingTopic">
            <option v-for="(label, topic) in options" :key="topic" :value="topic">{{ label }}</option>
          </select>
          <div v-if="addingTopic" class="admin-topic-create" role="group" aria-label="添加新话题">
            <label>新话题名称<input v-model="newTopic" maxlength="24" :disabled="creatingTopic" @keydown.enter.prevent="createTopic"></label>
            <div class="admin-row-actions">
              <button class="admin-secondary" type="button" :disabled="creatingTopic || !newTopic.trim()" @click="createTopic">确认添加</button>
              <button class="admin-quiet" type="button" :disabled="creatingTopic" @click="addingTopic = false">取消</button>
            </div>
          </div>
          <p v-if="topicError" class="admin-meta">话题列表暂未加载，可继续使用当前话题。</p>
        </div>
        <div class="post-visibility" :data-audience="form.visibility">
          <label>可见范围
            <select v-model="form.visibility" aria-label="可见范围" aria-describedby="post-visibility-help" :disabled="busy || uploading">
              <option value="public">公开 · 所有人可见</option>
              <option value="private">私密 · 仅后台可见</option>
            </select>
          </label>
          <p id="post-visibility-help" class="admin-description">
            <UiIcon :name="form.visibility === 'private' ? 'moon' : 'sun'"/>
            {{ form.visibility === 'private' ? '正文和配图仅在后台可见。' : '发布后，访客可在「关于我」里看到这条动态。' }}
          </p>
        </div>
        <div class="post-actions">
          <button class="admin-primary" :disabled="busy || uploading || creatingTopic">
            {{ uploading ? '正在处理图片…' : busy ? '正在保存…' : form.visibility === 'private' ? '保存私密动态' : '发布动态' }}
          </button>
          <button class="admin-secondary" type="button" :disabled="busy || uploading || creatingTopic" @click="save('draft')">保存草稿</button>
        </div>
        <p v-if="error" class="admin-error" role="alert">{{ error }}</p>
      </aside>
    </form>
  </section>
</template>

<style scoped>
.admin-notebook-editor {
  grid-template-columns: minmax(0, 1fr) clamp(19.5rem, 29vw, 23rem);
  gap: clamp(1rem, 2vw, 1.65rem);
}
.admin-notebook-editor .post-paper, .admin-post-publish {
  padding: clamp(1rem, 2vw, 1.6rem);
  border-radius: 1.7rem;
  background: var(--color-surface);
  min-width: 0;
}
.admin-notebook-editor .post-paper { grid-template-columns: minmax(0, 1fr); gap: 1.15rem; }
.post-paper .post-title {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: .5rem 1rem;
}
.post-title span { font-weight: 600; }
.post-title input[maxlength] {
  flex: 1 1 16rem;
  min-width: 0;
  font-size: 1.12rem;
  font-weight: 550;
}
.post-media { display: grid; gap: .7rem; }
.post-media header, .admin-publish-heading, .post-topic > div:first-child {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: .5rem;
}
.admin-notebook-editor h2 {
  display: flex;
  align-items: center;
  gap: .55rem;
  margin: 0;
  font-size: 1.06rem;
  font-weight: 650;
}
.post-media h2 .ui-icon { color: var(--color-accent); }
.post-media .admin-meta { font-variant-numeric: tabular-nums; }
.post-thumbnails {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 7rem), 1fr));
  gap: .75rem;
}
.post-image, .admin-post-upload.has-images { position: relative; aspect-ratio: 1; }
.post-image img {
  position: absolute;
  width: 100%;
  height: 100%;
  inset: 0;
  object-fit: cover;
  border-radius: 1rem;
}
.post-image button {
  position: absolute;
  display: grid;
  place-items: center;
  inset: .35rem .35rem auto auto;
  height: 2.1rem;
  width: 2.1rem;
  border: 1px solid var(--color-line);
  border-radius: 50%;
  color: var(--color-text);
  background: var(--color-elevated);
  cursor: pointer;
}
.post-image button:hover { color: var(--ui-danger); }
.post-image button .ui-icon { width: 1rem; }
.post-paper .admin-post-upload {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: clamp(.65rem, 2vw, 1.5rem);
  padding: .75rem;
  border: 1px solid color-mix(in srgb, #85bba4 34%, var(--color-line));
  border-radius: 1.45rem;
  background:
    radial-gradient(ellipse at 0% 100%, #98d6b844, transparent 60%),
    radial-gradient(ellipse at 100% 0%, #f1bb8a36, transparent 58%),
    var(--color-surface);
  box-shadow: inset 0 1px 1px var(--glass-edge), 0 4px 14px #193a2c08;
  color: var(--color-text);
  cursor: pointer;
}
.admin-post-upload:not(.has-images) { grid-column: 1 / -1; min-height: 7.7rem; }
.admin-post-upload .upload-print { position:relative; width:5.6rem; flex:none; }
.admin-post-upload .journal-mark { display:block; width:4.6rem; transform:rotate(-5deg); }
.admin-post-upload .journal-doodle { position:absolute; width:3.1rem; bottom:-4%; right:0; transform:rotate(9deg); }
.admin-post-upload strong {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: .5rem;
  padding: .72rem 1.25rem;
  border-radius: 2rem;
  font-size: .97rem;
  font-weight: 600;
  background: var(--color-text);
  color: var(--color-bg);
  box-shadow: 0 3px 10px #102e231a;
}
.admin-post-upload .ui-icon { width: 1.25rem; height: 1.25rem; }
.admin-post-upload.has-images .upload-print { display: none; }
.admin-post-upload.has-images strong {
  flex-direction: column;
  padding: 0;
  background: transparent;
  font-size: .86rem;
  color: var(--color-text);
  box-shadow: none;
}
.admin-post-upload.has-images .ui-icon { width: 1.65rem; height: 1.65rem; }
.admin-post-upload:hover { border-color: var(--color-accent); }
.admin-post-upload:focus-within { outline: 2px solid var(--color-accent); outline-offset: 3px; }
@media (prefers-reduced-motion:no-preference) {
  .admin-post-upload .upload-print { transition: transform .3s ease; }
  .admin-post-upload:hover .upload-print { transform: translateY(-3px) rotate(-4deg); }
}
@media (max-width: 460px) {
  .admin-post-upload .upload-print { width:4rem; }
  .admin-post-upload .journal-mark { width:3.25rem; }
  .admin-post-upload .journal-doodle { width:2.2rem; }
  .admin-post-upload strong { padding-inline:.85rem; font-size:.9rem; }
}
.post-paper .admin-post-upload input[type=file] { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: inherit; }
.admin-post-publish {
  top: var(--workspace-sticky, 102px);
  gap: 1.1rem;
  padding-top: 1rem;
}
.admin-publish-heading { padding-bottom: .65rem; border-bottom: 1px solid var(--color-line); }
.admin-publish-heading h2 { font-size: 1.18rem; }
.post-topic, .post-visibility { display: grid; gap: .55rem; min-width: 0; }
.post-topic > div:first-child { min-height: 2rem; }
.post-topic .admin-add-topic { font-size: .88rem; padding-inline: .25rem; }
.admin-add-topic .ui-icon { width: 1rem; }
.admin-topic-create { background: var(--color-elevated); }
.admin-post-publish select { min-width: 0; text-overflow: ellipsis; }
.post-visibility .admin-description {
  display: flex;
  gap: .55rem;
  align-items: start;
  padding: .8rem;
  border-radius: 1rem;
  background: color-mix(in srgb, var(--journal-honey, #efbc75) 18%, var(--color-surface));
  color: var(--color-text);
}
.post-visibility[data-audience="private"] .admin-description {
  background: color-mix(in srgb, var(--journal-blossom, #d590a5) 16%, var(--color-surface));
}
.post-visibility .ui-icon { flex: none; margin-top: .13rem; }
.post-actions { display: grid; gap: .65rem; }
@media (max-width: 900px) {
  .admin-notebook-editor { grid-template-columns: minmax(0, 1fr); }
  .admin-post-publish { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; }
  .admin-publish-heading, .post-actions, .admin-post-publish > p { grid-column: 1 / -1; }
  .post-actions { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .post-visibility label { gap: .55rem; }
}
@media (max-width: 600px) {
  .admin-notebook-editor .post-paper, .admin-post-publish { padding: .85rem; border-radius: 1.3rem; }
  .admin-post-publish { grid-template-columns: minmax(0, 1fr); }
  .post-thumbnails { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .5rem; }
  .admin-post-upload.has-images { font-size: .8rem; gap: .25rem; padding: .3rem; }
  .post-actions { grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); }
  .post-actions button { padding-inline: .35rem; }
}
</style>
