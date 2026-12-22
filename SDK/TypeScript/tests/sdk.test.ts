import { describe, expect, test } from 'bun:test'
import { VoxelAsset, type VoxelMeshData, validateAsset, layerYSpans, worldCorners } from '../src'

const source = `gridsize: [2, 1]
brushes: {1: stone}
Layers:
  base: {gridsize: [2, 1], content: "11"}
groups:
  left: {kind: geometry, pivot: [0,0,0], cells: {base: [[0,0]]}}
  right: {kind: geometry, pivot: [1,0,0], cells: {base: [[1,0]]}}
  pair: {kind: collection, members: [left, right]}
animations:
  move:
    duration: 1
    tracks:
      - target: left
        property: translation
        easing: outCubic
        keyframes:
          - {time: 0, value: [0,0,0]}
          - {time: 1, value: [0,1,0]}
`

class TestAsset extends VoxelAsset<VoxelMeshData> {
  protected createMesh(data: VoxelMeshData) {
    return data
  }
  static fromText(text: string) {
    return this.fromYaml(text)
  }
}

describe('copyable TypeScript SDK', () => {
  test('loads common YAML fields and delegates mesh creation', () => {
    const asset = TestAsset.fromText(source)
    expect(asset.gridSize).toEqual([2, 1])
    expect(asset.brushes.get(1)).toBe('stone')
    expect(asset.toMesh().layers[0].rows).toEqual([[1, 1]])
    expect(asset.toMeshes().get('left')?.layers[0].rows).toEqual([[1, 0]])
    expect(asset.getMembers('pair')).toEqual(new Set(['pair', 'left', 'right']))
  })

  test('separates grouped and ungrouped geometry without changing layer coordinates', () => {
    const yaml = source
      .replace('gridsize: [2, 1]', 'gridsize: [3, 1]')
      .replace('gridsize: [2, 1]', 'gridsize: [3, 1]')
      .replace('content: \"11\"', 'content: \"111\"')
    const asset = TestAsset.fromText(yaml)
    expect(asset.toMeshes().size).toBe(2)
    expect(asset.toUngroupedMesh()?.layers[0].rows[0]).toEqual([0, 0, 1])
    expect(layerYSpans(asset.layers, asset.gridSize).total).toBe(1)
    expect(
      worldCorners(
        { base: [3, 1], layers: [...asset.layers], brushes: new Map(asset.brushes) },
        0,
        2,
        0,
      )[7],
    ).toEqual([3, 1, 1])
    const plain = TestAsset.fromText(source.slice(0, source.indexOf('groups:')))
    expect(plain.toMeshes().size).toBe(0)
    expect(plain.toUngroupedMesh()?.layers[0].rows[0]).toEqual([1, 1])
  })

  test('samples looping, clamped and invalid times', () => {
    const looping = TestAsset.fromText(source.replace('duration: 1', 'duration: 1\n    loop: true'))
    expect(looping.getPose('move', -0.25).get('left')!([0, 0, 0])).toEqual([0, 0.984375, 0])
    expect(looping.getPose('move', 1.25).get('left')!([0, 0, 0])).toEqual([0, 0.578125, 0])
    const normal = TestAsset.fromText(source)
    expect(normal.getPose('move', 2).get('left')!([0, 0, 0])).toEqual([0, 1, 0])
    expect(() => normal.getPose('move', Infinity)).toThrow()
  })

  test('validates consumer-side data changes', () => {
    const asset = TestAsset.fromText(source)
    asset.layers[0].rows[0][0] = 99
    expect(() => asset.validate()).toThrow('Undefined brush')
    expect(() => validateAsset({ ...asset['data'], base: [0, 1] })).toThrow()
  })

  test('samples clips in engine units and rejects malformed assets', () => {
    const asset = TestAsset.fromText(source)
    expect(asset.sampleTrack(asset.animations.get('move')!.tracks[0], 0.5)).toEqual([0, 0.875, 0])
    expect(asset.getPose('move', 1).get('left')!([0, 0, 0])).toEqual([0, 1, 0])
    expect(() =>
      TestAsset.fromText(source.replace('members: [left, right]', 'members: [missing]')),
    ).toThrow()
    expect(() => TestAsset.fromText(source.replace('duration: 1', 'duration: 0'))).toThrow()
  })
})
