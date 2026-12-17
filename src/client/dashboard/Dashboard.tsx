import { RunDataProvider } from './RunData'
import { DashboardContent } from './DashboardContent'
import { DashboardDataProvider } from './DashboardData'

export function Dashboard() {
  return <DashboardDataProvider>
    <RunDataProvider>
      <DashboardContent />
    </RunDataProvider>
  </DashboardDataProvider>
}
