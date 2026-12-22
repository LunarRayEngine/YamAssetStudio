# YamAssetStudio

A desktop voxel authoring tool for LunarRay. Open a YAML asset or choose a procedural preset. Save As writes a separate copy. A dot beside the filename means there are unsaved edits.

## Start developing

Install Bun, then run these commands from the project root.

```powershell
bun install --frozen-lockfile
bun run dev
```

Use the native window for file operations. Vite serves the frontend on loopback and launches [Buntralino](https://buntralino.github.io/). The desktop binaries in `bin/` match the version in `neutralino.config.json`. If absent, restore them with `bunx neu update` before launching.

```powershell
bun run check
bun test
bun run build
```

On Windows, run `build/Windows x64/YamAssetStudio.exe`. Distribute it with `neutralino.exe` and `resources.neu` in the same directory. Close the packaged application before rebuilding. To run Buntralino's upstream cross-platform packager from PowerShell, use `$env:YAM_ALL_TARGETS='1'; bun run build` in a fresh shell. That path downloads target runtimes. Other hosts use it by default.

## Edit a model

- Pick a layer on the right. The placement grid marks the base of the active layer. Blocks grow upward from it. Use **Top** for precise placement and **Fit** to reset the camera.
- Paint by dragging. Right-drag erases in block mode. Keys **1–8** select quick materials. Add a brush for additional specifications such as `stone+copper`.
- Under **Materials**, choose **Import palette** to load an external engine palette YAML (version 1). Matching brush IDs render with the palette's textures, face overrides (`top`, `sides`, `bottom`), roughness shading, opacity (`opaque`, `cutout`, `translucent`), and **Active** variant preview. Unmatched brushes keep their fallback solid colours. Click a palette material to select or create its brush, or click **Use** to assign its ID to the selected brush. Use **Replace**, **Reload** or **Unload** to manage the palette. Imported palettes are author-time visualizations only and are never embedded into saved YamAsset files.
- Choose **Vertex**, **Edge** or **Face** in the lower-left panel. Drag a visible surface on the active layer or use Push and Pull. Choose the face axis or X, Y, Z. Snap Off allows continuous dragging. Buttons still step by ⅛.
- Orbit with the middle button or Alt + left drag. Shift + middle drag pans. Scroll to zoom. E resumes editing, H pans and R orbits.
- Ctrl+N, Ctrl+O, Ctrl+S and Ctrl+Shift+S handle New, Open, Save and Save As. Use a .yaml or .yml filename.

## Check size and orientation

New and reset layers start with 1-unit cells. **Grid** shows the active painting plane. **World** shows the ground plane through the original grid corner. The red X, green Y and blue Z arrows mark the first 3 units in each positive direction, with ticks at 1 and 2. Press **O** to center the origin for orbiting or **Fit** to frame the whole model.

## Animate a part

1. Paint a connected strip of cells. Press **G** and drag across them. Right-drag or Shift-drag subtracts from the selection. Switch layers without losing your selection. **Isolate** helps reach buried cells.
2. Choose **+ Group** and name it `panel`. Cells can belong to one geometry group. Use **Remove** on the previous group to free cells. To release an entire group, delete it after clearing references. The voxels stay in the model.
3. Choose **Pick pivot** and click a corner along the hinge. The gold ring marks the rotation point. You can also enter XYZ values in base voxel units from the model origin.
4. Press **T**, choose **+ Clip**, enter `open` and pick `panel` and `rotation`. The first key starts at zero. Scrub to the end of the one-second clip, click **+ Key** and enter 90 for Y. Choose `outCubic` for the track easing.
5. Press **Play**. Click a diamond to edit its time, XYZ and incoming tween, or drag it along its track. **+ Track** adds another group or channel. Use **Stop** to rewind and **Rest** to return to the original geometry for editing.

A geometry **Parent** carries child parts as it moves. A **Collection** organizes groups for selection and visibility and can include other collections. Only geometry groups can be animation targets. Translation uses base voxel units and rotation uses degrees in X, Y, Z order. Tracks run together. Each clip previews independently from rest. In LunarRay, explicitly key any channels that must reset when switching clips.

Read [Architecture and extension examples](docs/architecture.md) before changing the format, tools or native services.

## License

MIT.
