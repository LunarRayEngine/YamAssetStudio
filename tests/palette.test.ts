import { test, expect } from 'bun:test'
import { readFileSync, existsSync } from 'node:fs'
import {
  parsePalette,
  faceKindForIndex,
  resolveMaterialImage,
  resolveBrushMaterial,
} from '../src/client/palette/format'
import {
  shadeFactor,
  applyOpacityAlpha,
  computeAffineMatrix,
  PaletteTextureCache,
} from '../src/client/palette/textures'
import { sanitizeSettings } from '../src/bun/settings'
import { Session } from '../src/client/editor/session'
import { paint, registerBrush, rename } from '../src/client/editor/commands'
import { project } from '../src/client/rendering/projection'
import { visibleFaces } from '../src/client/rendering/faces'
import { trianglesWithUV } from '../src/client/rendering/tessellation'
import { openDocument, saveDocument } from '../src/shared/formats/document'
import { blank, rows } from '../src/shared/domain/model'
import { DEFAULT_CORNERS, copyCorners } from '../src/shared/domain/geometry'

const TINY_PNG_A =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ZkAAAAASUVORK5CYII='
const TINY_PNG_B =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAwUBAO+X2ZkAAAAASUVORK5CYII='
const TINY_PNG_C =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP4z8BQDwAEgAF/QualIQAAAABJRU5ErkJggg=='
const TINY_PNG_D =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYPj/HwADBwIAMCbHYQAAAABJRU5ErkJggg=='

const SAMPLE_YAML = `
version: 1
zone: Test Zone
extraRootField: ignored
materials:
  mossy_stone:
    name: Mossy Stone
    kind: composite
    roughness: 0.5
    opacity: opaque
    unknownProp: 42
    hasActiveVariant: true
    inactive:
      image: ${TINY_PNG_A}
      faces:
        top: ${TINY_PNG_B}
        bottom: ${TINY_PNG_C}
    active:
      image: ${TINY_PNG_D}
  leaf_cutout:
    name: Leaf Cutout
    roughness: 0.8
    opacity: cutout
    inactive:
      image: ${TINY_PNG_A}
  glass_block:
    name: Glass Block
    opacity: translucent
    roughness: 0.1
    inactive:
      image: ${TINY_PNG_B}
  faces_only:
    name: Faces Only
    inactive:
      faces:
        top: ${TINY_PNG_A}
        sides: ${TINY_PNG_B}
        bottom: ${TINY_PNG_C}
`

test('parsePalette parses valid YAML, ignores unknown fields, and resolves faces/variants', () => {
  const palette = parsePalette(SAMPLE_YAML, 'C:\\palettes\\test-palette.yaml')
  expect(palette.version).toBe(1)
  expect(palette.label).toBe('test-palette.yaml')
  expect(palette.materials.size).toBe(4)

  const mossy = palette.materials.get('mossy_stone')!
  expect(mossy.name).toBe('Mossy Stone')
  expect(mossy.roughness).toBe(0.5)
  expect(mossy.opacity).toBe('opaque')
  expect(mossy.hasActiveVariant).toBe(true)

  expect(resolveMaterialImage(mossy, 'inactive', 'top')).toBe(TINY_PNG_B)
  expect(resolveMaterialImage(mossy, 'inactive', 'sides')).toBe(TINY_PNG_A)
  expect(resolveMaterialImage(mossy, 'inactive', 'bottom')).toBe(TINY_PNG_C)
  expect(resolveMaterialImage(mossy, 'active', 'top')).toBe(TINY_PNG_D)
  expect(resolveMaterialImage(mossy, 'active', 'sides')).toBe(TINY_PNG_D)

  const cutout = palette.materials.get('leaf_cutout')!
  expect(cutout.opacity).toBe('cutout')
  expect(resolveMaterialImage(cutout, 'active', 'sides')).toBe(TINY_PNG_A)

  const facesOnly = palette.materials.get('faces_only')!
  expect(facesOnly.inactive.image).toBe(TINY_PNG_B)
  expect(resolveMaterialImage(facesOnly, 'inactive', 'top')).toBe(TINY_PNG_A)
  expect(resolveMaterialImage(facesOnly, 'inactive', 'bottom')).toBe(TINY_PNG_C)

  expect(faceKindForIndex(3)).toBe('top')
  expect(faceKindForIndex(2)).toBe('bottom')
  expect(faceKindForIndex(0)).toBe('sides')
  expect(faceKindForIndex(1)).toBe('sides')
  expect(faceKindForIndex(4)).toBe('sides')
  expect(faceKindForIndex(5)).toBe('sides')

  expect(resolveBrushMaterial(palette, 'mossy_stone')).toBe(mossy)
  expect(resolveBrushMaterial(palette, '  mossy_stone  ')).toBe(mossy)
  expect(resolveBrushMaterial(palette, 'stone+moss')).toBeUndefined()
  expect(resolveBrushMaterial(null, 'mossy_stone')).toBeUndefined()
})

