import { truncateToWidth } from '@earendil-works/pi-tui'
import type { ActiveConfiguration } from '../server/configuration/active'
import type { CommandInfo } from '../server/commands/manager'
import type { Client } from './client'
import { groupedCommands } from './groups'
import { readKey } from './keys'
import { indexRuns, type Run } from './runs'
import { follow, type Output } from './output'
import { layoutBrowser, workspace } from './workspace'
import { compose, sidebar } from './view'

type Mode = 'commands' | 'history' | 'all'

export function dashboard(api: Client, snapshot: ActiveConfiguration['current'], initial: CommandInfo[],
  terminal: { rows: number; columns: number }, redraw: () => void, exit: () => void) {
  let model = groupedCommands(snapshot)
  let { entries } = model
  let browser = layoutBrowser(model)
  let inLayout = browser.command !== undefined
  let command = browser.command ?? (entries.length ? 0 : -1)
  let mode: Mode = 'commands'
  let runs = indexRuns(model, initial)
  let runId = ''
  let input = false
  let zoom = false
  let filter: string | null = null
  let prompt: { answers: string[]; value: string } | undefined
  let message = ''
  let offline = false
  let pending = false
  let reloading = false
  let closed = false
  let version = 0
  let active: Output | undefined
  const outputs = new Map<string, Output>()
  let frame: (() => string[]) | undefined
  let width = 0
  let height = 0

  function invalidate() { frame = undefined }
  function update() {
    invalidate()
    if (!closed) redraw()
  }
  function report(error: unknown) {
    message = error instanceof Error ? error.message : 'Request failed'
    update()
  }
  function history() { return mode === 'all' ? runs.runningFirst : runs.byCommand[command] ?? [] }
  function selected() { return mode === 'commands' ? history()[0] : history().find(run => run.id === runId) }
  function indices() {
    const query = filter?.toLowerCase() ?? ''
    return entries.flatMap(({ definition, label }, i) =>
      (definition.projectId + '/' + label + ' ' + definition.commandId).toLowerCase().includes(query) ? [i] : [])
  }
  function dimensions(cols: number, rows: number) {
    const side = zoom ? 0 : Math.min(41, Math.max(21, Math.floor(cols * 0.3)))
    const bounds = { left: 0, top: 0, width: cols - side, height: rows - 3 }
    return { side, bounds }
  }
  function geometry(cols: number, rows: number) {
    const { side, bounds } = dimensions(cols, rows)
    return { side, layout: workspace(browser, command, inLayout && mode === 'commands', bounds, zoom) }
  }
  function hints(count: number) {
    const fields = Object.values(entries[command]?.command.inputs ?? {})
    if (prompt) {
      const number = prompt.answers.length + 1
      const field = fields[number - 1]
      const text = field.secret ? '•'.repeat(Array.from(prompt.value).length) : prompt.value
      return [` ${number}/${fields.length}  ${field.label}  ${text}▏`,
        ` Enter ${number === fields.length ? 'run' : 'next'}   Backspace delete   Esc cancel`]
    }
    if (input) return [' INPUT   Ctrl+G dashboard', message || ' Keys go to the running command']
    const primary = filter !== null ? ' Search / ' + filter + '▏  ' + count + ' matches' :
      mode !== 'commands' ? ' ↑↓ runs  Esc back  c Commands  l Layout  h History  a All Runs' :
      (inLayout ? ' ←↑↓→ panes  t tabs  [ ] layouts  c Commands' : ' ↑↓ commands  l Layout') + '  / search  h History  a All Runs'
    const actions = selected()?.status === 'running' ? ' i input  s stop' : fields.length ? ' r run with inputs' : ' r run'
    return [primary, offline ? ' Server disconnected · q detach' :
      message || actions + '  R reload  z zoom  PgUp/PgDn scroll  q detach']
  }
  function render(cols: number) {
    const rows = terminal.rows
    if (frame && width === cols && height === rows) return frame()
    width = cols
    height = rows
    if (cols < 40 || rows < 12) {
      invalidate()
      return [truncateToWidth('Resize to 40×12 or larger · q detach', cols)]
    }
    const { side, layout } = geometry(cols, rows)
    const current = selected()
    const visible = new Set<string>()
    active = undefined
    const panels = layout.panels.map(({ rect, active: focused, index, label }, i) => {
      const run = focused ? current : runs.byCommand[index]?.[0]
      let output: Output | undefined
      if (run) {
        const key = i + ':' + run.id
        visible.add(key)
        output = outputs.get(key)
        if (!output) {
          output = follow(api, run.id, rect.width - 2, rect.height - 3, redraw)
          outputs.set(key, output)
        }
        output.resize(rect.width - 2, rect.height - 3, focused && run.status === 'running')
        if (focused) active = output
        else if (output.offset) output.page(0)
      }
      return { label: label ?? entries[index]?.label ?? 'No command', active: focused, run, output }
    })
    for (const [key, output] of outputs) {
      if (visible.has(key)) continue
      output.dispose()
      outputs.delete(key)
    }
    const matches = indices()
    const left = side ? sidebar(model, matches, command, runs.byCommand, history(), current, mode, side - 1, rows - 3, layout.tree) : []
    const entry = entries[command]
    const live = runs.all.filter(run => run.status === 'running').length
    const title = ' AVALON  ● ' + live + ' live   ' + (entry ? entry.definition.projectId + ' / ' + entry.label : 'No commands configured')
    frame = compose(layout, panels, left, title, hints(matches.length), input)
    return frame()
  }

  async function refresh() {
    const request = ++version
    try {
      const list = await api.commands.list.query()
      if (closed || version !== request) return
      const next = indexRuns(model, list, runs)
      if (!offline && next.all.length === runs.all.length && next.all.every((run, i) => run === runs.all[i])) return
      const previous = selected()?.id
      runs = next
      offline = false
      if (previous !== selected()?.id || selected()?.status !== 'running') input = false
      update()
    } catch {
      if (!closed && version === request) { offline = true; update() }
    }
  }
  function pick(index: number) {
    const entry = entries[index]
    if (!entry) return
    command = index
    mode = 'commands'
    active?.page(0)
  }
  function focus(index: number | undefined) {
    if (index === undefined) return
    inLayout = true
    pick(index)
  }
  function inspect(run: Run | undefined, target: Mode) {
    if (!run) return
    command = run.command
    mode = target
    runId = run.id
    active?.page(0)
  }
  async function reload() {
    if (pending) return
    reloading = true
    message = ' Reloading configuration…'
    try {
      const result = await api.definitions.reload.mutate()
      if (closed) return
      if (!result.ok) {
        message = ' Reload failed: ' + result.errors[0].message
        return
      }
      const next = await api.definitions.list.query()
      if (closed) return
      const previous = entries[command]?.definition
      const nextModel = groupedCommands(next)
      const nextBrowser = layoutBrowser(nextModel, browser.positionOfFocus())
      const index = nextModel.entries.findIndex(({ definition }) => previous &&
        definition.projectId === previous.projectId && definition.fileId === previous.fileId &&
        definition.commandId === previous.commandId)
      snapshot = next
      model = nextModel
      entries = model.entries
      browser = nextBrowser
      command = index >= 0 ? index : (inLayout ? browser.command : undefined) ?? (entries.length ? 0 : -1)
      if (inLayout) inLayout = command >= 0 && browser.show(command) === command
      // Run indices belong to the old command order. Rebuild before the next poll.
      runs = indexRuns(model, [...runs.all].reverse())
      if (mode !== 'commands' && !selected()) mode = 'commands'
      message = ' Configuration reloaded'
      void refresh()
    } catch (error) {
      message = ' Reload failed: ' + (error instanceof Error ? error.message : 'Request failed')
    } finally {
      reloading = false
      update()
    }
  }

  async function launch(inputs?: Record<string, string>) {
    const index = command
    const entry = entries[index]
    if (!entry || pending || runs.byCommand[index][0]?.status === 'running') return
    if (!inputs && Object.keys(entry.command.inputs ?? {}).length) {
      prompt = { answers: [], value: '' }
      return
    }
    pending = true
    try {
      const { area } = geometry(terminal.columns, terminal.rows).layout
      await api.definitions.launch.mutate({ definition: entry.definition, revision: snapshot.revision, inputs: inputs ?? {},
        size: { cols: area.width - 2, rows: area.height - 3 } })
      await refresh()
      if (!closed && command === index) {
        if (inLayout) focus(browser.show(index))
        else pick(index)
        update()
      }
    } finally { pending = false }
  }

  function handleInput(data: string) {
    const { key, text, bytes } = readKey(data)
    const run = selected()
    if (input && run) {
      if (key === 'ctrl+g') input = false
      else {
        void api.commands.write.mutate({ id: run.id, data: bytes }).catch(report)
        return
      }
    } else if (prompt) {
      if (key === 'escape' || key === 'ctrl+c') prompt = undefined
      else if (key === 'enter') {
        const fields = Object.keys(entries[command].command.inputs ?? {})
        const answers = [...prompt.answers, prompt.value]
        if (answers.length < fields.length) prompt = { answers, value: '' }
        else {
          prompt = undefined
          void launch(Object.fromEntries(fields.map((name, i) => [name, answers[i]]))).catch(report)
        }
      } else prompt.value = key === 'backspace' ? Array.from(prompt.value).slice(0, -1).join('') : prompt.value + text
    } else {
      if (reloading) {
        if (key === 'q' || key === 'ctrl+c') exit()
        return
      }
      message = ''
      const step = key === 'up' ? -1 : key === 'down' ? 1 : 0
      if (key === 'ctrl+c') return exit()
      if (filter !== null) {
        if (key === 'enter' || key === 'escape') filter = null
        else if (step) {
          const matches = indices()
          pick(matches[matches.indexOf(command) + step])
        } else {
          filter = key === 'backspace' ? Array.from(filter).slice(0, -1).join('') : filter + text
          pick(indices()[0])
        }
      } else if (key === 'q') return exit()
      else if (terminal.columns < 40 || terminal.rows < 12) return
      else if (key === '/') { inLayout = false; pick(command); zoom = false; filter = '' }
      else if (key === 'z' || key === 'enter') zoom = !zoom
      else if (key === 'c') { inLayout = false; zoom = false; pick(command) }
      else if (key === 'l') { zoom = false; focus(browser.show(command)) }
      else if (key === 'escape' || (key === 'tab' && mode !== 'commands')) {
        if (inLayout) focus(browser.show(command))
        else pick(command)
      }
      else if (key === 'a') inspect(runs.runningFirst[0], 'all')
      else if (key === 'h' || key === 'tab') inspect(runs.byCommand[command]?.[0], 'history')
      else if (key === 'pageUp' || key === 'pageDown' || key === 'end') active?.page(key === 'end' ? 0 : key === 'pageUp' ? 1 : -1)
      else if (mode !== 'commands' && step) inspect(history()[history().findIndex(item => item.id === runId) + step], mode)
      else if (mode === 'commands' && !inLayout && step) pick(command + step)
      else if (mode === 'commands' && inLayout && (key === 'left' || key === 'right' || key === 'up' || key === 'down')) {
        focus(browser.move(key, dimensions(terminal.columns, terminal.rows).bounds))
      } else if (mode === 'commands' && inLayout && key === 't') focus(browser.cycleTab())
      else if (mode === 'commands' && inLayout && (key === '[' || key === ']')) focus(browser.changeFile(key === '[' ? -1 : 1))
      else if (key === 'R' || key === 'shift+r') void reload()
      else if (key === 'r') void launch().catch(report)
      else if (key === 's' && run?.status === 'running') void api.commands.stop.mutate({ id: run.id }).then(refresh).catch(report)
      else if (key === 'i' && run?.status === 'running') { active?.page(0); input = true }
    }
    update()
  }

  async function poll() {
    await refresh()
    if (!closed) timer = setTimeout(poll, 800)
  }
  let timer = setTimeout(poll, 800)
  return {
    render, invalidate, handleInput, capturesViewportInput: true,
    dispose() {
      closed = true
      clearTimeout(timer)
      for (const output of outputs.values()) output.dispose()
    },
  }
}
