import { useState } from 'react'
import { ArrowRight, Clock3, FileCheck2, Handshake, Warehouse } from 'lucide-react'
import { useApp } from '@/core/app'
import { money, num, time } from '@/core/format'
import type { Order } from '@/core/model'
import { Button, Field, Modal, Notice } from '@/ui'
import { dockSuggestion, reviewDock } from './actions'
import { amountTone, duration, Pairs, RouteSummary, useFinanceNav, ValueField } from './common'
import { breakdown, waitHourly } from './costs'

export function DockReview({ order: o, close }: { order: Order; close: () => void }) {
  const { state: s, mutate } = useApp()
  const { go, detail } = useFinanceNav()
  const [charge, setCharge] = useState(true)
  const [fee, setFee] = useState(() => dockSuggestion(o.waitMin))
  const [note, setNote] = useState('')
  const cost = breakdown(s, o)
  const route = s.routes.find((r) => r.id === o.routeId)
  const waits =
    route?.stops.filter(
      (st) =>
        st.orderId === o.id && st.arrivedAt != null && st.readyAt != null && st.readyAt > st.arrivedAt,
    ) ?? []
  const next = cost.margin + (charge && Number.isFinite(fee) ? fee : 0)
  function review() {
    const text =
      note.trim() ||
      (charge ? 'Suplemento comercial confirmado con el cliente' : 'Espera asumida por la empresa')
    if (
      mutate(
        (state) => reviewDock(state, o.id, charge ? fee : 0, text),
        charge
          ? 'Acuerdo registrado. Expedición lista para facturar.'
          : 'Espera revisada sin repercusión.',
      )
    ) {
      close()
      go('/facturacion?orden=' + o.id + '&tab=pendientes')
    }
  }
  return (
    <Modal title="Revisar espera en muelle" onClose={close} wide>
      <form
        className="fn-rows"
        onSubmit={(e) => {
          e.preventDefault()
          review()
        }}
      >
        <RouteSummary order={o} />
        <div className="fn-dock-time">
          <Clock3 size={22} />
          <div>
            <strong>{duration(o.waitMin)} de espera</strong>
            <small>{o.waitCause || o.destination.name + ' · ' + o.destination.dock}</small>
          </div>
          <strong>−{money(cost.wait)}</strong>
        </div>
        {waits.map((stop) => (
          <div key={stop.id} className="fn-dock-stop fn-small">
            <Warehouse size={15} />
            {stop.kind === 'pickup' ? o.origin.name : o.destination.name} · Llegada{' '}
            {time(stop.arrivedAt!)} · Muelle disponible {time(stop.readyAt!)}
            {stop.completedAt != null ? ' · Fin ' + time(stop.completedAt) : ''}
          </div>
        ))}
        <Pairs
          rows={[
            [num(o.waitMin) + ' min a ' + money(waitHourly(s, o)) + '/h', money(cost.wait)],
            [
              'Margen tras la espera',
              <span key="margin" className={amountTone(cost.margin)}>
                {money(cost.margin)}
              </span>,
            ],
          ]}
        />
        <div className="fn-heading">
          <Button onClick={() => go(detail('/documentos/pod/' + o.id))}>
            <FileCheck2 size={16} /> Ver justificante
          </Button>
          <Button variant="ghost" onClick={() => go('/expediciones/' + o.id)}>
            Consultar expedición <ArrowRight size={15} />
          </Button>
        </div>
        <div className="fn-rows fn-divider fn-pad-top">
          <h3>Acuerdo con el cliente</h3>
          <div className="fn-choice">
            <button type="button" aria-pressed={charge} onClick={() => setCharge(true)}>
              Añadir suplemento
            </button>
            <button type="button" aria-pressed={!charge} onClick={() => setCharge(false)}>
              Asumir coste
            </button>
          </div>
          {charge && (
            <ValueField
              label="Importe acordado sin IVA"
              euros
              value={fee}
              onChange={setFee}
              min={0.01}
              max={100000}
              hint={
                'Propuesta de ' +
                money(dockSuggestion(o.waitMin)) +
                ' a 40 €/hora o fracción después de la primera hora. Máximo de 10 horas.'
              }
            />
          )}
          <Field label="Observaciones internas" hint="Opcional">
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={400}
              rows={2}
              placeholder="Persona de contacto y condiciones del acuerdo"
            />
          </Field>
          {charge && (
            <label className="fn-consent">
              <input type="checkbox" required /> El cliente ha aceptado el suplemento por este servicio.
            </label>
          )}
        </div>
        <Notice tone={next < 0 ? 'amber' : 'green'}>
          <strong>Margen tras la revisión · {money(next)}</strong>
          <br />
          {charge
            ? 'La factura incluirá el importe confirmado en una línea separada.'
            : 'El coste permanecerá imputado a esta ruta.'}
        </Notice>
        <div className="fn-footer">
          <Button onClick={close}>Cancelar</Button>
          <Button variant="primary" type="submit">
            <Handshake size={16} />
            {charge ? 'Registrar acuerdo' : 'Cerrar sin suplemento'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
