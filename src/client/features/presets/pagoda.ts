import { size, layerYSpans, cleanNum } from '../../../shared/domain/model'
import {
  copyCorners,
  DEFAULT_CORNERS,
  setCorners,
  validateCellForLayer,
} from '../../../shared/domain/geometry'
import { box, ell, wall, materialIf, type Preset, type Decorator } from './shapes'
export const pagoda: Preset = {
  name: 'The Jade Pagoda',
  base: [16, 16],
  height: 19,
  scales: [0.5, 1, 1, 1, 1, 2, 2, 1, 1, 1, 1, 2, 2, 1, 1, 2, 2, 2, 2],
  labels: [
    'Stone plinth',
    'Stairs & terrace',
    'Lower pillars',
    'Lower screens',
    'Lower lintel',
    'Grand eaves',
    'Grand roof',
    'Upper terrace',
    'Upper pillars',
    'Upper screens',
    'Upper lintel',
    'Second eaves',
    'Second roof',
    'Lantern pillars',
    'Lantern collar',
    'Crown eaves',
    'Crown roof',
    'Finial base',
    'Finial spire',
  ],
  shape(x, z, y) {
    const a = Math.abs(x),
      b = Math.abs(z),
      p = (r: number, t = 0.7) => Math.abs(a - r) < t && Math.abs(b - r) < t
    if (y === 0)
      return materialIf((box(x, z, 0, 0, 7.5, 7.5) && a + b < 13.5) || box(x, z, 0, 7.5, 2.5, 1), 3)
    if (y === 1) return materialIf(box(x, z, 0, 0, 6, 6) || box(x, z, 0, 6.5, 2, 1.5), 3)
    if (y === 2)
      return materialIf(
        p(4.5) || p(3.5) || (wall(x, z, 0, 0, 3.2, 3.2, 0.8) && !(a < 1.2 && z > 0)),
        6,
      )
    if (y === 3)
      return materialIf(p(4.5) || (wall(x, z, 0, 0, 3.2, 3.2, 0.8) && !(a < 1.1 || b < 1.1)), 6)
    if (y === 4)
      return materialIf(
        p(4.5) || wall(x, z, 0, 0, 4.6, 4.6, 0.8) || wall(x, z, 0, 0, 3.2, 3.2, 0.8),
        6,
      )
    if (y === 5)
      return materialIf(
        box(x, z, 0, 0, 6.5, 6.5) && (!(a > 5 && b > 5) || a + b < 12.3),
        a > 5.5 || b > 5.5 ? 4 : 3,
      )
    if (y === 6)
      return materialIf(
        box(x, z, 0, 0, 5.5, 5.5) || p(6.1, 0.5),
        a > 4.8 || b > 4.8 || p(6.1, 0.5) ? 4 : 3,
      )
    if (y === 7) return materialIf(box(x, z, 0, 0, 4.2, 4.2) || wall(x, z, 0, 0, 4.7, 4.7, 0.6), 6)
    if (y === 8)
      return materialIf(p(3.5) || (wall(x, z, 0, 0, 2.5, 2.5, 0.8) && !(a < 0.8 && z > 0)), 6)
    if (y === 9)
      return materialIf(p(3.5) || (wall(x, z, 0, 0, 3.7, 3.7, 0.8) && !(a < 0.8 || b < 0.8)), 6)
    if (y === 10) return materialIf(p(3.5) || wall(x, z, 0, 0, 3.7, 3.7, 0.8), 6)
    if (y === 11)
      return materialIf(
        box(x, z, 0, 0, 5.2, 5.2) && (!(a > 4 && b > 4) || a + b < 9.8),
        a > 4.2 || b > 4.2 ? 4 : 3,
      )
    if (y === 12)
      return materialIf(
        box(x, z, 0, 0, 4.2, 4.2) || p(4.9, 0.5),
        a > 3.6 || b > 3.6 || p(4.9, 0.5) ? 4 : 3,
      )
    if (y === 13) return materialIf(p(2.4) || (wall(x, z, 0, 0, 2.2, 2.2, 0.8) && !(a < 0.7)), 6)
    if (y === 14) return materialIf(p(2.4) || wall(x, z, 0, 0, 2.4, 2.4, 0.8), 6)
    if (y === 15)
      return materialIf(box(x, z, 0, 0, 3.8, 3.8) && a + b < 7.1, a > 3 || b > 3 ? 4 : 3)
    if (y === 16)
      return materialIf(
        box(x, z, 0, 0, 2.6, 2.6) || p(3.5, 0.5),
        a > 2.1 || b > 2.1 || p(3.5, 0.5) ? 4 : 3,
      )
    if (y === 17)
      return materialIf(
        ell(x, z, 0, 0, 1.2, 1.2) || ell(x, z, 0, 0, 1.6, 0.5) || ell(x, z, 0, 0, 0.5, 1.6),
        4,
      )
    return materialIf(ell(x, z, 0, 0, 0.7, 0.7), 4)
  },
  decorate(layers, base, brushes) {
    const ys = layerYSpans(layers, base).spans
    const set = (y: number, fn: Decorator) => {
      const l = layers[y],
        [gw, gd] = size(l),
        f = gw / base[0],
        y0 = ys[y][0]
      for (let z = 0; z < gd; z++)
        for (let x = 0; x < gw; x++) {
          if (!l.rows[z][x]) continue
          const wx = (x + 0.5) / f - base[0] / 2,
            wz = (z + 0.5) / f - base[1] / 2,
            c = copyCorners(DEFAULT_CORNERS)
          if (fn(l, x, z, f, wx, wz, c) && validateCellForLayer(gw, gd, x, z, c, base, y0))
            setCorners(l, x, z, c, brushes)
        }
    }
    set(0, (l, x, z, f, wx, wz, c) => {
      if (Math.abs(wx) >= 2.5 || wz <= 6 || l.rows[z + 1]?.[x]) return false
      c[6][1] = 0.25
      c[7][1] = 0.25
      return true
    })
    for (const [y, ref] of [
      [6, 11.2],
      [12, 8.8],
      [16, 6.1],
    ])
      set(y, (l, x, z, f, wx, wz, c) => {
        if (l.rows[z][x] !== 4) return false
        for (let i = 0; i < 8; i++)
          if ((i >> 1) & 1) {
            const cx = (x + (i & 1)) / f - base[0] / 2,
              cz = (z + ((i >> 2) & 1)) / f - base[1] / 2
            c[i][1] = cleanNum(
              Math.min(
                1,
                Math.max(0.35, 0.35 + Math.max(0, (Math.abs(cx) + Math.abs(cz) - ref) * 0.55)),
              ),
            )
          }
        return true
      })
    for (const [y, thresh] of [
      [5, 4.5],
      [11, 3.5],
      [15, 2.4],
    ])
      set(y, (l, x, z, f, wx, wz, c) => {
        if (l.rows[z][x] !== 4 || Math.abs(wx) <= thresh || Math.abs(wz) <= thresh) return false
        for (let i = 0; i < 8; i++)
          if (!((i >> 1) & 1)) {
            const cx = (x + (i & 1)) / f - base[0] / 2,
              cz = (z + ((i >> 2) & 1)) / f - base[1] / 2
            c[i][1] = cleanNum(
              Math.min(0.35, Math.max(0, (Math.abs(cx) + Math.abs(cz) - thresh * 2) * 0.15)),
            )
          }
        return true
      })
    set(18, (l, x, z, f, wx, wz, c) => {
      for (let i = 0; i < 8; i++)
        if ((i >> 1) & 1) {
          const cx = (x + (i & 1)) / f - base[0] / 2,
            cz = (z + ((i >> 2) & 1)) / f - base[1] / 2
          c[i][1] = cleanNum(Math.min(1, Math.max(0.2, 1 - Math.hypot(cx, cz) * 0.65)))
        }
      return true
    })
  },
}
