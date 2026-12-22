import { ground, axesAtOrigin, pivotMark } from './world'
import { address, members } from '../../shared/domain/rig'
import { size } from '../../shared/domain/model'
import { FACE_DEFS, worldCorners } from '../../shared/domain/geometry'
import { selectionAxis, type Handle } from '../editor/session'
import type { Point, Scene, Face } from './projection'
import { shading } from './colors'
import { faceKindForIndex, resolveBrushMaterial } from '../palette/format'
import { computeAffineMatrix, type PaletteTextureCache } from '../palette/textures'
type Context = CanvasRenderingContext2D
function path(c: Context, p: Point[]) {
  c.beginPath()
  p.forEach((v, i) => (i ? c.lineTo(v.x, v.y) : c.moveTo(v.x, v.y)))
  c.closePath()
}
function line(c: Context, a: Point, b: Point) {
  c.beginPath()
  c.moveTo(a.x, a.y)
  c.lineTo(b.x, b.y)
  c.stroke()
}

function expandPoly(points: Point[], amount: number): Point[] {
  const cx = points.reduce((s, p) => s + p.x, 0) / points.length
  const cy = points.reduce((s, p) => s + p.y, 0) / points.length
  return points.map((p) => {
    const dx = p.x - cx,
      dy = p.y - cy,
      len = Math.hypot(dx, dy)
    if (len < 1e-4) return p
    return { x: p.x + (dx / len) * amount, y: p.y + (dy / len) * amount }
  })
}

