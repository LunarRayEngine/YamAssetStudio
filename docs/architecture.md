# YamAssetStudio architecture and migration plan

Keep Vite and native DOM components. The editor needs precise pointer capture, a single canvas and small control groups. Typed factories and scoped subscriptions cover those needs without another runtime.

## Migration sequence and boundaries

1. Port pure math and model operations into src/shared/domain. Keep integer material IDs, ordered layers and sparse deformation maps. Validate proposed structural changes against all retained geometry before committing. Extract the YAML node reader, source merge and canonical writer into shared/formats. Compare all five generated models with the original output.
2. Put persistent data, path and dirty revision in an editor document. Route edits through named commands with atomic publication. Keep tool choice, active index, visibility, selection and camera in a per-window session. Separate scene changes from transient overlay updates.
3. Project the asset through a read-only scene input. Generate visible faces and sort by mean depth, cache the raster and pick list together, then composite transient handles. Use reverse depth traversal for geometry and inverse projection onto the base of the active layer for painting.
4. Mount independent feature contributions against a scoped toolbar, panel and tool registry. Dispose subscriptions, observers and pointer handlers with the window. Features depend on editor, rendering interfaces, shared data and UI primitives. YAML is a file interchange boundary only. The editor never imports features.
5. Isolate Neutralino dialogs and close events in client/platform. Only document I/O crosses Buntralino registered methods. Validate before replacing a document and retain dirty state on cancellation or failure.
6. Exercise domain, format, commands, viewport and native workflows before distribution.

## Format

New layers match the base grid so each cell starts at 1 unit. The base gridsize gives X and Z extents (1–32). Layers are ordered bottom first with independent grids up to 64 × 64, maximum 128 layers. Height is min(baseX / columns, baseZ / rows). Each row advances Z and columns advance X. Brush 0 is null. Write decimal IDs padded to at least two digits separated by colons. Read legacy single characters including _ for empty and # for stone. Keep brush specifications intact, including + modifiers.

CornerGeometry maps layer IDs to quoted "x,z" keys and eight local triples indexed x + 2y + 4z. Omit identity shapes. Water and lava as the first material cannot deform. Validate folds and alignment on the engine lattice down to 1/8 unit at cumulative Y. Subdivision doubles each axis and splits into two layers. Coarsening merges horizontal blocks by dominant nonzero ID and drops active geometry after confirmation. It can increase total height.
## Saving existing files

Use `openDocument(text)` and keep both results. Pass the source back to `saveDocument` on every save, including Save As. Calling `serialize(asset)` alone produces canonical LunarRay data for a new asset and cannot preserve extensions.

```ts
const { asset, source } = openDocument(text)
const edit = restructure(asset, 0, 'copy')
const output = saveDocument(edit.asset, source)
```

The `yaml` parser supplies source offsets under its failsafe schema. No script or custom tag is evaluated. The editable model carries integer rows, brushes, geometry and layer identity. The separate source document retains the original text and a canonical baseline. Comparing the baseline with the edited model distinguishes an omitted default from an intentional change. Saving walks only owned fields, splices original ranges between them and verifies the result by parsing it back before writing. The file service stages a sibling file and renames it on success.

- The studio owns the optional `groups` and `animations` sections. It retains each unchanged section verbatim. Changing a section rewrites it, expanding aliases and dropping comments and unrecognized fields inside that section. Inline brush and layer maps and quoted layer grids are accepted.
- The studio owns root gridsize, numeric brush entries, ordered layer IDs, name, layer gridsize, content and per-cell corners. Other root sections, layer properties, brush-map metadata and per-cell extension fields pass through. See [the engine fixture](../tests/engine.yaml).
- A copied layer inherits its source ID for lookup and gets a fresh serialized ID, independent rows, geometry and copied nested fields. References inside opaque scripts are left verbatim. A new layer has no source ID, including when it reuses a deleted name. Subdivision retains the original layer's metadata on the lower half. The upper half starts fresh.
- Deleting a layer removes its mapping and geometry. Removing deformation removes that cell's geometry entry, including its attached fields. Changing content rewrites the literal grid as a unit. Comments inside replaced values may change. A no-op save returns the original string.
- Use UTF-8, a single block mapping and the reference two-space indentation for owned mappings. Avoid anchors or aliases on owned values. Group membership, parent links, collections and animation targets are validated together. References inside opaque extensions remain the caller's responsibility. Unsupported documents or a failed merge produce an error before replacing the file. Avoid concurrent external edits while a file is open.

## Articulated models

`shared/domain/rig.ts` stores geometry cells by layer ID and zero-based X,Z at the layer's resolution. A cell can have only one owner. Face connectivity uses positive footprint overlap between consecutive layers. Cameras, selection, visibility, playback time and sampled transforms stay outside the document. The session validates edits before publishing a snapshot. Subdivision expands each membership into eight cells, copy extends ownership to the duplicate and coarsening rejects mixed owners. Removing the last cell or disconnecting a part fails atomically.

