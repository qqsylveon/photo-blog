<script setup lang="ts">
import { PHOTO_ACCEPT, PHOTO_FORMATS } from '#shared/media'

const props = defineProps<{ uploading: boolean; busy: boolean }>()
const emit = defineEmits<{ files: [files: File[]] }>()
const input = ref<HTMLInputElement | null>(null)
const dragging = ref(false)
const disabled = computed(() => props.busy || props.uploading)

function choose(event: Event) {
  const control = event.target as HTMLInputElement
  const files = Array.from(control.files ?? [])
  control.value = ''
  if (!disabled.value && files.length) emit('files', files)
}
function drag(event: DragEvent) {
  const transfer = event.dataTransfer
  if (!transfer?.types.includes('Files')) return
  dragging.value = !disabled.value
  transfer.dropEffect = disabled.value ? 'none' : 'copy'
}
function drop(event: DragEvent) {
  dragging.value = false
  const files = Array.from(event.dataTransfer?.files ?? [])
  if (!disabled.value && files.length) emit('files', files)
}
defineExpose({ open: () => input.value?.click() })
</script>

<template>
  <label class="admin-dropzone photo-dropzone" for="batch-photos"
    :data-drag-active="dragging" :data-disabled="disabled"
    @dragenter.prevent="drag" @dragover.prevent="drag" @dragleave="dragging = false" @drop.prevent="drop">
    <svg class="upload-scene" viewBox="0 0 208 138" aria-hidden="true" fill="none" stroke-linejoin="round" stroke-linecap="round">
      <ellipse cx="104" cy="116" rx="85" ry="11" fill="#53877b" opacity=".14"/>
      <g transform="rotate(-14 84 69)">
        <rect x="39" y="16" width="89" height="102" rx="8" fill="#fff4e4" stroke="#cbac9c" stroke-width="1.5"/>
        <rect x="46" y="23" width="75" height="75" rx="4" fill="#f3bfb0"/>
        <circle cx="63" cy="42" r="10" fill="#ffe7ad"/>
        <path d="M46 72Q58 49 83 63T121 54V95Q121 98 117 98H50Q46 98 46 94Z" fill="#bd7c81"/>
      </g>
      <g transform="rotate(8 116 75)">
        <rect x="69" y="21" width="96" height="106" rx="8" fill="#fffdf3" stroke="#83a59b" stroke-width="1.5"/>
        <rect x="76" y="28" width="82" height="78" rx="4" fill="#c4e7de"/>
        <path d="M76 63Q89 41 118 58T158 44V84H76Z" fill="#8bc0ac"/>
        <path d="M76 74Q104 69 129 73T158 68V102Q158 106 154 106H80Q76 106 76 102Z" fill="#639e94"/>
        <path d="M87 85Q90 98 115 97Q139 97 139 87Q139 79 131 76C141 66 136 50 123 49C109 47 102 60 109 74Q98 78 88 73Q84 76 87 85Z" fill="#fffbed" stroke="#355c52" stroke-width="1.7"/>
        <path d="M135 61Q148 63 146 67Q143 70 135 69" fill="#efb26d" stroke="#85563b" stroke-width="1.4"/>
        <circle cx="127" cy="59.5" r="2.2" fill="#294d45"/>
        <ellipse cx="122" cy="65" rx="4.7" ry="2.5" fill="#efb4a7"/>
        <path d="M119 81Q107 77 99 82Q105 93 116 88" fill="#f1e7ce" stroke="#a99d7e" stroke-width="1.3"/>
        <path d="M93 97h19m7 0h21m-8-5h15m-65-2h10" stroke="#d3ede1" stroke-width="2"/>
        <path d="M113 114q2-5 5-1q3-4 5 0q1 3-5 7q-6-3-5-6" fill="#db8b90"/>
      </g>
      <path d="M174 25q1 12 12 13q-11 1-12 13q-1-12-12-13q11-1 12-13ZM27 69q1 8 8 9q-7 1-8 9q-1-8-8-9q7-1 8-9Z" fill="#f3c677" stroke="#c19150"/>
      <path d="M173 105q18-4 16-19q-15 2-16 19M174 105q-7-14-15-12q0 10 15 12" fill="#76aa8b" stroke="#517a60" stroke-width="1.4"/>
    </svg>
    <span class="upload-copy">
      <strong aria-live="polite">{{ uploading ? '正在逐张上传和处理…' : dragging ? '松手上传照片' : '把照片拖到这里' }}</strong>
      <small id="photo-upload-help">{{ PHOTO_FORMATS }}<br>单张最大40MB，每次最多选择100张</small>
    </span>
    <span class="upload-action" aria-hidden="true"><UiIcon name="upload" />{{ uploading ? '上传中' : '选择照片' }}</span>
    <input id="batch-photos" ref="input" type="file" multiple :accept="PHOTO_ACCEPT" :disabled="disabled"
      aria-label="批量选择照片" aria-describedby="photo-upload-help" @change="choose">
  </label>
