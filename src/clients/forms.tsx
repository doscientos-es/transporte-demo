import { useId, useState, type ReactNode } from 'react'
import { Building2, Check, Plus, Warehouse } from 'lucide-react'
import { useApp } from '@/core/app'
import { num } from '@/core/format'
import type { Address, Client } from '@/core/model'
import { ValueField } from '@/finance/common'
import { Pick } from '@/orders/shared'
import { Button, Field, Modal, Notice } from '@/ui'
import {
  changeCenter,
  cityCatalog,
  newCenter,
  newClient,
  recoverPallets,
  saveCenter,
  saveClient,
  type Account,
} from './model'

type Close = { close: () => void }
type Choice = 'create' | 'edit' | 'duplicate'

function Actions({
  close,
  children,
  disabled = false,
}: Close & { children: ReactNode; disabled?: boolean }) {
  return (
    <div className="crm-actions">
      <Button onClick={close}>Cancelar</Button>
      <Button type="submit" variant="primary" disabled={disabled}>
        <Check size={16} />
        {children}
      </Button>
    </div>
  )
}

function AddressFields({
  draft,
  update,
}: {
  draft: Address
  update: (changes: Partial<Address>) => void
}) {
  const { state: s } = useApp()
  const list = useId()
  return (
    <div className="crm-form">
      <Field label="Nombre del centro">
        <input
          required
          value={draft.name}
          onChange={(e) => update({ name: e.target.value })}
          maxLength={76}
          placeholder="Almacén, tienda o plataforma"
        />
      </Field>
      <div className="crm-two">
        <Field label="Localidad" hint="Selecciona una de las localidades del mapa.">
          <input
            required
            autoComplete="off"
            list={list}
            value={draft.city}
            onChange={(e) => update({ city: e.target.value })}
            maxLength={80}
            placeholder="Buscar localidad"
          />
          <datalist id={list}>
            {cityCatalog(s).map((a) => (
              <option key={a.id} value={a.city}>
                {a.city}
              </option>
            ))}
          </datalist>
        </Field>
        <Field label="Dirección">
          <input
            required
            value={draft.street}
            onChange={(e) => update({ street: e.target.value })}
            maxLength={140}
            placeholder="Calle, número o polígono"
          />
        </Field>
        <Field label="Muelle o punto de acceso">
          <input
            required
            value={draft.dock}
            onChange={(e) => update({ dock: e.target.value })}
            maxLength={60}
            placeholder="Muelle 3"
          />
        </Field>
        <Field label="Horario de recepción">
          <input
            required
            value={draft.hours}
            onChange={(e) => update({ hours: e.target.value })}
            maxLength={100}
          />
        </Field>
        <Field label="Contacto del centro">
          <input
            value={draft.contact}
            onChange={(e) => update({ contact: e.target.value })}
            maxLength={75}
          />
        </Field>
        <Field label="Teléfono de acceso">
          <input
            type="tel"
            value={draft.phone}
            onChange={(e) => update({ phone: e.target.value })}
            maxLength={30}
          />
        </Field>
      </div>
      <Field label="Instrucciones de acceso" hint="Aparecerán en las nuevas órdenes de transporte.">
        <textarea
          rows={2}
          maxLength={350}
          value={draft.access}
          onChange={(e) => update({ access: e.target.value })}
          placeholder="Por dónde entrar, a quién avisar o qué equipo llevar"
        />
      </Field>
    </div>
  )
}

const centerDescription = (a: Address) => a.name + ' · ' + a.city + ' · ' + a.street

