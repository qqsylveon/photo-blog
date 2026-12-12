<script setup lang="ts">
import { defaultSiteCopy } from '#shared/notebook'

const { data: siteCopy } = useSiteCopy()
const { phase, target, snapshot, aboutRide, aboutRideKey } = useRouteCurtain(
  () => siteCopy.value?.aboutRideVariant ?? defaultSiteCopy.aboutRideVariant
)
</script>

<template>
  <div
    class="route-curtain"
    :data-state="phase"
    data-route-curtain
    :data-target="target"
    aria-hidden="true"
    @wheel.prevent
    @touchmove.prevent
  >
    <SiteApertureTransition v-show="phase !== 'idle' && target === 'gallery'" :phase="target === 'gallery' ? phase : 'idle'" />
    <SiteCyclistTransition
      v-if="phase !== 'idle' && target === 'about'"
      :key="aboutRideKey"
      :snapshot="snapshot"
      :variant="aboutRide"
      :running="phase === 'revealing'"
    />
  </div>
</template>
