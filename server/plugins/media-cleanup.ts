import { getJournalStore } from '../db/journal-store'
import { drainMediaCleanup } from '../media/media-cleanup'

export default defineNitroPlugin(nitro => {
  let running = false
  const cleanup = async () => {
    if (running) return
    running = true
    try { await drainMediaCleanup(getJournalStore().db) }
    catch { /* Keep pending work in SQLite; a later run retries without logging credentials. */ }
    finally { running = false }
  }
  const timer = setInterval(() => { void cleanup() }, 60_000)
  timer.unref()
  void cleanup()
  nitro.hooks.hook('close', () => { clearInterval(timer) })
})