export function raster(
  sc: Context,
  scene: Scene,
  faces: Face[],
  ratio: number,
  textures?: PaletteTextureCache,
) {
  const {
    asset: { layers, rig, brushes },
    P,
    w,
    d,
    activeY: Y,
    W,
    H,
    view,
    palette,
  } = scene
  const { active, ghost, showGrid, group, selected, preview, materialVariant } = view
  const grouping = view.lastEdit === 'groups' && !preview
  const highlighted = new Set<string>()
  if (grouping && rig)
    for (const id of members(rig, group)) {
      const g = rig.groups.get(id)
      if (g?.kind === 'geometry') for (const k of g.cells) highlighted.add(k)
    }
  sc.setTransform(ratio, 0, 0, ratio, 0, 0)
  sc.clearRect(0, 0, W, H)
  if (view.world) ground(sc, scene)
  const cached = new Map<string, string>()
  for (const f of faces) {
    const alpha = !preview && ghost && f.y > active ? 0.14 : 1
    const k = grouping ? address(layers[f.y].id, f.x, f.z) : ''
    const isSelected = selected.has(k)
    const isHighlighted = highlighted.has(k)

    if (!isSelected && !isHighlighted && palette && textures && f.uv) {
      const mat = resolveBrushMaterial(palette, brushes.get(f.mat))
      if (mat) {
        const tex = textures.getTexture(mat, materialVariant, faceKindForIndex(f.f), f.light)
        if (tex) {
          const indices = f.p.length >= 4 ? [0, 1, 3] : [0, 1, 2]
          const src: [number, number][] = indices.map((idx) => [
            f.uv![idx][0] * tex.width,
            f.uv![idx][1] * tex.height,
          ])
          const dst = indices.map((idx) => f.p[idx])
          const m = computeAffineMatrix(src, dst)
          if (m) {
            sc.save()
            sc.globalAlpha = alpha
            path(sc, f.triangle && mat.opacity === 'opaque' ? expandPoly(f.p, 0.35) : f.p)
            sc.clip()
            sc.transform(m[0], m[1], m[2], m[3], m[4], m[5])
            sc.drawImage(tex, 0, 0)
            sc.restore()
            if (!f.triangle && mat.opacity === 'opaque') {
              sc.globalAlpha = alpha
              sc.strokeStyle = '#11161c55'
              sc.lineWidth = 0.45
              path(sc, f.p)
              sc.stroke()
            }
            continue
          }
        }
      }
    }

    const key = f.mat + ':' + f.light
    if (!cached.has(key)) cached.set(key, shading(f.mat, f.light))
    sc.globalAlpha = alpha
    sc.fillStyle = isSelected ? '#f5b85a' : isHighlighted ? '#44b79f' : cached.get(key)!
    sc.strokeStyle = '#11161c88'
    sc.lineWidth = 0.45
    path(sc, f.p)
    sc.fill()
    if (!f.triangle) sc.stroke()
  }
  sc.globalAlpha = 1
  const [gw, gd] = size(layers[active]),
    sx = w / gw,
    sz = d / gd
  const joint = rig?.groups.get(group)

  if (showGrid && !preview) {
    sc.strokeStyle = '#72c5b7'
    sc.globalAlpha = 0.55
    sc.lineWidth = 0.7
    for (let x = 0; x <= gw; x++) line(sc, P(x * sx, Y, 0), P(x * sx, Y, d))
    for (let z = 0; z <= gd; z++) line(sc, P(0, Y, z * sz), P(w, Y, z * sz))
    sc.globalAlpha = 1
    sc.lineWidth = 1.4
    path(sc, [P(0, Y, 0), P(w, Y, 0), P(w, Y, d), P(0, Y, d)])
    sc.stroke()
  }
  if (view.world) axesAtOrigin(sc, scene)
  if (grouping && joint?.kind === 'geometry') pivotMark(sc, P(...joint.pivot))
}
function inset(ctx: Context, points: Point[], occupied: boolean) {
  const cx = points.reduce((sum, p) => sum + p.x, 0) / points.length
  const cy = points.reduce((sum, p) => sum + p.y, 0) / points.length
  ctx.save()
  path(ctx, points)
  ctx.clip()
  path(
    ctx,
    points.map((p) => ({ x: cx + (p.x - cx) * 0.84, y: cy + (p.y - cy) * 0.84 })),
  )
  // Difference against white inverts the actual shaded pixels, including custom colors.
  if (occupied) ctx.globalCompositeOperation = 'difference'
  ctx.fillStyle = ctx.strokeStyle = occupied ? '#fff' : '#ffe251'
  ctx.globalAlpha = occupied ? 0.48 : 0.34
  ctx.fill()
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = occupied ? 0.8 : 0.97
  ctx.lineWidth = 1.6
  ctx.lineJoin = 'round'
  ctx.shadowColor = occupied ? '#ffffff99' : '#ffcf36'
  ctx.shadowBlur = 5
  ctx.stroke()
  ctx.restore()
}
export function overlay(
  ctx: Context,
  ac: Context,
  {
    asset,
    view: { active, mode, preview, hover, selection: geoSelection, geoHover, axis },
    P,
    axisScreen,
    activeY: Y,
    w,
    d,
    co,
    si,
    sp,
    cp,
  }: Scene,
) {
  const { layers } = asset,
    isGeometry = () => ['vertex', 'edge', 'face'].includes(mode)
  const [gw, gd] = size(layers[active]),
    sx = w / gw,
    sz = d / gd
  if (!preview && hover && !isGeometry() && mode !== 'orbit' && mode !== 'pan') {
    const { x, z } = hover
    if (x >= 0 && x < gw && z >= 0 && z < gd) {
      const face = hover.face
      const corners = face === undefined ? null : worldCorners(asset, active, x, z, Y)
      const points =
        face !== undefined && corners
          ? FACE_DEFS[face].ids.map((i) => {
              const [a, b, c] = corners[i]
              return P(a, b, c)
            })
          : [
              P(x * sx, Y, z * sz),
              P((x + 1) * sx, Y, z * sz),
              P((x + 1) * sx, Y, (z + 1) * sz),
              P(x * sx, Y, (z + 1) * sz),
            ]
      inset(ctx, points, face !== undefined)
    }
  }
  if (!preview && isGeometry()) {
    const drawMark = (sel: Handle | null | undefined, selected: boolean) => {
      if (!sel || !layers[sel.y]?.rows[sel.z]?.[sel.x]) return
      const corners = worldCorners(asset, sel.y, sel.x, sel.z).map((v) => P(v[0], v[1], v[2])),
        pts = sel.ids.map((i) => corners[i])
      ctx.strokeStyle = selected ? '#72f2d6' : '#e2f8f4'
      ctx.fillStyle = selected ? '#72f2d6' : '#e2f8f4'
      ctx.lineWidth = selected ? 2.8 : 1.5
      if (pts.length === 4) {
        path(ctx, pts)
        ctx.globalAlpha = 0.22
        ctx.fill()
        ctx.globalAlpha = 1
        ctx.stroke()
      } else if (pts.length === 2) line(ctx, pts[0], pts[1])
      for (const p of pts) {
        ctx.beginPath()
        ctx.arc(p.x, p.y, selected ? 4 : 3, 0, Math.PI * 2)
        ctx.fill()
      }
      if (selected) {
        const center = {
            x: pts.reduce((n, p) => n + p.x, 0) / pts.length,
            y: pts.reduce((n, p) => n + p.y, 0) / pts.length,
          },
          a = selectionAxis(sel, axis),
          v = axisScreen(sel, a.axis, a.sign),
          len = Math.hypot(v.x, v.y),
          dx = len > 0.01 ? v.x / len : 0,
          dy = len > 0.01 ? v.y / len : -1
        ctx.strokeStyle = ['#ee7979', '#89dd9e', '#82aef8'][a.axis]
        ctx.lineWidth = 2.5
        line(ctx, center, { x: center.x + dx * 38, y: center.y + dy * 38 })
        ctx.fillStyle = ctx.strokeStyle
        ctx.beginPath()
        ctx.moveTo(center.x + dx * 44, center.y + dy * 44)
        ctx.lineTo(center.x + dx * 34 - dy * 5, center.y + dy * 34 + dx * 5)
        ctx.lineTo(center.x + dx * 34 + dy * 5, center.y + dy * 34 - dx * 5)
        ctx.fill()
      }
    }
    drawMark(geoHover, false)
    drawMark(geoSelection, true)
  }
  ac.clearRect(0, 0, 60, 60)
  ac.font = '10px sans-serif'
  ac.textAlign = 'center'
  ac.lineWidth = 2
  for (const [n, x, y, c] of [
    ['X', co, si * sp, '#e47575'],
    ['Z', -si, co * sp, '#78a9e9'],
    ['Y', 0, -cp, '#72c38a'],
  ] as const) {
    ac.strokeStyle = ac.fillStyle = c
    ac.beginPath()
    ac.moveTo(30, 30)
    ac.lineTo(30 + x * 20, 30 + y * 20)
    ac.stroke()
    ac.fillText(n, 30 + x * 25, 33 + y * 25)
  }
}
