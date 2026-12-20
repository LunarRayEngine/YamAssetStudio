import {
  type Asset,
  type Grid,
  type Layer,
  rows,
  size,
  defaultLayerGrid,
  layerHeightForDims,
  layerY0,
  MAX,
  MIN_CELL_SIZE,
} from './model'
import { subdivideLayerCubic, validateLayerGeometry } from './geometry'
import { reconcile, validateRig } from './rig'
function nextLayerId(layers: Layer[]) {
  let i = 0
  const ids = new Set(layers.map((l) => l.id))
  while (ids.has('layer_' + i)) i++
  return 'layer_' + i
}
function merge(l: Layer): number[][] {
  const [w, d] = size(l)
  const nw = w / 2,
    nd = d / 2
  const nextRows = Array.from({ length: nd }, (_, z) =>
    Array.from({ length: nw }, (__, x) => {
      const counts = new Map<number, number>()
      let best = 0,
        bestCount = 0
      for (const dz of [0, 1])
        for (const dx of [0, 1]) {
          const v = l.rows[z * 2 + dz][x * 2 + dx]
          if (!v) continue
          const c = (counts.get(v) || 0) + 1
          counts.set(v, c)
          if (c > bestCount) {
            bestCount = c
            best = v
          }
        }
      return best
    }),
  )
  return nextRows
}
export type Operation = 'add' | 'copy' | 'delete' | 'reset' | 'subdivide' | 'coarsen'
export function restructure(asset: Asset, index: number, op: Operation | Grid) {
  const original = index,
    layers = asset.layers.slice(),
    base = typeof op === 'string' ? asset.base : op
  if (base.some((n) => !Number.isInteger(n) || n < 1 || n > 32))
    throw Error('Base dimensions must be 1–32')
  const l = layers[index],
    [w, d] = size(l),
    id = nextLayerId(layers)
  switch (op) {
    case 'add':
      layers.splice(++index, 0, {
        id,
        name: 'Layer ' + layers.length,
        rows: rows(...defaultLayerGrid(base)),
      })
      break
    case 'copy':
      layers.splice(++index, 0, { ...structuredClone(l), id, name: l.name + ' copy' })
      break
    case 'delete':
      layers.splice(index, 1)
      index = Math.min(index, layers.length - 1)
      break
    case 'reset':
      layers[index] = { ...l, geometry: undefined, rows: rows(...defaultLayerGrid(base)) }
      break
    case 'coarsen':
      if (w % 2 || d % 2 || layerHeightForDims(w / 2, d / 2, base) > 4)
        throw Error('Requires even dimensions and height ≤ 4')
      layers[index] = { ...l, geometry: undefined, rows: merge(l) }
      break
    case 'subdivide': {
      if (w * 2 > MAX || d * 2 > MAX || layerHeightForDims(w * 2, d * 2, base) < MIN_CELL_SIZE)
        throw Error('Minimum height ⅛, maximum resolution 64')
      const split = subdivideLayerCubic(l, base, layerY0(index, layers, base))
      if (!split) throw Error('Subdivision would push corners outside their cells')
      const doubled = () =>
        l.rows.flatMap((r) => {
          const v = r.flatMap((n) => [n, n])
          return [v, [...v]]
        })
      layers.splice(
        index,
        1,
        { ...l, rows: doubled(), geometry: split.bottomGeom },
        { id, name: l.name + ' (upper)', rows: doubled(), geometry: split.topGeom },
      )
    }
  }
  if (!layers.length || layers.length > 128) throw Error('Use 1–128 layers')
  if (!validateLayerGeometry(layers, base)) throw Error('Retained geometry would lose alignment')
  const result = { ...asset, layers, base }
  if (asset.rig && typeof op === 'string') result.rig = reconcile(asset, layers, original, op)
  validateRig(result)
  return { asset: result, index }
}
