import { box, ell, materialIf, type Preset } from './shapes'
export const starship: Preset = {
  name: 'Asterion Starship',
  base: [27, 25],
  height: 10,
  high: [2, 4, 5, 6, 7, 8, 9],
  labels: [
    'Landing supports',
    'Ventral keel',
    'Lower hull',
    'Engineering deck',
    'Wing assembly',
    'Main deck',
    'Upper hull',
    'Bridge deck',
    'Command dome',
    'Sensor array',
  ],
  shape(x, z, y) {
    const a = Math.abs(x),
      hull = (r: number, d: number) => ell(x, z, 0, 1, r, d),
      pods = (r: number, d: number) => ell(x, z, -8, -2, r, d) || ell(x, z, 8, -2, r, d),
      wing = (r: number, t: number) => a < r && Math.abs(z - (-3 - a * 0.43)) < t,
      neck = (r: number) => box(x, z, 0, -3, r, 6)
    if (y === 0)
      return materialIf(
        box(x, z, -3, 3, 0.8, 1.8) || box(x, z, 3, 3, 0.8, 1.8) || box(x, z, 0, -7, 1.2, 1.4),
        4,
      )
    if (y === 1) return materialIf(ell(x, z, 0, -3, 2.5, 7) || hull(3, 4), 3)
    if (y === 2) return materialIf(hull(6.9, 8.8) || neck(2.1) || pods(1.35, 5.8), 3)
    if (y === 3)
      return materialIf(
        hull(9.5, 10.3) || neck(2.8) || pods(2.1, 7.5) || wing(8.5, 1.4),
        pods(2.1, 7.5) ? 4 : 3,
      )
    if (y === 4)
      return materialIf(
        hull(11.8, 11) || wing(12, 2) || pods(2.2, 8.2) || neck(3.4),
        pods(2.2, 8.2) || !hull(10.8, 10.2) ? 4 : 3,
      )
    if (y === 5)
      return materialIf(
        hull(10.6, 10.4) || wing(10.8, 1.15) || pods(1.9, 7.8) || neck(3.1),
        pods(1.9, 7.8) && z < -5 ? 7 : 3,
      )
    if (y === 6)
      return materialIf(
        hull(7.65, 8.3) || pods(1.3, 6.8) || box(x, z, 0, -7, 2.3, 3.4),
        pods(1.3, 6.8) ? 7 : 3,
      )
    if (y === 7) return materialIf(ell(x, z, 0, 1.6, 4.8, 5.3) || box(x, z, 0, -6.7, 1.6, 2.3), 3)
    if (y === 8) return materialIf(ell(x, z, 0, 2.5, 2.8, 3.1) || box(x, z, 0, -7, 0.85, 1.5), 7)
    return materialIf(ell(x, z, 0, 2.5, 1.25, 1.5) || box(x, z, 0, 2.5, 0.4, 2.4), 4)
  },
}
