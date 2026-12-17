import { AccessTokenGuard } from './AccessTokenGuard'
import { Dashboard } from './dashboard/Dashboard'

export default function App() {
  return <AccessTokenGuard>
    <Dashboard />
  </AccessTokenGuard>
}
