import { test, expect } from 'bun:test'
import { openDocument, saveDocument } from '../src/shared/formats/document'
import { parseModel } from '../src/shared/formats/read'
import { serialize } from '../src/shared/formats/write'
import { members, ownership, renameGroup, validateRig } from '../src/shared/domain/rig'
import { ease, easingName, poses, sample } from '../src/shared/domain/tween'
import { restructure } from '../src/shared/domain/layers'
import { Session } from '../src/client/editor/session'
import { paint, deform } from '../src/client/editor/commands'
import { DEFAULT_CORNERS } from '../src/shared/domain/geometry'
import { project } from '../src/client/rendering/projection'
import { visibleFaces } from '../src/client/rendering/faces'
import { pick, pickGeometry } from '../src/client/rendering/picking'

const yaml = `gridsize: [2, 2]
brushes: {1: stone, note: keep}
Layers:
  bottom: {gridsize: [2, 2], content: "11\\n11", extra: kept}
  upper:
    content: |
      11
      00
groups:
  cap: {parent: arm, cells: {upper: [[1,0]]}}
  arm:
    kind: geometry
    pivot: [1,0,0]
    cells: {bottom: [[0,0],[1,0]], upper: [[0,0]]}
  assembly: {kind: collection, members: [cap, arm]}
  display: {kind: collection, members: [assembly]}
animations:
  lift:
    loop: true
    duration: 1
    tracks:
      - target: arm
        property: rotation
        easing: outCubic
        keyframes:
          - {time: 0, value: [0,0,0]}
          - {time: 1, value: [0,90,0]}
      - target: cap
        property: position
        keyframes: &slide
          - {time: 0.5, value: [0,1,0]}
      - {target: arm, property: translation, keyframes: *slide}
script: keep
`
test('inline layers, nested collections, aliases and source-preserving saves', () => {
  const { asset, source } = openDocument(yaml),
    rig = asset.rig!
  expect(saveDocument(asset, source)).toBe(yaml)
  expect(members(rig, 'display')).toEqual(new Set(['display', 'assembly', 'arm', 'cap']))
  const tracks = rig.animations.get('lift')!.tracks
  expect(tracks[1].property).toBe('translation')
  tracks[1].keyframes[0].value[1] = 3
  expect(tracks[2].keyframes[0].value[1]).toBe(1)
  asset.layers[0].rows[1][1] = 2
  asset.brushes.set(1, 'wood')
  renameGroup(rig, 'arm', 'hinge')
  const saved = saveDocument(asset, source)
  expect(saved).toContain('script: keep')
  expect(saved).toContain('extra: kept')
  expect(saved).toContain('note: keep')
  const again = parseModel(saved)
  expect(serialize(again)).toBe(serialize(asset))
  expect(again.rig?.groups.get('cap')).toMatchObject({ parent: 'hinge' })
  expect(again.rig?.animations.get('lift')?.tracks[0].target).toBe('hinge')
})
test('reject invalid ownership, hierarchy, connectivity, channels and timing', () => {
  for (const [old, next] of [
    ['parent: arm', 'parent: cap'],
    ['members: [assembly]', 'members: [display]'],
    ['[[1,0]]', '[[0,0]]'],
    ['[[1,0]]', '[[1,1]]'],
    ['[[1,0]]', '[[1,2]]'],
    ['bottom: [[0,0],[1,0]]', 'bottom: [[1,1]]'],
    ['parent: arm', 'parent: display'],
    ['target: cap', 'target: assembly'],
    ['property: rotation', 'property: position'],
    ['time: 1', 'time: 2'],
    ['time: 1', 'time: 0'],
    ['outCubic', 'bad'],
    ['duration: 1', 'duration: 0'],
    ['property: rotation', 'property: scale'],
    ['target: cap', 'target: unknown'],
  ])
    expect(() => parseModel(yaml.replace(old, next))).toThrow()
})
test('time, easing overrides, rest interpolation and inherited transforms in base units', () => {
  const rig = parseModel(yaml).rig!,
    clip = rig.animations.get('lift')!
  expect(sample(clip.tracks[0], 0.5)).toEqual([0, 78.75, 0])
  expect(sample(clip.tracks[1], 0.25)).toEqual([0, 0.5, 0])
  expect(sample(clip.tracks[1], 1)).toEqual([0, 1, 0])
  expect(poses(rig, clip, 1).get('cap')!([2, 1, 0])).toEqual([1, 3, -1])
  clip.tracks[0].keyframes[1].easing = 'linear'
  expect(sample(clip.tracks[0], 0.5)).toEqual([0, 45, 0])
  expect(easingName('ease_cubic-out')).toBe('outCubic')
  expect(ease('step', 0.99)).toBe(0)
  expect(ease('step', 1)).toBe(1)
})
test('voxel edits keep rig data and reject broken links atomically', () => {
  const s = new Session()
  s.replace(parseModel(yaml), 'rig')
  s.select(0)
  s.execute(paint(null, { x: 0, z: 0 }, 2))
  s.execute(deform({ x: 0, z: 0, y: 0, face: 3, ids: [2] }, DEFAULT_CORNERS, 1, -0.25))
  expect(ownership(s.asset.rig).size).toBe(4)
  const before = s.asset
  expect(() => s.execute(paint(null, { x: 0, z: 0 }, 0))).toThrow('connected')
  expect(s.asset).toBe(before)
  s.execute(paint(null, { x: 1, z: 0 }, 0))
  expect(ownership(s.asset.rig).size).toBe(3)
  expect(() => restructure(s.asset, 1, 'delete')).toThrow()
})
test('multi-resolution membership subdivision, copy and conflicting coarsen', () => {
  const asset = parseModel(yaml)
  const split = restructure(asset, 0, 'subdivide').asset
  validateRig(split)
  expect(ownership(split.rig).size).toBe(18)
  expect(ownership(restructure(asset, 0, 'copy').asset.rig).size).toBe(6)
  expect(() => restructure(asset, 0, 'coarsen')).toThrow('owners')
  const arm = split.rig!.groups.get('arm')!
  if (arm.kind !== 'geometry') throw Error()
  arm.cells = new Set(['upper,0,0', split.layers[1].id + ',2,2'])
  split.layers[1].rows[2][2] = 1
  expect(() => validateRig(split)).toThrow('connected')
})
test('origin camera and fitted views invert picking, preview keeps authored geometry', () => {
  const s = new Session()
  s.replace(parseModel(yaml), 'rig')
  const original = serialize(s.asset)
  for (const origin of [true, false]) {
    s.view.camera.origin = origin
    const scene = project(s.asset, s.view, 900, 600)
    if (origin) expect(scene.P(0, 0, 0)).toMatchObject({ x: 450, y: 300 })
    expect(pick(scene, scene.P(0.5, scene.activeY, 1.5))).toEqual({ x: 0, z: 1 })
  }
  s.view.mode = 'groups'
  s.view.solo = 'cap'
  const scene = project(s.asset, s.view, 900, 600)
  const faces = visibleFaces(scene)
  expect(faces.length).toBe(3)
  const center = scene.P(1.5, 2, 0.5)
  expect(pickGeometry(scene, faces, center)).toMatchObject({ x: 1, y: 1, z: 0 })
  Object.assign(s.view, { clip: 'lift', preview: true, time: 1 })
  expect(visibleFaces(scene)).not.toEqual(faces)
  expect(serialize(s.asset)).toBe(original)
  expect(s.dirty).toBe(false)
})
