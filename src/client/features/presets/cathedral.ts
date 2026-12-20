import { box, mod, materialIf, type Preset } from './shapes'
export const cathedral: Preset = {
  name: 'Gothic Cathedral',
  base: [23, 27],
  height: 16,
  high: [4, 5, 6, 12, 13, 14, 15],
  labels: [
    'Foundation',
    'Threshold',
    'Lower masonry',
    'Pillars',
    'Window bases',
    'Lancet windows',
    'Window arches',
    'Cornice',
    'Nave roof I',
    'Nave roof II',
    'Nave ridge',
    'Belfries',
    'Tower crowns',
    'Spire base',
    'Spire taper',
    'Finials',
  ],
  shape(x, z, y) {
    const a = Math.abs(x),
      tower = (r: number, t = 0) =>
        [-6.5, 6.5].some(
          (cx) => box(x, z, cx, 8.5, r, r) && (!t || !box(x, z, cx, 8.5, r - t, r - t)),
        )
    const nave = box(x, z, 0, -1.5, 4.7, 11),
      trans = box(x, z, 0, -3, 9, 3)
    const outline =
      (nave || trans) && !(box(x, z, 0, -1.5, 3.8, 10.1) || box(x, z, 0, -3, 8.1, 2.1))
    const buttress = a > 4.1 && a < 6.7 && z < 6 && z > -12 && Math.abs(mod(z + 12, 4) - 2) < 0.65
    if (y === 0) return materialIf(box(x, z, 0, -1, 10, 12) || box(x, z, 0, 10.5, 9.5, 2), 3)
    if (y === 1) return materialIf(nave || trans || tower(2.75) || box(x, z, 0, 10, 3.5, 2), 3)
    if (y <= 6) {
      const door = z > 7 && a < 1.7 && y < 5 && (y < 3 || a < 1)
      let walls = outline && !door
      if (y >= 3 && y <= 5 && a > 3.8 && a < 5.1 && Math.abs(mod(z + 12, 4) - 2) < 0.9)
        walls = false
      const tc = Math.abs(a - 6.5),
        win =
          (y === 4 || y === 5) &&
          ((tc < 0.65 && Math.abs(z - 8.5) > 1.4) || (Math.abs(z - 8.5) < 0.65 && tc > 1.4))
      return materialIf(
        walls ||
          (tower(2.4, 1) && !win) ||
          buttress ||
          (Math.abs(a - 3) < 0.65 && z < 7 && Math.abs(mod(z + 12, 4) - 2) < 0.65),
        3,
      )
    }
    if (y === 7) return materialIf(outline || tower(2.8, 0.8) || buttress, 3)
    if (y === 8) return materialIf(nave || trans || tower(2.3, 0.8), tower(2.3, 0.8) ? 3 : 6)
    if (y === 9)
      return materialIf(
        box(x, z, 0, -1.5, 3.5, 10.8) || box(x, z, 0, -3, 8.5, 2.1) || tower(2.3, 0.8),
        tower(2.3, 0.8) ? 3 : 6,
      )
    if (y === 10)
      return materialIf(
        box(x, z, 0, -1.5, 2.4, 10.5) || box(x, z, 0, -3, 8, 1.2) || tower(2.3, 0.8),
        tower(2.3, 0.8) ? 3 : 6,
      )
    if (y === 11) {
      const tc = Math.abs(a - 6.5),
        op = (tc < 0.8 && Math.abs(z - 8.5) > 1.2) || (Math.abs(z - 8.5) < 0.8 && tc > 1.2)
      return materialIf(box(x, z, 0, -1.5, 0.9, 10.3) || (tower(2.3, 0.8) && !op), 3)
    }
    if (y === 12) return materialIf(tower(2.6) || box(x, z, 0, -3, 1.4, 1.4), 3)
    if (y === 13) return materialIf(tower(1.9) || box(x, z, 0, -3, 0.8, 0.8), 4)
    if (y === 14) return materialIf(tower(1.1) || box(x, z, 0, -3, 0.4, 0.4), 4)
    return materialIf(tower(0.4), 4)
  },
}
