# TypeScript voxel SDK for Bun

## Copy the source

Copy this directory's `src/` into your project as `voxel-sdk/`, run `bun add yaml`, and import from `./voxel-sdk`. Bun supplies the file API used by `load()`. Use `parseModel(text)` for mutable data alone or subclass `VoxelAsset<TMesh>` for conversion.

## Use the standalone module

Run these commands at the repository root after `bun install`.

```sh
bun run sdk:ts:bundle
bun SDK/TypeScript/verify-bundle.ts
```

Copy `SDK/TypeScript/dist/yamasset.mjs` for JavaScript. It contains the YAML parser. For TypeScript, copy all the sibling `.d.mts` files as well. Import from `./yamasset.mjs` with NodeNext or Bundler module resolution. The verification script checks a consumer in a temporary directory with installation disabled and checks its types under NodeNext.

## Build triangles and sample a frame

Save this example as `example.ts` next to this README and run `bun example.ts` after installing dependencies. For your own project, adjust the import and model path. This simple adapter emits all six faces per cell, including internal faces. It splits each quad along one diagonal. A renderer can cull hidden faces and tessellate curved patches more finely.

```ts
import { VoxelAsset, FACE_DEFS, layerYSpans, worldCorners, type VoxelMeshData } from './src'

type Mesh = { positions: number[][]; indices: number[]; triangleBrushes: number[] }

class GameAsset extends VoxelAsset<Mesh> {
  protected createMesh(data: VoxelMeshData): Mesh {
    const mesh: Mesh = { positions: [], indices: [], triangleBrushes: [] }
    const { spans } = layerYSpans(data.layers, data.gridSize)
    data.layers.forEach((layer, y) => {
      layer.rows.forEach((row, z) => row.forEach((brush, x) => {
        if (!brush) return
        const start = mesh.positions.length
        mesh.positions.push(...worldCorners(data, y, x, z, spans[y][0]))
        for (const face of FACE_DEFS) {
          const [a, b, c, d] = face.ids.map(i => start + i)
          mesh.indices.push(a, b, c, a, c, d)
          mesh.triangleBrushes.push(brush, brush)
        }
      }))
    })
    return mesh
  }
}

const block = GameAsset.fromYaml('gridsize: [1,1]\nLayers: {base: {content: "3"}}')
console.log(block.toMesh().indices.length) // 36

const arm = await GameAsset.load('tests/fixtures/arm.yml')
const fixed = arm.toUngroupedMesh()
const moving = arm.toMeshes()
const pose = arm.getPose('turn', 0.5)
const frame: Mesh[] = fixed ? [fixed] : []
for (const [id, mesh] of moving) {
  const transform = pose.get(id)!
  frame.push({ ...mesh, positions: mesh.positions.map(transform) })
}
console.log(frame.length) // 3 meshes ready for your renderer
```

`toMesh()` builds the complete rest model. For animation, build `toMeshes()` and `toUngroupedMesh()` once and reuse them. The latter returns undefined for an empty remainder. With no groups it covers every occupied cell. Collections organize groups and have no mesh or transform. Parts keep the original layer indices and dimensions. Each occupied cell belongs to exactly one part or the fixed remainder.

## Coordinates and animation

- X selects a column, Z a row. Y increases upward from the lower grid corner. Layer order is bottom first. Each layer fills the same X/Z extent. Its height is the smaller of base width divided by columns and base depth divided by rows.
- `layerYSpans` returns bottom, top and height in base voxel units for each layer. `layerY0` gives the bottom of one layer. `cellCorners` returns local fractions and `worldCorners` returns model coordinates before scene scaling. Corners use index `x + 2*y + 4*z`. Faces wind outward under the right hand rule in −X, +X, −Y, +Y, −Z, +Z order.
- `cellKey(x,z)` addresses deformation data. `address(layerId,x,z)` and `unpack` convert group addresses. Cell indices use each layer's own resolution.
- Clip time is in seconds. Looping clips wrap in both directions, including back to zero at the duration. Other clips clamp. `sample(track,t)` and `asset.sampleTrack(track,t)` clamp negative times to zero, interpolate from rest for delayed keys and hold the final value. Nonfinite times throw. Destination easing overrides track easing.
- Poses rotate around the pivot in XYZ order in degrees, apply translation in base units, then inherit the parent pose. Each clip starts from rest. Sample original positions each frame.

## Loading and editing data

The loader reads gridsize, brushes, Layers, CornerGeometry, groups and animations. The default base is 16 × 16. IDs 1–8 inherit the studio palette unless overridden. Zero means empty. Rows accept colon-separated IDs and legacy single characters including underscore for empty and hash for stone. A single-column decimal row is one ID. Inline maps and ordinary scalar, sequence and mapping aliases work. Use explicit fields instead of YAML merge keys. Referenced cycles, missing aliases and excessive expansion throw. Limits include 1,000 alias visits and a depth guard of 64. Keep the document valid YAML. Unknown root sections are skipped and Lua remains inert.

`parseModel` returns mutable data. The constructor retains it. The getters and adapter input expose shallow readonly views. Rows, group objects, animation keys and authored corner arrays can be shared. Default corners are frozen. Copy nested values before independent edits. Call `validateAsset(data)` or `asset.validate()` after edits. Both check the grid, layers, palette, occupied geometry, deformation alignment, fluids, group ownership, connectivity, hierarchy and clips. Alignment constraints apply to deformation at the cumulative layer height.

## Keep the formats compatible

Run `bun run sdk:ts:check`, `bun run sdk:ts:test` and `bun test tests/sdk-parity.test.ts` from the root. The SDK carries its own reader so it can be copied alone. The repository parity test compares its output with the studio using the shared arm fixture, engine extensions and freshly exported presets. Update both readers and add a shared example when changing the format. The arm YAML and expected JSON under `tests/fixtures` can also be used by other language implementations.