test('parsePalette rejects invalid versions and malformed data', () => {
  expect(() => parsePalette('version: 2\nmaterials: {}')).toThrow('version')
  expect(() => parsePalette('version: 1\nmaterials: []')).toThrow('materials')
  expect(() => parsePalette('version: 1\nmaterials:\n  bad:\n    name: Bad')).toThrow('inactive or active')
  expect(() =>
    parsePalette('version: 1\nmaterials:\n  bad:\n    inactive:\n      image: https://example.com/a.png'),
  ).toThrow('data:image/')
})

test('shadeFactor, applyOpacityAlpha, computeAffineMatrix and cache disposal', () => {
  expect(shadeFactor(0, 0)).toBeGreaterThan(shadeFactor(1, 0))
  expect(shadeFactor(0, 2)).toBeLessThan(shadeFactor(1, 2))

  expect(applyOpacityAlpha(0, 'opaque')).toBe(255)
  expect(applyOpacityAlpha(100, 'opaque')).toBe(255)
  expect(applyOpacityAlpha(127, 'cutout')).toBe(0)
  expect(applyOpacityAlpha(128, 'cutout')).toBe(255)
  expect(applyOpacityAlpha(42, 'translucent')).toBe(42)

  const m = computeAffineMatrix(
    [
      [0, 0],
      [10, 0],
      [0, 20],
    ],
    [
      { x: 5, y: 7 },
      { x: 25, y: 7 },
      { x: 5, y: 27 },
    ],
  )
  expect(m).not.toBeNull()
  expect(m![0]).toBeCloseTo(2)
  expect(m![1]).toBeCloseTo(0)
  expect(m![2]).toBeCloseTo(0)
  expect(m![3]).toBeCloseTo(1)
  expect(m![4]).toBeCloseTo(5)
  expect(m![5]).toBeCloseTo(7)

  expect(
    computeAffineMatrix(
      [
        [0, 0],
        [1, 1],
        [2, 2],
      ],
      [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
        { x: 2, y: 2 },
      ],
    ),
  ).toBeNull()

  const cache = new PaletteTextureCache(() => {})
  cache.dispose()
  expect(cache.loadedCount).toBe(0)
  expect(cache.shadedCount).toBe(0)
})

test('sanitizeSettings validates palette settings fields', () => {
  expect(sanitizeSettings(null)).toEqual({})
  expect(sanitizeSettings({ palettePath: '  C:\\a\\b.yaml  ', materialVariant: 'active', extra: 1 })).toEqual({
    palettePath: 'C:\\a\\b.yaml',
    materialVariant: 'active',
  })
  expect(sanitizeSettings({ palettePath: '   ', materialVariant: 'invalid' })).toEqual({})
})

test('Session.setPalette and registerBrush do not pollute asset schema or dirty state', () => {
  const s = new Session()
  const palette = parsePalette(SAMPLE_YAML)
  const events: string[] = []
  const scope = new AbortController()
  s.subscribe((c) => events.push(c), scope.signal)

  expect(s.dirty).toBe(false)
  s.setPalette(palette)
  expect(s.palette).toBe(palette)
  expect(s.paletteRevision).toBe(1)
  expect(s.dirty).toBe(false)
  expect(events).toEqual(['scene'])

  s.execute(registerBrush('mossy_stone'))
  expect(s.asset.brushes.get(s.view.brush)).toBe('mossy_stone')
  expect(s.dirty).toBe(true)

  s.execute(rename('leaf_cutout'))
  expect(s.asset.brushes.get(s.view.brush)).toBe('leaf_cutout')

  s.setPalette(null)
  expect(s.palette).toBeNull()
  expect(s.paletteRevision).toBe(2)

  // Material variant persists across replace.
  s.view.materialVariant = 'active'
  s.replace(blank(), 'New')
  expect(s.view.materialVariant).toBe('active')
})

