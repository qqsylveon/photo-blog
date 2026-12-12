export const VIEW_EXCLUSION_KEY = 'photo-journal-exclude-views'

// Read immediately before counting so a change in another tab takes effect too.
export function excludeLocalViews() {
  try { return localStorage.getItem(VIEW_EXCLUSION_KEY) === 'on' }
  catch { return false }
}
