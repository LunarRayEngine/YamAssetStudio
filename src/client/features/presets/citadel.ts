import { box, ell, wall, mod, materialIf, type Preset } from './shapes'
export const citadel: Preset = {
  name: 'Floating Citadel',
  base: [23, 23],
  height: 16,
  high: [0, 1, 3, 4, 5, 9, 12, 13, 14, 15],
  labels: [
    'Suspended crystal',
    'Island tip',
    'Deep rock',
    'Lower strata',
    'Upper strata',
    'Island crown',
    'Courtyard',
    'Lower walls',
    'Arched entry',
    'Battlements',
    'Keep walls',
    'Keep window',
    'Keep crown',
    'Tower caps',
    'Keep spire',
    'Beacon',
  ],
  shape(x, z, y) {
    const a = Math.abs(x),
      b = Math.abs(z),
      towers = (r: number, t = 0) => {
        const d = Math.hypot(
          Math.min(Math.abs(x - 5.6), Math.abs(x + 5.6)),
          Math.min(Math.abs(z - 5.6), Math.abs(z + 5.6)),
        )
        return d < r && (!t || d > r - t)
      }
    if (y < 6) {
      const radius = [1, 2.8, 4.8, 6.5, 8, 9.5][y],
        an = Math.atan2(z, x)
      return materialIf(
        Math.hypot(x * 0.94, z) <
          radius * (0.94 + 0.07 * Math.sin(an * 5 + 0.7 * y) + 0.045 * Math.cos(an * 9 - y)),
        y === 0 ? 4 : y < 4 ? 3 : y === 4 ? 2 : 1,
      )
    }
    const keep = (r: number, t: number) => wall(x, z, 0, -1, r, r, t)
    if (y === 6)
      return materialIf(box(x, z, 0, 0, 7.7, 7.7) && a + b < 14.5, box(x, z, 0, 0, 6, 6) ? 5 : 3)
    if (y === 7 || y === 8)
      return materialIf(
        (wall(x, z, 0, 0, 6.5, 6.5, 0.85) && !(z > 0 && a < (y === 7 ? 1.7 : 1))) ||
          towers(1.85, 0.8) ||
          keep(3.2, 0.8),
        3,
      )
    if (y === 9)
      return materialIf(
        (wall(x, z, 0, 0, 6.9, 6.9, 1.2) && mod((a > b ? z : x) + 9, 2) < 1.05) ||
          towers(2.1) ||
          keep(3.2, 0.8),
        3,
      )
    if (y === 10)
      return materialIf((towers(2.1, 0.7) && mod(x + z + 20, 2.4) < 1.6) || keep(3.2, 0.8), 3)
    if (y === 11) return materialIf(keep(3.2, 0.8) && !(a < 0.8 || Math.abs(z + 1) < 0.8), 3)
    if (y === 12) return materialIf(box(x, z, 0, -1, 3.65, 3.65), 3)
    if (y === 13)
      return materialIf(
        (wall(x, z, 0, -1, 3.7, 3.7, 1.2) && mod(x + z + 20, 2) < 1.1) ||
          ell(x, z, 0, -1, 2.2, 2.2),
        4,
      )
    if (y === 14) return materialIf(ell(x, z, 0, -1, 1.45, 1.45), 4)
    return materialIf(ell(x, z, 0, -1, 0.65, 0.65), 8)
  },
}
