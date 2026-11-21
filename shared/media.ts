export const MAX_PHOTO_BYTES = 40 * 1024 * 1024
export const MAX_PHOTO_PIXELS = 50_000_000
export const DISPLAY_WIDTHS = [640, 1280, 1920] as const
export type DisplayWidth = typeof DISPLAY_WIDTHS[number]
