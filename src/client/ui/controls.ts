export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') {
  const node = document.createElement(tag)
  node.className = cls
  node.textContent = text
  return node
}
export function row(...children: (Node | string)[]) {
  const bar = el('div', 'row')
  bar.append(...children)
  return bar
}
export function panel(title: string, ...children: Node[]) {
  const p = el('section', 'panel')
  p.append(el('h2', '', title), ...children)
  return p
}
export function button(text: string, click: () => void, title = text) {
  const b = el('button', '', text)
  b.onclick = click
  b.title = title
  b.ariaLabel = title
  return b
}
export function toggle(b: HTMLButtonElement, on: boolean) {
  b.ariaPressed = String(on)
}
export function select(title: string, items: string[][], change: (key: string) => void) {
  const box = el('select')
  box.ariaLabel = box.title = title
  for (const [key, label] of items) box.add(new Option(label, key))
  box.onchange = () => change(box.value)
  return box
}
export function numeric(label: string) {
  const input = el('input')
  input.type = 'number'
  input.min = '1'
  input.max = '32'
  input.ariaLabel = label
  return input
}
export function floating(parent: HTMLElement, title: string, signal: AbortSignal) {
  const box = el('section', 'floating'),
    body = el('div', 'body'),
    collapse = button(
      '−',
      () => {
        body.hidden = !body.hidden
        collapse.textContent = body.hidden ? '+' : '−'
        if (box.style.top) clamp()
      },
      'Toggle ' + title,
    )
  const head = row(el('strong', '', title), collapse)
  box.append(head, body)
  parent.append(box)
  function clamp(x = box.offsetLeft, y = box.offsetTop) {
    box.style.bottom = 'auto'
    box.style.left = Math.max(0, Math.min(x, parent.clientWidth - box.offsetWidth)) + 'px'
    box.style.top = Math.max(0, Math.min(y, parent.clientHeight - box.offsetHeight)) + 'px'
  }
  let dx = 0,
    dy = 0
  head.onpointerdown = (e) => {
    if (e.target instanceof Node && collapse.contains(e.target)) return
    dx = e.clientX - box.offsetLeft
    dy = e.clientY - box.offsetTop
    head.setPointerCapture(e.pointerId)
  }
  head.onpointermove = (e) => {
    if (head.hasPointerCapture(e.pointerId)) clamp(e.clientX - dx, e.clientY - dy)
  }
  const observer = new ResizeObserver(() => {
    if (box.style.top) clamp()
  })
  observer.observe(parent)
  signal.addEventListener('abort', () => observer.disconnect())
  return body
}
export function ask(message: string, extra?: HTMLElement): Promise<boolean> {
  const dialog = el('dialog')
  return new Promise((resolve) => {
    dialog.append(
      el('p', '', message),
      ...(extra ? [extra] : []),
      row(
        button('Cancel', () => dialog.close()),
        button('Continue', () => dialog.close('yes')),
      ),
    )
    dialog.onclose = () => {
      dialog.remove()
      resolve(dialog.returnValue === 'yes')
    }
    document.body.append(dialog)
    dialog.showModal()
  })
}
