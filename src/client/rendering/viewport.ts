import type { Session } from '../editor/session'
import { project, type Scene, type Face, type Point } from './projection'
import { pickPaint, pickGeometry } from './picking'
import { visibleFaces } from './faces'
import { overlay, raster } from './canvas'
import { PaletteTextureCache } from '../palette/textures'
export function viewport(
  canvas: HTMLCanvasElement,
  axes: HTMLCanvasElement,
  s: Session,
  signal: AbortSignal,
) {
  const buffer = document.createElement('canvas'),
    ctx = canvas.getContext('2d')!,
    ac = axes.getContext('2d')!,
    sc = buffer.getContext('2d')!
  let scene: Scene,
    faces: Face[],
    dirty = true,
    frame = 0
  const textures = new PaletteTextureCache(() => schedule(true))
  function refresh() {
    const { width: w, height: h } = canvas.getBoundingClientRect(),
      ratio = Math.min(devicePixelRatio, 2)
    const width = Math.round(w * ratio),
      height = Math.round(h * ratio)
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = buffer.width = width
      canvas.height = buffer.height = height
      dirty = true
    }
    if (dirty || scene.W !== w || scene.H !== h) {
      textures.setPalette(s.palette)
      scene = project(s.asset, s.view, w, h, s.palette, s.paletteRevision)
      faces = visibleFaces(scene)
      raster(sc, scene, faces, ratio, textures)
      dirty = false
    }
    return ratio
  }
  function schedule(full = true) {
    dirty ||= full
    frame ||= requestAnimationFrame(() => {
      frame = 0
      const ratio = refresh()
      ctx.resetTransform()
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(buffer, 0, 0)
      ctx.scale(ratio, ratio)
      overlay(ctx, ac, scene)
    })
  }
  s.subscribe((c) => schedule(c === 'scene' || c === 'document'), signal)
  const observer = new ResizeObserver(() => schedule())
  observer.observe(canvas)
  signal.addEventListener('abort', () => {
    observer.disconnect()
    cancelAnimationFrame(frame)
    textures.dispose()
  })
  schedule()
  return {
    hit(p: Point) {
      refresh()
      return pickGeometry(scene, faces, p)
    },
    cell(p: Point) {
      refresh()
      return pickPaint(scene,faces,p)
    },
    projection() {
      refresh()
      return scene
    },
  }
}
export type Viewport = ReturnType<typeof viewport>
