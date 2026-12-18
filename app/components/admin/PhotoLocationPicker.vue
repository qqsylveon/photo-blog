<script setup lang="ts">
import { computed, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import { cities, counties, locationName, provinces, selectionForCode, splitLocation } from '../../assets/regions/china-regions'

const location = defineModel<string>({ required: true })
const id = useId()
const addressInput = useTemplateRef<HTMLInputElement>('addressInput')
const storageKey = 'photo-journal:recent-photo-regions'
const recentLimit = 5
const recentCodes = ref<string[]>([])
const selection = ref(splitLocation(location.value))
const region = computed(() => selectionForCode(selection.value.code))
const cityOptions = computed(() => cities(region.value.province))
const countyOptions = computed(() => counties(region.value.city || region.value.province))

const regionName = computed(() => locationName(selection.value.code))
const compactName = computed(() => regionName.value.replaceAll(' ', ''))
const detailLimit = computed(() => 120 - (compactName.value ? compactName.value.length + 1 : 0))
const formatted = computed(() => {
  const detail = selection.value.detail.trim()
  return detail ? [compactName.value, detail].filter(Boolean).join(' ') : regionName.value
})

watch(location, value => {
  // Keep the user's in-progress address separate while typing a region name.
  if (value !== formatted.value) selection.value = splitLocation(value)
})

const address = computed({
  get: () => selection.value.detail,
  set(value: string) {
    selection.value.detail = value
    location.value = formatted.value
  }
})

function selectRegion(code: string) {
  selection.value.code = code
  location.value = formatted.value
}

function changeRegion(event: Event, parent = '') {
  selectRegion((event.target as HTMLSelectElement).value || parent)
}

function clearLocation() {
  selection.value = { code: '', detail: '' }
  location.value = ''
}

onMounted(() => {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
    if (Array.isArray(stored)) {
      const valid = stored.filter((code): code is string => typeof code === 'string' && !!locationName(code))
      recentCodes.value = [...new Set(valid)].slice(0, recentLimit)
    }
  } catch {
    // Selection still works when browser storage is unavailable.
  }
})

function rememberRegion() {
  const { code } = selection.value
  if (!code) return
  recentCodes.value = [code, ...recentCodes.value.filter(previous => previous !== code)].slice(0, recentLimit)
  try {
    localStorage.setItem(storageKey, JSON.stringify(recentCodes.value))
  } catch {
    // Keep recent selections in this editor if browser storage is unavailable.
  }
}

function reportValidity() {
  if (formatted.value.length <= 120) return true
  addressInput.value?.focus()
  return false
}

defineExpose({ reportValidity, rememberRegion })
</script>

<template>
  <div class="location-field" role="group" :aria-labelledby="`${id}-label`">
    <div class="location-heading">
      <span :id="`${id}-label`">拍摄地点</span>
      <button v-if="location" class="admin-quiet" type="button" @click="clearLocation">清除地点</button>
    </div>
    <div class="location-selects">
      <label>
        <span>省级行政区</span>
        <select :value="region.province" @change="changeRegion($event)">
          <option value="">选择省份</option>
          <option v-for="item in provinces" :key="item.code" :value="item.code">{{ item.name }}</option>
        </select>
      </label>
      <label v-if="!region.province || cityOptions.length">
        <span>市级行政区</span>
        <select :value="region.city" :disabled="!cityOptions.length" @change="changeRegion($event, region.province)">
          <option value="">选择地市</option>
          <option v-for="item in cityOptions" :key="item.code" :value="item.code">{{ item.name }}</option>
        </select>
      </label>
      <label>
        <span>区县</span>
        <select :value="region.county" :disabled="!countyOptions.length" @change="changeRegion($event, region.city || region.province)">
          <option value="">选择区县</option>
          <option v-for="item in countyOptions" :key="item.code" :value="item.code">{{ item.name }}</option>
        </select>
      </label>
    </div>
    <label>具体地址（选填）
      <input
        ref="addressInput"
        v-model="address"
        :maxlength="detailLimit"
        :aria-describedby="`${id}-help`"
        :aria-invalid="formatted.length > 120"
        placeholder="例如：动物园"
        autocomplete="off"
      >
    </label>
    <small :id="`${id}-help`">
      <span v-if="formatted.length > 120" class="admin-error" role="alert">地点和具体地址合计最多 120 个字符，请缩短具体地址。</span>
      发布后，地点和具体地址将显示在照片详情中。
    </small>
    <div v-if="recentCodes.length" class="location-recent">
      <small :id="`${id}-recent`">最近使用</small>
      <ul :aria-labelledby="`${id}-recent`">
        <li v-for="code in recentCodes" :key="code">
          <button type="button" class="admin-secondary" @click="selectRegion(code)">{{ locationName(code) }}</button>
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.location-field {
  display: grid;
  container-type: inline-size;
  min-width: 0;
  gap: .75rem;
  border-block: 1px solid var(--color-line);
  padding-block: .8rem 1rem;
}
.location-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 2rem;
  font-size: .95rem;
  font-weight: 600;
}
.location-heading .admin-quiet {
  min-height: 2rem;
  padding: .2rem .5rem;
  color: var(--color-muted);
  font-size: .85rem;
  font-weight: 400;
}
.location-heading .admin-quiet:hover { color: var(--color-accent); }
.location-selects {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 8rem), 1fr));
  gap: .65rem;
}
.location-field label, .location-selects select, .location-field input { min-width: 0; }
.location-field > small { margin-top: -.35rem; }
.location-field .admin-error { display: block; }
.location-recent ul {
  display: flex;
  flex-wrap: wrap;
  gap: .5rem;
  list-style: none;
  margin: .4rem 0 0;
  padding: 0;
}
.location-recent li { max-width: 100%; }
.location-recent .admin-secondary {
  min-height: 2.25rem;
  padding: .35rem .7rem;
  font-size: .86rem;
  text-align: start;
  white-space: normal;
  overflow-wrap: anywhere;
  background: color-mix(in srgb, var(--journal-honey, #e6af60) 10%, var(--color-surface));
}
@container (max-width: 25.3rem) {
  .location-selects label:first-child:nth-last-child(3) { grid-column: 1 / -1; }
}
</style>
