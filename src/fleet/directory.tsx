import { useState } from 'react'
import { CalendarDays, Plus, Wrench } from 'lucide-react'
import { useApp } from '@/core/app'
import { dayDiff, kindLabel, money, num } from '@/core/format'
import type { Driver, Vehicle } from '@/core/model'
import { Button, Empty, PageHeader, Tabs } from '@/ui'
import { Records, type Column, type FilterDef } from '@/ui/Records'
import {
  attention,
  availability,
  baseName,
  isVehicle,
  recordPath,
  renewalDate,
  resourceState,
  type Resource,
} from './domain'
import { AssetLabel, MobileItem, PersonLabel, RenewalLabel, StateLabel, useAccess } from './parts'
import { ProfileEditor } from './editor'
import { Agenda } from './week'

function useCommonTable<T extends Resource>(isFleet: boolean) {
  const { state: s, go } = useApp()
  const status = (item: T) => resourceState(s, item)
  const base = (item: T) => baseName(s, item.base)
  const columns: Column<T>[] = [
    {
      key: 'estado',
      label: 'Estado',
      value: (item) => availability[status(item)][0],
      render: (item) => <StateLabel item={item} />,
    },
    { key: 'base', label: 'Base', value: base },
  ]
  const options = Object.entries(availability)
    .filter(([key]) => !(isFleet ? key === 'ausencia' : ['averia', 'taller'].includes(key)))
    .map(([value, [label]]) => ({
      value,
      label: value === 'disponible' && isFleet ? 'Vehículo disponible' : label,
    }))
  if (isFleet) options.push({ value: 'remolque', label: 'Semirremolque disponible' })
  const filters: FilterDef<T>[] = [
    {
      key: 'estado',
      label: 'Estado',
      value: (item) =>
        isVehicle(item) && item.type === 'trailer' && status(item) === 'disponible'
          ? 'remolque'
          : status(item),
      options,
    },
    { key: 'base', label: 'Base', value: base },
  ]
  return {
    columns,
    filters,
    onRow: (item: T) => go(recordPath(item)),
    mobile: (item: T) => <MobileItem item={item} />,
  }
}

function VehicleList({ rows }: { rows: Vehicle[] }) {
  const { state: s } = useApp()
  const access = useAccess()
  const table = useCommonTable<Vehicle>(true)
  const driver = (v: Vehicle) => s.drivers.find((d) => d.id === v.driverId)?.name ?? 'Sin asignar'
  const columns: Column<Vehicle>[] = [
    {
      key: 'matricula',
      label: 'Vehículo',
      value: (v) => v.plate,
      render: (v) => <AssetLabel item={v} />,
    },
    { key: 'modelo', label: 'Modelo', value: (v) => v.model, hidden: true },
    { key: 'tipo', label: 'Tipo', value: (v) => kindLabel[v.type] },
    ...table.columns,
    {
      key: 'conductor',
      label: 'Conductor habitual',
      value: driver,
      render: (v) => (v.type === 'trailer' ? '—' : driver(v)),
    },
    {
      key: 'km',
      label: 'Kilómetros',
      value: (v) => v.odometer,
      right: true,
      render: (v) => num(v.odometer),
    },
    {
      key: 'revision',
      label: 'Próx. revisión',
      value: (v) => v.nextService - v.odometer,
      right: true,
      render: (v) => (
        <span className={attention(v) ? 'rf-warn' : ''}>
          {attention(v) && <Wrench size={14} />}{' '}
          {v.nextService <= v.odometer ? 'Pendiente' : num(v.nextService - v.odometer) + ' km'}
        </span>
      ),
    },
    { key: 'itv', label: 'ITV', value: (v) => v.itv, render: (v) => <RenewalLabel date={v.itv} /> },
    {
      key: 'seguro',
      label: 'Seguro',
      value: (v) => v.insurance,
      render: (v) => <RenewalLabel date={v.insurance} />,
      hidden: true,
    },
    { key: 'carga', label: 'Carga útil (kg)', value: (v) => v.kg, hidden: true, right: true },
    { key: 'pales', label: 'Palés', value: (v) => v.pallets, hidden: true, right: true },
    { key: 'equipo', label: 'Equipo', value: (v) => v.equipment.join(', '), hidden: true },
    {
      key: 'consumo',
      label: 'Consumo (L/100 km)',
      value: (v) => v.liters100,
      right: true,
      hidden: true,
    },
  ]
  if (access.money)
    columns.push({
      key: 'coste',
      label: 'Coste (€/km)',
      value: (v) => v.costKm / 100,
      right: true,
      render: (v) => money(v.costKm),
      hidden: true,
    })
  const filters: FilterDef<Vehicle>[] = [
    ...table.filters,
    { key: 'tipo', label: 'Tipo', value: (v) => kindLabel[v.type] },
    {
      key: 'revision',
      label: 'Revisión',
      value: (v) => (attention(v) ? 'Próximos 1.000 km' : 'Al día'),
    },
    { key: 'frio', label: 'Frío', value: (v) => (v.equipment.includes('Frío') ? 'Sí' : 'No') },
  ]
  return (
    <Records
      {...table}
      name="Flota"
      rows={rows}
      columns={columns}
      filters={filters}
      placeholder="Matrícula, modelo, conductor…"
      date={renewalDate}
      empty={<Empty title="Sin vehículos en esta vista" />}
    />
  )
}

