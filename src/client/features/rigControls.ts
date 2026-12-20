import type { Registry } from '../app/registry'
import { emptyRig, type Rig, type Vec } from '../../shared/domain/rig'
import { button, el, row, select } from '../ui/controls'

export function rigControls(app: Registry) {
  const { s } = app
  function safe(fn: () => unknown) {
    try {
      app.report('')
      Promise.resolve(fn()).catch(app.report)
    } catch (e) {
      app.report(e)
      s.notify('controls')
    }
  }
  function edit(change: (rig: Rig) => void) {
    const rig = structuredClone(s.asset.rig ?? emptyRig())
    change(rig)
    s.execute((asset) => ({ asset: { ...asset, rig: rig.groups.size ? rig : undefined } }))
  }
  const btn = (label: string, fn: () => unknown, title = label) =>
    button(label, () => safe(fn), title)
  function choice(
    label: string,
    items: string[],
    value: string,
    fn: (v: string) => void,
    placeholder?: string,
  ) {
    const options = items.map((v) => [v, v])
    if (placeholder) options.unshift(['', placeholder])
    const box = select(label, options, (k) => safe(() => fn(k)))
    box.value = value
    return box
  }
  function field(label: string, value: number, change: (n: number) => void) {
    const f = el('input')
    f.type = 'number'
    f.step = 'any'
    f.value = String(value)
    f.title = f.ariaLabel = label
    f.onchange = () =>
      safe(() => {
        if (!Number.isFinite(f.valueAsNumber)) throw Error('Enter a number for ' + label)
        change(f.valueAsNumber)
      })
    return f
  }
  function xyz(label: string, value: Vec, change: (v: Vec) => void) {
    const controls = row()
    controls.className = 'vector'
    value.forEach((n, i) => {
      const axis = 'XYZ'[i]
      controls.append(
        axis,
        field(label + ' ' + axis, n, (v) => {
          const next: Vec = [...value]
          next[i] = v
          change(next)
        }),
      )
    })
    return controls
  }
  return { edit, btn, choice, field, xyz, safe }
}

export function askName(
  title: string,
  value = '',
  extra?: HTMLElement,
): Promise<string | undefined> {
  const dialog = el('dialog'),
    form = el('form', 'panel'),
    input = el('input')
  form.method = 'dialog'
  input.value = value
  input.required = true
  input.ariaLabel = title
  input.placeholder = 'Name'
  const ok = el('button', '', 'Apply')
  ok.value = 'ok'
  const cancel = button('Cancel', () => dialog.close())
  cancel.type = 'button'
  form.append(el('strong', '', title), input)
  if (extra) form.append(extra)
  form.append(row(cancel, ok))
  dialog.append(form)
  document.body.append(dialog)
  return new Promise((resolve) => {
    dialog.onclose = () => {
      dialog.remove()
      resolve(dialog.returnValue === 'ok' ? input.value.trim() || undefined : undefined)
    }
    dialog.showModal()
    input.select()
  })
}
