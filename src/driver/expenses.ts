import { uid } from '@/core/format'
import { categories, type Expense, type State } from '@/core/model'
import { ownRoute, validOdometer } from './duty'

export const expenseStates = {
  pending: { label: 'En revisión', tone: 'amber' },
  approved: { label: 'Aprobado', tone: 'green' },
  rejected: { label: 'Rechazado', tone: 'red' },
  reimbursed: { label: 'Reembolsado', tone: 'blue' },
} as const

export interface ExpenseInput {
  routeId: string
  orderId?: string
  category: Expense['category']
  description: string
  amount: string
  date: string
  receipt?: string
  liters: string
  odometer: string
  fullTank: boolean
}

/** Un importe con dos decimales como máximo. Evita redondeos y separadores de miles ambiguos. */
export function cents(text: string) {
  const match = /^(\d{1,7})(?:[,.](\d{1,2}))?$/.exec(text.trim())
  if (!match) return 0
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
}

export function asLiters(text: string) {
  if (!/^\d{1,4}(?:[.,]\d{1,3})?$/.test(text.trim())) return 0
  return Number(text.trim().replace(',', '.'))
}

export function recordExpense(s: State, driverId: string, input: ExpenseInput) {
  const route = ownRoute(s, driverId, input.routeId)
  const vehicle = s.vehicles.find((v) => v.id === route.vehicleId)
  if (!vehicle || route.date > s.today)
    throw new Error('Elige una ruta disponible para registrar el gasto.')
  if (input.orderId && !route.stops.some((stop) => stop.orderId === input.orderId))
    throw new Error('El gasto pertenece a otro envío. Comprueba la ruta.')
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(input.date) ||
    input.date < route.date ||
    input.date > s.today ||
    !Number.isFinite(Date.parse(input.date)) ||
    new Date(input.date).toISOString().slice(0, 10) !== input.date
  )
    throw new Error('La fecha debe estar entre el día de la ruta y hoy.')
  if (!categories.includes(input.category)) throw new Error('Indica el tipo de gasto.')
  if (!input.description.trim()) throw new Error('Indica dónde o para qué se hizo el gasto.')
  const amount = cents(input.amount)
  if (!amount) throw new Error('Escribe un importe positivo, por ejemplo 35,90.')
  const expense: Expense = {
    id: uid('GA'),
    category: input.category,
    driverId,
    vehicleId: vehicle.id,
    routeId: route.id,
    orderId: input.orderId || undefined,
    date: input.date,
    amount,
    description: input.description.trim(),
    status: 'pending',
    receipt: input.receipt,
  }
  if (input.category === 'Combustible') {
    const liters = asLiters(input.liters)
    if (!liters) throw new Error('Indica cuántos litros has repostado.')
    const reading = input.odometer.trim()
    const odometer = Number(reading)
    const minimum = route.date === s.today ? vehicle.odometer : 0
    if ((reading || input.fullTank) && (!reading || !validOdometer(odometer, minimum)))
      throw new Error('Comprueba el kilometraje del repostaje.')
    if (route.date < s.today && reading && odometer > vehicle.odometer)
      throw new Error('La lectura de otra fecha no puede superar el kilometraje actual.')
    expense.liters = liters
    expense.fullTank = input.fullTank
    if (reading) {
      expense.odometer = odometer
      if (route.date === s.today) vehicle.odometer = odometer
    }
  }
  s.expenses.unshift(expense)
}