test('opacity-aware neighbor culling and UV generation on normal, subdivided, and deformed faces', () => {
  const palette = parsePalette(SAMPLE_YAML)
  const s = new Session()
  s.asset.base = [4, 4]
  s.asset.layers[0].rows = rows(4, 4)
  s.execute(registerBrush('mossy_stone'))
  const opaqueId = s.view.brush
  s.execute(registerBrush('glass_block'))
  const transId = s.view.brush
  s.execute(registerBrush('leaf_cutout'))
  const cutoutId = s.view.brush

  // Place opaque at (0,0), translucent at (1,0) and (2,0), cutout at (0,1).
  s.execute(paint(null, { x: 0, z: 0 }, opaqueId))
  s.execute(paint(null, { x: 1, z: 0 }, transId))
  s.execute(paint(null, { x: 2, z: 0 }, transId))
  s.execute(paint(null, { x: 0, z: 1 }, cutoutId))

  s.view.camera.yaw = -0.65
  s.view.camera.pitch = 0.53

  // With palette: opaque (0,0) +X face (f=1) behind translucent (1,0) MUST NOT be culled,
  // and +Z face (f=5) behind cutout (0,1) MUST NOT be culled.
  const sceneWithPalette = project(s.asset, s.view, 800, 600, palette, 1)
  const facesWithPalette = visibleFaces(sceneWithPalette)
  // Rotate yaw to view +X side (si > 0).
  s.view.camera.yaw = 0.65
  const scenePosX = project(s.asset, s.view, 800, 600, palette, 1)
  const facesPosX = visibleFaces(scenePosX)
  expect(facesPosX.some((f) => f.x === 0 && f.z === 0 && f.f === 1)).toBe(true)
  // Adjacent identical translucent cells (1,0) and (2,0) should cull the internal face (1,0) f=1.
  expect(facesPosX.some((f) => f.x === 1 && f.z === 0 && f.f === 1)).toBe(false)
  // Every emitted face carries valid UV coordinates.
  for (const f of facesWithPalette) {
    expect(f.uv).toBeDefined()
    expect(f.uv!.length).toBe(f.p.length)
  }

  // Without palette: (0,0) +X face IS culled by solid neighbor (1,0).
  const sceneNoPalette = project(s.asset, s.view, 800, 600, null, 0)
  const facesNoPalette = visibleFaces(sceneNoPalette)
  expect(facesNoPalette.some((f) => f.x === 0 && f.z === 0 && f.f === 1)).toBe(false)

  // Subdivided upper layer produces partial UVs on lower layer top face.
  s.asset.layers.push({ id: 'layer_1', name: 'Top', rows: rows(8, 8) })
  s.asset.layers[1].rows[0][0] = opaqueId
  s.view.ghost = false
  const sceneSub = project(s.asset, s.view, 800, 600, palette, 2)
  const facesSub = visibleFaces(sceneSub)
  const subTop = facesSub.filter((f) => f.y === 0 && f.x === 0 && f.z === 0 && f.f === 3)
  expect(subTop.length).toBeGreaterThan(1)
  expect(subTop.some((f) => f.uv!.some(([u, v]) => u === 0.5 || v === 0.5))).toBe(true)

  // Deformed quad tessellation interpolates UVs inside [0, 1].
  const c = copyCorners(DEFAULT_CORNERS)
  c[2][1] = 0.5
  const tris = [
    ...trianglesWithUV(
      [c[2], c[6], c[7], c[3]],
      [
        [0, 0],
        [0, 1],
        [1, 1],
        [1, 0],
      ],
      { si: -0.5, co: 0.8, sp: 0.5, cp: 0.86 },
    ),
  ]
  expect(tris.length).toBeGreaterThan(0)
  for (const t of tris) {
    expect(t.uv).toHaveLength(3)
    for (const [u, v] of t.uv) {
      expect(u).toBeGreaterThanOrEqual(0)
      expect(u).toBeLessThanOrEqual(1)
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThanOrEqual(1)
    }
  }
})

