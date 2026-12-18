import { onBeforeUnmount, onDeactivated, shallowRef } from 'vue'

// Keep the DOM order stable while dragging so pointer capture and the row
// measurements survive crossing a neighbour or scrolling a long list.
export function useCategoryDrag(move: (from: number, to: number) => void) {
  const drag = shallowRef<{ from: number; to: number; offset: number; height: number }>()
  let cancel: (() => void) | undefined

  function rowStyle(index: number) {
    const state = drag.value
    if (!state) return
    const { from, to, offset, height } = state
    if (index === from) return { transform: `translateY(${offset}px)` }
    if (from < index && index <= to) return { transform: `translateY(-${height}px)` }
    if (to <= index && index < from) return { transform: `translateY(${height}px)` }
  }

  function beginDrag(event: PointerEvent, from: number) {
    if (drag.value || event.button !== 0 || !event.isPrimary) return
    const handle = event.currentTarget as HTMLButtonElement
    const list = handle.closest('form')!
    const header = list.querySelector('header')!
    const rows = Array.from(list.querySelectorAll('.admin-category-row'), el => el.getBoundingClientRect())
    const row = rows[from]!
    const start = event.clientY + window.scrollY
    const min = rows[0]!.top - row.top
    const max = rows.at(-1)!.bottom - row.bottom
    let y = event.clientY
    let frame = 0
    let lastTime = 0
    const update = () => {
      const offset = Math.max(min, Math.min(max, y + window.scrollY - start))
      if (offset === drag.value?.offset) return
      // Open the gap when the leading edge crosses the next row's midpoint.
      const to = rows.filter((item, i) => i !== from &&
        item.top + item.height / 2 < (i < from ? row.top : row.bottom) + offset).length
      drag.value = { from, to, offset, height: row.height }
    }
    const tick = (now: number) => {
      const top = header.getBoundingClientRect().bottom + 45
      const bottom = window.innerHeight - 55
      const speed = Math.max(-1, Math.min(1, (y - Math.max(top, Math.min(y, bottom))) / 50))
      const offset = y + window.scrollY - start
      if ((speed < 0 && offset > min) || (speed > 0 && offset < max)) {
        window.scrollBy({ top: speed * Math.min(32, now - lastTime) * .72, behavior: 'instant' })
      }
      lastTime = now
      update()
      frame = requestAnimationFrame(tick)
    }
    const track = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return
      y = e.clientY
      if (!frame && Math.abs(y - event.clientY) > 3) frame = requestAnimationFrame(tick)
    }
    const drop = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return
      y = e.clientY
      update()
      const to = drag.value!.to
      stop()
      move(from, to)
    }
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') stop() }
    function stop() {
      cancelAnimationFrame(frame)
      handle.removeEventListener('pointermove', track)
      handle.removeEventListener('pointerup', drop)
      handle.removeEventListener('lostpointercapture', stop)
      window.removeEventListener('keydown', escape)
      window.removeEventListener('blur', stop)
      if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId)
      drag.value = undefined
      cancel = undefined
    }
    event.preventDefault()
    handle.setPointerCapture(event.pointerId)
    handle.addEventListener('pointermove', track)
    handle.addEventListener('pointerup', drop)
    handle.addEventListener('lostpointercapture', stop)
    window.addEventListener('keydown', escape)
    window.addEventListener('blur', stop)
    cancel = stop
    update()
  }

  onBeforeUnmount(() => cancel?.())
  onDeactivated(() => cancel?.())
  return { drag, rowStyle, beginDrag }
}
