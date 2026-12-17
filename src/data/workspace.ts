import { get, set, update } from 'idb-keyval'
import type { State, Change } from '@/core/model'
import { seed } from './seed'
import { ink } from './ink'

const key = 'tramo.workspace.1'
type RecordData = { id: string; data: State }
export type Repository = {
  read: () => Promise<RecordData | undefined>
  write: (next: RecordData, previous: string | undefined) => Promise<void>
}
function pack(data: State) {
  // Synthetic pen strokes are immutable assets. Avoid serialising the same PNG hundreds of times.
  const orders = data.orders.map((o) =>
    o.proofs.length
      ? {
          ...o,
          proofs: o.proofs.map((p) => {
            const index = ink.indexOf(p.signature)
            return index < 0 ? p : { ...p, signature: 'ink:' + index }
          }),
        }
      : o,
  )
  return { ...data, orders }
}
function unpack(data: State) {
  for (const order of data.orders)
    for (const p of order.proofs)
      if (p.signature.startsWith('ink:')) p.signature = ink[Number(p.signature.slice(4))] ?? ''
  return data
}
class ConcurrentWrite extends Error {}
function safeWrite(current: RecordData | undefined, next: RecordData, previous?: string) {
  if (current && current.id !== previous)
    throw new ConcurrentWrite(
      'Otra pestaña guardó cambios antes. Revisa la versión actual e inténtalo otra vez.',
    )
  return next
}
const indexed: Repository = {
  read: () => get(key),
  write: async (next, previous) => {
    if (!previous) await set(key, next)
    else await update(key, (old: RecordData | undefined) => safeWrite(old, next, previous))
  },
}
const fallback: Repository = {
  read: async () => JSON.parse(localStorage.getItem(key) ?? 'null') ?? undefined,
  write: async (next, previous) =>
    localStorage.setItem(
      key,
      JSON.stringify(safeWrite(JSON.parse(localStorage.getItem(key) ?? 'null'), next, previous)),
    ),
}
export async function openWorkspace() {
  let repo = indexed,
    record: RecordData | undefined
  try {
    record = await repo.read()
  } catch {
    repo = fallback
    record = await repo.read()
  }
  if (!record) {
    const data = seed()
    record = { id: crypto.randomUUID(), data: pack(data) }
    try {
      await repo.write(record, undefined)
    } catch {
      repo = fallback
      await repo.write(record, undefined)
    }
  }
  return new Workspace(repo, { ...record, data: unpack(record.data) })
}
export class Workspace {
  private listeners = new Set<() => void>()
  private channel =
    typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined'
      ? new BroadcastChannel(key)
      : null
  private save = Promise.resolve()
  private generation = 0
  private repo: Repository
  private record: RecordData
  listenErrors(fn: (message: string) => void) {
    const old = this.onError
    this.onError = fn
    return () => {
      this.onError = old
    }
  }
  private onError = (message: string) => {
    console.error(message)
  }
  constructor(repo: Repository, record: RecordData) {
    this.repo = repo
    this.record = record
    if (this.channel)
      this.channel.onmessage = () => {
        void this.save
          .then(() => this.refresh())
          .catch(() => this.onError('No se pudieron leer los cambios en esta pestaña.'))
      }
  }
  private emit() {
    for (const fn of this.listeners) fn()
  }
  private async refresh() {
    const snapshot = this.record.id
    const latest = await this.repo.read()
    if (this.record.id !== snapshot || !latest || snapshot === latest.id) return
    this.record = { ...latest, data: unpack(latest.data) }
    this.emit()
  }
  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => {
      this.listeners.delete(fn)
    }
  }
  snapshot = () => this.record.data
  flush = () => this.save
  change = (fn: Change) => {
    const copy = structuredClone(this.record.data)
    fn(copy)
    this.replace(copy)
  }
  replace = (data: State) => {
    const previous = this.record.id
    const next = { id: crypto.randomUUID(), data }
    const gen = this.generation
    this.record = next
    this.emit()
    this.save = this.save.then(async () => {
      if (gen !== this.generation) return
      try {
        await this.repo.write({ id: next.id, data: pack(next.data) }, previous)
        this.channel?.postMessage(next.id)
      } catch (error) {
        this.generation++
        this.onError(
          error instanceof ConcurrentWrite
            ? error.message
            : 'No se pudo guardar. Se recuperará el último estado guardado. Comprueba el espacio del navegador.',
        )
        await this.refresh().catch(() => this.onError('No se ha podido leer el almacenamiento local.'))
      }
    })
  }
}
