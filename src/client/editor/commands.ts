import {
  type Cell,
  type Corners,
  cellKey,
  size,
  cleanNum,
  isFluidBrush,
  layerY0,
} from '../../shared/domain/model'
import {
  cellCorners,
  copyCorners,
  setCorners,
  validateCellForLayer,
} from '../../shared/domain/geometry'
import { type Command, type Handle } from './session'
import { reconcile } from '../../shared/domain/rig'
export const paint =
  (a: Cell | null, b: Cell, val: number): Command =>
  (asset, { active }) => {
    let { layers, brushes } = asset
    if (val && !brushes.has(val)) throw Error('Unknown brush')
    layers = layers.slice()
    const layer = (layers[active] = structuredClone(layers[active]))
    if (
      [a, b].some(
        (p) =>
          p &&
          (!Number.isInteger(p.x) ||
            !Number.isInteger(p.z) ||
            layer.rows[p.z]?.[p.x] === undefined),
      )
    )
      throw Error('Outside layer')
    let x = a?.x ?? b.x,
      z = a?.z ?? b.z
    const clearCorners = !val || isFluidBrush(brushes.get(val))
    const dx = Math.abs(b.x - x),
      dz = -Math.abs(b.z - z),
      sx = x < b.x ? 1 : -1,
      sz = z < b.z ? 1 : -1
    let err = dx + dz,
      changed = false
    while (true) {
      if (layer.rows[z][x] !== val) {
        layer.rows[z][x] = val
        if (clearCorners) layer.geometry?.delete(cellKey(x, z))
        changed = true
      }
      if (x === b.x && z === b.z) break
      const e = 2 * err
      if (e >= dz) {
        err += dz
        x += sx
      }
      if (e <= dx) {
        err += dx
        z += sz
      }
    }
    if (changed)
      return {
        asset: {
          ...asset,
          layers,
          ...(!val && asset.rig ? { rig: reconcile(asset, layers, active, 'erase') } : {}),
        },
      }
  }
export const fill =
  (value: number): Command =>
  (asset, { active }) => {
    if (value && !asset.brushes.has(value)) throw Error('Unknown brush')
    const layers = asset.layers.slice(),
      l = (layers[active] = structuredClone(layers[active]))
    l.rows.forEach((r) => r.fill(value))
    if (!value || isFluidBrush(asset.brushes.get(value))) delete l.geometry
    return {
      asset: {
        ...asset,
        layers,
        ...(!value && asset.rig ? { rig: reconcile(asset, layers, active, 'erase') } : {}),
      },
      index: active,
    }
  }
export const deform =
  (sel: Handle, original: Corners, axis: number, delta: number): Command =>
  (asset, { active }) => {
    let { layers, brushes } = asset
    const { base } = asset
    if (sel.y !== active || !layers[active].rows[sel.z]?.[sel.x])
      throw Error('Select an occupied cell')
    layers = layers.slice()
    layers[active] = structuredClone(layers[active])
    const c = copyCorners(original),
      [gw, gd] = size(layers[sel.y])
    for (const i of sel.ids) c[i][axis] = cleanNum(Math.max(0, Math.min(1, c[i][axis] + delta)))
    if (!validateCellForLayer(gw, gd, sel.x, sel.z, c, base, layerY0(active, layers, base)))
      throw Error('Invalid or folded geometry')
    const current = cellCorners(layers[active], sel.x, sel.z)
    if (c.every((p, i) => p.every((v, j) => v === current[i][j]))) return
    if (!setCorners(layers[active], sel.x, sel.z, c, brushes))
      throw Error('Fluid cells cannot deform')
    return { asset: { ...asset, layers } }
  }
export const registerBrush =
  (name?: string): Command =>
  (asset) => {
    const brushes = new Map(asset.brushes)
    let id = 1
    while (brushes.has(id)) id++
    const spec = name?.trim() || 'brush_' + id
    if (!spec || spec === 'null') throw Error('Invalid brush name')
    brushes.set(id, spec)
    return { asset: { ...asset, brushes }, brush: id }
  }
export const register: Command = registerBrush()
export const rename =
  (name: string): Command =>
  (asset, { brush }) => {
    name = name.trim()
    if (!name || name === 'null') throw Error('Invalid brush name')
    const { layers } = asset
    if (
      isFluidBrush(name) &&
      layers.some((l) =>
        [...(l.geometry?.keys() ?? [])].some((k) => {
          const [x, z] = k.split(',').map(Number)
          return l.rows[z][x] === brush
        }),
      )
    )
      throw Error('This brush has deformed cells')
    return { asset: { ...asset, brushes: new Map(asset.brushes).set(brush, name) } }
  }
