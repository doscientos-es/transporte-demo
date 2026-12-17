import { useRouterState, useRouter } from '@tanstack/react-router'
import { Suspense, useState, useEffect, useCallback, useSyncExternalStore, useLayoutEffect } from 'react'
import { CheckCircle2, CircleAlert, Info, Pause } from 'lucide-react'
import { AppContext, type NoticeTone } from '@/core/app'
import { type Mutate, type Role } from '@/core/model'
import { time } from '@/core/format'
import { advance } from '@/core/simulator'
import type { Workspace } from '@/data/workspace'
import { seed } from '@/data/seed'
import { Button, Empty } from '@/ui'
import { Frame, SearchDialog } from './Frame'
import { Profiles } from './Profiles'
import { asProfile, allowed, initialSession, isOffice, navigation, moduleOf, profiles } from './access'
import { Presentation, scenarios } from './Presentation'
import { Pages } from './Pages'

type Notice = { id: number; message: string; tone: NoticeTone }
let toastId = 0
export function App({ workspace }: { workspace: Workspace }) {
  const router = useRouter()
  const location = useRouterState({ select: (s) => s.location })
  const path = location.pathname.replace(/\/$/, '') || '/'
  const state = useSyncExternalStore(workspace.subscribe, workspace.snapshot)
  const [user, setUser] = useState(() => initialSession(state, path))
  const session = user ?? asProfile(state, 'director')
  useEffect(() => {
    if (user && !path.startsWith('/seguimiento')) {
      try {
        sessionStorage.setItem('tramo.profile', JSON.stringify(user))
      } catch {
        /* Profile stays in memory. */
      }
    }
  }, [user, path])
  const [choosingProfile, choose] = useState(false)
  const choosing = choosingProfile || path === '/'
  const [generation, refresh] = useState(0)
  const [search, showSearch] = useState(false)
  const [control, showControl] = useState(false)
  const [playing, play] = useState(false)
  const [notices, showNotices] = useState<Notice[]>([])
  const notify = useCallback((message: string, tone: NoticeTone = 'success') => {
    const id = ++toastId
    showNotices((n) => [...n.slice(-2), { id, message, tone }])
    setTimeout(() => showNotices((n) => n.filter((t) => t.id !== id)), tone === 'error' ? 7000 : 3600)
  }, [])
  const go = useCallback(
    (next: string, replace = false) => {
      if (!/^\/(?!\/)/.test(next)) return
      const history = router.history
      const target = next.split('?')[0]
      const current = history.location
      if (current.pathname !== target) {
        try {
          sessionStorage.setItem('tramo.url.' + current.pathname, current.href)
          const scroll =
            document.querySelector('[data-slot=app-shell-main]')?.scrollTop ?? window.scrollY
          sessionStorage.setItem('tramo.scroll.' + current.href, String(scroll))
        } catch {
          /* Navigation still works without remembering a scroll position. */
        }
      }
      if (replace) history.replace(next)
      else if (next !== current.href) history.push(next)
    },
    [router],
  )
  const mutate: Mutate = useCallback(
    (change, message) => {
      try {
        workspace.change(change)
        if (message) notify(message)
        return true
      } catch (error) {
        notify(error instanceof Error ? error.message : 'No se pudieron guardar los cambios.', 'error')
        return false
      }
    },
    [notify, workspace],
  )
  function switchRole(role: Role, id?: string, to?: string) {
    const target = asProfile(workspace.snapshot(), role, id)
    try {
      sessionStorage.setItem('tramo.profile', JSON.stringify(target))
    } catch {
      /* In-memory session */
    }
    showControl(false)
    showSearch(false)
    setUser(target)
    choose(false)
    go(to || profiles[role].home)
  }
  function reset(scenario: number) {
    play(false)
    showNotices([])
    refresh((n) => n + 1)
    workspace.replace(seed(undefined, scenario))
    try {
      for (const key of Object.keys(localStorage))
        if (key.startsWith('tramo.ui.')) localStorage.removeItem(key)
      for (const key of Object.keys(sessionStorage))
        if (key.startsWith('tramo.')) sessionStorage.removeItem(key)
    } catch {
      /* Settings are optional */
    }
    if (!scenario) {
      setUser(null)
      choose(true)
      showControl(false)
      go('/', true)
    } else {
      const scene = scenarios[scenario - 1]
      switchRole(scene.role, undefined, scene.path)
    }
    notify(scenario ? 'Recorrido preparado' : 'Jornada restaurada')
  }
  const step = useCallback(
    (mins: number) => {
      if (!mutate((s) => advance(s, mins))) play(false)
    },
    [mutate],
  )
  useEffect(() => workspace.listenErrors((message) => notify(message, 'error')), [workspace, notify])
  useEffect(() => {
    if (!playing) return
    const interval = setInterval(() => {
      if (workspace.snapshot().now >= 1320) play(false)
      else step(5)
    }, 2600)
    return () => clearInterval(interval)
  }, [playing, step, workspace])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (path.startsWith('/seguimiento')) return
      if (e.key === 'Escape' && choosing && user && !control) {
        choose(false)
        return
      }
      if (
        e.key.toLowerCase() !== 'k' ||
        !(e.ctrlKey || e.metaKey) ||
        !isOffice(session.role) ||
        choosing
      )
        return
      if (
        (e.target as Element)?.closest?.('input,textarea,select,[contenteditable=true]') ||
        document.querySelector('[role=dialog]')
      )
        return
      e.preventDefault()
      showSearch(true)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [session.role, choosing, user, control, path])
  useLayoutEffect(() => {
    const current = navigation.find((n) => n.id === moduleOf(path))
    document.title = choosing
      ? 'Tramo · Transporte y reparto'
      : (current?.label ?? profiles[session.role].label) + ' · Tramo'
    let top = 0
    try {
      top = Number(sessionStorage.getItem('tramo.scroll.' + router.history.location.href) ?? 0)
    } catch {
      /* optional */
    }
    const task = requestAnimationFrame(() => {
      const main = document.querySelector('[data-slot=app-shell-main]')
      if (main) main.scrollTo(0, top)
      else window.scrollTo(0, top)
    })
    return () => cancelAnimationFrame(task)
  }, [path, choosing, session.role, router])
  const context = {
    state,
    session,
    path,
    params: new URLSearchParams(location.searchStr),
    go,
    mutate,
    notify,
    switchRole,
    profiles: () => {
      play(false)
      choose(true)
    },
    present: () => showControl(true),
  }
  const content = allowed(state, session, path) ? (
    <Suspense fallback={<div className="page-loading" aria-label="Cargando" aria-busy="true" />}>
      <Pages key={[path, generation, session.role, session.clientId, session.driverId].join(':')} />
    </Suspense>
  ) : (
    <Empty
      title="Esta vista pertenece a otro perfil"
      description="Vuelve a tu espacio de trabajo para continuar."
      action={<Button onClick={() => go(profiles[session.role].home)}>Volver a mi espacio</Button>}
    />
  )
  const publicView = path.startsWith('/seguimiento')
  return (
    <AppContext.Provider value={context}>
      {choosing ? (
        <Profiles onClose={user && path !== '/' ? () => choose(false) : undefined} />
      ) : isOffice(session.role) && !publicView ? (
        <Frame search={() => showSearch(true)} playing={playing}>
          {content}
        </Frame>
      ) : (
        <div
          className={/^(documentos|presupuestos|facturacion)$/.test(moduleOf(path)) ? 'solo-sheet' : ''}
        >
          {content}
        </div>
      )}
      {search && !publicView && <SearchDialog close={() => showSearch(false)} />}
      {control && (
        <Presentation
          close={() => showControl(false)}
          reset={reset}
          running={playing}
          toggle={() => play((v) => !v)}
          step={step}
        />
      )}
      {playing && !control && !publicView && (
        <button type="button" className="play-control no-print" onClick={() => play(false)}>
          <Pause size={15} />
          Pausar · {time(state.now)}
        </button>
      )}
      <output aria-live="polite" className="toasts no-print">
        {notices.map((n) => (
          <button
            type="button"
            key={n.id}
            className={n.tone}
            onClick={() => showNotices((list) => list.filter((t) => t.id !== n.id))}
          >
            {n.tone === 'error' ? (
              <CircleAlert size={18} />
            ) : n.tone === 'info' ? (
              <Info size={18} />
            ) : (
              <CheckCircle2 size={18} />
            )}
            {n.message}
          </button>
        ))}
      </output>
    </AppContext.Provider>
  )
}