`shared/domain/tween.ts` samples translation and rotation from zero, applies destination easing and holds the final key. The model-space pivot is independent of layer resolution. Part poses apply rotation about the pivot, then translation, then the parent pose. The renderer caches undeformed-by-animation surfaces per asset and layer visibility, keeping shared faces between owners for playback. The preview starts each clip from rest.

## Source map and extension points

`src/client/index.ts` creates one session, viewport and registry per window. Its abort signal scopes document listeners, observers, pointer capture and frame scheduling. Controls attached to the layout are removed with the root. The DOM factories in `client/ui` use native controls, CSS tokens and selected Lucide icons. A feature owns the contents of its panel.

`client/editor` publishes a command result only after validation. Commands return a new asset and optionally an active index or brush. Return undefined for no change. Copy affected rows or layers before writing. A rejected operation should leave the previous snapshot intact. The command boundary is where a future history feature can record before and after snapshots and group drag gestures.

`client/rendering` separates projection, face visibility, adaptive tessellation, picking, rasterization and viewport lifetime. The viewport receives session changes. Document and scene changes invalidate the cached faces and raster together. An overlay notification reuses both. A replacement renderer must provide the cell, hit and projection queries used by tools.

## Imported material palettes

`src/client/palette/format.ts` parses external version-1 palette YAML files (ignoring unknown engine metadata such as `zone` and `kind`) and resolves materials by exact brush ID, face (`top`, `sides`, `bottom` with fallback to variant `image`), and variant (`inactive` or `active`). `src/client/palette/textures.ts` deduplicates decoded base images by data URL, caches roughness-shaded and opacity-processed textures per unique `(url, opacity, roughness, light)` key, and disposes `ImageBitmap` and canvas resources on replace, unload, or abort.

`src/client/rendering/faces.ts` generates per-face UVs (including proportional UVs on subdivided top faces and bilinearly interpolated UVs on deformed triangles via `trianglesWithUV`) and applies opacity-aware neighbor culling so opaque faces remain visible behind translucent or cutout neighbours. `src/client/rendering/canvas.ts` draws cached textures with affine transforms without multiplying by brush colour, falling back to solid brush colours for unmatched brushes.

Selected palette paths and preview variant preference persist via Buntralino (`src/bun/settings.ts` writing `settings.json` under the OS app-data directory, with `localStorage` fallback in non-native browser preview). Palette data lives solely on `Session` and never enters `Asset`, `saveDocument`, or the SDK.

### Add a feature, tool, panel and shortcut

For example, place this in `src/client/features/sample.ts` and add the imported `sample` function to the feature list in `client/index.ts`.

```ts
import type { Feature } from '../app/registry'
import { panel } from '../ui/controls'
import { fill } from '../editor/commands'

export const sample: Feature = (app) => {
  const { s, vp } = app
  const picker = app.tool('sample', 'Sample', {
    start(point) {
      const cell = vp.cell(point)
      if (!cell) return
      const id = s.asset.layers[s.view.active].rows[cell.z][cell.x]
      if (id) {
        s.view.brush = id
        app.mode('paint')
      }
    },
  }, 'i')
  app.ui.nav.append(picker)
  const flood = app.action('Fill with stone', () => s.execute(fill(3)), 'shift+f')
  app.ui.side.append(panel('Sample tools', flood))
}
```

Return a move callback from start to handle a drag. The pointer router owns capture and cancellation. Use `app.watch` for derived control state and `app.signal` for additional event listeners. Register unique command IDs and shortcuts. Camera or selection updates use session notifications without dirtying the asset.

### Add a native service

Define the request and result in `src/shared/contracts`. Implement the operation in `src/bun` and expose it through the method map registered by `src/bun/index.ts`. Validate runtime inputs in the service. In `client/platform/desktop.ts`, await bridge readiness, call the registered name, and validate the unknown response before returning it through a typed interface. Inject that interface into the feature at composition time. Only direct Neutralino operations need entries in the native allow list.

## Prototype findings

The web prototype resynchronized the textarea during painting, losing unapplied text. It rejected unknown YAML lines and could omit extension data when rebuilding a document. Its line parser also accepted repeated fields and could inherit missing defaults from a previously open asset. New and preset actions reused the prior brush map. The desktop editor opens documents independently, rejects duplicate owned fields and starts new assets and presets with the standard palette.

The asymmetric resolution operations and strict child-local subdivision bounds are intentional compatibility choices. An inset that would move a child corner outside its local cube is rejected. The five preset digests in tests/presets.sha256 were measured from the reference writer with its initial palette. Tests use these fixtures without loading the prototype.
