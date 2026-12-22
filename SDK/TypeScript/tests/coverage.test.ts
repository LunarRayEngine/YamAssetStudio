import { test, expect } from 'bun:test'
import {
  VoxelAsset,
  type VoxelMeshData,
  worldCorners,
  layerYSpans,
  address,
  cellCorners,
  sample,
  parseModel,
  validateAsset,
  type Asset,
} from '../src'
import expected from './fixtures/arm.json'
const path = import.meta.dir + '/fixtures/arm.yml'
const yaml = await Bun.file(path).text()
class Part extends VoxelAsset<Map<string, number[][]>> {
  calls = 0
  protected createMesh(data: VoxelMeshData) {
    this.calls++
    const cells = new Map<string, number[][]>()
    data.layers.forEach((l, y) =>
      l.rows.forEach((row, z) =>
        row.forEach((v, x) => {
          if (v) cells.set(address(l.id, x, z), worldCorners(data, y, x, z))
        }),
      ),
    )
    return cells
  }
}
test('file factory preserves subclass, cell coverage, positions and deformations', async () => {
  const a: Part = await Part.load(path)
  expect(a).toBeInstanceOf(Part)
  expect(layerYSpans(a.layers, a.gridSize).spans).toEqual(expected.spans)
  const parts = a.toMeshes(),
    root = a.toUngroupedMesh()!
  expect([...parts.keys()]).toEqual(['hinge', 'tip'])
  const entries = [...root, ...[...parts.values()].flatMap((m) => [...m])]
  expect(entries.map(([k]) => k).sort()).toEqual(expected.cells)
  expect(new Map(entries)).toEqual(a.toMesh())
  expect(parts.get('tip')!.get('fine,2,0')![2]).toEqual(expected.tipCorner)
  expect(root.get('fine,3,0')![2]).toEqual([1.5, 1.375, 0])
  expect([...a.getPose('turn', 2).get('tip')!([1, 1, 0])]).toEqual(expected.endPoint)
  expect(a.getPose('turn', -1).get('tip')!([1, 1, 0])).toEqual([1, 1, 0])
})
test('empty remainder never calls the adapter', () => {
  for (const content of ['0', '1']) {
    const a = Part.fromYaml(
      'Layers: {a: {content: "' +
        content +
        '"}}' +
        (content === '1' ? '\ngroups: {g: {cells: {a: [[0,0]]}}}' : ''),
    )
    expect(a.toUngroupedMesh()).toBeUndefined()
    expect(a.calls).toBe(0)
  }
})
test('sampling clamps, wraps and rejects non-finite times', () => {
  const a = Part.fromYaml(yaml),
    clip = a.animations.get('turn')!,
    t = clip.tracks[1]
  for (const f of [sample, a.sampleTrack.bind(a)]) {
    expect(f(t, -1)).toEqual([0, 0, 0])
    expect(f(t, 0.5)).toEqual([0.5, 0, 0])
    for (const n of [NaN, Infinity, -Infinity]) expect(() => f(t, n)).toThrow()
  }
  clip.loop = true
  for (const time of [-1, 0, 1, 2])
    expect(a.getPose('turn', time).get('tip')!([1, 1, 0])).toEqual([1, 1, 0])
})
test('aliases on maps, sequences, scalars and rig fields, opaque engine data', () => {
  const a = parseModel(`dims: &dims [2, 1]
row: &row "#_"
layer: &layer {gridsize: *dims, content: *row}
gridsize: *dims
Layers: {a: *layer, b: *layer}
coords: &coords [0,0]
groups: {g: {cells: {a: [*coords]}}}
engine: &opaque {self: *opaque, ignored: *missing}
Lua: |
  error("never evaluate")
`)
  expect(a.base).toEqual([2, 1])
  expect(a.layers[1].rows).toEqual([[3, 0]])
  expect(a.rig?.groups.size).toBe(1)
  for (const bad of ['*missing', '&a [*a]', '&a {loop: *a}', '[' + '*one,'.repeat(1001) + ']'])
    expect(() =>
      parseModel('one: &one 1\ngridsize: ' + bad + '\nLayers: {a: {content: "1"}}'),
    ).toThrow()
})
test('default corners cannot corrupt other cells', () => {
  const l = parseModel(yaml).layers[0]
  expect(() => {
    cellCorners(l, 0, 0)[0][0] = 9
  }).toThrow()
  expect(cellCorners(l, 1, 0)[0][0]).toBe(0)
})
test('public validators reject mutable invalid states', () => {
  const changes: ((a: Asset) => unknown)[] = [
    (a) => (a.layers[1].rows[0][2] = 0),
    (a) => a.brushes.set(1, 'water+foam'),
    (a) => a.brushes.set(1, ' '),
    (a) => (a.base[0] = 3),
    (a) => a.layers[0].rows[0].push(1),
    (a) => (a.rig!.animations.get('turn')!.tracks[0].property = 'scale' as never),
    (a) => a.rig!.animations.get('turn')!.tracks[0].keyframes[0].value.pop(),
    (a) => (a.rig!.animations.get('turn')!.loop = 1 as never),
    (a) => {
      const g = a.rig!.groups.get('hinge')!
      if (g.kind === 'geometry') g.pivot.pop()
    },
    ...['4,0', '02,0', '1,2,3', '-1,0'].map(
      (k) => (a: Asset) => a.layers[1].geometry!.set(k, cellCorners(a.layers[1], 2, 0)),
    ),
    ...[-1, 1.1, NaN, Infinity].flatMap((n) => [
      (a: Asset) => a.brushes.set(n, 'wood'),
      (a: Asset) => (a.layers[0].rows[0][0] = n),
    ]),
  ]
  for (const change of changes) {
    const a = parseModel(yaml),
      part = new Part(a)
    change(a)
    expect(() => validateAsset(a)).toThrow()
    expect(() => part.validate()).toThrow()
  }
})
