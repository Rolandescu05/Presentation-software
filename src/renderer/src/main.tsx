import '@fontsource-variable/schibsted-grotesk'
import '@fontsource-variable/noto-sans'
import '@fontsource-variable/source-serif-4'
import './styles/tokens.css'
import './styles/slides.css'
import './styles/app.css'
import './styles/editor.css'
import './styles/service.css'
import './slides/slides.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { APP_NAME } from '@shared/app-info'
import { App } from './App'
import './styles/controls.css'
import './songUsage'

document.title = APP_NAME

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
