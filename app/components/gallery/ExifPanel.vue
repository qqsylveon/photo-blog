<script setup lang="ts">
import { computed } from 'vue'
import Icon from '../ui/Icon.vue'

import type { PublicExif } from '~/types/content'
import { cameraLabel } from '~/utils/gallery'
import { formatCaptureTime } from '~/utils/capture-time'

const props = defineProps<{ exif: PublicExif }>()
const number = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 3, useGrouping: false })

const rows = computed(() => [
  { icon: 'camera', label: '相机', value: cameraLabel(props.exif.camera) },
  { icon: 'lens', label: '镜头', value: props.exif.lens },
  { icon: 'focus', label: '焦距', value: props.exif.focalLengthMm === undefined ? undefined : `${number.format(props.exif.focalLengthMm)} mm` },
  { icon: 'aperture', label: '光圈', value: props.exif.aperture === undefined ? undefined : `f/${number.format(props.exif.aperture)}` },
  { icon: 'shutter', label: '快门', value: props.exif.shutter },
  { icon: 'iso', label: 'ISO', value: props.exif.iso === undefined ? undefined : String(props.exif.iso) },
  { icon: 'calendar', label: '拍摄时间', value: formatCaptureTime(props.exif.capturedAt) }
].filter((row): row is { icon: string; label: string; value: string } => Boolean(row.value)))
</script>

<template>
  <dl v-if="rows.length" class="exif-panel" aria-label="照片参数">
    <div v-for="row in rows" :key="row.label" :data-field="row.icon">
      <dt><Icon :name="row.icon" />{{ row.label }}</dt>
      <dd>{{ row.value }}</dd>
    </div>
  </dl>
</template>