export function CenterEditor({
  close,
  address,
  client,
  duplicate = false,
  created,
}: Close & {
  address?: Address
  client?: Client
  duplicate?: boolean
  created?: (id: string) => void
}) {
  const { state: s, mutate } = useApp()
  const [draft, setDraft] = useState<Address>(() => {
    if (!address) return newCenter(client)
    if (!duplicate) return { ...address }
    return { ...address, id: newCenter().id, name: 'Copia de ' + address.name, street: '' }
  })
  const create = !address || duplicate
  const shared = s.clients.filter((c) => c.addressIds.includes(draft.id)).length
  const submit = () => {
    if (
      mutate(
        (state) => saveCenter(state, draft, create, client?.id),
        create ? 'Centro guardado' : 'Datos del centro actualizados',
      )
    ) {
      close()
      if (create) created?.(draft.id)
    }
  }
  return (
    <Modal
      title={!create ? 'Editar centro' : duplicate ? 'Duplicar centro' : 'Nuevo centro'}
      onClose={close}
      wide
    >
      <form
        className="crm-form"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        {client && <Notice>Se vinculará a {client.name} como centro habitual.</Notice>}
        {!create && (
          <Notice>
            {shared > 1 ? 'Centro compartido por ' + shared + ' clientes. ' : ''}Las expediciones ya
            registradas conservarán sus datos originales.
          </Notice>
        )}
        <AddressFields draft={draft} update={(changes) => setDraft((v) => ({ ...v, ...changes }))} />
        <Actions close={close}>{create ? 'Guardar centro' : 'Guardar cambios'}</Actions>
      </form>
    </Modal>
  )
}

export function ClientEditor({
  client,
  close,
  duplicate = false,
  created,
}: Close & {
  client?: Client
  duplicate?: boolean
  created?: (id: string) => void
}) {
  const { state: s, mutate } = useApp()
  const mode: Choice = !client ? 'create' : duplicate ? 'duplicate' : 'edit'
  const [draft, setDraft] = useState<Client>(() => {
    if (!client) return newClient()
    if (!duplicate) return structuredClone(client)
    return {
      ...structuredClone(client),
      id: newClient().id,
      name: 'Copia de ' + client.name,
      taxId: '',
      archived: false,
    }
  })
  const [extra, setExtra] = useState<Address>()
  const patch = (changes: Partial<Client>) => setDraft((c) => ({ ...c, ...changes }))
  const choose = (a: Address) =>
    patch({ addressIds: [a.id, ...draft.addressIds.filter((id) => id !== a.id)] })
  function submit() {
    if (
      mutate(
        (state) =>
          saveClient(
            state,
            draft,
            mode !== 'edit',
            extra && {
              ...extra,
              contact: extra.contact.trim() || draft.contact,
              phone: extra.phone.trim() || draft.phone,
            },
          ),
        mode === 'edit' ? 'Ficha actualizada' : 'Cliente creado',
      )
    ) {
      close()
      if (mode !== 'edit') created?.(draft.id)
    }
  }
  return (
    <Modal
      title={mode === 'edit' ? 'Editar cliente' : duplicate ? 'Duplicar cliente' : 'Nuevo cliente'}
      onClose={close}
      wide
    >
      <form
        className="crm-form"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        {duplicate && (
          <Notice>
            Se copian los datos de contacto, centros y condiciones. Indica un NIF diferente. El nuevo
            cliente comenzará sin servicios ni saldos.
          </Notice>
        )}
        <div className="crm-two">
          <Field label="Empresa">
            <input
              required
              maxLength={84}
              value={draft.name}
              onChange={(e) => patch({ name: e.target.value })}
              placeholder="Razón social"
            />
          </Field>
          <Field label="NIF">
            <input
              required
              maxLength={25}
              value={draft.taxId}
              onChange={(e) => patch({ taxId: e.target.value })}
            />
          </Field>
          <Field label="Persona de contacto">
            <input
              required
              maxLength={76}
              value={draft.contact}
              onChange={(e) => patch({ contact: e.target.value })}
            />
          </Field>
          <Field label="Teléfono">
            <input
              required
              type="tel"
              maxLength={30}
              value={draft.phone}
              onChange={(e) => patch({ phone: e.target.value })}
            />
          </Field>
        </div>
        <Field label="Correo de contacto">
          <input
            required
            type="email"
            maxLength={110}
            value={draft.email}
            onChange={(e) => patch({ email: e.target.value })}
          />
        </Field>
        <section className="crm-subform">
          <h3>
            <Building2 size={16} /> Condiciones comerciales
          </h3>
          <div className="crm-two">
            <ValueField
              label="Tarifa por km"
              min={0.01}
              max={50}
              euros
              value={draft.rateKm}
              onChange={(rateKm) => patch({ rateKm })}
            />
            <ValueField
              label="Plazo de pago"
              max={365}
              value={draft.paymentDays}
              unit="días"
              onChange={(paymentDays) => patch({ paymentDays })}
            />
          </div>
          {mode === 'edit' && (
            <p className="crm-caption">
              Las ofertas guardadas y las facturas emitidas conservan sus importes y plazos.
            </p>
          )}
        </section>
        <section className="crm-subform">
          <div className="crm-row">
            <h3>
              <Warehouse size={16} /> Centro principal
            </h3>
            <button
              type="button"
              className="link"
              onClick={() => setExtra(extra ? undefined : newCenter(draft))}
            >
              {!extra && <Plus size={14} />}{' '}
              {extra ? 'Elegir un centro existente' : 'Registrar otro centro'}
            </button>
          </div>
          {extra ? (
            <AddressFields draft={extra} update={(changes) => setExtra({ ...extra, ...changes })} />
          ) : (
            <Pick
              label="Centro de facturación y recogida"
              value={draft.addressIds[0] ?? ''}
              items={s.addresses}
              describe={centerDescription}
              onChange={choose}
              placeholder="Buscar por localidad, nombre o dirección"
            />
          )}
        </section>
        <Actions close={close} disabled={!extra && !draft.addressIds.length}>
          {mode === 'edit' ? 'Guardar cambios' : 'Crear cliente'}
        </Actions>
      </form>
    </Modal>
  )
}