function PeopleList({ rows }: { rows: Driver[] }) {
  const { state: s } = useApp()
  const access = useAccess()
  const table = useCommonTable<Driver>(false)
  const usual = (d: Driver) =>
    s.vehicles
      .filter((v) => !v.archived && v.driverId === d.id)
      .map((v) => v.plate)
      .join(', ') || '—'
  const columns: Column<Driver>[] = [
    { key: 'nombre', label: 'Conductor', value: (d) => d.name, render: (d) => <PersonLabel item={d} /> },
    {
      key: 'empresa',
      label: 'Transportista',
      value: (d) => d.carrier ?? 'Tramo Logística',
      hidden: true,
    },
    ...table.columns,
    { key: 'vehiculo', label: 'Vehículo habitual', value: usual },
    { key: 'permiso', label: 'Permiso', value: (d) => d.license },
    {
      key: 'renovar',
      label: 'Validez permiso',
      value: (d) => d.licenseUntil,
      render: (d) => <RenewalLabel date={d.licenseUntil} />,
    },
    {
      key: 'cap',
      label: 'CAP',
      value: (d) => d.capUntil ?? '',
      render: (d) => (d.license === 'B' ? '—' : <RenewalLabel date={d.capUntil ?? ''} />),
    },
    { key: 'telefono', label: 'Teléfono', value: (d) => d.phone, hidden: true },
    { key: 'correo', label: 'Correo', value: (d) => d.email, hidden: true },
  ]
  if (access.money)
    columns.push({
      key: 'hora',
      label: 'Importe (€/h)',
      value: (d) => d.hourly / 100,
      right: true,
      render: (d) => money(d.hourly),
      hidden: true,
    })
  const filters: FilterDef<Driver>[] = [
    ...table.filters,
    { key: 'permiso', label: 'Permiso', value: (d) => d.license },
    { key: 'tipo', label: 'Vinculación', value: (d) => (d.carrier ? 'Colaborador' : 'Plantilla') },
    { key: 'transportista', label: 'Transportista', value: (d) => d.carrier ?? 'Tramo Logística' },
  ]
  return (
    <Records
      {...table}
      name="Conductores"
      rows={rows}
      columns={columns}
      filters={filters}
      placeholder="Nombre, transportista, teléfono…"
      date={renewalDate}
      empty={<Empty title="Sin conductores en esta vista" />}
    />
  )
}

export function Directory({ fleet }: { fleet: boolean }) {
  const { state: s, params, path, go } = useApp()
  const [create, setCreate] = useState(false)
  const group = fleet ? 'remolques' : 'colaboradores'
  const items: Resource[] = fleet ? s.vehicles : s.drivers
  const active = items.filter((i) => !i.archived)
  const groups = {
    todos: active,
    [group]: active.filter((i) => (isVehicle(i) ? i.type === 'trailer' : !!i.carrier)),
    atencion: active.filter(
      (i) => !renewalDate(i) || dayDiff(renewalDate(i), s.today) <= 30 || (isVehicle(i) && attention(i)),
    ),
    calendario: active,
    archivo: items.filter((i) => i.archived),
  }
  const value = params.get('seccion') ?? 'todos'
  const key = Object.hasOwn(groups, value) ? value : 'todos'
  const label = fleet ? 'Flota' : 'Conductores'
  const rows = groups[key]
  const tabs = [
    ['todos', 'Todos · ' + groups.todos.length],
    [group, (fleet ? 'Remolques' : 'Colaboradores') + ' · ' + groups[group].length],
    [
      'calendario',
      <>
        <CalendarDays />
        Calendario
      </>,
    ],
    ['atencion', (fleet ? 'Revisar' : 'Por renovar') + ' · ' + groups.atencion.length],
    ...(groups.archivo.length ? [['archivo', 'Archivo · ' + groups.archivo.length] as const] : []),
  ] as const
  return (
    <div className="page rf-page rf-directory">
      <PageHeader
        title={label}
        actions={
          <Button variant="primary" onClick={() => setCreate(true)}>
            <Plus />
            {fleet ? 'Nuevo vehículo' : 'Nuevo conductor'}
          </Button>
        }
      />
      <Tabs
        active={key}
        items={tabs}
        label={'Vistas de ' + label}
        onChange={(v) => go(path + (v === 'todos' ? '' : '?seccion=' + v))}
      />
      {key === 'atencion' && (
        <p className="muted">
          {fleet
            ? 'Documentos que vencen en 30 días y revisiones en los próximos 1.000 km.'
            : 'Permisos y CAP vencidos o que vencen en los próximos 30 días.'}
        </p>
      )}
      {key === 'calendario' ? (
        <Agenda items={rows} fleet={fleet} />
      ) : fleet ? (
        <VehicleList rows={rows.filter(isVehicle)} />
      ) : (
        <PeopleList rows={rows.filter((i): i is Driver => !isVehicle(i))} />
      )}
      {create && (
        <ProfileEditor
          fleet={fleet}
          external={key === 'colaboradores'}
          trailer={key === 'remolques'}
          close={() => setCreate(false)}
          onSaved={(id) => {
            setCreate(false)
            go(path + '/' + id)
          }}
        />
      )}
    </div>
  )
}
