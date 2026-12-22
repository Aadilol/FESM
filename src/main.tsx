import { createRoot } from 'react-dom/client'
import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import './tokens.css'
import './style.css'
import Atlas from './Atlas.tsx'
import './pass.css'
createRoot(document.getElementById('root')!).render(<Atlas />)
