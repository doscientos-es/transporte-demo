import { useState, type ReactNode } from 'react'
import { SearchField } from '@doscientos/ui/search-field'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@doscientos/ui/table'
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  Filter,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { downloadCsv, norm } from '@/core/format'
import { useApp } from '@/core/app'
import { Button, Empty, Field, IconButton, Modal, Status } from './index'
import './records.css'

export type Column<T> = {
  key: string
  label: string
  value: (row: T) => string | number
  render?: (row: T) => ReactNode
  right?: boolean
  hidden?: boolean
  fixed?: boolean
}
export type FilterDef<T> = {
  key: string
  label: string
  value: (row: T) => string
  options?: { value: string; label: string }[]
}
interface RecordsProps<T> {
  name: string
  rows: T[]
  columns: Column<T>[]
  onRow?: (row: T) => void
  search?: (row: T) => string
  placeholder?: string
  filters?: FilterDef<T>[]
  date?: (row: T) => string
  actions?: ReactNode
  bulk?: (rows: T[], clear: () => void) => ReactNode
  mobile?: (row: T) => ReactNode
  empty?: ReactNode
  pageSize?: number
  initialSort?: string
  descending?: boolean
}
type View = { name: string; query: string; hidden: string[] }
function readLocal<T>(key: string, fallback: T): T {
  try {
    const item = JSON.parse(localStorage.getItem(key) ?? 'null')
    return Array.isArray(item) ? (item as T) : fallback
  } catch {
    return fallback
  }
}
const collate = new Intl.Collator('es', { numeric: true, sensitivity: 'base' })
export function Records<T extends { id: string }>(props: RecordsProps<T>) {
  const { session } = useApp()
  const key = ['tramo.ui', session.role, session.clientId ?? session.driverId ?? '', props.name].join(
    '.',
  )
  return <RecordList key={key} {...props} storage={key} />
}
function RecordList<T extends { id: string }>({
  storage,
  name,
  rows,
  columns,
  onRow,
  search,
  placeholder = 'Buscar…',
  filters = [],
  date,
  actions,
  bulk,
  mobile,
  empty,
  pageSize = 12,
  initialSort,
  descending = false,
}: RecordsProps<T> & { storage: string }) {
  const { go, params, path, notify } = useApp()
  const defaults = columns.filter((c) => c.hidden).map((c) => c.key)
  const [hidden, setHidden] = useState<string[]>(() => readLocal(storage, defaults))
  const [views, setViews] = useState<View[]>(() => readLocal(storage + '.views', []))
  const [view, setView] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [dialog, setDialog] = useState<'filters' | 'columns' | 'views' | null>(null)
  const [draft, setDraft] = useState(new URLSearchParams())
  const [filterError, setFilterError] = useState('')
  const q = params.get('q') ?? ''
  const sort = columns.find((c) => c.key === (params.get('ordenar') ?? initialSort))
  const desc = params.has('sentido') ? params.get('sentido') === 'desc' : descending
  const from = date ? params.get('desde') : '',
    until = date ? params.get('hasta') : ''
  const activeFilters = filters.filter((f) => params.get(f.key))
  const count = activeFilters.length + Number(!!from) + Number(!!until)
  const options = (filter: FilterDef<T>) =>
    filter.options ??
    Array.from(new Set(rows.map(filter.value).filter(Boolean)))
      .sort(collate.compare)
      .map((value) => ({ value, label: value }))
  const words = norm(q).split(/\s+/).filter(Boolean)
  const filtered = rows.filter((r) => {
    if (activeFilters.some((f) => f.value(r) !== params.get(f.key))) return false
    if (date && ((from && date(r) < from) || (until && date(r) > until))) return false
    if (!words.length) return true
    const text = norm([r.id, search?.(r), ...columns.map((c) => c.value(r))].join(' '))
    return words.every((w) => text.includes(w))
  })
  if (sort)
    filtered.sort((a, b) => {
      const x = sort.value(a),
        y = sort.value(b)
      return (
        (desc ? -1 : 1) *
        (typeof x === 'number' && typeof y === 'number' ? x - y : collate.compare(String(x), String(y)))
      )
    })
  const chosen = filtered.filter((r) => selected.includes(r.id))
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const page = Math.min(pages, Math.max(1, parseInt(params.get('pagina') ?? '1', 10) || 1))
  const start = (page - 1) * pageSize,
    displayed = filtered.slice(start, start + pageSize)
  const visible = columns.filter((c, i) => !i || c.fixed || !hidden.includes(c.key))
  const save = (key: string, value: unknown) => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      notify('No se pudo recordar esta preferencia.', 'error')
    }
  }
  function changeColumns(next: string[]) {
    setHidden(next)
    save(storage, next)
  }
  function apply(next: URLSearchParams, replace = false, keepPage = false) {
    if (!keepPage) next.delete('pagina')
    go(path + (next.size ? '?' + next.toString() : ''), replace)
    setDialog(null)
  }
  function patch(changes: Record<string, string>, replace = false) {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes))
      if (value) next.set(key, value)
      else next.delete(key)
    apply(next, replace, 'pagina' in changes)
  }
  function clear() {
    const next = new URLSearchParams(params)
    for (const key of [
      'q',
      'desde',
      'hasta',
      'ordenar',
      'sentido',
      'pagina',
      ...filters.map((f) => f.key),
    ])
      next.delete(key)
    setSelected([])
    apply(next)
  }
  function updateDraft(key: string, value: string) {
    const next = new URLSearchParams(draft)
    if (value) next.set(key, value)
    else next.delete(key)
    setDraft(next)
    setFilterError('')
  }
  function toggle(row: T) {
    setSelected((ids) => (ids.includes(row.id) ? ids.filter((id) => id !== row.id) : [...ids, row.id]))
  }
  function exportRows(data: T[]) {
    downloadCsv(name, [
      columns.map((c) => c.label),
      ...data.map((row) => columns.map((c) => c.value(row))),
    ])
    notify(data.length + ' registros exportados')
  }
  const check = (row: T) => (
    <input
      type="checkbox"
      aria-label={'Seleccionar ' + row.id}
      checked={selected.includes(row.id)}
      onChange={() => toggle(row)}
    />
  )
  const selectPage = (
    <input
      aria-label="Seleccionar toda la página"
      type="checkbox"
      checked={!!displayed.length && displayed.every((r) => selected.includes(r.id))}
      onChange={(e) => {
        const others = selected.filter((id) => !displayed.some((r) => r.id === id))
        setSelected(e.target.checked ? others.concat(displayed.map((r) => r.id)) : others)
      }}
    />
  )
  const colContent = (c: Column<T>, row: T) => (c.render ? c.render(row) : c.value(row))
  function changeSort(key: string) {
    patch({ ordenar: key, sentido: sort?.key === key ? (desc ? 'asc' : 'desc') : 'asc' })
  }
  return (
    <section className="panel records" aria-label={name}>
      <div className="records-tools">
        <SearchField
          aria-label={'Buscar en ' + name}
          value={q}
          placeholder={placeholder}
          clearLabel="Borrar búsqueda"
          className="records-search"
          onChange={(v) => patch({ q: v }, true)}
        />
        <div className="actions records-config">
          <Button
            onClick={() => {
              setFilterError('')
              setDraft(new URLSearchParams(params))
              setDialog('filters')
            }}
          >
            <Filter />
            Filtros{count > 0 ? ' · ' + count : ''}
          </Button>
          {actions}
          <div className="flex items-center ml-auto">
            <IconButton label="Vistas guardadas" onClick={() => setDialog('views')}>
              <Bookmark />
            </IconButton>
            <IconButton label="Columnas" onClick={() => setDialog('columns')}>
              <Columns3 className={hidden.join() !== defaults.join() ? 'text-primary' : ''} />
            </IconButton>
            <IconButton
              label={chosen.length ? 'Exportar selección en CSV' : 'Exportar resultados en CSV'}
              disabled={!filtered.length}
              onClick={() => exportRows(chosen.length ? chosen : filtered)}
            >
              <Download />
            </IconButton>
          </div>
        </div>
      </div>
      {!!(count || q || sort) && (
        <div className="record-filters">
          {activeFilters.map((f) => (
            <button
              type="button"
              className="filter-x"
              key={f.key}
              onClick={() => patch({ [f.key]: '' })}
            >
              {f.label} ·{' '}
              {options(f).find((o) => o.value === params.get(f.key))?.label ?? params.get(f.key)} ×
            </button>
          ))}
          {from && (
            <button type="button" className="filter-x" onClick={() => patch({ desde: '' })}>
              Desde {from.split('-').reverse().join('/')} ×
            </button>
          )}
          {until && (
            <button type="button" className="filter-x" onClick={() => patch({ hasta: '' })}>
              Hasta {until.split('-').reverse().join('/')} ×
            </button>
          )}
          {sort && !visible.includes(sort) && (
            <Status>
              Orden por {sort.label} {desc ? '↓' : '↑'}
            </Status>
          )}
          {(q || count > 0 || params.has('ordenar')) && (
            <button type="button" className="link" onClick={clear}>
              <RotateCcw size={14} />
              Limpiar filtros
            </button>
          )}
        </div>
      )}
      {bulk && chosen.length > 0 && (
        <div className="records-bulk actions">
          <strong>{chosen.length} seleccionados</strong>
          {bulk(chosen, () => setSelected([]))}
          {chosen.length < filtered.length && (
            <button
              className="link"
              type="button"
              onClick={() => setSelected(filtered.map((r) => r.id))}
            >
              Seleccionar los {filtered.length}
            </button>
          )}
          <button type="button" className="link" onClick={() => setSelected([])}>
            Quitar selección
          </button>
        </div>
      )}
      {!filtered.length ? (
        q || count ? (
          <Empty
            title="Sin coincidencias"
            description="Prueba con otra referencia o amplía la búsqueda."
            action={<Button onClick={clear}>Limpiar filtros</Button>}
          />
        ) : (
          (empty ?? (
            <Empty title="Sin registros" description="Aquí aparecerán los próximos movimientos." />
          ))
        )
      ) : (
        <>
          <Table
            aria-label={name}
            containerClassName="records-grid"
            className="records-table"
            density="comfortable"
          >
            <TableHeader>
              <TableRow>
                {bulk && <TableHead className="select-col">{selectPage}</TableHead>}
                {visible.map((c) => (
                  <TableHead
                    key={c.key}
                    aria-sort={sort === c ? (desc ? 'descending' : 'ascending') : 'none'}
                    className={c.right ? 'tr-number' : ''}
                  >
                    <button type="button" onClick={() => changeSort(c.key)}>
                      {c.label}
                      {sort === c && (desc ? <ArrowDown size={13} /> : <ArrowUp size={13} />)}
                    </button>
                  </TableHead>
                ))}
                {onRow && (
                  <TableHead>
                    <span className="sr-only">Detalle</span>
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {displayed.map((row) => (
                <TableRow
                  key={row.id}
                  data-selected={selected.includes(row.id) || undefined}
                  data-open={!!onRow || undefined}
                  onClick={
                    onRow
                      ? (e) => {
                          if (!(e.target as Element).closest('input,button,select,a,textarea,label'))
                            onRow(row)
                        }
                      : undefined
                  }
                >
                  {bulk && <TableCell className="select-col">{check(row)}</TableCell>}
                  {visible.map((c, i) => (
                    <TableCell key={c.key} className={c.right ? 'tr-number' : ''}>
                      {i === 0 && onRow ? (
                        <button
                          type="button"
                          className="record-main"
                          aria-label={'Abrir ' + row.id}
                          onClick={() => onRow(row)}
                        >
                          {colContent(c, row)}
                        </button>
                      ) : (
                        colContent(c, row)
                      )}
                    </TableCell>
                  ))}
                  {onRow && (
                    <TableCell className="record-next">
                      <ChevronRight size={15} />
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <div className="records-mobile">
            {bulk && (
              <label className="p-3 flex items-center gap-2 text-sm">
                {selectPage} Seleccionar esta página
              </label>
            )}
            {displayed.map((row) => {
              const content = mobile ? (
                mobile(row)
              ) : (
                <span className="record-card">
                  {visible.map((c, i) => (
                    <span key={c.key}>
                      {i > 0 && <small>{c.label}</small>}
                      <span>{colContent(c, row)}</span>
                    </span>
                  ))}
                </span>
              )
              return (
                <div key={row.id} className="record-mobile-row">
                  {bulk && check(row)}
                  {onRow ? (
                    <button
                      type="button"
                      className="record-open"
                      aria-label={'Abrir ' + row.id}
                      onClick={() => onRow(row)}
                    >
                      <span>{content}</span>
                      <ChevronRight size={16} />
                    </button>
                  ) : (
                    <div className="record-open">{content}</div>
                  )}
                </div>
              )
            })}
          </div>
        </>
      )}
      <div className="records-pages">
        <span aria-live="polite">
          {filtered.length ? start + 1 + '–' + (start + displayed.length) + ' de ' : ''}
          {filtered.length} {filtered.length === 1 ? 'registro' : 'registros'}
        </span>
        {pages > 1 && (
          <div className="flex items-center gap-1">
            <IconButton
              label="Página anterior"
              onClick={() => patch({ pagina: String(page - 1) })}
              disabled={page === 1}
            >
              <ChevronLeft />
            </IconButton>
            <span>
              {page} / {pages}
            </span>
            <IconButton
              label="Página siguiente"
              onClick={() => patch({ pagina: String(page + 1) })}
              disabled={page === pages}
            >
              <ChevronRight />
            </IconButton>
          </div>
        )}
      </div>
      {dialog === 'filters' && (
        <Modal title="Filtrar y ordenar" onClose={() => setDialog(null)}>
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault()
              if ((draft.get('desde') ?? '') > (draft.get('hasta') || '9999')) {
                setFilterError('La fecha inicial debe ser anterior o igual a la final.')
                return
              }
              apply(draft)
            }}
          >
            {filters.map((f) => (
              <Field key={f.key} label={f.label}>
                <select
                  value={draft.get(f.key) ?? ''}
                  onChange={(e) => updateDraft(f.key, e.target.value)}
                >
                  <option value="">Todos</option>
                  {options(f).map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </Field>
            ))}
            {date && (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Desde">
                  <input
                    type="date"
                    value={draft.get('desde') ?? ''}
                    onChange={(e) => updateDraft('desde', e.target.value)}
                  />
                </Field>
                <Field label="Hasta">
                  <input
                    type="date"
                    value={draft.get('hasta') ?? ''}
                    onChange={(e) => updateDraft('hasta', e.target.value)}
                  />
                </Field>
              </div>
            )}
            {filterError && (
              <span role="alert" className="text-destructive">
                {filterError}
              </span>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Ordenar por">
                <select
                  value={draft.get('ordenar') ?? initialSort ?? ''}
                  onChange={(e) => updateDraft('ordenar', e.target.value)}
                >
                  <option value="">Orden original</option>
                  {columns.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Orden">
                <select
                  value={draft.get('sentido') ?? (descending ? 'desc' : 'asc')}
                  onChange={(e) => updateDraft('sentido', e.target.value)}
                >
                  <option value="asc">Ascendente</option>
                  <option value="desc">Descendente</option>
                </select>
              </Field>
            </div>
            <div className="actions justify-end">
              <Button onClick={clear}>Quitar filtros</Button>
              <Button type="submit" variant="primary">
                Aplicar filtros
              </Button>
            </div>
          </form>
        </Modal>
      )}
      {dialog === 'columns' && (
        <Modal title="Columnas visibles" onClose={() => setDialog(null)}>
          {columns.map((c, i) => (
            <label key={c.key} className="record-column">
              <input
                type="checkbox"
                disabled={!i || c.fixed}
                checked={visible.includes(c)}
                onChange={(e) =>
                  changeColumns(
                    e.target.checked ? hidden.filter((x) => x !== c.key) : [...hidden, c.key],
                  )
                }
              />
              {c.label}
            </label>
          ))}
          <p className="muted text-xs my-3">
            El CSV incluye todas las columnas disponibles para tu perfil.
          </p>
          <div className="actions justify-end">
            <Button onClick={() => changeColumns(defaults)}>Restablecer columnas</Button>
            <Button variant="primary" onClick={() => setDialog(null)}>
              Listo
            </Button>
          </div>
        </Modal>
      )}
      {dialog === 'views' && (
        <Modal title="Vistas guardadas" onClose={() => setDialog(null)}>
          <form
            className="grid gap-3 mb-4"
            onSubmit={(e) => {
              e.preventDefault()
              if (!view.trim()) return
              const next = [
                { name: view.trim(), query: params.toString(), hidden },
                ...views.filter((x) => x.name !== view.trim()),
              ]
              save(storage + '.views', next)
              setViews(next)
              setView('')
              notify('Vista guardada')
            }}
          >
            <Field label="Nombre de la vista actual">
              <input
                required
                value={view}
                maxLength={54}
                onChange={(e) => setView(e.target.value)}
                placeholder="Ej. Entregas de esta semana"
              />
            </Field>
            <Button type="submit" disabled={!view.trim()} variant="primary">
              {views.some((v) => v.name === view.trim()) ? 'Actualizar vista' : 'Guardar vista'}
            </Button>
          </form>
          {views.map((v) => (
            <div key={v.name} className="flex items-center gap-2 justify-between py-1">
              <button
                className="link"
                type="button"
                onClick={() => {
                  changeColumns(v.hidden)
                  apply(new URLSearchParams(v.query), false, true)
                }}
              >
                {v.name}
              </button>
              <IconButton
                label={'Borrar vista ' + v.name}
                onClick={() => {
                  const next = views.filter((x) => x.name !== v.name)
                  save(storage + '.views', next)
                  setViews(next)
                }}
              >
                <Trash2 />
              </IconButton>
            </div>
          ))}
        </Modal>
      )}
    </section>
  )
}
