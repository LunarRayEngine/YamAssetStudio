import { type Clip, type Track, type Key, emptyRig } from '../../shared/domain/rig'
import { sample, easings } from '../../shared/domain/tween'
import type { Feature } from '../app/registry'
import { el, ask, row, toggle } from '../ui/controls'
import { rigControls, askName } from './rigControls'

export const timeline: Feature = (app) => {
  const { s } = app,
    { btn, edit, choice, field, xyz, safe } = rigControls(app)
  const dock = el('section', 'timeline')
  dock.hidden = true
  app.ui.scene.after(dock)
  let trackIndex = 0,
    frame = 0,
    last = 0
  const toggleDock = app.action(
    'Timeline',
    () => {
      dock.hidden = !dock.hidden
      toggle(toggleDock, !dock.hidden)
      if (dock.hidden) rest()
      else render()
    },
    't',
  )
  app.ui.nav.append(toggleDock)
  const play = btn('Play', () => {
    const v = s.view
    if (v.playing) {
      v.playing = false
      s.notify()
      return
    }
    const clip = current()
    if (!clip) return
    if (v.time >= clip.duration) v.time = 0
    v.playing = v.preview = true
    last = performance.now()
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(tick)
    s.notify()
  })
  const clock = el('output'),
    scrub = el('input')
  scrub.type = 'range'
  scrub.min = '0'
  scrub.step = 'any'
  scrub.ariaLabel = 'Playhead'
  scrub.oninput = () => seek(+scrub.value)
  const current = () => s.asset.rig?.animations.get(s.view.clip)
  function rest() {
    s.view.playing = s.view.preview = false
    s.view.time = 0
    s.notify()
  }
  function seek(time: number) {
    const v = s.view
    v.time = Math.max(0, Math.min(current()?.duration ?? 0, time))
    v.playing = false
    v.preview = true
    s.notify()
  }
  function tick(now: number) {
    const v = s.view,
      c = current()
    if (!v.playing || !c) return
    v.time += Math.max(0, now - last) / 1000
    last = now
    if (v.time >= c.duration) {
      if (c.loop) v.time %= c.duration
      else {
        v.time = c.duration
        v.playing = false
      }
    }
    s.notify()
    if (v.playing) frame = requestAnimationFrame(tick)
  }
  app.signal.addEventListener('abort', () => cancelAnimationFrame(frame))
  function choose(id: string) {
    s.view.clip = id
    trackIndex = 0
    rest()
    render()
    if (current()) seek(0)
  }
  function update(fn: (clip: Clip) => void) {
    s.view.playing = false
    edit((r) => fn(r.animations.get(s.view.clip)!))
    seek(s.view.time)
  }
  const changeTrack = (fn: (track: Track) => void) => update((c) => fn(c.tracks[trackIndex]))
  function move(i: number, time: number) {
    changeTrack((t) => {
      t.keyframes[i].time = time
      t.keyframes.sort((a, b) => a.time - b.time)
    })
    seek(time)
  }
  const inspector = el('div', 'key-inspector')
  let inspected: Key | undefined
  function inspect() {
    const track = current()?.tracks[trackIndex]
    const i = track?.keyframes.findIndex((k) => k.time === s.view.time) ?? -1
    const key = track?.keyframes[i]
    if (inspected === key) return
    inspected = key
    if (!key || !track) {
      inspector.replaceChildren(
        el('small', '', 'Select a diamond to edit it, or scrub and add a key.'),
      )
      return
    }
    const remove = btn('Delete key', () => changeTrack((t) => t.keyframes.splice(i, 1)))
    remove.disabled = track.keyframes.length === 1
    inspector.replaceChildren(
      row(
        'Time',
        field('Key time', key.time, (n) => move(i, n)),
        remove,
      ),
      el(
        'small',
        '',
        track.property === 'rotation' ? 'Rotation · degrees' : 'Translation · voxel units',
      ),
      xyz(track.property, key.value, (value) => changeTrack((t) => (t.keyframes[i].value = value))),
      row(
        'Tween',
        choice(
          'Key easing',
          easings,
          key.easing ?? '',
          (v) => changeTrack((t) => (t.keyframes[i].easing = v || undefined)),
          'Track default',
        ),
      ),
    )
  }
  function render() {
    if (dock.hidden) return
    const v = s.view,
      rig = s.asset.rig ?? emptyRig()
    const names = [...rig.animations.keys()]
    if (!current()) {
      v.clip = names[0] ?? ''
      v.time = 0
      v.preview = v.playing = false
      trackIndex = 0
    }
    const id = v.clip,
      c = current()
    const targets = [...rig.groups].filter(([, g]) => g.kind === 'geometry').map(([id]) => id)
    const target = choice(
      'New track target',
      targets,
      targets.includes(v.group) ? v.group : targets[0],
      () => {},
    )
    const property = choice(
      'New track property',
      ['translation', 'rotation'],
      'translation',
      () => {},
    )
    const makeTrack = (): Track => ({
      target: target.value,
      property: property.value === 'rotation' ? 'rotation' : 'translation',
      easing: 'linear',
      keyframes: [{ time: 0, value: [0, 0, 0] }],
    })
    const create = btn('+ Clip', async () => {
      if (!targets.length) throw Error('Create a geometry group before adding a clip')
      const name = await askName('New clip', '', row(target, property))
      if (!name) return
      edit((r) => {
        if (r.animations.has(name)) throw Error('Animation already exists')
        r.animations.set(name, { loop: false, duration: 1, tracks: [makeTrack()] })
      })
      choose(name)
    })
    const header = row(el('h2', '', 'Timeline'), create)
    header.className = 'timeline-head'
    const close = btn('×', () => toggleDock.click(), 'Close timeline')
    if (!c) {
      header.append(
        el(
          'small',
          '',
          targets.length
            ? 'Create a clip and choose its first track.'
            : 'Use Groups to select cells and create a part.',
        ),
        close,
      )
      dock.replaceChildren(header)
      return
    }
    v.time = Math.min(v.time, c.duration)
    trackIndex = Math.min(trackIndex, c.tracks.length - 1)
    const track = c.tracks[trackIndex]
    const rename = btn('Rename', async () => {
      const name = await askName('Rename clip', id)
      if (!name || name === id) return
      edit((r) => {
        if (r.animations.has(name)) throw Error('Animation already exists')
        const clip = r.animations.get(id)!
        r.animations.delete(id)
        r.animations.set(name, clip)
      })
      choose(name)
    })
    const remove = btn('Delete clip', async () => {
      if (await ask('Delete animation ' + id + '?')) {
        edit((r) => r.animations.delete(id))
        choose('')
      }
    })
    const loop = btn('Loop', () => update((c) => (c.loop = !c.loop)))
    toggle(loop, c.loop)
    scrub.max = String(c.duration)
    header.append(
      choice('Clip', names, id, choose),
      rename,
      remove,
      'Seconds',
      field('Duration', c.duration, (n) => update((c) => (c.duration = n))),
      loop,
      play,
      btn('Stop', () => seek(0)),
      btn('Rest', rest, 'Return to rest pose'),
      clock,
      close,
    )
    const lanes = el('div', 'lanes')
    const previousScroll = dock.querySelector('.lanes')?.scrollTop ?? 0
    const ruler = el('div', 'lane')
    ruler.append(el('small', '', 'Group / Property'), scrub)
    lanes.append(ruler)
    c.tracks.forEach((t, j) => {
      const lane = el('div', 'lane'),
        rail = el('div', 'rail')
      const label = btn(t.target + ' · ' + t.property, () => {
        trackIndex = j
        render()
        seek(v.time)
      })
      toggle(label, j === trackIndex)
      for (const [i, k] of t.keyframes.entries()) {
        const select = () => {
          trackIndex = j
          render()
          seek(k.time)
        }
        const marker = btn('◆', select, t.target + ' ' + t.property + ' at ' + k.time + 's')
        marker.style.left = (k.time / c.duration) * 100 + '%'
        marker.className = 'key'
        marker.onpointerdown = (e) => {
          if (e.button !== 0) return
          marker.setPointerCapture(e.pointerId)
          v.playing = false
          const bounds = rail.getBoundingClientRect()
          let time = k.time
          marker.onpointermove = (p) => {
            if (!marker.hasPointerCapture(e.pointerId) || Math.abs(p.clientX - e.clientX) < 3)
              return
            time = Math.min(
              c.duration,
              Math.max(
                0,
                Math.round(((p.clientX - bounds.left) / bounds.width) * c.duration * 1000) / 1000,
              ),
            )
            marker.style.left = (time / c.duration) * 100 + '%'
          }
          marker.onpointerup = () => {
            if (time === k.time) return
            marker.onclick = null
            trackIndex = j
            safe(() => move(i, time))
          }
          marker.onpointercancel = render
        }
        rail.append(marker)
      }
      rail.onclick = (e) => {
        if (e.target !== rail) return
        const bounds = rail.getBoundingClientRect()
        trackIndex = j
        render()
        seek(Math.round(((e.clientX - bounds.left) / bounds.width) * c.duration * 1000) / 1000)
      }
      lane.append(label, rail)
      lanes.append(lane)
    })
    const controls = el('div', 'track-controls')
    const add = btn('+ Track', async () => {
      const available = targets.flatMap((id) =>
        ['translation', 'rotation']
          .filter((prop) => !c.tracks.some((t) => t.target === id && t.property === prop))
          .map((prop) => ({ id, prop })),
      )
      const first = available.find((t) => t.id === v.group) ?? available[0]
      if (!first) throw Error('All group channels already have tracks')
      target.value = first.id
      property.value = first.prop
      target.onchange = () => {
        property.value = available.find((t) => t.id === target.value)?.prop ?? 'translation'
      }
      if (!(await ask('Add track', row(target, property)))) return
      update((c) => c.tracks.push(makeTrack()))
      trackIndex = c.tracks.length
      render()
    })
    const drop = btn('Delete track', async () => {
      if (await ask('Remove ' + track.target + ' ' + track.property + ' track?'))
        update((c) => c.tracks.splice(trackIndex, 1))
    })
    drop.disabled = c.tracks.length === 1
    const insert = btn('+ Key', () => {
      const time = v.time === c.duration ? v.time : Math.round(v.time * 1e6) / 1e6
      changeTrack((t) => {
        t.keyframes.push({ time, value: sample(t, time) })
        t.keyframes.sort((a, b) => a.time - b.time)
      })
      seek(time)
    })
    const channelTarget = choice('Track target', targets, track.target, (n) =>
      changeTrack((t) => (t.target = n)),
    )
    const channelProperty = choice(
      'Track property',
      ['translation', 'rotation'],
      track.property,
      (n) => changeTrack((t) => (t.property = n === 'rotation' ? 'rotation' : 'translation')),
    )
    controls.append(
      row(channelTarget, channelProperty),
      row(add, insert),
      row(
        'Easing',
        choice('Track easing', easings, track.easing, (n) => changeTrack((t) => (t.easing = n))),
      ),
      row(drop),
    )
    const grid = el('div', 'timeline-grid')
    grid.append(lanes, controls, inspector)
    dock.replaceChildren(header, grid)
    lanes.scrollTop = previousScroll
    const active = lanes.children[trackIndex + 1] as HTMLElement
    if (
      active.offsetTop < lanes.scrollTop + 28 ||
      active.offsetTop + 28 > lanes.scrollTop + lanes.clientHeight
    )
      lanes.scrollTop = trackIndex * 28
    inspected = undefined
    inspector.replaceChildren(
      el('small', '', 'Select a diamond to edit it, or scrub and add a key.'),
    )
    refresh()
  }
  function refresh() {
    if (dock.hidden || !current()) return
    const v = s.view
    play.textContent = v.playing ? 'Pause' : 'Play'
    play.ariaLabel = play.title = play.textContent
    clock.textContent = v.preview ? v.time.toFixed(3) + ' s' : 'Rest pose'
    scrub.value = String(v.time)
    dock.style.setProperty('--time', (v.time / current()!.duration) * 100 + '%')
    inspect()
  }
  s.subscribe((change) => {
    if (change === 'document' || change === 'controls') render()
    else refresh()
  }, app.signal)
}
