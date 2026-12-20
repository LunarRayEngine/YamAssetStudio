import type { Feature } from '../app/registry'
import {
  address,
  renameGroup,
  members,
  emptyRig,
  type Geometry,
  type Rig,
} from '../../shared/domain/rig'
import { worldCorners } from '../../shared/domain/geometry'
import { ask, el, panel, row, toggle } from '../ui/controls'
import { askName, rigControls } from './rigControls'

export const groups: Feature = (app) => {
  const { s, vp } = app,
    { edit, btn, choice, xyz } = rigControls(app)
  const body = panel('Groups'),
    count = el('small')
  app.ui.side.prepend(body)
  let place = false
  const tool = app.tool(
    'groups',
    'Groups',
    {
      start(point, e) {
        const v = s.view
        const apply = (p: typeof point) => {
          const hit = vp.hit(p)
          if (!hit) return
          const { x, y, z } = hit
          if (place) {
            const project = vp.projection().P
            const corners = worldCorners(s.asset, y, x, z)
            const dist = (i: number) => {
              const [a, b, c] = corners[i],
                q = project(a, b, c)
              return Math.hypot(q.x - p.x, q.y - p.y)
            }
            const corner = corners[hit.ids.reduce((a, b) => (dist(a) < dist(b) ? a : b))]
            place = false
            edit((r) => {
              const g = r.groups.get(v.group)
              if (g?.kind === 'geometry') g.pivot = [corner[0], corner[1], corner[2]]
            })
            return
          }
          const k = address(s.asset.layers[y].id, x, z)
          if (e.button === 2 || e.shiftKey) v.selected.delete(k)
          else v.selected.add(k)
          s.notify()
        }
        const pivot = place
        apply(point)
        if (!pivot) return apply
      },
    },
    'g',
  )
  app.ui.nav.append(tool)
  function focus(id: string) {
    const v = s.view
    v.group = id
    v.solo = ''
    v.selected.clear()
    place = false
    v.playing = v.preview = false
    s.notify('controls')
    s.notify()
  }
  async function collection(rig: Rig, id = '', initial: string[] = []) {
    const list = el('div', 'members')
    const boxes = [...rig.groups.keys()]
      .filter((n) => n !== id)
      .map((n) => {
        const input = el('input'),
          label = el('label')
        input.type = 'checkbox'
        input.checked = initial.includes(n)
        input.value = n
        label.append(input, n)
        list.append(label)
        return input
      })
    if (!boxes.length) throw Error('Create a geometry group first')
    const name = await askName(id ? 'Edit collection' : 'New collection', id, list)
    if (!name) return
    edit((r) => {
      if (id !== name && r.groups.has(name)) throw Error('Group already exists')
      if (id && id !== name) renameGroup(r, id, name)
      r.groups.set(name, {
        kind: 'collection',
        members: boxes.filter((b) => b.checked).map((b) => b.value),
      })
    })
    focus(name)
  }
  function render() {
    const v = s.view,
      rig = s.asset.rig ?? emptyRig(),
      id = v.group,
      group = rig.groups.get(id)
    const list = el('div', 'group-list')
    const line = (name: string, depth = 0) => {
      const g = rig.groups.get(name)!
      const pick = btn((g.kind === 'collection' ? '◇ ' : '') + name, () => focus(name))
      pick.style.paddingLeft = 7 + depth * 10 + 'px'
      toggle(pick, name === id)
      const hide = btn(v.hidden.has(name) ? 'Show' : 'Hide', () => {
        if (!v.hidden.delete(name)) v.hidden.add(name)
        render()
        s.notify()
      })
      const solo = btn('Solo', () => {
        v.solo = v.solo === name ? '' : name
        v.hidden.delete(name)
        render()
        s.notify()
      })
      toggle(solo, v.solo === name)
      list.append(row(pick, hide, solo))
      for (const [child, j] of rig.groups)
        if (j.kind === 'geometry' && j.parent === name) line(child, depth + 1)
    }
    for (const [name, g] of rig.groups) if (g.kind === 'collection' || !g.parent) line(name)
    const head = el('h2', '', 'Groups')
    const add = btn('+ Group', async () => {
      if (!v.selected.size) throw Error('Select occupied cells first')
      const name = await askName('New geometry group')
      if (!name) return
      edit((r) => {
        if (r.groups.has(name)) throw Error('Group already exists')
        r.groups.set(name, { kind: 'geometry', cells: new Set(v.selected), pivot: [0, 0, 0] })
      })
      focus(name)
    })
    body.replaceChildren(
      head,
      el('small', '', 'Drag to add cells · Right drag to subtract'),
      row(
        count,
        btn('Clear selection', () => {
          v.selected.clear()
          s.notify()
        }),
      ),
      row(
        add,
        btn('+ Collection', () => collection(rig)),
      ),
      list,
    )
    if (!group) return
    const remove = btn('Delete group', async () => {
      if (
        !(await ask(
          'Ungroup ' + id + '? Its cells will stay in the model. Remove references first.',
        ))
      )
        return
      edit((r) => {
        for (const g of r.groups.values())
          if (
            (g.kind === 'collection' && g.members.includes(id)) ||
            (g.kind === 'geometry' && g.parent === id)
          )
            throw Error('Remove parent or collection references to ' + id + ' first')
        for (const c of r.animations.values())
          if (c.tracks.some((t) => t.target === id))
            throw Error('Remove animation tracks targeting ' + id + ' first')
        r.groups.delete(id)
      })
      v.hidden.delete(id)
      focus('')
    })
    const rename = btn('Rename', async () => {
      const name = await askName('Rename group', id)
      if (!name || name === id) return
      edit((r) => renameGroup(r, id, name))
      v.hidden.delete(id)
      focus(name)
    })
    body.append(row(rename, remove))
    const selectCells = btn('Select cells', () => {
      v.selected.clear()
      for (const name of members(rig, id)) {
        const g = rig.groups.get(name)
        if (g?.kind === 'geometry') for (const k of g.cells) v.selected.add(k)
      }
      s.notify()
    })
    if (group.kind === 'collection') {
      body.append(
        el('small', '', group.members.join(', ')),
        row(
          selectCells,
          btn('Edit members', () => collection(rig, id, group.members)),
        ),
      )
      return
    }
    const update = (fn: (g: Geometry) => void) => edit((r) => fn(r.groups.get(id) as Geometry))
    const parents = [...rig.groups]
      .filter(([n, g]) => n !== id && g.kind === 'geometry')
      .map(([n]) => n)
    const setPivot = btn(
      place ? 'Cancel pick' : 'Pick pivot',
      () => {
        place = !place
        v.preview = v.playing = false
        render()
        s.notify()
      },
      'Pick the nearest corner on a visible face',
    )
    toggle(setPivot, place)
    body.append(
      row(
        selectCells,
        btn('Assign', () => update((g) => v.selected.forEach((k) => g.cells.add(k)))),
        btn('Remove', () => update((g) => v.selected.forEach((k) => g.cells.delete(k)))),
      ),
      row(
        'Parent',
        choice(
          'Parent group',
          parents,
          group.parent ?? '',
          (p) => update((g) => (g.parent = p || undefined)),
          'Model root',
        ),
      ),
      row('Pivot', setPivot),
      xyz('Pivot', group.pivot, (p) => update((g) => (g.pivot = p))),
    )
  }
  let shown = false
  app.watch(() => {
    const visible = s.view.lastEdit === 'groups'
    body.hidden = !visible
    count.textContent = s.view.selected.size + ' selected'
    if (visible && !shown) {
      render()
      app.ui.side.scrollTop = 0
    }
    if (!visible) place = false
    shown = visible
  })
  s.subscribe((c) => {
    if (shown && (c === 'document' || c === 'controls')) render()
  }, app.signal)
}
