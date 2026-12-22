import { trianglesWithUV } from './tessellation'
import { size, cellKey } from '../../shared/domain/model'
import {
  FACE_DEFS,
  DEFAULT_CORNERS,
  cellCorners,
  worldCorners as world,
} from '../../shared/domain/geometry'
import type { Scene, Face } from './projection'
import { ownership, address, members } from '../../shared/domain/rig'
import { poses } from '../../shared/domain/tween'
import { type MaterialOpacity, resolveBrushMaterial } from '../palette/format'
// Matches FACE_DEFS corner winding:
// 0 (-X) [0,4,6,2], 1 (+X) [1,3,7,5], 2 (-Y) [0,1,5,4],
// 3 (+Y) [2,6,7,3], 4 (-Z) [0,2,3,1], 5 (+Z) [4,5,7,6]
export const FACE_UVS: [number, number][][] = [
  [
    [0, 1],
    [1, 1],
    [1, 0],
    [0, 0],
  ],
  [
    [1, 1],
    [1, 0],
    [0, 0],
    [0, 1],
  ],
  [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ],
  [
    [0, 0],
    [0, 1],
    [1, 1],
    [1, 0],
  ],
  [
    [1, 1],
    [1, 0],
    [0, 0],
    [0, 1],
  ],
  [
    [0, 1],
    [1, 1],
    [1, 0],
    [0, 0],
  ],
]
type Surface = {
  y: number
  i: number
  j: number
  f: number
  mat: number
  id: string
  q: number[][]
}
// Session edits replace the asset. Reuse rest-space surfaces across playback frames.
const surfaces = new WeakMap<Scene['asset'], { filter: string; items: Surface[] }>()
export function visibleFaces({
  asset,
  view,
  P,
  w,
  d,
  ys,
  si,
  co,
  sp,
  cp,
  palette,
  paletteRevision,
}: Scene) {
  const { layers, rig, brushes } = asset
  const { active, isolated } = view
  const ghost = view.ghost && !view.preview
  const filter = [isolated, ghost, active, paletteRevision].join(':')
  const cached = surfaces.get(asset)
  const reuse = cached?.filter === filter
  const opacityCache = new Map<number, MaterialOpacity>()
  const matOpacity = (matId: number): MaterialOpacity => {
    let op = opacityCache.get(matId)
    if (!op) {
      op = palette ? (resolveBrushMaterial(palette, brushes.get(matId))?.opacity ?? 'opaque') : 'opaque'
      opacityCache.set(matId, op)
    }
    return op
  }
  const cullsFace = (currentMat: number, neighborMat: number): boolean => {
    const nop = matOpacity(neighborMat)
    if (nop === 'opaque') return true
    if (nop === 'cutout') return false
    return matOpacity(currentMat) === 'translucent' && currentMat === neighborMat
  }
  const owners = ownership(reuse ? undefined : rig)
  const owner = (y: number, x: number, z: number) => owners.get(address(layers[y].id, x, z)) ?? ''
  const clip = view.preview && rig?.animations.get(view.clip)
  const transforms = clip && rig ? poses(rig, clip, view.time) : undefined
  const solo = rig && view.solo ? members(rig, view.solo) : undefined
  const hidden = new Set<string>()
  if (rig) for (const id of view.hidden) members(rig, id, hidden)
  const hasGeometry = (y: number, x: number, z: number) => layers[y].geometry?.has(cellKey(x, z))
  const worldCorners = (y: number, x: number, z: number) => world(asset, y, x, z, ys[y][0])
  const faces: Face[] = [],
    visible = (y: number) => y >= 0 && y < layers.length && (!isolated || y === active)
  function face(
    coords: number[][],
    y: number,
    light: number,
    mat: number,
    i: number,
    j: number,
    f: number,
    triangle = false,
    uv?: [number, number][],
  ) {
    const p = coords.map((v) => P(v[0], v[1], v[2]))
    faces.push({
      p,
      ...(uv ? { uv } : {}),
      y,
      light,
      mat,
      x: i,
      z: j,
      f,
      dep: p.reduce((s, q) => s + q.depth, 0) / p.length,
      triangle,
    })
  }
  const near = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]) < 1e-6)
  const equalFace = (a: number[][], b: number[][]) => a.every((p) => b.some((q) => near(p, q)))
  function sharedFace(y: number, i: number, j: number, f: number, coords: number[][], mat: number) {
    const def = FACE_DEFS[f]
    let ny = y,
      nx = i,
      nz = j
    if (def.axis === 0) nx += def.sign
    if (def.axis === 2) nz += def.sign
    if (def.axis === 1) {
      ny += def.sign
      if (!visible(ny) || (ghost && y === active && def.sign === 1)) return false
      const [gw, gd] = size(layers[y]),
        [aw, ad] = size(layers[ny])
      if (gw !== aw || gd !== ad) return false
    }
    const neighborMat = layers[ny]?.rows[nz]?.[nx] ?? 0
    if (!visible(ny) || !neighborMat) return false
    if (!cullsFace(mat, neighborMat)) return false
    if (rig && owner(y, i, j) !== owner(ny, nx, nz)) return false
    if (!hasGeometry(y, i, j) && !hasGeometry(ny, nx, nz)) return true
    const other = worldCorners(ny, nx, nz),
      opposite = FACE_DEFS[f ^ 1].ids.map((k) => other[k])
    return equalFace(coords, opposite)
  }
  const items: Surface[] = []
  function shapedCell(y: number, i: number, j: number, mat: number) {
    const corners = worldCorners(y, i, j)
    const id = rig ? owner(y, i, j) : ''
    for (let f = 0; f < FACE_DEFS.length; f++) {
      const q = FACE_DEFS[f].ids.map((k) => corners[k])
      if (sharedFace(y, i, j, f, q, mat)) continue
      const surface = { y, i, j, f, mat, id, q }
      if (rig) items.push(surface)
      draw(surface)
    }
  }
  function draw({ y, i, j, f, mat, id, q }: Surface) {
    if (hidden.has(id) || (solo && !solo.has(id))) return
    const transform = transforms?.get(id)
    const def = FACE_DEFS[f]
    const points = transform ? q.map(transform) : q
    let light = def.light
    if (transform) {
      const a = points[1].map((v, k) => v - points[0][k]),
        b = points[3].map((v, k) => v - points[0][k])
      const n = [
        Math.abs(a[1] * b[2] - a[2] * b[1]),
        Math.abs(a[2] * b[0] - a[0] * b[2]),
        Math.abs(a[0] * b[1] - a[1] * b[0]),
      ]
      light = [2, 0, 1][n.indexOf(Math.max(...n))]
    }
    const baseUV = FACE_UVS[f]
    for (const tri of trianglesWithUV(points, baseUV, { si, co, sp, cp })) {
      if (!hasGeometry(y, i, j)) {
        face(points, y, light, mat, i, j, f, false, baseUV)
        break
      }
      face(tri.pts, y, light, mat, i, j, f, true, tri.uv)
    }
  }
  if (reuse) {
    cached.items.forEach(draw)
    return faces.sort((a, b) => a.dep - b.dep)
  }
  function neighborOpen(y: number, i: number, j: number, f: number, currentMat: number) {
    const neighborMat = layers[y].rows[j]?.[i] ?? 0
    if (!neighborMat) return true
    if (!cullsFace(currentMat, neighborMat)) return true
    if (!hasGeometry(y, i, j)) return false
    const def = FACE_DEFS[f],
      orig = DEFAULT_CORNERS
    return !def.ids.every((k) =>
      cellCorners(layers[y], i, j)[k].every((v, a) => Math.abs(v - orig[k][a]) < 1e-7),
    )
  }
  for (let y = 0; y < layers.length; y++) {
    if (!visible(y)) continue
    const l = layers[y],
      [gw, gd] = size(l),
      sx = w / gw,
      sz = d / gd,
      [y0, Y] = ys[y]
    const filled = (i: number, j: number) =>
      i >= 0 && i < gw && j >= 0 && j < gd && l.rows[j][i] !== 0
    for (let j = 0; j < gd; j++)
      for (let i = 0; i < gw; i++) {
        if (!filled(i, j)) continue
        if (rig?.groups.size) {
          shapedCell(y, i, j, l.rows[j][i])
          continue
        }
        const mat = l.rows[j][i],
          x = i * sx,
          z = j * sz,
          X = (i + 1) * sx,
          Z = (j + 1) * sz
        if (hasGeometry(y, i, j)) {
          shapedCell(y, i, j, mat)
          continue
        }
        if (co > 1e-5 && cp > 1e-5 && neighborOpen(y, i, j + 1, 4, mat))
          face(
            [
              [x, y0, Z],
              [X, y0, Z],
              [X, Y, Z],
              [x, Y, Z],
            ],
            y,
            1,
            mat,
            i,
            j,
            5,
            false,
            [
              [0, 1],
              [1, 1],
              [1, 0],
              [0, 0],
            ],
          )
        if (co < -1e-5 && cp > 1e-5 && neighborOpen(y, i, j - 1, 5, mat))
          face(
            [
              [x, y0, z],
              [x, Y, z],
              [X, Y, z],
              [X, y0, z],
            ],
            y,
            1,
            mat,
            i,
            j,
            4,
            false,
            [
              [1, 1],
              [1, 0],
              [0, 0],
              [0, 1],
            ],
          )
        if (si > 1e-5 && cp > 1e-5 && neighborOpen(y, i + 1, j, 0, mat))
          face(
            [
              [X, y0, z],
              [X, Y, z],
              [X, Y, Z],
              [X, y0, Z],
            ],
            y,
            2,
            mat,
            i,
            j,
            1,
            false,
            [
              [1, 1],
              [1, 0],
              [0, 0],
              [0, 1],
            ],
          )
        if (si < -1e-5 && cp > 1e-5 && neighborOpen(y, i - 1, j, 1, mat))
          face(
            [
              [x, y0, z],
              [x, y0, Z],
              [x, Y, Z],
              [x, Y, z],
            ],
            y,
            2,
            mat,
            i,
            j,
            0,
            false,
            [
              [0, 1],
              [1, 1],
              [1, 0],
              [0, 0],
            ],
          )
        if (!visible(y + 1) || (ghost && y === active)) {
          face(
            [
              [x, Y, z],
              [X, Y, z],
              [X, Y, Z],
              [x, Y, Z],
            ],
            y,
            0,
            mat,
            i,
            j,
            3,
            false,
            [
              [0, 0],
              [1, 0],
              [1, 1],
              [0, 1],
            ],
          )
          continue
        }
        const above = layers[y + 1],
          [aw, ad] = size(above),
          ax = w / aw,
          az = d / ad,
          xs = [x, X],
          zs = [z, Z],
          eps = 1e-8
        for (let k = Math.floor(x / ax) + 1; k * ax < X - eps; k++)
          if (k * ax > x + eps) xs.push(k * ax)
        for (let k = Math.floor(z / az) + 1; k * az < Z - eps; k++)
          if (k * az > z + eps) zs.push(k * az)
        xs.sort((a, b) => a - b)
        zs.sort((a, b) => a - b)
        for (let a = 0; a < xs.length - 1; a++)
          for (let b = 0; b < zs.length - 1; b++) {
            const x0 = xs[a],
              x1 = xs[a + 1],
              z0 = zs[b],
              z1 = zs[b + 1],
              cx = Math.min(aw - 1, Math.floor((x0 + x1) / 2 / ax)),
              cz = Math.min(ad - 1, Math.floor((z0 + z1) / 2 / az))
            if (neighborOpen(y + 1, cx, cz, 2, mat)) {
              const u0 = (x0 - x) / (X - x),
                u1 = (x1 - x) / (X - x),
                v0 = (z0 - z) / (Z - z),
                v1 = (z1 - z) / (Z - z)
              face(
                [
                  [x0, Y, z0],
                  [x1, Y, z0],
                  [x1, Y, z1],
                  [x0, Y, z1],
                ],
                y,
                0,
                mat,
                i,
                j,
                3,
                false,
                [
                  [u0, v0],
                  [u1, v0],
                  [u1, v1],
                  [u0, v1],
                ],
              )
            }
          }
      }
  }
  if (rig?.groups.size) surfaces.set(asset, { filter, items })
  return faces.sort((a, b) => a.dep - b.dep)
}
