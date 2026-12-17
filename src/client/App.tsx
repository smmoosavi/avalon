import { AccessTokenGuard } from './AccessTokenGuard'
import { api, token } from './api'
import { CommandOutputSource } from './command-output/CommandOutputSource'
import { CommandRunner, type CommandRunnerData } from './command-runner/CommandRunner'

const data: CommandRunnerData = {
  list: signal => api.commands.list.query(undefined, { signal }),
  start: command => api.commands.start.mutate(command),
  stop: id => api.commands.stop.mutate({ id }),
  source: id => new CommandOutputSource(api.commands.output, id),
}

export default function App() {
  return <AccessTokenGuard hasToken={Boolean(token)}>
    <CommandRunner data={data} />
  </AccessTokenGuard>
}
