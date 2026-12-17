import './ui/base.css'
import './shell/shell.css'
import { createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { createRoot } from 'react-dom/client'
import { App } from './shell/App'
import { Brand, Button } from './ui'
import { openWorkspace } from './data/workspace'

const root = createRoot(document.getElementById('root')!)
function Recover() {
  return (
    <main className="app-boot">
      <Brand />
      <h1>No se pudo abrir esta vista</h1>
      <p>Comprueba el almacenamiento del navegador. Los cambios guardados se conservan.</p>
      <Button variant="primary" onClick={() => location.assign('/')}>
        Volver al inicio
      </Button>
    </main>
  )
}
root.render(
  <main className="app-boot" aria-busy="true">
    <Brand />
  </main>,
)
openWorkspace()
  .then((workspace) => {
    const base = createRootRoute({
      component: () => <App workspace={workspace} />,
      errorComponent: Recover,
    })
    const page = createRoute({ getParentRoute: () => base, path: '$' })
    const index = createRoute({ getParentRoute: () => base, path: '/' })
    const router = createRouter({
      routeTree: base.addChildren([index, page]),
      parseSearch: (s) => Object.fromEntries(new URLSearchParams(s)),
      stringifySearch: (obj) => {
        const query = new URLSearchParams(obj).toString()
        return query ? '?' + query : ''
      },
    })
    root.render(<RouterProvider router={router} />)
  })
  .catch((error) => {
    console.error(error)
    root.render(<Recover />)
  })
if (import.meta.env.PROD && 'serviceWorker' in navigator)
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => undefined)
  })
