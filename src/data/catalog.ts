import { places, barcelonaRound } from '@/geo/places'
import { addDays } from '@/core/format'
import type { Address, Client, Driver, Vehicle, VehicleType } from '@/core/model'

export const serial = (n: number) => String(n).padStart(2, '0')
const business = [
  'Lumbre Hogar',
  'Marea Equipamiento',
  'Nexora Papel',
  'Terracota Sur',
  'Boreal Embalajes',
  'Boscana Retail',
  'Cerámica Mistral',
  'Hilo del Este',
  'Envases Cobalto',
  'Linar Iluminación',
  'Pliegue Estudio',
  'Vallfer Herramientas',
  'Brío Envíos',
  'Senda Textil',
  'Modulart Contract',
  'Suministros Alerce',
  'Madera Clavel',
  'Orilla Espacios',
  'Menaje Calma',
  'Módena Acabados',
  'Nébula Tecno',
  'Fusta Naranja',
  'Alboro Materiales',
  'Ribera Bolsas',
  'Papelería Volta',
  'Puerta Olivo',
  'Luz del Duero',
  'Hedra Plásticos',
]
const firstNames = [
  'Hugo',
  'Alba',
  'Iván',
  'Sergio',
  'Noa',
  'Roger',
  'Claudia',
  'Mateo',
  'Celia',
  'Raúl',
  'Óscar',
  'Isabel',
  'Olga',
  'Pau',
  'Núria',
  'Enzo',
  'Elena',
  'Nadia',
  'Bruno',
  'Gael',
  'Teresa',
  'Marcos',
  'Martina',
  'Samuel',
  'Ana',
  'Alex',
  'Nil',
  'Lucas',
  'Silvia',
  'Andrés',
  'Vega',
  'Miguel',
  'Diana',
  'Alan',
  'Aitana',
  'Mario',
  'Elsa',
  'Rubén',
  'José',
  'Lucía',
  'Aroa',
]
const surnames = [
  'Rueda',
  'Miró',
  'Nadal',
  'Pardo',
  'Llorens',
  'Benet',
  'Cortés',
  'Montero',
  'Vera',
  'Blanco',
  'Acosta',
  'Estrada',
  'Riera',
  'Molina',
  'Carrasco',
  'Roca',
  'Puente',
  'Vidal',
  'Ríos',
  'Soto',
  'Ruiz',
  'Gil',
  'Ros',
  'Luque',
  'Marín',
  'Ferrer',
  'Alba',
  'Campos',
  'Miret',
  'Lara',
  'León',
  'Moya',
  'Paz',
  'Flores',
  'Marqués',
  'Campos',
  'Ribas',
  'Gimeno',
  'Rey',
  'Tejada',
  'Beltrán',
  'Canet',
]
export const person = (n: number) =>
  firstNames[n % firstNames.length] + ' ' + surnames[n % surnames.length]
const phone = (n: number) =>
  '+34 000 ' +
  String(100 + n).padStart(3, '0') +
  ' ' +
  String(113 + n * 3)
    .padStart(3, '0')
    .slice(-3)
