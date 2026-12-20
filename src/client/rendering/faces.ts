import { triangles } from './tessellation'
import { size, cellKey } from '../../shared/domain/model'
import {
  FACE_DEFS,
  DEFAULT_CORNERS,
  cellCorners,
  worldCorners as world,
} from '../../shared/domain/geometry'
import type { Scene, Face } from './projection'
export function visibleFaces({
  asset,
  view: { active, ghost, isolated },
  P,
  w,
  d,
  ys,
  si,
  co,
  sp,
  cp,
}: Scene) {
  const { layers } = asset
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
  ) {
    const p = coords.map((v) => P(v[0], v[1], v[2]))
    faces.push({
      p,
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
  function sharedFace(y: number, i: number, j: number, f: number, coords: number[][]) {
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
    if (!visible(ny) || !layers[ny].rows[nz]?.[nx]) return false
    const other = worldCorners(ny, nx, nz),
      opposite = FACE_DEFS[f ^ 1].ids.map((k) => other[k])
    return equalFace(coords, opposite)
  }
  function shapedCell(y: number, i: number, j: number, mat: number) {
    const corners = worldCorners(y, i, j)
    for (let f = 0; f < FACE_DEFS.length; f++) {
      const def = FACE_DEFS[f],
        q = def.ids.map((k) => corners[k])
      if (sharedFace(y, i, j, f, q)) continue
      for (const triangle of triangles(q, { si, co, sp, cp }))
        face(triangle, y, def.light, mat, i, j, f, true)
    }
  }
  function neighborOpen(y: number, i: number, j: number, f: number) {
    if (!layers[y].rows[j]?.[i]) return true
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
        const mat = l.rows[j][i],
          x = i * sx,
          z = j * sz,
          X = (i + 1) * sx,
          Z = (j + 1) * sz
        if (hasGeometry(y, i, j)) {
          shapedCell(y, i, j, mat)
          continue
        }
        if (co > 1e-5 && cp > 1e-5 && neighborOpen(y, i, j + 1, 4))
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
          )
        if (co < -1e-5 && cp > 1e-5 && neighborOpen(y, i, j - 1, 5))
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
          )
        if (si > 1e-5 && cp > 1e-5 && neighborOpen(y, i + 1, j, 0))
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
          )
        if (si < -1e-5 && cp > 1e-5 && neighborOpen(y, i - 1, j, 1))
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
            if (neighborOpen(y + 1, cx, cz, 2))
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
              )
          }
      }
  }
  return faces.sort((a, b) => a.dep - b.dep)
}
