const frameInterval = 1000 / 30

export const createAmbientLoop = (
  draw: (time: number) => void,
  request: (callback: FrameRequestCallback) => number = requestAnimationFrame,
  cancel: (id: number) => void = cancelAnimationFrame
) => {
  let frame = 0, active = false, disposed = false, generation = 0
  let last: number | undefined, sceneTime = 0
  // Anchor to the last painted pose, not to the wall clock. Some browsers
  // also suspend rAF without a visibility event, so bound that gap too.
  const timeAt = (now: number) => sceneTime + (last === undefined ? 0 : Math.min(2 * frameInterval, Math.max(0, now - last)))
  function paint(now: number) {
    if (disposed || (last !== undefined && now < last)) return
    sceneTime = timeAt(now)
    last = now
    draw(sceneTime)
  }
  const stop = () => { active = false; last = undefined; generation++; cancel(frame) }
  return {
    paint,
    timeAt,
    start() {
      if (active || disposed) return
      active = true
      const version = ++generation
      const tick = (time: number) => {
        if (!active || disposed || version !== generation) return
        // At 60 Hz two frames often measure 33.3 ms after timestamp rounding.
        if (last === undefined || time - last >= frameInterval - .5) paint(time)
        if (active && version === generation) frame = request(tick)
      }
      frame = request(tick)
    },
    stop,
    dispose() { stop(); disposed = true }
  }
}
