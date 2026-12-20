import { box, ell, materialIf, type Preset } from './shapes'
export const gate: Preset = {
  name: 'Lunar Gateway',
  base: [23, 17],
  height: 16,
  high: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
  labels: ['Obsidian dais', 'Approach', 'Anchor feet'],
  shape(x, z, y) {
    const a = Math.abs(x),
      b = Math.abs(z)
    if (y === 0) return materialIf(ell(x, z, 0, 0, 10.8, 7.5) || box(x, z, 0, 6.8, 3, 1.4), 3)
    if (y === 1) return materialIf(ell(x, z, 0, 0, 9.7, 6) || box(x, z, 0, 5.9, 2.5, 1.6), 3)
    if (y === 2) return materialIf(box(x, z, 0, 0, 8.3, 2.5) || box(x, z, 0, 3.2, 2.5, 1.8), 3)
    const r = Math.hypot(x, y + 0.5 - 9.05),
      th = Math.atan2(y + 0.5 - 9.05, x)
    if (y === 15 && a < 1.15 && b < 1.15) return 8
    if (r >= 4.6 && r < 5.15 && b < 1.7 && Math.sin(th * 12) > 0.1) return 7
    if (
      (r >= 6.1 && r < 7.85 && Math.cos(th * 8) > 0.83 && b < 1.85) ||
      (r >= 6.3 && r < 7.2 && b < 0.9)
    )
      return 4
    return materialIf(
      (r >= 5 && r < 6.65 && b < 1.3) ||
        (Math.abs(a - 8.6) < 0.9 && b < 1.5 && y < 8) ||
        (Math.abs(a - (9.3 - (y - 3) * 0.21)) < 0.55 && b < 2.3 && y < 7),
      3,
    )
  },
}