test('saving and reopening with a palette loaded does not embed palette data', () => {
  const palette = parsePalette(SAMPLE_YAML)
  const s = new Session()
  s.setPalette(palette)
  s.execute(registerBrush('mossy_stone'))
  s.execute(paint(null, { x: 2, z: 2 }, s.view.brush))

  const saved = saveDocument(s.asset)
  expect(saved).not.toContain('data:image/')
  expect(saved).not.toContain('roughness')
  expect(saved).not.toContain('opacity')
  expect(saved).not.toContain('hasActiveVariant')
  expect(saved).not.toContain('Test Zone')

  const reopened = openDocument(saved)
  expect(reopened.asset.brushes.get(9)).toBe('mossy_stone')
  expect(saveDocument(reopened.asset, reopened.source)).toBe(saved)
})

const REAL_PALETTE = 'c:/Users/Theros/Downloads/amberwind-vale-palette.yaml'
test.skipIf(!existsSync(REAL_PALETTE))(
  'real Inkforge palette parses all 13 materials and preserves YamAsset boundary',
  () => {
    const text = readFileSync(REAL_PALETTE, 'utf8')
    const palette = parsePalette(text, REAL_PALETTE)
    expect(palette.version).toBe(1)
    expect(palette.label).toBe('amberwind-vale-palette.yaml')
    expect(palette.materials.size).toBe(13)

    expect(palette.materials.get('bark')?.opacity).toBe('opaque')
    expect(palette.materials.get('canopy')?.opacity).toBe('translucent')
    expect(palette.materials.get('water')?.opacity).toBe('translucent')

    const s = new Session()
    s.setPalette(palette)
    // Default brushes: 1=dirt+grass, 2=dirt, 3=stone, 4=stone+copper, 5=sand, 6=wood, 7=water, 8=lava
    expect(resolveBrushMaterial(palette, s.asset.brushes.get(1))).toBeUndefined()
    expect(resolveBrushMaterial(palette, s.asset.brushes.get(2))?.id).toBe('dirt')
    expect(resolveBrushMaterial(palette, s.asset.brushes.get(3))?.id).toBe('stone')
    expect(resolveBrushMaterial(palette, s.asset.brushes.get(4))).toBeUndefined()
    expect(resolveBrushMaterial(palette, s.asset.brushes.get(5))?.id).toBe('sand')
    expect(resolveBrushMaterial(palette, s.asset.brushes.get(6))?.id).toBe('wood')
    expect(resolveBrushMaterial(palette, s.asset.brushes.get(7))?.id).toBe('water')
    expect(resolveBrushMaterial(palette, s.asset.brushes.get(8))?.id).toBe('lava')

    // Author a small bark + canopy tree and verify opaque bark behind translucent canopy is rendered.
    s.execute(registerBrush('bark'))
    const barkId = s.view.brush
    s.execute(registerBrush('canopy'))
    const canopyId = s.view.brush
    s.execute(paint(null, { x: 4, z: 4 }, barkId))
    s.execute(paint(null, { x: 4, z: 5 }, canopyId))
    s.execute(paint(null, { x: 5, z: 4 }, canopyId))

    s.view.camera.yaw = 0.65
    s.view.camera.pitch = 0.5
    const faces = visibleFaces(project(s.asset, s.view, 800, 600, palette, 1))
    expect(faces.some((f) => f.x === 4 && f.z === 4 && f.f === 1)).toBe(true)

    const saved = saveDocument(s.asset)
    expect(saved).not.toContain('data:image/')
    expect(saved).not.toContain('Amberwind Vale')
    expect(saved).not.toContain('opacity')
    expect(saved).not.toContain('roughness')
    const reopened = openDocument(saved)
    expect(saveDocument(reopened.asset, reopened.source)).toBe(saved)
  },
)