</template>

<style scoped>
.photo-dropzone {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: clamp(1.5rem, 4vw, 4rem);
  padding: 1.25rem 2rem;
  border-radius: 1.65rem;
  border: 1px solid color-mix(in srgb, #79a998 48%, var(--color-line));
  background: linear-gradient(112deg, color-mix(in srgb, #87c8b4 20%, var(--color-surface)), var(--color-surface) 50%, color-mix(in srgb, #e0a3ae 15%, var(--color-surface)));
  box-shadow: inset 0 1px 0 var(--glass-edge), var(--card-shadow);
}
.photo-dropzone::before {
  content: '';
  position: absolute;
  inset: .55rem;
  border: 1.5px dashed color-mix(in srgb, var(--color-muted) 35%, transparent);
  border-radius: 1.15rem;
}
.photo-dropzone > :not(input), .photo-dropzone::before { pointer-events: none; }
.photo-dropzone input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: inherit; }
.upload-scene { width: clamp(9.25rem, 16vw, 12.5rem); transition: transform .22s ease; }
.upload-copy { display: grid; gap: .45rem; text-align: left; }
.upload-copy strong { color: var(--color-text); font-size: 1.22rem; font-weight: 600; }
.upload-copy small { font-size: .84rem; line-height: 1.75; }
.upload-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: .55rem;
  padding: .82rem 1.4rem;
  border-radius: 2rem;
  background: var(--color-text);
  color: var(--color-surface);
  font-weight: 550;
  transition: transform .22s ease;
}
.photo-dropzone:focus-within { outline: 3px solid var(--color-accent); outline-offset: 3px; }
.photo-dropzone[data-disabled=true] { cursor: default; }
.photo-dropzone[data-disabled=true] .upload-action { opacity: .6; }
.photo-dropzone[data-disabled=false]:hover .upload-scene, .photo-dropzone[data-drag-active=true] .upload-scene { transform: translateY(-3px) rotate(-4deg); }
.photo-dropzone[data-disabled=false]:hover .upload-action { transform: translateY(-2px); }
.photo-dropzone[data-drag-active=true] {
  background: color-mix(in srgb, #87c8b4 32%, var(--color-surface));
  border-color: var(--color-muted);
}
.photo-dropzone[data-drag-active=true]::before { border-color: var(--color-muted); }
@media (max-width: 740px) {
  .photo-dropzone { flex-direction: column; gap: .85rem; padding: 1.25rem 1rem 1.6rem; }
  .upload-scene { width: 8rem; }
  .upload-copy { text-align: center; }
  .upload-copy strong { font-size: 1.1rem; }
  .upload-copy small { font-size: .8rem; }
}
@media (prefers-reduced-motion: reduce) {
  .photo-dropzone .upload-scene, .photo-dropzone .upload-action { transform: none !important; transition: none; }
}
</style>
