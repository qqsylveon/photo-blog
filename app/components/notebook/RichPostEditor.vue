<script setup lang="ts">
import { EditorContent, useEditor } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import { MAX_POST_BODY, postDocumentText, type PostDocument } from '#shared/post-document'
import MomentBodyPreview from './MomentBodyPreview.vue'
import MomentBodyWidth from './MomentBodyWidth.vue'

const props = defineProps<{ modelValue: PostDocument; disabled: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [document: PostDocument] }>()
const mode = ref<'write' | 'preview'>('write')
const emojiOpen = ref(false)
const emojiToggle = ref<HTMLButtonElement>()
const version = ref(0)
let latest: PostDocument | undefined
const body = computed(() => postDocumentText(props.modelValue))
const chars = computed(() => body.value.length)
const editor = useEditor({
  extensions: [StarterKit.configure({ heading: { levels: [2, 3] }, code: false, codeBlock: false, link: false, horizontalRule: false })],
  content: props.modelValue,
  editable: !props.disabled,
  editorProps: { attributes: { role: 'textbox', 'aria-label': '正文', 'aria-multiline': 'true', spellcheck: 'true', 'data-placeholder': '今天有什么值得留下一笔？' } },
  onTransaction: () => { version.value++ },
  onUpdate: ({ editor }) => {
    latest = editor.getJSON() as PostDocument
    emit('update:modelValue', latest)
  }
})
watch(() => props.disabled, disabled => editor.value?.setEditable(!disabled, false))
watch(() => props.modelValue, value => {
  if (toRaw(value) !== latest) editor.value?.commands.setContent(value, { emitUpdate: false })
})

const tools = [
  { key: 'bold', label: '加粗', symbol: 'B', group: 1 },
  { key: 'italic', label: '斜体', symbol: 'I', group: 1 },
  { key: 'underline', label: '下划线', symbol: 'U', group: 1 },
  { key: 'strike', label: '删除线', symbol: 'S', group: 1 },
  { key: 'heading', label: '小标题', symbol: 'H₂', group: 2 },
  { key: 'bulletList', label: '无序列表', symbol: '≡', group: 2 },
  { key: 'orderedList', label: '有序列表', symbol: '1.', group: 2 },
  { key: 'blockquote', label: '引用', symbol: '❞', group: 2 },
  { key: 'undo', label: '撤销', symbol: '↶', group: 3 },
  { key: 'redo', label: '重做', symbol: '↷', group: 3 },
] as const
type Tool = typeof tools[number]['key']
const groups = [1, 2, 3].map(group => tools.filter(tool => tool.group === group))
const isEmpty = computed(() => {
  void version.value
  return editor.value?.isEmpty ?? true
})
const displayTools = computed(() => {
  void version.value
  const instance = editor.value
  return groups.map(group => group.map(tool => ({
    ...tool,
    pressed: tool.key === 'undo' || tool.key === 'redo' ? undefined : Boolean(instance?.isActive(tool.key, tool.key === 'heading' ? { level: 2 } : {})),
    disabled: tool.key === 'undo' ? !instance?.can().undo() : tool.key === 'redo' ? !instance?.can().redo() : false,
  })))
})

function format(tool: Tool) {
  if (props.disabled || !editor.value) return
  const chain = editor.value.chain().focus()
  if (tool === 'bold') chain.toggleBold().run()
  else if (tool === 'italic') chain.toggleItalic().run()
  else if (tool === 'underline') chain.toggleUnderline().run()
  else if (tool === 'strike') chain.toggleStrike().run()
  else if (tool === 'heading') chain.toggleHeading({ level: 2 }).run()
  else if (tool === 'bulletList') chain.toggleBulletList().run()
  else if (tool === 'orderedList') chain.toggleOrderedList().run()
  else if (tool === 'blockquote') chain.toggleBlockquote().run()
  else if (tool === 'undo') chain.undo().run()
  else chain.redo().run()
}

