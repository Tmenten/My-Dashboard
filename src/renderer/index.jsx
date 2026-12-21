import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import { startLook } from './look'
import './styles.css'

startLook()

createRoot(document.getElementById('root')).render(<App />)
