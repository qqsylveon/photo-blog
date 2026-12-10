import type { AboutRideVariant } from '#shared/types/notebook'

export const ABOUT_RIDE_MS = 2200
export const ABOUT_RIDE_SETTLE_MS = 100
export const ABOUT_CRANK_CYCLES = 2800 / 650

export const aboutRideDurationMs = (variant: AboutRideVariant) => variant === 'cyclist' ? ABOUT_RIDE_MS : 1700