const names = ['Plataforma', 'Almacén', 'Centro logístico', 'Depósito', 'Nave', 'Distribución']
const streets = [
  'Calle del Transporte',
  'Avenida de la Industria',
  'Calle de las Naves',
  'Ronda del Comercio',
  'Calle del Progreso',
  'Calle de la Estación',
  'Avenida del Parque',
]
const access = [
  'Entrar por la garita oeste y presentar la referencia.',
  'Circular en sentido único hasta la zona de carga.',
  'Llamar antes de acceder. Llevar chaleco reflectante.',
  'Aparcar frente a recepción. Esperar la señal verde.',
  'Usar el acceso sur para vehículos pesados.',
  'Presentar albarán en la primera ventanilla.',
  'Entrada por el lateral de la nave.',
]
export function catalog(today: string) {
  const addresses: Address[] = places.map((p, i) => ({
    ...p,
    id: 'CT-' + serial(i + 1),
    name: names[i % names.length] + ' ' + p.city,
    contact: person(i + 58),
    phone: phone(i + 42),
    street: streets[i % streets.length] + ', ' + (3 + (i % 45) * 2),
    dock: 'Muelle ' + ((i % 12) + 1),
    access: access[i % access.length],
    hours: i % 4 ? '06:00 – 20:00' : '05:00 – 22:00',
  }))
  addresses[0].name = 'Plataforma Zona Franca'
  addresses[1].name = 'Centro de Vallecas'
  addresses[2].name = 'Plataforma Plaza'
  addresses[3].name = 'Terminal del Turia'
  const stores = ['Tienda', 'Espacio', 'Estudio', 'Galería', 'Almacén']
  addresses.push(
    ...barcelonaRound.map((p, i) => ({
      ...p,
      id: 'BCN-' + serial(i + 1),
      name: stores[i % stores.length] + ' ' + p.district,
      street: p.street + ', ' + (8 + ((i * 17) % 90)),
      contact: person(i + 111),
      phone: phone(i + 180),
      dock: 'Recepción',
      access: [
        'Entregar por la puerta lateral. Preguntar por recepción.',
        'Zona de carga justo antes del cruce. Timbre 2.',
        'Entrada a pie por el patio interior.',
        'Dejar en mostrador y pedir firma al responsable.',
      ][i % 4],
      hours: '08:00 – 16:00',
    })),
  )
  const clients: Client[] = business.map((name, i) => ({
    id: 'CL-' + serial(i + 1),
    name,
    phone: phone(i + 14),
    contact: person(i + 133),
    email: 'logistica' + (i + 1) + '@tramo.example',
    taxId: 'B-00' + String(530171 + i * 17),
    rateKm: i === 1 ? 138 : 175 + (i % 7) * 4,
    paymentDays: [30, 45, 15, 30][i % 4],
    addressIds:
      i === 0
        ? [
            'CT-01',
            'CT-02',
            'CT-03',
            'CT-04',
            ...addresses.filter((a) => a.id.startsWith('BCN')).map((a) => a.id),
          ]
        : [addresses[(i * 3) % 94].id, addresses[(i * 3 + 1) % 94].id, addresses[(i * 3 + 2) % 94].id],
  }))
  const types: VehicleType[] = [
    'truck',
    'van',
    'rigid',
    'truck',
    'rigid',
    'truck',
    'truck',
    'rigid',
    'van',
    'truck',
    'rigid',
    'van',
    'truck',
    'rigid',
    'van',
    'truck',
    'rigid',
    'van',
    'truck',
    'van',
    'van',
    'rigid',
    'rigid',
    'truck',
    'van',
    'van',
    'rigid',
    'van',
    'rigid',
    'van',
    ...Array<VehicleType>(10).fill('trailer'),
  ]
  const bases = [
    0, 0, 1, 0, 3, 1, 3, 2, 1, 0, 5, 0, 2, 2, 0, 0, 1, 1, 3, 0, 3, 3, 0, 1, 2, 0, 0, 1, 10, 4,
  ]
  const models = {
    truck: ['Volvo FH 460', 'Scania R 450', 'MAN TGX 18.480', 'Renault T 480'],
    van: ['Mercedes-Benz Sprinter', 'Ford Transit', 'Renault Master', 'Iveco Daily'],
    rigid: ['DAF LF 290', 'MAN TGM 18.320', 'Volvo FL 280', 'Iveco Eurocargo'],
    trailer: ['Schmitz S.CS', 'Krone Profi Liner', 'LeciTrailer LTP', 'Kögel Cargo'],
  }
  const specs = {
    truck: [24000, 90, 33, 40000, 30.5, 43],
    rigid: [8500, 43, 17, 18000, 22, 32],
    van: [1150, 13, 4, 3500, 9.3, 17],
    trailer: [24500, 92, 33, 36000, 0, 7],
  }
  const drivers: Driver[] = Array.from({ length: 38 }, (_, i) => {
    const type = types[i] ?? 'truck'
    const license = type === 'van' ? 'B' : type === 'rigid' ? 'C' : 'C+E'
    return {
      id: 'D-' + serial(i + 1),
      name: person(i),
      email: 'ruta' + (i + 1) + '@tramo.example',
      phone: phone(i),
      license,
      licenseUntil: addDays(today, i === 4 ? 8 : 110 + i * 8),
      capUntil: license === 'B' ? undefined : addDays(today, i === 13 ? 14 : 145 + i * 7),
      hourly: type === 'van' ? 1930 : i > 29 ? 3100 : 2430,
      base: addresses[bases[i] ?? 0].id,
      carrier: i >= 30 ? ['Rutas Loma', 'Portes Azules', 'Autónomo', 'Nexo Cargo'][i % 4] : undefined,
      absences:
        i === 27 || i === 28
          ? [{ start: addDays(today, -1), end: addDays(today, 5), reason: 'Vacaciones' }]
          : i % 7 === 1
            ? [{ start: addDays(today, 5), end: addDays(today, 8), reason: 'Descanso' }]
            : [],
    }
  })
  const vehicles: Vehicle[] = types.map((type, i) => {
    const [kg, m3, pallets, mma, liters100, costKm] = specs[type]
    const odometer = 32100 + ((i * 18341 + 106880) % 291500)
    const equipment = type === 'van' ? ['Carretilla'] : ['Carretilla', 'Trampilla']
    if (i % 3 === 0 || i === 12 || i === 31) equipment.push('Frío')
    if (type === 'trailer') equipment.push('Lona lateral')
    return {
      id: 'V-' + serial(i + 1),
      plate:
        (type === 'trailer' ? 'R ' : '') +
        (1900 + ((i * 731 + 2618) % 7999)) +
        ' ' +
        ['MTZ', 'LVB', 'NRH', 'KCS', 'MFD', 'LDX', 'NLC', 'MBR'][i % 8],
      type,
      model: models[type][i % 4],
      status: i === 29 ? 'workshop' : 'available',
      kg,
      m3,
      pallets,
      mma,
      liters100,
      costKm,
      driverId: i < 30 ? drivers[i].id : undefined,
      base: addresses[bases[i] ?? 0].id,
      odometer,
      itv: addDays(today, i === 8 ? 4 : 93 + i * 5),
      insurance: addDays(today, i === 16 ? 12 : 82 + i * 4),
      nextService: odometer + (i % 6 === 0 ? 920 : 4200 + i * 217),
      equipment,
      inspections: [
        {
          date: addDays(today, -12 - (i % 8)),
          text: 'Neumáticos y frenos revisados',
          cost: 12000 + i * 123,
          odometer: odometer - 2400,
        },
        {
          date: addDays(today, -48 - (i % 9)),
          text: type === 'trailer' ? 'Reparación de lona' : 'Cambio de aceite y filtros',
          cost: 21000 + i * 141,
          odometer: odometer - 8170,
        },
      ],
    }
  })
  return { addresses, clients, drivers, vehicles }
}
