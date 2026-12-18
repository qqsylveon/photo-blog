import type { AboutRideVariant } from '#shared/types/notebook'

export const ABOUT_RIDE_MS = 2200
export const ABOUT_RIDE_SETTLE_MS = 100
export const ABOUT_CRANK_CYCLES = 2800 / 650

const rideDurations: Record<AboutRideVariant, number> = {
  'pelican-fast': 1300,
  pelican: 1700,
  cyclist: ABOUT_RIDE_MS
}

export const aboutRideDurationMs = (variant: AboutRideVariant) => rideDurations[variant]
