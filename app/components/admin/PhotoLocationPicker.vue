<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, useId, useTemplateRef } from 'vue'

const location = defineModel<string>({ required: true })
const id = useId()
const trigger = useTemplateRef<HTMLButtonElement>('trigger')
const panel = useTemplateRef<HTMLDivElement>('panel')
const provinceSelect = useTemplateRef<HTMLSelectElement>('provinceSelect')

const storageKey = 'photo-journal:recent-photo-regions'
const recentLimit = 5
const opened = ref(false)
const failed = ref(false)
const regions = shallowRef<typeof import('../../assets/regions/china-regions')>()
const recentCodes = ref<string[]>([])
const province = ref('')
const city = ref('')
const county = ref('')

const cityOptions = computed(() => regions.value?.cities(province.value) ?? [])
const countyOptions = computed(() => regions.value?.counties(city.value || province.value) ?? [])
const recent = computed(() => recentCodes.value.map(code => ({
  code, name: regions.value?.locationName(code) ?? ''
})).filter(place => place.name))
const selectedCode = computed(() => county.value || city.value || province.value)

async function open() {
  opened.value = true
  failed.value = false
  await nextTick()
  panel.value?.focus()

  try {
    regions.value ??= await import('../../assets/regions/china-regions')
  } catch {
    failed.value = true
    return
  }
  if (!opened.value) return

  const selection = regions.value.selectionFor(location.value)
  province.value = selection.province
  city.value = selection.city
  county.value = selection.county
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
    if (Array.isArray(stored)) {
      recentCodes.value = [...new Set(stored.filter((code): code is string => typeof code === 'string'))].slice(0, recentLimit)
    }
  } catch {
    // Selection still works when browser storage is unavailable.
  }
  await nextTick()
  if (document.activeElement === panel.value) provinceSelect.value?.focus()
}

function close() {
  opened.value = false
  trigger.value?.focus()
}

function change(code: string) {
  const name = code ? regions.value?.locationName(code) : ''
  if (name === undefined) return
  location.value = name
  if (code) {
    recentCodes.value = [code, ...recent.value.filter(place => place.code !== code).map(place => place.code)].slice(0, recentLimit)
    try {
      localStorage.setItem(storageKey, JSON.stringify(recentCodes.value))
    } catch {
      // Keep recent selections in this editor if browser storage is unavailable.
    }
  }
  close()
}
</script>

<template>
  <div class="location-field">
    <span :id="`${id}-label`">地点</span>
    <button
      ref="trigger"
      class="location-trigger"
      type="button"
      :aria-labelledby="`${id}-label`"
      :aria-describedby="`${id}-value`"
      :aria-expanded="opened"
      :aria-controls="`${id}-options`"
      @click="opened ? close() : open()"
    >
      <span :id="`${id}-value`" class="location-value" :class="{ 'location-placeholder': !location }">
        {{ location || '选择地点' }}
      </span>
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="m4 6 4 4 4-4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </button>
  </div>
  <div
    v-show="opened"
    :id="`${id}-options`"
    ref="panel"
    class="location-options"
    role="region"
    aria-label="选择地点"
    tabindex="-1"
    @keydown.esc.stop="close"
  >
    <p v-if="failed" class="location-status" role="alert">地点暂未加载，刷新页面后可重试。</p>
    <p v-else-if="!regions" class="location-status" role="status">正在加载地点…</p>
    <div v-else class="location-selects">
      <label>
        <span>省级行政区</span>
        <select ref="provinceSelect" v-model="province" @change="city = ''; county = ''">
          <option value="">选择省份</option>
          <option v-for="item in regions.provinces" :key="item.code" :value="item.code">{{ item.name }}</option>
        </select>
      </label>
      <label v-if="!province || cityOptions.length">
        <span>市级行政区</span>
        <select v-model="city" :disabled="!cityOptions.length" @change="county = ''">
          <option value="">选择地市</option>
          <option v-for="item in cityOptions" :key="item.code" :value="item.code">{{ item.name }}</option>
        </select>
      </label>
      <label>
        <span>区县</span>
        <select v-model="county" :disabled="!countyOptions.length">
          <option value="">选择区县</option>
          <option v-for="item in countyOptions" :key="item.code" :value="item.code">{{ item.name }}</option>
        </select>
      </label>
    </div>
    <div v-if="recent.length" class="location-recent">
      <p :id="`${id}-recent`">最近使用</p>
      <ul :aria-labelledby="`${id}-recent`">
        <li v-for="place in recent" :key="place.code">
          <button type="button" class="admin-secondary" @click="change(place.code)">{{ place.name }}</button>
        </li>
      </ul>
    </div>
    <div class="location-actions">
      <button v-if="location" class="admin-quiet location-clear" type="button" @click="change('')">清除地点</button>
      <button class="admin-secondary" type="button" @click="close">取消</button>
      <button class="admin-primary" type="button" :disabled="!selectedCode || failed" @click="change(selectedCode)">使用地点</button>
    </div>
  </div>
</template>

<style scoped>
.location-field {
  display: grid;
  align-content: start;
  gap: 8px;
  min-width: 0;
  font-size: 15px;
}

.location-trigger {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: var(--photo-picker-height, 52px);
  min-width: 0;
  padding: 12px 14px;
  border: 1px solid color-mix(in srgb, var(--color-muted) 25%, transparent);
  border-radius: 11px;
  background: var(--color-surface);
  color: var(--color-text);
  font: inherit;
  font-size: 16px;
  text-align: start;
  cursor: pointer;
}

.location-trigger:disabled {
  cursor: default;
  opacity: .55;
}

.location-trigger svg {
  flex: none;
  color: var(--color-muted);
}

.location-trigger[aria-expanded="true"] {
  border-color: var(--color-accent);
}

.location-trigger[aria-expanded="true"] svg {
  transform: rotate(180deg);
}

.location-value {
  overflow-wrap: anywhere;
  line-height: 1.35;
  white-space: pre-wrap;
}

.location-placeholder,
.location-status,
.location-recent > p {
  color: var(--color-muted);
}

.location-options {
  grid-column: 1 / -1;
  display: grid;
  gap: 14px;
  padding: clamp(12px, 2.4vw, 18px);
  border: 1px solid var(--color-line);
  border-radius: 14px;
  background: var(--color-elevated);
}

.location-options:focus {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

.location-selects {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 8.5rem), 1fr));
  gap: 12px;
}

.location-selects label,
.location-selects select {
  min-width: 0;
}

.location-selects select:disabled {
  opacity: .55;
}

.location-status,
.location-recent > p {
  margin: 0;
  font-size: 14px;
}

.location-recent ul,
.location-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.location-recent ul {
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
}

.location-recent .admin-secondary {
  padding: 6px 10px;
  min-height: 36px;
  font-size: 14px;
  text-align: start;
}

.location-actions {
  justify-content: end;
}

.location-clear {
  margin-inline-end: auto;
}
</style>
