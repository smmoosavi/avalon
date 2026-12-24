import { ProcessTerminal, TuiAltScreen } from '@earendil-works/pi-tui'
import type { Session } from '../server/session'
import { connect } from './client'
import { dashboard } from './dashboard'

export async function startTui(session: Session) {
  const api = connect(session)
  const [snapshot, initial] = await Promise.all([api.definitions.list.query(), api.commands.list.query()])
  const terminal = new ProcessTerminal()
  const tui = new TuiAltScreen(terminal, false, undefined, { mouse: false })
  const { promise, resolve } = Promise.withResolvers<void>()
  const app = dashboard(api, snapshot, initial, terminal, () => tui.requestRender(), resolve)
  tui.setLayoutRoot(app)
  tui.setFocus(app)
  try {
    tui.start()
    await promise
  } finally {
    app.dispose()
    // Return to the shell without copying the last dashboard frame onto it.
    tui.stop({ preserveScreen: true })
  }
}