const emoji = [
  ['🌚', '黑脸'], ['😅', '苦笑'], ['😂', '笑哭'], ['🥲', '苦涩'],
  ['😄', '开心'], ['😊', '微笑'], ['🤣', '大笑'], ['🤭', '偷笑'],
  ['🥹', '感动'], ['🥺', '委屈'], ['😭', '大哭'], ['🫠', '融化'],
  ['🙃', '倒脸'], ['😮‍💨', '叹气'], ['🤔', '思考'], ['🫣', '偷看'],
  ['😍', '喜欢'], ['🥰', '幸福'], ['😎', '酷'], ['🕊️', '白鸽'],
  ['🌸', '樱花'], ['📷', '相机'], ['🚴🏻‍♂️', '骑行'], ['🚲', '自行车'],
  ['🌿', '绿叶'], ['🪷', '莲花'], ['🌦️', '晴间雨'], ['✨', '闪光'],
  ['🌙', '月亮'], ['☕', '咖啡'], ['🤍', '白色爱心'], ['🫶', '比心'],
] as const
function insertEmoji(text: string) {
  if (props.disabled) return
  editor.value?.chain().focus().insertContent({ type: 'text', text }).run()
  emojiOpen.value = false
}
function switchMode(next: typeof mode.value) {
  emojiOpen.value = false
  mode.value = next
}
</script>

<template>
  <section class="rich-editor" aria-label="动态正文编辑器">
    <div class="rich-editor__head">
      <div class="rich-editor__label">
        <span aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="M4 16.5 16.5 4a2.5 2.5 0 0 1 3.5 3.5L7.5 20 3 21zM14.5 6l3.5 3.5M12 20h9"/></svg></span>
        正文
      </div>
      <svg class="rich-editor__scene" viewBox="0 0 228 64" aria-hidden="true" fill="none">
        <circle cx="145" cy="30" r="19" fill="#f5b874"/>
        <path d="M84 50q22-6 36-15t34 1q28 10 56 1l18 27H40z" fill="#92bcb2"/>
        <path d="M37 64q32-25 74-19t66-1q23-12 51-9v29" fill="#559688"/>
        <path d="M0 64q52-11 98-8t75-6q27-5 55 1v13" fill="#a5d4c5"/>
        <g stroke-linecap="round" stroke-linejoin="round">
          <path d="M81 19q6-2 10 4 3-8 11-8m-4 13q4-1 7 3 3-6 8-6" stroke="#437268" stroke-width="1.7"/>
          <path d="M139 23h17m-7 4h13m-61 33h20m12-3h24" stroke="#fff3d7" stroke-width="2"/>
          <path d="M196 64q-3-19 6-37m-5 28q-1-11-12-16m10 23 19-17" stroke="#22594c" stroke-width="2"/>
        </g>
        <path d="M197 49q2-16 17-16-1 13-17 16M193 58q-14-1-16-9 14-2 16 9" fill="#346c54"/>
        <g v-for="(flower, i) in ['translate(201 25)','translate(184 39) scale(.7)','translate(215 44) scale(.6)']" :key="i" :transform="flower">
          <ellipse v-for="angle in [0,72,144,216,288]" :key="angle" cy="-5" rx="4.1" ry="6.5" :fill="i === 1 ? '#fff6dd' : '#e996a4'" :transform="'rotate(' + angle + ')'"/>
          <circle r="3.5" fill="#f6cf6d"/>
        </g>
      </svg>
      <div class="rich-editor__modes" role="group" aria-label="编辑模式">
        <button type="button" :aria-pressed="mode === 'write'" @click="switchMode('write')">编辑</button>
        <button type="button" :aria-pressed="mode === 'preview'" @click="switchMode('preview')">预览</button>
      </div>
    </div>
    <div v-show="mode === 'write'" class="rich-editor__write">
      <div class="rich-editor__tools" role="group" aria-label="正文格式">
        <div v-for="(group, index) in displayTools" :key="index" class="rich-editor__group">
          <button v-for="tool in group" :key="tool.key" type="button" :class="'rich-command--' + tool.key"
            :aria-label="tool.label" :title="tool.label" :aria-pressed="tool.pressed"
            :disabled="disabled || !editor || tool.disabled" @mousedown.prevent @click="format(tool.key)">
            <svg v-if="tool.key === 'bulletList' || tool.key === 'orderedList'" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M9 5h12M9 12h12M9 19h12" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
              <path v-if="tool.key === 'bulletList'" d="M4 5h.1M4 12h.1M4 19h.1" stroke="currentColor" stroke-width="3.1" stroke-linecap="round"/>
              <path v-else d="M2 4l1.5-1v5m-1 0H5M2 12q1-2 2.5-.6Q5.5 12.5 2 15h3M2 18q3-1.8 3 .2L3.5 19.5Q6 19.5 5 21t-3 0" stroke="currentColor" stroke-width="1.24" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
            <span v-else aria-hidden="true">{{ tool.symbol }}</span>
          </button>
        </div>
        <button ref="emojiToggle" class="rich-editor__emoji-toggle" type="button" :aria-expanded="emojiOpen"
          aria-controls="rich-post-emoji" :disabled="disabled || !editor" @mousedown.prevent @click="emojiOpen = !emojiOpen">
          <span aria-hidden="true">🌸</span> 表情
        </button>
      </div>
      <div v-if="emojiOpen" id="rich-post-emoji" class="rich-editor__emoji" role="group" aria-label="插入表情"
        @keydown.esc.prevent.stop="emojiOpen = false; emojiToggle?.focus()">
        <button v-for="[symbol, name] in emoji" :key="symbol" type="button" :aria-label="'插入' + name"
          :title="name" :disabled="disabled" @mousedown.prevent @click="insertEmoji(symbol)">{{ symbol }}</button>
      </div>
      <EditorContent :editor="editor" class="rich-editor__surface" :class="{ 'is-empty': isEmpty }" />
    </div>
    <div v-if="mode === 'preview'" class="rich-editor__preview" aria-label="正文预览">
      <MomentBodyWidth v-if="chars" v-slot="{ width }">
        <MomentBodyPreview :body="body" :document="modelValue" :width="width" />
      </MomentBodyWidth>
      <p v-else>正文写好后，会在这里预览发布效果。</p>
    </div>
    <footer class="rich-editor__footer">
      <span>{{ mode === 'write' ? '支持手机键盘直接输入表情' : '按当前屏幕下「关于我」的正文宽度预览' }}</span>
      <span :class="{ 'is-over-limit': chars > MAX_POST_BODY }">{{ chars.toLocaleString('zh-CN') }} / 10,000</span>
    </footer>
  </section>
