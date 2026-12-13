import { computed, nextTick, onBeforeUnmount, onMounted, shallowReactive, shallowRef, watch, type Ref } from 'vue'
import type { GalleryPhoto } from '~/types/content'

function createFrame(photo: GalleryPhoto) {
  return shallowReactive({
    key: Symbol(photo.id),
    element: null as HTMLElement | null,
    photo,
    transform: '',
    ratio: photo.image.width / photo.image.height,
    preview: null as HTMLImageElement | null,
    state: 'loading' as 'loading' | 'ready' | 'error',
    attempt: 0
  })
}
type PhotoFrame = ReturnType<typeof createFrame>

function measure(frame: PhotoFrame, source: HTMLImageElement) {
  // Density-corrected srcset sizes can differ by one pixel between derivatives.
  const ratio = source.naturalWidth / source.naturalHeight
  if (Number.isFinite(ratio) && ratio > 0 && Math.abs(ratio / frame.ratio - 1) > .01) frame.ratio = ratio
}

export function usePhotoFrames(photo: () => GalleryPhoto, viewport: Ref<HTMLElement | null>, onLoad: (event: Event) => void) {
  // The selection follows navigation immediately. The visible frame only follows
  // once we have pixels for it, even if the user skips several photos in a row.
  const frames = shallowRef([createFrame(photo())])
  const selected = computed(() => frames.value.at(-1)!)
  const visible = shallowRef<PhotoFrame>()
  const mounted = shallowRef(false)
  onMounted(() => { mounted.value = true })

  watch([() => photo().id, () => photo().image.src, () => photo().image.srcset], () => {
    const next = photo()
    const cached = frames.value.find(({ photo: item }) => item.id === next.id &&
      item.image.src === next.image.src && item.image.srcset === next.image.srcset)
    // Keep outgoing pixels until the blend has finished, but discard requests
    // the user skipped before even a thumbnail was available.
    const keep = frames.value.filter(item => item !== cached && (item.preview || item.state === 'ready'))
    const target = cached ?? createFrame(next)
    frames.value = [...keep, target]
    if (target.state === 'ready' || target.preview) visible.value = target
  })

  watch([mounted, selected], ([ready, target], _, cleanup) => {
    if (!ready || target.state === 'ready' || target.preview) return
    const id = CSS.escape(target.photo.id)
    const card = document.querySelector<HTMLImageElement>(`.gallery-card[data-photo-id="${id}"] img`)
    const rail = viewport.value?.closest('.photo-lightbox')?.querySelector<HTMLImageElement>('.photo-filmstrip [aria-current="true"] img')
    const sources = [card, rail].filter((el): el is HTMLImageElement => !!el)
    function preview() {
      if (target !== selected.value || target.state === 'ready' || target.preview) return
      const source = sources.find(el => el.complete && el.naturalWidth)
      if (!source) return
      measure(target, source)
      target.preview = source
      visible.value = target
    }
    function listen() {
      if (target.state === 'ready') return
      for (const source of sources) source.addEventListener('load', preview, { once: true })
      preview()
    }
    // Allow a warm browser cache to deliver HD directly. Never delay opening
    // from the grid, where there is no preceding picture to hold on screen.
    const timer = visible.value ? window.setTimeout(listen, 75) : undefined
    if (timer === undefined) listen()
    const stop = watch(() => target.state, state => {
      if (state === 'error') {
        preview()
        if (!target.preview) visible.value = undefined
      }
    })
    cleanup(() => {
      stop()
      window.clearTimeout(timer)
      for (const source of sources) source.removeEventListener('load', preview)
    })
  }, { flush: 'post' })

  function failed(target: PhotoFrame) {
    target.state = 'error'
  }

  async function loaded(target: PhotoFrame, event: Event) {
    const image = event.target as HTMLImageElement
    const src = image.currentSrc
    const current = () => viewport.value?.contains(image) && image.currentSrc === src
    try {
      await image.decode?.()
    } catch {
      // A resize may have started a newer srcset request on this same node.
      if (current() && image.complete) failed(target)
      return
    }
    if (!current() || !image.naturalWidth) return
    measure(target, image)
    target.state = 'ready'
    target.preview = null
    if (target !== selected.value) return
    visible.value = target
    onLoad(event)
  }

  // A fresh click can interrupt a fade. CSS transitions shorten when
  // reversed, so retarget all contributing layers on the same timeline.
  const cacheSize = 3
  let fades: Animation[] = []
  function cancelBlend() {
    for (const fade of fades) {
      fade.onfinish = null
      fade.cancel()
    }
    fades = []
  }
  onBeforeUnmount(cancelBlend)

  function settle() {
    fades = []
    frames.value = frames.value
      .filter(item => item === selected.value || item === visible.value || item.state === 'ready')
      .slice(-cacheSize)
    for (const item of frames.value) if (item !== visible.value) item.transform = ''
  }

  watch(visible, async (target, previous) => {
    if (!target || !previous || window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
        !CSS.supports('mix-blend-mode', 'plus-lighter') || !viewport.value?.animate) {
      cancelBlend()
      return settle()
    }

    // Read before Vue updates the visible class and reorders cached prints.
    const opacity = new Map<PhotoFrame, number>()
    for (const item of frames.value) {
      if (item.element) opacity.set(item, Number(getComputedStyle(item.element).opacity))
    }
    cancelBlend()
    await nextTick()
    if (!viewport.value || visible.value !== target) return

    // During continuous input, retire negligible layers even before idle.
    frames.value = frames.value.filter((item, index, list) =>
      index >= list.length - cacheSize || (opacity.get(item) ?? 0) > .01)
    const total = frames.value.reduce((sum, item) => sum + (opacity.get(item) ?? 0), 0)
    if (!total) return settle()
    for (const item of frames.value) {
      const from = (opacity.get(item) ?? 0) / total
      const to = item === target ? 1 : 0
      if (item.element && from !== to) fades.push(item.element.animate(
        [{ opacity: from, visibility: 'visible' }, { opacity: to, visibility: 'visible' }],
        { duration: 180, easing: 'cubic-bezier(.22,.65,.32,1)' }
      ))
    }
    if (fades.length) fades[0]!.onfinish = settle
    else settle()
  })

  return { frames, visible, selected, loaded, failed }
}
