export const VIEW_EXCLUSION_KEY = 'photo-journal-exclude-views'

// Set a default only in browsers that enter the authenticated workspace.
// A missing key on a visitor's device must still allow normal counting.
export function initializeAdminViewPreference() {
  try {
    if (localStorage.getItem(VIEW_EXCLUSION_KEY) === null) localStorage.setItem(VIEW_EXCLUSION_KEY, 'on')
  } catch { /* The switch reports storage failures without blocking sign-in. */ }
}

// Read immediately before counting so a change in another tab takes effect too.
export function excludeLocalViews() {
  try { return localStorage.getItem(VIEW_EXCLUSION_KEY) === 'on' }
  catch { return false }
}
