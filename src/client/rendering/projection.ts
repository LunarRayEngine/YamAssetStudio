import { type Asset, layerYSpans, layerHeight, size } from '../../shared/domain/model'
import type { Handle, View } from '../editor/session'
export interface Point {
  x: number
  y: number
}
export interface Face {
  x: number
  y: number
  z: number
  mat: number
  light: number
  f: number
  triangle: boolean
  p: Point[]
  dep: number
}
export type Scene = ReturnType<typeof project>
export function project(asset: Asset, view: Readonly<View>, W: number, H: number) {
  const { base, layers } = asset,
    {
      active,
      camera: { yaw, pitch, zoom, panX, panY },
    } = view
  const { spans: ys, total: h } = layerYSpans(layers, base),
    [w, d] = base
  const co = Math.cos(yaw),
    si = Math.sin(yaw),
    cp = Math.cos(pitch),
    sp = Math.sin(pitch)
  const scale =
    Math.min(
      (W - 48) / (Math.abs(co) * w + Math.abs(si) * d),
      (H - 100) / Math.max(0.1, cp * h + sp * (Math.abs(si) * w + Math.abs(co) * d)),
    ) * zoom
  function P(x: number, y: number, z: number) {
    x -= w / 2
    y -= h / 2
    z -= d / 2
    const u = co * x - si * z,
      v = si * x + co * z
    return {
      x: W / 2 + panX + u * scale,
      y: H / 2 + panY + (v * sp - y * cp) * scale,
      depth: v * cp + y * sp,
    }
  }

  function axisScreen(sel: Handle, a: number, sign = 1) {
    const l = layers[sel.y],
      [gw, gd] = size(l),
      v = [0, 0, 0]
    v[a] = [base[0] / gw, layerHeight(l, base), base[1] / gd][a] * sign
    const p = P(0, 0, 0),
      q = P(v[0], v[1], v[2])
    return { x: q.x - p.x, y: q.y - p.y }
  }
  return {
    asset,
    view,
    W,
    H,
    w,
    d,
    h,
    ys,
    co,
    si,
    cp,
    sp,
    scale,
    P,
    axisScreen,
    activeY: ys[active][1],
    panX,
    panY,
  }
}
