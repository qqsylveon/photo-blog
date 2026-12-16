<script setup lang="ts">
import JournalDoodle from '~/components/ui/JournalDoodle.vue'
import JournalSky from '~/components/ui/JournalSky.vue'
import ViewPreference from '~/components/admin/ViewPreference.vue'
import type { AdminSettings } from '../../../shared/types/admin'
import type { GalleryPhoto } from '~/types/content'
import { aboutRideVariants, type SiteCopy } from '#shared/types/notebook'
import { defaultSiteCopy, homeQuoteSizes } from '#shared/notebook'
import { aboutRideDurationMs } from '~/utils/route-motion-timing'
import { thumbnailSrc } from '#shared/media'
import { useThumbnailQueue } from '~/composables/useThumbnailQueue'
definePageMeta({ layout: 'admin', middleware: 'admin', keepalive: true, scrollToTop: false })
const thumbnails = useThumbnailQueue()
const { data,pending:featuredPending,error:featuredLoadError,refresh:reloadFeatured } = await useFetch<AdminSettings & { photos: GalleryPhoto[] }>('/api/admin/settings',{key:'admin-settings',lazy:true})
const featuredReady=computed(()=>Boolean(data.value&&!featuredPending.value&&!featuredLoadError.value))
const message = ref(''), error = ref(''), saving = ref(false)
const featuredIds = ref((data.value?.featuredPhotoIds ?? []).filter(id => data.value?.photos.some(photo => photo.id === id)))
watch(data,value=>{if(value)featuredIds.value=(value.featuredPhotoIds??[]).filter(id=>value.photos.some(photo=>photo.id===id))})
const { data: storedCopy, pending:copyPending,error: copyLoadError, refresh: reloadCopy } = await useFetch<SiteCopy>('/api/admin/site-content',{lazy:true})
const copy = reactive<SiteCopy>({ ...defaultSiteCopy, ...storedCopy.value })
const copyReady = computed(() => Boolean(storedCopy.value && !copyLoadError.value && !copyPending.value))
watch(storedCopy, value => { if (value) Object.assign(copy, value) })
const copyMessage = ref(''), copyError = ref(''), copySaving = ref(false)
const avatarUploading = ref(false)
const copyLocked = computed(() => copySaving.value || avatarUploading.value || !copyReady.value)
const copyFields = Object.keys(defaultSiteCopy) as (keyof SiteCopy)[]
const modified = computed(() => copyReady.value && copyFields.some(key => copy[key] !== storedCopy.value?.[key]))
async function uploadAvatar(event:Event){
  const input=event.target as HTMLInputElement,file=input.files?.[0]
  if(!file)return
  avatarUploading.value=true;copyError.value=''
  try{
    if(file.size>5*1024*1024)throw new Error('头像图片最大5MB')
    const result=await $fetch<{avatar:string}>('/api/admin/profile-avatar',{method:'POST',body:file,headers:{'content-type':file.type||'application/octet-stream'}})
    copy.authorAvatar=result.avatar
  }catch(cause:any){copyError.value=cause.data?.statusMessage||cause.message||'头像上传失败，请重试'}
  finally{avatarUploading.value=false;input.value=''}
}
async function saveCopy() {
  if (copyLocked.value) return
  copySaving.value = true; copyError.value = ''; copyMessage.value = ''
  try {
    storedCopy.value = await $fetch<SiteCopy>('/api/admin/site-content', { method: 'PUT', body: copy })
    await refreshNuxtData('site-copy')
    copyMessage.value = '网站文案已保存，头像与名称已同步'
  }
  catch (cause: any) { copyError.value = cause.data?.statusMessage || '保存失败，请重试' }
  finally { copySaving.value = false }
}
async function save() {
  if(!featuredReady.value||saving.value)return
  error.value = ''; message.value = ''; saving.value = true
  try { await $fetch('/api/admin/settings', { method: 'PUT', body: { featuredPhotoIds: featuredIds.value } }); message.value = '首页设置已保存' }
  catch (cause: any) { error.value = cause.data?.statusMessage || '保存失败' }
  finally { saving.value = false }
}
useAdminFeedback(message,error)
useAdminFeedback(copyMessage,copyError)
</script>
<template>
  <section>
    <div class="admin-heading">
      <div>
        <h1>文案设置<JournalDoodle kind="daisies" /></h1>
        <p class="admin-description">调整首页引言和个人介绍。文案按纯文字展示，换行会保留。</p>
      </div>
      <ViewPreference />
    </div>
    <div v-if="copyLoadError">
      <p role="alert" class="admin-error">文案加载失败。为避免覆盖已保存的内容，编辑和保存已暂停。</p>
      <button type="button" class="admin-secondary" @click="reloadCopy()">重新加载文案</button>
    </div>
    <UiSkeleton v-if="copyPending" variant="form" label="正在加载网站文案" :count="2" />
    <form v-else class="admin-form admin-copy-editor" @submit.prevent="saveCopy">
      <fieldset class="copy-home" :disabled="copyLocked" aria-labelledby="copy-home-heading">
        <div class="copy-fields">
          <h2 id="copy-home-heading"><UiIcon name="edit" />首页</h2>
          <div class="copy-quote">
            <div class="copy-label">
              <label for="home-quote">首页引言</label>
              <small>{{ copy.homeQuote.length }} / 400</small>
            </div>
            <textarea id="home-quote" v-model="copy.homeQuote" rows="4" maxlength="400" required></textarea>
          </div>
          <div class="copy-pair">
            <label>首页引言字号
              <select v-model.number="copy.homeQuoteSize">
                <option v-for="size in homeQuoteSizes" :key="size" :value="size">
                  {{ size }}%{{ size === defaultSiteCopy.homeQuoteSize ? '（默认）' : '' }}
                </option>
              </select>
            </label>
            <label>摄影集入口文字<input v-model="copy.homeLinkLabel" maxlength="24" required></label>
          </div>
        </div>
        <figure class="quote-preview" aria-label="首页预览">
          <NotebookCardOrnament />
          <figcaption><UiIcon name="eye" />首页预览</figcaption>
          <div class="quote-preview-body">
            <blockquote :style="{ '--home-quote-scale': copy.homeQuoteSize / 100 }">{{ copy.homeQuote }}</blockquote>
            <JournalSky />
            <span v-if="copy.homeLinkLabel" class="quote-preview-link">{{ copy.homeLinkLabel }} ↗</span>
          </div>
        </figure>
      </fieldset>

      <fieldset class="copy-author" :disabled="copyLocked" aria-labelledby="copy-author-heading">
        <h2 id="copy-author-heading"><UiIcon name="camera" />作者资料</h2>
        <div class="admin-avatar-setting">
          <span class="admin-avatar-preview">
            <img v-if="copy.authorAvatar" :src="copy.authorAvatar" alt="作者头像预览">
            <span v-else>{{ Array.from(copy.authorName.trim())[0] || '摄' }}</span>
          </span>
          <div>
            <strong>{{ copy.authorName || '作者名称' }}</strong>
            <p>{{ copy.authorTagline }}</p>
          </div>
        </div>
        <div class="avatar-options">
          <label class="admin-avatar-upload admin-secondary">
            <UiIcon name="upload" />选择头像
            <input aria-label="上传作者头像" type="file" accept="image/jpeg,image/png,image/webp"
              :disabled="avatarUploading" @change="uploadAvatar">
          </label>
          <button v-if="copy.authorAvatar" type="button" class="admin-quiet" @click="copy.authorAvatar = ''">使用文字头像</button>
          <small>{{ avatarUploading ? '正在处理头像…' : 'JPEG、PNG、WebP，最大 5 MB' }}</small>
        </div>
        <label>作者名称<input v-model="copy.authorName" maxlength="40" required></label>
        <label>一句简介<input v-model="copy.authorTagline" maxlength="160"></label>
        <small>头像和名称会同步显示在「关于我」侧栏和每条动态中。</small>
      </fieldset>

      <fieldset class="copy-about" :disabled="copyLocked" aria-labelledby="copy-about-heading">
        <h2 id="copy-about-heading"><UiIcon name="bike" />关于我</h2>
        <div class="copy-pair">
          <label>页面标题<input v-model="copy.aboutTitle" maxlength="40" required></label>
          <label>转场动画
            <select v-model="copy.aboutRideVariant">
              <option v-for="variant in aboutRideVariants" :key="variant" :value="variant">
                {{ variant === 'cyclist' ? '原版骑行' : '鹈鹕骑行' }} · {{ aboutRideDurationMs(variant) / 1000 }} 秒{{ variant === defaultSiteCopy.aboutRideVariant ? '（默认）' : '' }}
              </option>
            </select>
          </label>
        </div>
        <label>个人签句<textarea v-model="copy.aboutStatement" rows="2" maxlength="200"></textarea></label>
        <div class="copy-quote">
          <div class="copy-label">
            <label for="about-body">关于我的介绍</label>
            <small>{{ copy.aboutBody.length }} / 4000</small>
          </div>
          <textarea id="about-body" v-model="copy.aboutBody" rows="6" maxlength="4000" aria-describedby="about-hint"></textarea>
          <small id="about-hint">空一行分段。生活动态请到「动态」栏目单独发布。</small>
        </div>
      </fieldset>

      <p v-if="copyError" role="alert" class="admin-error">{{ copyError }}</p>
      <footer class="copy-actions" :class="{ 'copy-actions--floating': modified || copySaving }">
        <span v-if="copyReady" :class="{ 'is-modified': modified }" role="status">
          <UiIcon :name="modified ? 'edit' : 'check'" />{{ modified ? '有未保存的修改' : '已与网站同步' }}
        </span>
        <button class="admin-primary" :disabled="copyLocked">{{ copySaving ? '正在保存…' : '保存网站文案' }}</button>
      </footer>
    </form>
    <details class="admin-legacy-settings"><summary>旧版精选设置（当前首页不展示）</summary>
    <UiSkeleton v-if="featuredPending" variant="gallery" label="正在加载精选设置" :count="3"/>
    <div v-else-if="featuredLoadError"><p class="admin-error" role="alert">精选设置暂未加载，为保护已保存的选择，已暂停修改。</p><button type="button" class="admin-secondary" @click="reloadFeatured()">重新加载精选设置</button></div>
    <form class="admin-settings admin-form" @submit.prevent="save">
      <fieldset :disabled="saving||!featuredReady" class="admin-featured"><legend>首页精选（最多6张）</legend>
        <p class="admin-description">已选 {{ featuredIds.length }} / 6 张。未勾选时，默认展示摄影集排序最前的4张；撤回或移除的照片不会展示。</p>
        <div class="admin-featured-grid">
          <label v-for="photo in data?.photos" :key="photo.id" class="admin-featured-option">
            <input v-model="featuredIds" type="checkbox" :value="photo.id" :disabled="featuredIds.length >= 6 && !featuredIds.includes(photo.id)">
            <UiProgressiveImage :queue="thumbnails" :src="thumbnailSrc(photo.image)" :fallback-src="photo.image.src" alt=""/><span>{{ photo.title }}</span>
          </label>
        </div>
        <p v-if="featuredReady&&!data?.photos.length" class="admin-description">先发布照片，就能在这里挑选首页精选。</p>
      </fieldset>
      <p v-if="error" class="admin-error" role="alert">{{ error }}</p>
      <button class="admin-primary" :disabled="saving||!featuredReady">{{ saving ? '正在保存…' : '保存首页设置' }}</button>
    </form>
    </details>
  </section>
