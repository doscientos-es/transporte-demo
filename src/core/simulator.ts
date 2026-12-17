import { addDays, remaining } from './format'
import { arrive, deliver, pickup, report, startRoute } from './operations'
import { dwell, nextStop, requireItem } from './planning'
import { ink } from '@/data/ink'
import type { Route, State } from './model'

// Only automatic playback calls these transitions. A stopped clock never completes a user's pending POD.
export function advance(s: State, minutes: number) {
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440)
    throw new Error('Elige un avance de hasta 24 horas.')
  const limit = s.now + minutes
  const routes = s.routes.filter((r) => r.date === s.today && ['active', 'published'].includes(r.status))
  for (const r of routes) {
    if (
      s.shifts.some(
        (q) => q.driverId === r.driverId && q.date === r.date && q.breaks.some((b) => !b.end),
      )
    )
      continue
    if (r.status === 'published' && r.start <= limit) {
      s.now = r.start
      try {
        startRoute(s, r.id)
      } catch {
        continue
      }
    }
    if (r.status !== 'active') continue
    playUntil(s, r, limit)
  }
  s.now = limit
  if (limit >= 1440) {
    // End the day's playback when it crosses midnight. An uncompleted route stays in the archive.
    s.today = addDays(s.today, 1)
    s.now = limit - 1440
  }
}
function playUntil(s: State, r: Route, limit: number) {
  for (let st = nextStop(r); st; st = nextStop(r)) {
    const o = requireItem(s.orders, st.orderId)
    const at = Math.max(st.eta + r.delay, r.startedAt ?? r.start)
    if (at > limit) break
    s.now = st.arrivedAt ?? at
    if (st.arrivedAt == null) arrive(s, r.id, st.id)
    s.now = st.readyAt ?? s.now
    if (s.now + dwell(o) > limit) break
    if (st.kind === 'pickup') {
      pickup(s, r.id, st.id)
      continue
    }
    if (o.id === 'TR-2711' && !s.incidents.some((i) => i.orderId === o.id)) {
      report(s, {
        action: 'retry',
        type: 'Destinatario ausente',
        orderId: o.id,
        stopId: st.id,
        text: 'No responde al timbre. Segundo intento al final del reparto.',
      })
      continue
    }
    deliver(s, r.id, st.id, {
      units: remaining(o),
      signature: ink[s.now % ink.length],
      receiver: o.destination.contact,
      note: '',
      damage: false,
      date: s.today,
      at: s.now,
      position: o.destination,
      routeId: r.id,
      driverId: r.driverId,
      vehicleId: r.vehicleId,
      photos: [],
      palletsOut: Math.max(0, o.pallets - o.proofs.reduce((n, p) => n + p.palletsOut, 0)),
      palletsIn: 0,
    })
  }
}
