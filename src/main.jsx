import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App.jsx'
import { applyStoredTheme } from './components/Sidebar.jsx'
import './styles.css'

// HashRouter keeps every view working on a hard refresh from any static host (no server rewrites needed),
// while the app still opens at '/'.
applyStoredTheme()

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </React.StrictMode>,
)