</template>

<style scoped>
.admin-copy-editor {
  --copy-gap: clamp(1rem, 2vw, 1.65rem);
  max-width: none;
  grid-template-columns: minmax(0, .76fr) minmax(0, 1.24fr);
  gap: var(--copy-gap);
}
.admin-copy-editor fieldset {
  padding: clamp(1.15rem, 2.2vw, 1.85rem);
  border-radius: 24px;
  align-content: start;
  gap: 1.15rem;
}
.admin-copy-editor h2 {
  display: flex;
  align-items: center;
  gap: .6rem;
  margin: 0;
  font-size: 1.15rem;
  font-weight: 650;
}
.admin-copy-editor h2 .ui-icon { color: var(--color-accent); }
.copy-home, .copy-actions, .admin-copy-editor .admin-error { grid-column: 1 / -1; }
.admin-copy-editor .copy-home { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: var(--copy-gap); }
.copy-fields, .copy-pair, .copy-quote { display: grid; gap: 1.1rem; }
.copy-pair { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.copy-home .copy-pair { grid-template-columns: minmax(10.4rem, .75fr) minmax(0, 1.25fr); }
.copy-quote { gap: .5rem; }
.copy-label, .copy-actions { display: flex; align-items: center; justify-content: space-between; gap: .6rem; }
.copy-label small { font-variant-numeric: tabular-nums; }
.admin-copy-editor :is(label, input, textarea, select, .copy-quote, .copy-fields) { min-width: 0; }
.admin-copy-editor :is(input, textarea, select) { scroll-margin-block: var(--workspace-sticky, 102px) 6.5rem; }
.admin-copy-editor textarea { line-height: 1.8; }
.quote-preview {
  container-type: inline-size;
  position: relative;
  display: grid;
  grid-template-rows: auto 1fr;
  gap: 1rem;
  padding: 1.45rem 1.3rem 2.75rem;
  margin: 0;
  min-height: 16rem;
  overflow: hidden;
  border-radius: 24px 12px 24px 24px;
  border: 1px solid var(--color-line);
  text-align: center;
  background: linear-gradient(165deg, var(--color-surface), color-mix(in srgb, var(--ui-success) 12%, var(--color-bg)));
}
.quote-preview figcaption, .copy-actions span {
  display: inline-flex;
  justify-content: center;
  align-items: center;
  gap: .45rem;
  color: var(--color-muted);
  font-size: .88rem;
}
.quote-preview .ui-icon, .copy-actions .ui-icon { width: 1.1rem; height: 1.1rem; }
.quote-preview-body {
  z-index: 1;
  align-self: center;
  overflow: auto;
  max-height: 17rem;
  padding: .3rem;
  overflow-wrap: anywhere;
}
.quote-preview blockquote {
  margin: 0;
  font: 400 calc(clamp(1rem, 4.6cqi, 1.7rem) * var(--home-quote-scale)) / 1.62 Georgia, "Noto Serif SC", serif;
  letter-spacing: .045em;
  white-space: pre-wrap;
}
.quote-preview-link {
  display: inline-block;
  padding: .35rem 1rem;
  border: 1px solid var(--color-line);
  background: var(--glass-fill);
  border-radius: 999px;
  font-size: .85rem;
  max-width: 100%;
}
.quote-preview-body .journal-sky { display: grid; width: 2.65rem; margin: .85rem auto .6rem; }
.copy-author .admin-avatar-setting {
  padding: 1.35rem 1rem;
  align-items: center;
  border: 0;
  border-radius: 18px;
  background: color-mix(in srgb, var(--journal-honey, #eeca76) 15%, var(--color-surface));
  overflow-wrap: anywhere;
}
.copy-author .admin-avatar-preview {
  background: color-mix(in srgb, var(--journal-blossom, #dc9a9e) 24%, var(--color-surface));
  color: var(--color-text);
  border: 3px solid var(--color-elevated);
  box-shadow: 0 0 0 1px var(--color-line);
}
.copy-author .admin-avatar-setting strong { font-size: 1.1rem; }
.copy-author .admin-avatar-setting p { margin: .25rem 0 0; }
.avatar-options { display: flex; flex-wrap: wrap; align-items: center; gap: .45rem; }
.avatar-options small { flex-basis: 100%; }
.copy-actions--floating { position: sticky; }
.copy-actions {
  bottom: max(1rem, env(safe-area-inset-bottom));
  z-index: 5;
  justify-self: end;
  max-width: 100%;
  padding: .45rem .45rem .45rem 1.1rem;
  border-radius: 1.35rem;
  border: 1px solid var(--color-line);
  background: var(--color-elevated);
  box-shadow: 0 .35rem 1.6rem color-mix(in srgb, var(--shadow-ink) 10%, transparent);
}
.copy-actions span.is-modified { color: var(--color-accent); }
.copy-actions button { flex-shrink: 0; }
@media (max-width: 880px) {
  .admin-copy-editor, .admin-copy-editor .copy-home { grid-template-columns: minmax(0, 1fr); }
  .quote-preview { min-height: 15rem; }
  .admin-copy-editor :is(input, textarea, select) { scroll-margin-block-start: 1rem; }
}
@media (max-width: 520px) {
  .copy-about .copy-pair { grid-template-columns: minmax(0, 1fr); }
  .copy-home .copy-pair { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: .7rem; }
  .copy-actions { justify-self: stretch; padding-left: .8rem; }
  .copy-actions span { font-size: .8rem; }
  .copy-actions .ui-icon { display: none; }
}
@media (max-width: 380px) {
  .copy-home .copy-pair { grid-template-columns: minmax(0, 1fr); }
}
</style>
