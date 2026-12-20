import type { Registry } from './registry'
import type { Point } from '../rendering/projection'
export function pointers(app: Registry) {
  const {
    ui: { canvas },
    s,
    signal,
  } = app
  let id: number | undefined, move: ((p: Point) => void) | void
  function point(e: PointerEvent) {
    const r = canvas.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  canvas.oncontextmenu = (e) => e.preventDefault()
  canvas.onpointerdown = (e) => {
    if (id !== undefined || e.button > 2) return
    canvas.focus()
    canvas.setPointerCapture(e.pointerId)
    id = e.pointerId
    app.dragging = true
    const v = s.view,
      mode =
        e.button === 1
          ? e.shiftKey
            ? 'pan'
            : 'orbit'
          : e.altKey && v.mode !== 'pan'
            ? 'orbit'
            : v.mode
    v.hover = v.geoHover = null
    v.erasing = e.button === 2
    try {
      app.report('')
      if (v.preview && !app.tools.get(mode)?.navigation)
        throw Error('Return to rest pose to edit cells')
      move = app.tools.get(mode)?.start(point(e), e)
    } catch (error) {
      app.report(error)
    }
    s.notify('overlay')
  }
  canvas.onpointermove = (e) => {
    try {
      if (id === undefined) app.tools.get(s.view.mode)?.hover?.(point(e))
      else if (id === e.pointerId) move?.(point(e))
    } catch (error) {
      app.report(error)
    }
  }
  function end() {
    id = undefined
    move = undefined
    app.dragging = false
    s.view.erasing = false
    s.notify('overlay')
  }
  canvas.onlostpointercapture = canvas.onpointercancel = canvas.onpointerup = end
  canvas.onpointerleave = () => {
    if (!app.dragging) {
      s.view.hover = s.view.geoHover = null
      s.notify('overlay')
    }
  }
  signal.addEventListener('abort', () => {
    if (id !== undefined && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
  })
}
