import { createRoot } from 'react-dom/client'
import { isDesktop } from './api'
import App from './App.jsx'
import Boundary from './components/Boundary.jsx'
import { keepUpToDate } from './update'
import './styles.css'

createRoot(document.getElementById('root')).render(
  <Boundary>
    <App />
  </Boundary>
)
if (!isDesktop && 'serviceWorker' in navigator) keepUpToDate()
