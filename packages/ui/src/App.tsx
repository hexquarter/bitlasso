import { Navigate, Route, Routes } from 'react-router'

import { DashboardPage } from './pages/app/DashboardPage'
import { SettingsPage } from './pages/app/Settings'
import { ReceiptsPage } from './pages/app/ReceiptsPage'
import { AgentJobsPage } from './pages/app/AgentJobsPage'
import { ReputationAppPage } from './pages/app/ReputationAppPage'
import { WalletPage } from './pages/app/WalletPage'

function App() {
  return (
    <Routes>
      <Route index element={<Navigate to="/app/dashboard" replace />} />
      <Route path='/dashboard' Component={DashboardPage} />
      <Route path='/receipts' Component={ReceiptsPage} />
      <Route path='/agent-jobs' Component={AgentJobsPage} />
      <Route path='/reputation' Component={ReputationAppPage} />
      <Route path='/wallet' Component={WalletPage} />
      <Route path='/settings' Component={SettingsPage} />
    </Routes>
  )
}

export default App
