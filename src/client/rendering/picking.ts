import { size } from '../../shared/domain/model'
import { worldCorners, FACE_DEFS } from '../../shared/domain/geometry'
import { selectionAxis } from '../editor/session'
import type { Scene, Face, Point } from './projection'
function inside(poly: Point[], { x, y }: Point) {
  let ok = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i],
      b = poly[j]
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) ok = !ok
  }
  return ok
}

export function pickPaint(scene: Scene, faces: Face[], p: Point) {
  const { active, ghost } = scene.view
  // Follow raster order. Lower layers support the active placement plane.
  for (let i = faces.length - 1; i >= 0; i--) {
    const f = faces[i]
    if (f.y < active || (ghost && f.y > active) || !inside(f.p, p)) continue
    if (f.y > active) return null
    return { x: f.x, z: f.z, face: f.f }
  }
  const cell = pick(scene, p)
  return cell && !scene.asset.layers[active].rows[cell.z][cell.x] ? cell : null
}

export function pickGeometry(
  {
    asset,
    view: { selection: geoSelection, active, ghost, mode, axis, preview },
    P,
    axisScreen,
  }: Scene,
  pickFaces: Face[],
  p: Point,
) {
  const { x, y } = p
  function dist(a: Point, b: Point) {
    return (a.x - b.x) ** 2 + (a.y - b.y) ** 2
  }
  function segment(a: Point, b: Point) {
    const dx = b.x - a.x,
      dy = b.y - a.y,
      t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)))
    return dist(p, { x: a.x + t * dx, y: a.y + t * dy })
  }
  // Prefer an already selected handle, including one moved beyond the cell footprint.
  if (geoSelection && geoSelection.y === active) {
    const c = worldCorners(asset, active, geoSelection.x, geoSelection.z).map((v) =>
        P(v[0], v[1], v[2]),
      ),
      pts = geoSelection.ids.map((i) => c[i])
    const center = {
        x: pts.reduce((n, p) => n + p.x, 0) / pts.length,
        y: pts.reduce((n, p) => n + p.y, 0) / pts.length,
      },
      a = selectionAxis(geoSelection, axis),
      v = axisScreen(geoSelection, a.axis, a.sign),
      len = Math.hypot(v.x, v.y),
      end = {
        x: center.x + (len > 0.01 ? v.x / len : 0) * 44,
        y: center.y + (len > 0.01 ? v.y / len : -1) * 44,
      }
    if (segment(center, end) < 64) return geoSelection
    if (
      (mode === 'vertex' && dist(p, pts[0]) < 100) ||
      (mode === 'edge' && segment(pts[0], pts[1]) < 64) ||
      (mode === 'face' && inside(pts, p))
    )
      return geoSelection
  }
  for (let n = pickFaces.length - 1; n >= 0; n--) {
    const f = pickFaces[n]
    if (!preview && ghost && f.y > active) continue
    if (!inside(f.p, p)) continue
    if (mode === 'groups')
      return { x: f.x, y: f.y, z: f.z, face: f.f, ids: FACE_DEFS[f.f].ids.slice() }
    if (f.y !== active) return null
    const ids = FACE_DEFS[f.f].ids,
      c = worldCorners(asset, f.y, f.x, f.z).map((v) => P(v[0], v[1], v[2]))
    let chosen = ids
    if (mode === 'vertex') chosen = [ids.reduce((a, b) => (dist(p, c[a]) <= dist(p, c[b]) ? a : b))]
    if (mode === 'edge') {
      let best = Infinity
      for (let k = 0; k < 4; k++) {
        const a = ids[k],
          b = ids[(k + 1) % 4],
          d = segment(c[a], c[b])
        if (d < best) {
          best = d
          chosen = [a, b]
        }
      }
    }
    return { x: f.x, z: f.z, y: f.y, face: f.f, ids: chosen.slice() }
  }
  return null
}

export function pick(v: Scene, p: Point) {
  const {
      asset: { layers },
      view: { active },
    } = v,
    corner = v.P(0, v.activeY, 0),
    u = (p.x - corner.x) / v.scale,
    dep = (p.y - corner.y) / (v.scale * v.sp),
    x = v.co * u + v.si * dep,
    z = -v.si * u + v.co * dep,
    [gw, gd] = size(layers[active]),
    ix = Math.floor((x / v.w) * gw),
    iz = Math.floor((z / v.d) * gd)
  return ix >= 0 && ix < gw && iz >= 0 && iz < gd ? { x: ix, z: iz } : null
}
