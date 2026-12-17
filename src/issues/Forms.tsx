import { useState, type ChangeEvent } from 'react'
import { Camera, Check, ChevronRight, Paperclip, Save, X } from 'lucide-react'
import { useApp } from '@/core/app'
import { addDays, dateLabel, event, time } from '@/core/format'
import { reasons, report, reschedule, resolve, type Report } from '@/core/operations'
import { nextStop, requireItem, unfinished } from '@/core/planning'
import type { Incident, Order } from '@/core/model'
import { photoCanvas } from '@/driver/media'
import { Pick, journey, useBack } from '@/orders/shared'
import { Button, Empty, Field, IconButton, Modal, Notice, PageHeader, Panel, Row } from '@/ui'

export const owners = [
  'Tráfico',
  'Administración',
  'Taller',
  'Atención al cliente',
  'Dirección',
  'Dani Montes',
  'Mar Vega',
  'Marta Puig',
]
const priorities = ['Alta', 'Media', 'Baja'] as const
const decisions = {
  notify: 'Registrar aviso',
  delay: 'Actualizar la hora de llegada',
  breakdown: 'Inmovilizar y buscar relevo',
  retry: 'Reintentar al final del reparto',
  reschedule: 'Reprogramar el servicio',
  fail: 'Marcar como fallida',
  return: 'Devolver mercancía',
}
export function FilePicker({
  photos,
  onChange,
}: {
  photos: string[]
  onChange: (photos: string[]) => void
}) {
  const { notify } = useApp()
  const [busy, work] = useState(false)
  async function read(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (!files.length) return
    work(true)
    try {
      const next = photos.slice()
      for (const file of files.slice(0, 4 - photos.length)) {
        const canvas = await photoCanvas(file)
        next.push(canvas.toDataURL('image/jpeg', 0.78))
      }
      if (files.length > 4 - photos.length)
        notify('Se guardan hasta cuatro fotografías por anotación.', 'info')
      onChange(next)
    } catch (error) {
      notify(error instanceof Error ? error.message : 'No se pudo leer la foto.', 'error')
    } finally {
      work(false)
    }
  }
  return (
    <div className="case-photos">
      {photos.map((src, i) => (
        <div key={i}>
          <img src={src} alt={'Evidencia ' + (i + 1)} />
          <IconButton label="Quitar foto" onClick={() => onChange(photos.filter((_, key) => key !== i))}>
            <X />
          </IconButton>
        </div>
      ))}
      {photos.length < 4 && (
        <label className="case-camera">
          <input
            className="sr-only"
            type="file"
            multiple
            accept="image/*"
            disabled={busy}
            onChange={read}
          />
          <Camera size={17} />
          {busy ? 'Preparando…' : 'Adjuntar fotos'}
        </label>
      )}
    </div>
  )
}
function canSchedule(o: Order) {
  return !['cancelled', 'delivered', 'returned', 'request', 'quoted'].includes(o.status)
}
export function NewIssue() {
  const { state: s, session, go, params, mutate } = useApp()
  const { back } = useBack()
  const [id, select] = useState(params.get('orden') ?? '')
  const [type, why] = useState('')
  const [action, choose] = useState<Report['action']>('notify')
  const [text, write] = useState('')
  const [owner, assign] = useState('Tráfico')
  const [date, changeDay] = useState(addDays(s.today, 1))
  const [delay, changeMinutes] = useState('30')
  const [photos, attach] = useState<string[]>([])
  const orders = s.orders
    .filter((o) => !o.archived && !['cancelled', 'request', 'quoted'].includes(o.status))
    .sort(
      (a, b) =>
        Number(b.status === 'transit') - Number(a.status === 'transit') || b.date.localeCompare(a.date),
    )
  const o = orders.find((o) => o.id === id)
  const r = s.routes.find((r) => r.id === o?.routeId)
  const stop = r?.stops.find((st) => unfinished(st) && st.orderId === o?.id)
  const planning = session.role !== 'admin'
  const active = !!stop && r?.status === 'active' && planning
  const options: Report['action'][] = ['notify']
  if (o && canSchedule(o) && r?.status !== 'blocked' && planning) options.push('reschedule')
  if (stop && r && ['active', 'published'].includes(r.status) && planning)
    options.push('delay', 'breakdown')
  if (active && stop.kind === 'dropoff') {
    if (nextStop(r) === stop) options.push('retry')
    options.push('fail', 'return')
  }
  const selected = options.includes(action) ? action : 'notify'
  function reason(value: string) {
    why(value)
    const suggested: Record<string, Report['action']> = {
      Avería: 'breakdown',
      'Retraso por tráfico': 'delay',
      Reprogramación: 'reschedule',
      Devolución: 'return',
      'Destinatario ausente': 'retry',
      'Rechazo de mercancía': 'fail',
    }
    choose(suggested[value] ?? 'notify')
  }
  function save() {
    if (!o) return
    let ref = ''
    if (
      mutate((d) => {
        const i = report(d, {
          orderId: o.id,
          stopId: stop?.id,
          type,
          text: text.trim(),
          photos,
          action: selected,
          date,
          delay: Number(delay),
          author: session.name,
        })
        i.owner = owner
        ref = i.id
      }, 'Incidencia registrada')
    )
      go('/incidencias/' + ref)
  }
  return (
    <div className="page">
      <PageHeader
        title="Registrar incidencia"
        back={back(o && params.get('orden') ? '/expediciones/' + o.id : '/incidencias')}
      />
      <div className="issue-layout">
        <form
          className="panel case-form"
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          <Pick
            label="Expedición"
            value={o?.id ?? ''}
            items={orders}
            describe={(item) =>
              item.id + ' · ' + journey(item) + ' · ' + requireItem(s.clients, item.clientId).name
            }
            onChange={(item) => {
              select(item.id)
              reason(type)
            }}
          />
          <div className="two-fields">
            <Field label="Motivo">
              <select required value={type} onChange={(e) => reason(e.target.value)}>
                <option value="">Selecciona un motivo</option>
                {reasons.map((reason) => (
                  <option key={reason}>{reason}</option>
                ))}
              </select>
            </Field>
            <Field label="Responsable">
              <select value={owner} onChange={(e) => assign(e.target.value)}>
                {owners.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Qué ha ocurrido">
            <textarea
              rows={4}
              required
              placeholder="Indica dónde ha sucedido y qué falta por hacer"
              value={text}
              onChange={(e) => write(e.target.value)}
            />
          </Field>
          <FilePicker photos={photos} onChange={attach} />
          <Field
            label="Acción en la operación"
            hint={!planning ? 'Tráfico puede cambiar la planificación desde el aviso.' : undefined}
          >
            <select
              value={selected}
              onChange={(e) => {
                const v = e.target.value as Report['action']
                choose(v)
                if (v === 'breakdown') why('Avería')
              }}
            >
              {options
                .filter((x) => x !== 'breakdown' || type === 'Avería')
                .map((x) => (
                  <option key={x} value={x}>
                    {decisions[x]}
                  </option>
                ))}
            </select>
          </Field>
          {selected === 'reschedule' && (
            <Field label="Nueva fecha">
              <input
                type="date"
                min={s.today}
                value={date}
                required
                onChange={(e) => changeDay(e.target.value)}
              />
            </Field>
          )}
          {selected === 'delay' && (
            <Field label="Retraso adicional en minutos">
              <input
                type="number"
                min={1}
                max={720}
                value={delay}
                required
                onChange={(e) => changeMinutes(e.target.value)}
              />
            </Field>
          )}
          {selected !== 'notify' && (
            <Notice tone="amber">
              {selected === 'breakdown'
                ? 'El vehículo quedará fuera de servicio hasta su revisión.'
                : selected === 'delay'
                  ? 'Se actualizará la llegada de las paradas pendientes.'
                  : selected === 'retry'
                    ? 'La entrega pasará al final de la ruta actual.'
                    : selected === 'reschedule'
                      ? 'La orden quedará sin asignar para la nueva fecha.'
                      : 'La entrega se retirará de la ruta. La incidencia quedará abierta para su revisión.'}
            </Notice>
          )}
          <div className="actions justify-end">
            <Button onClick={() => go(back('/incidencias'))}>Cancelar</Button>
            <Button type="submit" variant="primary" disabled={!o || !type || !text.trim()}>
              <Save />
              Guardar incidencia
            </Button>
          </div>
        </form>
        {o ? (
          <Panel title={o.id}>
            <Row title={journey(o)} info={o.goods + ' · ' + o.units + ' bultos'} />
            <Row title={requireItem(s.clients, o.clientId).name} info={dateLabel(o.date, true)} />
            {r && (
              <Row
                title={r.id + ' · ' + requireItem(s.vehicles, r.vehicleId).plate}
                info={requireItem(s.drivers, r.driverId).name}
              />
            )}
          </Panel>
        ) : (
          <div className="panel">
            <Empty
              title="Elige la expedición afectada"
              description="Aquí verás los datos del cliente y del equipo asignado."
            />
          </div>
        )}
      </div>
    </div>
  )
}
export function EditIssue({
  issue: i,
  mode,
  close,
}: {
  issue: Incident
  mode: 'schedule' | 'resolve' | 'edit' | 'note'
  close: () => void
}) {
  const { state: s, mutate, session, go } = useApp()
  const [owner, assign] = useState(i.owner)
  const [priority, rate] = useState(i.priority)
  const [date, day] = useState(addDays(s.today, 1))
  const [memo, note] = useState('')
  const [photos, attach] = useState<string[]>([])
  const [block, hold] = useState(!!i.blocksBilling)
  const [replan, plan] = useState(true)
  const title = {
    schedule: 'Reprogramar servicio',
    resolve: 'Resolver incidencia',
    edit: 'Responsable y prioridad',
    note: 'Añadir nota interna',
  }[mode]
  const action = {
    schedule: replan ? 'Reprogramar y asignar' : 'Reprogramar',
    resolve: 'Confirmar resolución',
    edit: 'Guardar cambios',
    note: 'Añadir nota',
  }[mode]
  function save() {
    if (
      mutate(
        (d) => {
          const issue = requireItem(d.incidents, i.id)
          if (mode === 'schedule') reschedule(d, i.id, date)
          else if (mode === 'resolve') resolve(d, i.id, memo.trim())
          else if (mode === 'edit') {
            issue.owner = owner
            issue.priority = priority
            issue.blocksBilling = block
            issue.events.push(
              event(
                d,
                owner +
                  ' · Prioridad ' +
                  priority.toLowerCase() +
                  (block ? ' · Retener facturación' : ' · Sin retención de facturación'),
                session.name,
                true,
              ),
            )
            issue.status = 'progress'
          } else {
            issue.events.push(
              event(
                d,
                (memo.trim() || 'Evidencia añadida') +
                  (photos.length ? ' · ' + photos.length + ' fotos' : ''),
                session.name,
                true,
              ),
            )
            issue.photos.push(...photos)
            if (issue.status === 'open') issue.status = 'progress'
          }
        },
        mode === 'schedule' ? 'Servicio pendiente de nueva asignación' : 'Incidencia actualizada',
      )
    ) {
      close()
      if (mode === 'schedule' && replan)
        go('/trafico?vista=pendientes&dia=' + date + '&asignar=' + i.orderId)
    }
  }
  return (
    <Modal title={title} onClose={close}>
      <form
        className="case-form"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        {mode === 'edit' ? (
          <>
            <Field label="Asignar a">
              <select value={owner} onChange={(e) => assign(e.target.value)}>
                {[...new Set([i.owner, ...owners])].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </Field>
            <Field label="Prioridad">
              <select value={priority} onChange={(e) => rate(e.target.value as Incident['priority'])}>
                {priorities.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </Field>
            <label className="case-check">
              <input type="checkbox" checked={block} onChange={(e) => hold(e.target.checked)} />
              Retener la facturación hasta resolver
            </label>
          </>
        ) : mode === 'schedule' ? (
          <>
            <Notice>
              Se cerrará esta incidencia y la expedición {i.orderId} saldrá de su ruta actual. Se
              conservarán los bultos ya entregados.
            </Notice>
            <Field label="Nuevo día de servicio">
              <input
                type="date"
                min={s.today}
                required
                value={date}
                onChange={(e) => day(e.target.value)}
              />
            </Field>
            <label className="case-check">
              <input type="checkbox" checked={replan} onChange={(e) => plan(e.target.checked)} />
              Elegir vehículo y conductor a continuación
            </label>
          </>
        ) : (
          <>
            <Field label={mode === 'note' ? 'Nota para el equipo' : 'Cómo se ha resuelto'}>
              <textarea
                required={mode === 'resolve' || !photos.length}
                rows={4}
                value={memo}
                onChange={(e) => note(e.target.value)}
              />
            </Field>
            {mode === 'note' && <FilePicker photos={photos} onChange={attach} />}
            {mode === 'resolve' && i.blocksBilling && (
              <Notice>
                Se eliminará la retención de esta incidencia. La entrega debe estar completa para
                facturar.
              </Notice>
            )}
          </>
        )}
        <div className="actions justify-end">
          <Button onClick={close}>Cancelar</Button>
          <Button
            type="submit"
            variant="primary"
            disabled={
              (mode === 'note' && !memo.trim() && !photos.length) || (mode === 'resolve' && !memo.trim())
            }
          >
            {mode === 'resolve' ? <Check /> : mode === 'note' ? <Paperclip /> : <ChevronRight />}
            {action}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

export function Log({ issue: i }: { issue: Incident }) {
  const [image, show] = useState<number>()
  return (
    <Panel title="Historial y evidencias">
      <ol className="case-history">
        {i.events.toReversed().map((entry, n) => (
          <li key={n}>
            <div>
              <strong>{entry.by}</strong>
              <span>
                {dateLabel(entry.date)} · {time(entry.at)}
              </span>
            </div>
            <p>{entry.text}</p>
          </li>
        ))}
      </ol>
      {!!i.photos.length && (
        <div className="case-photos evidence">
          {i.photos.map((src, n) => (
            <button type="button" key={n} onClick={() => show(n)}>
              <img alt={'Evidencia ' + (n + 1)} src={src} />
            </button>
          ))}
        </div>
      )}
      {image != null && (
        <Modal title={'Evidencia ' + (image + 1)} onClose={() => show(undefined)} wide>
          <img className="case-full" alt={'Evidencia ' + (image + 1)} src={i.photos[image]} />
        </Modal>
      )}
    </Panel>
  )
}
