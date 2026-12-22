import {
  type IconNode,
  createElement,
  Boxes,
  FilePlus2,
  FolderOpen,
  Save,
  SaveAll,
  Paintbrush,
  Eraser,
  MousePointer2,
  Hand,
  Orbit,
  RotateCcw,
  RotateCw,
  Minus,
  Plus,
  Scan,
  Box,
  Layers,
  Focus,
  Grid2X2,
  GripVertical,
  Triangle,
  Dot,
  Slash,
  PaintBucket,
  Trash2,
  Copy,
  Palette,
  Scaling,
  RefreshCw,
  X,
  FolderInput,
} from 'lucide'
const symbols: Record<string, IconNode> = {
  YamAssetStudio: Boxes,
  New: FilePlus2,
  Open: FolderOpen,
  Save,
  'Save As': SaveAll,
  Paint: Paintbrush,
  Erase: Eraser,
  Edit: MousePointer2,
  Pan: Hand,
  Orbit,
  '↶': RotateCcw,
  '↷': RotateCw,
  '−': Minus,
  '+': Plus,
  Fit: Scan,
  Top: Box,
  'Ghost above': Layers,
  Isolate: Focus,
  Grid: Grid2X2,
  Geometry: GripVertical,
  Vertex: Dot,
  Edge: Slash,
  Face: Triangle,
  Fill: PaintBucket,
  Delete: Trash2,
  Copy,
  Layers,
  Materials: Palette,
  'Base grid': Scaling,
  'Import palette': FolderInput,
  Replace: FolderOpen,
  Reload: RefreshCw,
  Unload: X,
}
export function decorate(root: HTMLElement) {
  for (const control of root.querySelectorAll<HTMLElement>('button,h2,.brand,.floating strong')) {
    const label = control.textContent ?? '',
      icon = symbols[label]
    if (!icon || control.closest('.floating>.row button')) continue
    const svg = createElement(icon)
    svg.setAttribute('aria-hidden', 'true')
    const tooltip: Record<string, string> = {
      '↶': 'Rotate left',
      '↷': 'Rotate right',
      '−': 'Zoom out',
      '+': 'Zoom in',
    }
    if (tooltip[label]) {
      control.textContent = ''
      control.title = control.ariaLabel = tooltip[label]
    }
    control.prepend(svg)
  }
}
