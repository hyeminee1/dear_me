import { HashRouter } from 'react-router-dom'
import AppRoutes from './app/AppRoutes.jsx'
import { AuthProvider } from './features/auth/AuthContext.jsx'
import './App.css'

function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <AppRoutes />
      </HashRouter>
    </AuthProvider>
  )
}

export default App