</template>

<style scoped>
.rich-editor {
  --editor-highlight: color-mix(in srgb, var(--color-accent) 14%, var(--color-surface));
  --editor-ink: #326d60;
  --editor-tint: color-mix(in srgb, #7dc7ad 19%, var(--color-surface));
  position: relative;
  overflow: clip;
  isolation: isolate;
  border: 1px solid color-mix(in srgb, var(--color-accent) 30%, var(--color-line));
  border-radius: 1.35rem;
  background: var(--color-surface);
  box-shadow: 0 12px 26px -23px var(--color-accent);
}
.rich-editor__head {
  position: relative; isolation: isolate;
  display: flex; align-items: center; justify-content: space-between; gap: .6rem;
  padding: .75rem clamp(.75rem, 2.5vw, 1.35rem);
  background: linear-gradient(105deg, var(--editor-tint), var(--color-surface) 55%, var(--editor-highlight));
  border-bottom: 1px solid var(--color-line);
}
.rich-editor__scene {
  position: absolute; z-index: -1; right: 8.6rem; bottom: 0; width: min(43%, 14rem);
  mask-image: linear-gradient(90deg, transparent 0%, #000 29%, #000 92%, transparent);
}
.rich-editor__label { display: flex; align-items: center; gap: .6rem; font-weight: 650; }
.rich-editor__label span {
  display: grid; place-items: center; width: 2rem; aspect-ratio: 1; border-radius: .8rem;
  background: var(--editor-ink); color: #fff; box-shadow: 0 3px 8px #326d6024;
}
.rich-editor__modes { display: flex; gap: .15rem; padding: .2rem; border-radius: .85rem; background: var(--color-surface); border: 1px solid var(--color-line); }
button {
  border: 1px solid transparent; border-radius: .55rem; color: var(--color-text);
  font: inherit; background: transparent; cursor: pointer;
}
button:focus-visible { outline: 2px solid var(--color-accent); outline-offset: 1px; }
button:hover:not(:disabled) { background: var(--editor-highlight); }
button:disabled { opacity: .45; cursor: default; }
button[aria-pressed='true'], button[aria-expanded='true'] {
  background: var(--editor-highlight); border-color: color-mix(in srgb, var(--color-accent) 32%, var(--color-line));
}
.rich-editor__modes button { padding: .33rem .75rem; font-size: .875rem; }
.rich-editor__modes button[aria-pressed='true'] { color: #fff; background: var(--editor-ink); border-color: transparent; }
.rich-editor__tools {
  display: flex; flex-wrap: wrap; align-items: center; gap: .3rem .55rem;
  padding: .5rem clamp(.6rem, 2.5vw, 1.35rem); border-bottom: 1px solid var(--color-line);
}
.rich-editor__group { display: flex; gap: .12rem; padding-inline-end: .4rem; border-inline-end: 1px solid var(--color-line); }
.rich-editor__group button { display: grid; place-items: center; padding: 0; width: 2.2rem; height: 2.2rem; line-height: 1; }
.rich-editor__group button svg { width: 1.2rem; height: 1.2rem; }
.rich-command--bold { font-weight: 750; }
.rich-command--italic { font-family: Georgia, serif; font-weight: 700; font-style: italic; }
.rich-command--underline { text-decoration: underline; }
.rich-command--strike { text-decoration: line-through; }
.rich-command--undo,.rich-command--redo,.rich-command--blockquote { font-size: 1.13rem; }
.rich-editor__emoji-toggle { min-height: 2.15rem; padding: .2rem .65rem; font-size: .875rem; background: var(--editor-highlight); }
.rich-editor__emoji {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(2.35rem, 1fr)); gap: .16rem;
  padding: .55rem clamp(.55rem, 2.5vw, 1.35rem);
  background: color-mix(in srgb, var(--journal-honey, #e6af60) 10%, var(--color-surface));
  border-bottom: 1px solid var(--color-line);
}
.rich-editor__emoji button, .rich-editor__emoji-toggle span {
  font-family: "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", emoji, sans-serif;
}
.rich-editor__emoji button { min-width: 0; height: 2.45rem; padding: 0; font-size: 1.3rem; line-height: 1; }
.rich-editor__surface :deep(.tiptap), .rich-editor__preview {
  min-height: 15.5rem; padding: 1.25rem clamp(.9rem, 3.5vw, 1.65rem) 1.5rem;
  font-size: 1.05rem; line-height: 1.85; overflow-wrap: anywhere;
}
.rich-editor__surface :deep(.tiptap:focus) { outline: none; }
.rich-editor:focus-within { border-color: var(--color-accent); box-shadow: 0 0 0 3px var(--editor-highlight); }
.rich-editor__surface.is-empty :deep(.tiptap:has(> p:only-child)::before) {
  content: attr(data-placeholder); color: var(--color-muted);
  position: absolute; pointer-events: none;
}
.rich-editor__preview > p { color: var(--color-muted); margin: 0; }
.rich-editor__preview { padding-inline: clamp(.6rem, 2cqi, 1.4rem); }
.rich-editor__footer {
  display: flex; flex-wrap: wrap; justify-content: space-between; gap: .35rem 1rem;
  padding: .6rem clamp(.75rem, 2.5vw, 1.35rem); border-top: 1px solid var(--color-line);
  background: var(--color-bg); color: var(--color-muted); font-size: .79rem; font-variant-numeric: tabular-nums;
}
.is-over-limit { color: var(--ui-danger); font-weight: 700; }
.rich-editor { container-type: inline-size; }
@container (max-width: 520px) {
  .rich-editor__group { padding-inline-end: 0; border-inline-end: 0; justify-content: space-around; min-width: 0; }
  .rich-editor__group button { min-width: 0; flex: 1; max-width: 2.5rem; }
  .rich-editor__tools { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); padding: .42rem .45rem; gap: .35rem .25rem; }
  .rich-editor__emoji-toggle { justify-self: end; margin-right: .28rem; }
  .rich-editor__scene { right: 7.7rem; width: min(11rem, 100% - 12rem); }
  .rich-editor__modes button { padding-inline: .52rem; }
}
</style>
