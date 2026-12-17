import { DashboardContent } from './DashboardContent'
import { DashboardDataProvider } from './DashboardData'

export function Dashboard() {
  return <DashboardDataProvider>
    <DashboardContent />
  </DashboardDataProvider>
}
