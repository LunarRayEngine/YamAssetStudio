export interface FileRequest {
  path: string
}
export interface WriteRequest extends FileRequest {
  text: string
}
export interface EditorSettings {
  palettePath?: string
  materialVariant?: 'inactive' | 'active'
}
export interface Files {
  open(): Promise<string | undefined>
  openPalette(): Promise<string | undefined>
  save(name: string): Promise<string | undefined>
  read(request: FileRequest): Promise<string>
  write(request: WriteRequest): Promise<void>
  loadSettings(): Promise<EditorSettings>
  saveSettings(settings: EditorSettings): Promise<void>
  onClose(handler: () => void, signal: AbortSignal): void
  exit(): void
}
