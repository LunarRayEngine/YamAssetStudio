import { test, expect } from 'bun:test'
import { blank, layerYSpans, layerHeight, rows } from '../src/shared/domain/model'
import {
  cellCorners,
  copyCorners,
  DEFAULT_CORNERS,
  validateCellCorners,
  validateCellForLayer,
  worldCorners,
} from '../src/shared/domain/geometry'
import { restructure } from '../src/shared/domain/layers'
import { Session } from '../src/client/editor/session'
import { deform, paint, fill, register, rename } from '../src/client/editor/commands'
import { project } from '../src/client/rendering/projection'
import { visibleFaces } from '../src/client/rendering/faces'
import { pickPaint, pick, pickGeometry } from '../src/client/rendering/picking'
test('blank, added and reset layers start at one unit', () => {
  const a = blank()
  expect(layerHeight(a.layers[0], a.base)).toBe(1)
  a.base = [12, 8]
  for (const op of ['add', 'reset'] as const) {
    const { asset, index } = restructure(a, 0, op)
    expect(asset.layers[index].rows).toEqual(rows(12, 8))
    expect(layerHeight(asset.layers[index], asset.base)).toBe(1)
  }
})
const handle = { x: 0, y: 0, z: 0, face: 3, ids: [2] }
test('mixed resolution, cumulative heights and world coordinates', () => {
  const a = blank()
  a.layers[0].rows = rows(4, 4)
  a.layers.push({ id: 'a', name: 'A', rows: rows(32, 16) })
  expect(layerYSpans(a.layers, a.base)).toEqual({
    spans: [
      [0, 4, 4],
      [4, 4.5, 0.5],
    ],
    total: 4.5,
  })
  expect(worldCorners(a, 1, 2, 3)[7]).toEqual([1.5, 4.5, 4])
})
test('corner indexing, folds and alignment', () => {
  DEFAULT_CORNERS.forEach(([x, y, z], i) => expect(x + 2 * y + 4 * z).toBe(i))
  const c = copyCorners(DEFAULT_CORNERS)
  c[2][1] = 0.75
  expect(validateCellForLayer(4, 4, 0, 0, c, [16, 16], 0)).toBe(true)
  expect(validateCellForLayer(4, 4, 0, 0, c, [16, 16], 1 / 3)).toBe(false)
  c[0][1] = 1
  expect(validateCellCorners(c)).toBe(false)
  c[0][1] = NaN
  expect(validateCellCorners(c)).toBe(false)
})
test('split retains total height and rejects nonrepresentable deformations atomically', () => {
  const s = new Session()
  s.asset.layers[0].rows = rows(4, 4)
  s.execute(fill(3))
  const split = restructure(s.asset, 0, 'subdivide').asset
  expect(split.layers.map((l) => layerHeight(l, split.base))).toEqual([2, 2])
  split.layers[0].rows[0][0] = 0
  expect(split.layers[1].rows[0][0]).toBe(3)
  s.execute(deform(handle, DEFAULT_CORNERS, 1, -0.25))
  expect(() => s.execute((a) => restructure(a, 0, 'subdivide'))).toThrow()
  expect(() => s.execute((a) => restructure(a, 0, [15, 16]))).toThrow()
  expect(s.asset.layers).toHaveLength(1)
  expect(cellCorners(s.asset.layers[0], 0, 0)[2][1]).toBe(0.75)
})
test('coarsening ignores empty cells, picks the first to reach the winning count and drops corners', () => {
  const a = blank()
  a.base = [4, 4]
  a.layers[0].rows = [
    [0, 2, 1, 2],
    [0, 0, 2, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ]
  a.layers[0].geometry = new Map([['1,0', copyCorners(DEFAULT_CORNERS)]])
  const l = restructure(a, 0, 'coarsen').asset.layers[0]
  expect(l.rows).toEqual([
    [2, 2],
    [0, 0],
  ])
  expect(l.geometry).toBeUndefined()
})
test('stroke, fluid replacement, brush rename restrictions and notifications', () => {
  const s = new Session(),
    scope = new AbortController(),
    events: string[] = []
  s.subscribe((e) => events.push(e), scope.signal)
  s.execute(paint({ x: 0, z: 0 }, { x: 3, z: 3 }, 3))
  expect(s.asset.layers[0].rows.flat().filter(Boolean)).toHaveLength(4)
  s.execute(deform(handle, DEFAULT_CORNERS, 1, -0.25))
  expect(() => s.execute(rename(' Water +foam'))).toThrow()
  scope.abort()
  s.execute(paint(null, handle, 7))
  expect(s.asset.layers[0].geometry?.size).toBe(0)
  expect(() => s.execute(deform(handle, DEFAULT_CORNERS, 1, -0.25))).toThrow()
  s.execute(register)
  expect(s.view.brush).toBe(9)
  expect(events).toEqual(['document', 'document'])
  expect(s.dirty).toBe(true)
})
test('painting uses the layer floor at unit and subdivided resolutions', () => {
  const s = new Session()
  expect(project(s.asset, s.view, 900, 600).activeY).toBe(0)
  s.execute((asset) => restructure(asset, 0, 'add'))
  expect(project(s.asset, s.view, 900, 600).activeY).toBe(1)
  s.execute((asset) => restructure(asset, 1, 'subdivide'))
  s.select(2)
  const scene = project(s.asset, s.view, 900, 600)
  expect(scene.activeY).toBe(1.5)
  expect(pick(scene, scene.P(0.75, 1.5, 0.25))).toEqual({ x: 1, z: 0 })
})
test('projection and active plane picking survive resize and pan', () => {
  const s = new Session()
  s.asset.layers[0].rows = rows(4, 4)
  s.execute(fill(3))
  s.view.mode = 'face'
  s.view.camera.panX = 31
  for (const width of [500, 1280]) {
    const scene = project(s.asset, s.view, width, 700),
      p = scene.P(2, 4, 2)
    expect(pick(scene, scene.P(2, 0, 2))).toEqual({ x: 0, z: 0 })
    expect(pickGeometry(scene, visibleFaces(scene), p)?.ids).toEqual([2, 6, 7, 3])
  }
})
test('symmetric inset subdivides to valid child-local coordinates', () => {
  const a = blank(),
    l = a.layers[0]
  l.rows = rows(4, 4)
  l.rows[0][0] = 3
  const corners = DEFAULT_CORNERS.map(([x, y, z]) => [x, y ? 0.875 : 0.125, z])
  l.geometry = new Map([['0,0', corners]])
  const split = restructure(a, 0, 'subdivide').asset
  expect(cellCorners(split.layers[0], 1, 0)[0][1]).toBe(0.25)
  expect(cellCorners(split.layers[1], 1, 1)[2][1]).toBe(0.75)
  expect(layerYSpans(split.layers, split.base).total).toBe(4)
})
test('deletion checks upper layer alignment at its new physical Y', () => {
  const a = blank()
  a.base = [1, 1]
  a.layers = Array.from({ length: 3 }, (_, i) => ({
    id: 'layer_' + i,
    name: 'Third',
    rows: rows(3, 3),
  }))
  const corners = copyCorners(DEFAULT_CORNERS)
  corners[2][1] = 0.5
  a.layers.push({ id: 'top', name: 'Top', rows: [[3]], geometry: new Map([['0,0', corners]]) })
  expect(() => restructure(a, 0, 'delete')).toThrow('alignment')
  expect(a.layers).toHaveLength(4)
})

test('brush targets the visible top or side before the empty placement plane', () => {
  const s = new Session()
  s.execute(paint(null, { x: 6, z: 6 }, 3))
  const scene = project(s.asset, s.view, 900, 600),
    faces = visibleFaces(scene)
  for (const face of faces) {
    const center = {
      x: face.p.reduce((n, p) => n + p.x, 0) / 4,
      y: face.p.reduce((n, p) => n + p.y, 0) / 4,
    }
    expect(pickPaint(scene, faces, center)).toEqual({ x: 6, z: 6, face: face.f })
  }
  expect(faces.map((f) => f.f).sort()).toEqual([0, 3, 5])
  expect(pickPaint(scene, faces, scene.P(10.5, 0, 10.5))).toEqual({ x: 10, z: 10 })
  expect(pickPaint(scene, faces, scene.P(-1, 0, -1))).toBeNull()
})