export function LinkCenter({ client, close }: Close & { client: Client }) {
  const { state: s, mutate } = useApp()
  const candidates = s.addresses.filter((a) => !client.addressIds.includes(a.id))
  const [key, setKey] = useState('')
  return (
    <Modal title="Vincular centro" onClose={close}>
      <form
        className="crm-form"
        onSubmit={(e) => {
          e.preventDefault()
          if (
            mutate(
              (state) => changeCenter(state, client.id, key, 'add'),
              'Centro vinculado a ' + client.name,
            )
          )
            close()
        }}
      >
        <Pick
          label="Centro existente"
          items={candidates}
          value={key}
          describe={centerDescription}
          onChange={(a) => setKey(a.id)}
          placeholder="Buscar por localidad o dirección"
        />
        {key && <p className="crm-caption">{candidates.find((a) => a.id === key)?.access}</p>}
        <Actions close={close} disabled={!key}>
          Vincular centro
        </Actions>
      </form>
    </Modal>
  )
}

export function Recovery({ account, close }: Close & { account: Account }) {
  const { mutate } = useApp()
  const [units, setUnits] = useState(account.pallets.balance)
  const [note, setNote] = useState('')
  return (
    <Modal title="Registrar recuperación de palés" onClose={close}>
      <form
        className="crm-form"
        onSubmit={(e) => {
          e.preventDefault()
          if (
            mutate(
              (state) => recoverPallets(state, account.id, units, note),
              'Recuperación anotada en la cuenta de ' + account.client.name,
            )
          )
            close()
        }}
      >
        <strong>
          {account.client.name} · {num(account.pallets.balance)} pendientes
        </strong>
        <ValueField
          label="Palés recuperados"
          min={1}
          max={account.pallets.balance}
          value={units}
          onChange={setUnits}
        />
        <Field label="Albarán o lugar de recogida">
          <input
            required
            value={note}
            maxLength={130}
            placeholder="Referencia y persona de contacto"
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
        {Number.isInteger(units) && units > 0 && units <= account.pallets.balance && (
          <Notice tone="green">
            El saldo pasará a {num(account.pallets.balance - units)} palés pendientes. Se conservan las
            entregas firmadas.
          </Notice>
        )}
        <Actions close={close} disabled={!note.trim()}>
          Confirmar recuperación
        </Actions>
      </form>
    </Modal>
  )
}
