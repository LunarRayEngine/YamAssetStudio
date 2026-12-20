import { isMap, isScalar, isSeq, type Node } from 'yaml'
import { readRig } from './rig'
import { validateRig } from '../domain/rig'
import { tree, type Field } from './envelope'
import {
  type Asset,
  type Grid,
  type Palette,
  type Layer,
  MAX,
  defaultBrushes,
  layerYSpans,
  size,
} from '../domain/model'
import { validateCellForLayer, setCorners } from '../domain/geometry'

function scalar(node: unknown): string {
  if (!isScalar(node) || typeof node.value !== 'string') throw Error('Expected a scalar')
  return node.value
}
function vector(node: Node, length: number) {
  if (!isSeq(node) || node.items.length !== length)
    throw Error('Expected ' + length + ' coordinates')
  return node.items.map((item: unknown) => {
    const value = scalar(item)
    if (!/^-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value)) throw Error('Invalid coordinate')
    return Number(value)
  })
}
function grid(field: Field, limit = MAX): Grid {
  const [x, z] = vector(field.node, 2)
  if ([x, z].some((v) => !Number.isInteger(v) || v < 1 || v > limit))
    throw Error('Grid dimensions must be 1–' + limit)
  return [x, z]
}
function palette(root: Field | undefined): Palette {
  const brushes = defaultBrushes()
  if (!root) return brushes
  if (!isMap(root.node)) throw Error('Expected brush mapping')
  for (const { key, node } of root.children) {
    const id = Number(key),
      name = scalar(node)
    if (!Number.isSafeInteger(id)) throw Error('Invalid brush ID')
    if (id === 0) {
      if (name !== 'null' || !isScalar(node) || node.type !== 'PLAIN')
        throw Error('Brush 0 must be null')
      continue
    }
    if (!name.trim() || name === 'null') throw Error('Invalid brush name')
    brushes.set(id, name)
  }
  return brushes
}
const field = (fields: Field[], key: string) => fields.find((f) => f.key === key)
function readLayer({ key: id, children }: Field, base: Grid, brushes: Palette): Layer {
  if (!/^[A-Za-z0-9_.-]+$/.test(id)) throw Error('Invalid layer ID')
  const label = field(children, 'name'),
    dims = field(children, 'gridsize'),
    content = field(children, 'content')
  if (!content || !isScalar(content.node)) throw Error('Expected layer content')
  const name = label ? scalar(label.node) : id,
    declared = dims ? grid(dims) : undefined
  const raw = scalar(content.node)
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
  if (!raw.length) throw Error(name + ' has no content')
  const colon = raw.some((r) => r.includes(':'))
  const single = declared?.[0] === 1 || (!declared && base[0] === 1)
  const data = raw.map((r) => {
    if (colon || (single && /^\d+$/.test(r))) {
      const parts = r.split(':')
      if (parts.some((p) => !/^\d+$/.test(p)))
        throw Error(name + ' has invalid colon-separated cells')
      return parts.map((p) => {
        const n = Number(p)
        if (!Number.isSafeInteger(n) || n < 0) throw Error('Invalid brush ID ' + p)
        return n
      })
    }
    if (!/^[_#0-9]+$/.test(r)) throw Error(name + ' has invalid legacy cells')
    return [...r].map((v) => (v === '_' ? 0 : v === '#' ? 3 : Number(v)))
  })
  const w = data[0].length,
    d = data.length
  if (w < 1 || w > MAX || d > MAX || data.some((r) => r.length !== w))
    throw Error(name + ' has inconsistent grid dimensions')
  if (declared && (declared[0] !== w || declared[1] !== d))
    throw Error(name + ' content does not match gridsize')
  for (const r of data)
    for (const id of r)
      if (id && !brushes.has(id)) throw Error(name + ' references undefined brush ' + id)

  return { sourceId: id, id, name, rows: data }
}
export function parseModel(input: string): Asset {
  const { fields, doc } = tree(input)
  const dims = field(fields, 'gridsize'),
    base: Grid = dims ? grid(dims, 32) : [16, 16]
  const brushes = palette(field(fields, 'brushes')),
    entries = field(fields, 'Layers')?.children
  if (!entries?.length || entries.length > 128) throw Error('Use 1–128 layers')
  const layers = entries.map((l) => readLayer(l, base, brushes))
  const { spans } = layerYSpans(layers, base)
  const geometry = field(fields, 'CornerGeometry')
  if (geometry && (!isMap(geometry.node) || geometry.node.flow))
    throw Error('Expected geometry mapping')
  for (const group of geometry?.children ?? []) {
    const index = layers.findIndex((l) => l.id === group.key),
      layer = layers[index]
    if (!isMap(group.node) || group.node.flow) throw Error('Expected geometry cells')
    if (!layer) throw Error('Unknown geometry layer ' + group.key)
    for (const cell of group.children) {
      const [x, z] = cell.key.split(',').map(Number)
      if (!layer.rows[z]?.[x]) throw Error('Geometry on missing or empty cell ' + cell.key)
      const node = field(cell.children, 'corners')?.node
      if (!isSeq<Node>(node) || node.items.length !== 8) throw Error('Expected eight corners')
      const corners = node.items.map((p) => vector(p, 3))
      if (!validateCellForLayer(...size(layer), x, z, corners, base, spans[index][0]))
        throw Error('Invalid or folded corner geometry for ' + cell.key)
      if (!setCorners(layer, x, z, corners, brushes)) throw Error('Fluid cells cannot deform')
    }
  }
  const asset: Asset = { base, layers, brushes }
  if (field(fields, 'groups') || field(fields, 'animations')) {
    asset.rig = readRig(doc.toJS({ mapAsMap: true, maxAliasCount: 1000 }))
    validateRig(asset)
  }
  return asset
}
