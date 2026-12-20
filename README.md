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

- Pick a layer on the right. The active grid lies on its upper surface. Use **Top** for precise placement and **Fit** to reset the camera.
- Paint by dragging. Right-drag erases in block mode. Keys **1–8** select quick materials. Add a brush for additional specifications such as `stone+copper`.
- Choose **Vertex**, **Edge** or **Face** in the lower-left panel. Drag a visible surface on the active layer or use Push and Pull. Choose the face axis or X, Y, Z. Snap Off allows continuous dragging. Buttons still step by ⅛.
- Orbit with the middle button or Alt + left drag. Shift + middle drag pans. Scroll to zoom. E resumes editing, H pans and R orbits.
- Ctrl+N, Ctrl+O, Ctrl+S and Ctrl+Shift+S handle New, Open, Save and Save As. Use a .yaml or .yml filename.

Read [Architecture and extension examples](docs/architecture.md) before changing the format, tools or native services.

## License

MIT.
