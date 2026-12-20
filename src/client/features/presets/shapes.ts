import type { Grid, Layer, Palette, Corners } from '../../../shared/domain/model'
export interface Preset {
  name: string
  base: Grid
  height: number
  scales?: number[]
  high?: number[]
  labels: string[]
  shape(x: number, z: number, y: number): number
  decorate?(layers: Layer[], base: Grid, brushes: Palette): void
}
export type Decorator = (
  layer: Layer,
  x: number,
  z: number,
  f: number,
  wx: number,
  wz: number,
  c: Corners,
) => boolean
export const box = (x: number, z: number, cx: number, cz: number, rx: number, rz: number) =>
  Math.abs(x - cx) < rx && Math.abs(z - cz) < rz
export const ell = (x: number, z: number, cx: number, cz: number, rx: number, rz: number) =>
  ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2 < 1
export const wall = (
  x: number,
  z: number,
  cx: number,
  cz: number,
  rx: number,
  rz: number,
  t: number,
) => box(x, z, cx, cz, rx, rz) && !box(x, z, cx, cz, rx - t, rz - t)
export const mod = (a: number, b: number) => ((a % b) + b) % b
export const materialIf = (v: boolean, m: number) => (v ? m : 0)
