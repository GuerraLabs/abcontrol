// Datos ficticios para un taller de prueba.
// Uso, desde la raíz del proyecto:  npx tsx scripts/seed-demo-taller.ts [correo-del-administrador]
import 'dotenv/config'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/client'

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) })
const EMAIL = process.argv[2] ?? 'admin@admin.com'

// Offsets are days from today, hours are Guatemala time (UTC-6).
const today = new Date(Date.now() - 6 * 3600_000)
const day = (offset: number, hour = 9) =>
  new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + offset, hour + 6))
// The next free number after the highest one in use, so existing documents are never repeated.
const nextNumber = (values: (string | null)[], prefix: string, first: number) =>
  values.reduce((n, v) => (v?.startsWith(prefix) ? Math.max(n, (Number(v.slice(prefix.length)) || 0) + 1) : n), first)
const round = (n: number) => Math.round(n * 100) / 100

const customersData: [string, string, string, string?][] = [
  ['Carlos Méndez López', '5512-0143', 'Zona 10, Ciudad de Guatemala'],
  ['María Fernanda Castillo', '4478-0221', 'Zona 15, Ciudad de Guatemala'],
  ['José Antonio Ramírez', '3390-0312', 'Mixco, Guatemala'],
  ['Ana Lucía Morales', '5820-0457', 'Villa Nueva, Guatemala'],
  ['Luis Fernando Herrera', '4015-0538', 'Zona 7, Ciudad de Guatemala'],
  ['Gabriela Sofía Pineda', '5203-0619', 'Santa Catarina Pinula'],
  ['Jorge Mario Estrada', '3127-0724', 'San Lucas Sacatepéquez'],
  ['Claudia Patricia Orellana', '5749-0835', 'Zona 11, Ciudad de Guatemala'],
  ['Roberto Enrique Aguilar', '4662-0946', 'Antigua Guatemala'],
  ['Silvia Elizabeth Juárez', '5981-1057', 'Zona 1, Ciudad de Guatemala'],
  ['Transportes El Quetzal', '2440-1168', 'Calzada Aguilar Batres, Zona 12', 'Transportes El Quetzal, S.A.'],
  ['Distribuidora La Ceiba', '2385-1279', 'Zona 4 de Mixco', 'Distribuidora La Ceiba, S.A.'],
]

// customer index, make, model, year, plate, color, km, fuel, transmission, engine, body
const vehiclesData: [number, string, string, number, string, string, number, string, string, string, string][] = [
  [0, 'Toyota', 'Hilux', 2019, 'P-214FKT', 'Blanco', 112400, 'diesel', 'manual', '2.4', 'pickup'],
  [0, 'Toyota', 'Yaris', 2021, 'P-587GHN', 'Rojo', 48200, 'gasoline', 'automatic', '1.5', 'sedan'],
  [1, 'Mazda', 'CX-5', 2022, 'P-903HJL', 'Gris', 36800, 'gasoline', 'automatic', '2.5', 'suv'],
  [2, 'Nissan', 'Frontier', 2018, 'C-341BDM', 'Plata', 141900, 'diesel', 'manual', '2.5', 'pickup'],
  [3, 'Honda', 'Civic', 2020, 'P-128GBV', 'Negro', 67300, 'gasoline', 'automatic', '2.0', 'sedan'],
  [4, 'Mitsubishi', 'L200', 2021, 'P-776HCR', 'Azul', 73500, 'diesel', 'manual', '2.4', 'pickup'],
  [5, 'Hyundai', 'Tucson', 2023, 'P-452JDK', 'Blanco', 21400, 'gasoline', 'automatic', '2.0', 'suv'],
  [6, 'Kia', 'Sportage', 2019, 'P-665FQS', 'Gris', 88700, 'gasoline', 'automatic', '2.0', 'suv'],
  [6, 'Suzuki', 'Swift', 2017, 'P-019DLW', 'Amarillo', 96100, 'gasoline', 'manual', '1.2', 'hatchback'],
  [7, 'Toyota', 'Corolla', 2018, 'P-834FBX', 'Plata', 104600, 'gasoline', 'automatic', '1.8', 'sedan'],
  [8, 'Ford', 'Ranger', 2020, 'P-290GZT', 'Negro', 81200, 'diesel', 'automatic', '3.2', 'pickup'],
  [8, 'Volkswagen', 'Amarok', 2017, 'P-571DPG', 'Café', 127800, 'diesel', 'automatic', '2.0', 'pickup'],
  [9, 'Chevrolet', 'Spark', 2016, 'P-103CMN', 'Verde', 118300, 'gasoline', 'manual', '1.2', 'hatchback'],
  [10, 'Isuzu', 'D-Max', 2022, 'C-618BKP', 'Blanco', 64900, 'diesel', 'manual', '3.0', 'pickup'],
  [10, 'Toyota', 'Hiace', 2020, 'C-745BGR', 'Blanco', 156200, 'diesel', 'manual', '2.8', 'van'],
  [11, 'Hyundai', 'Accent', 2019, 'P-482FVD', 'Blanco', 92500, 'gasoline', 'manual', '1.6', 'sedan'],
  [11, 'Nissan', 'Versa', 2021, 'P-359HMS', 'Gris', 55700, 'gasoline', 'automatic', '1.6', 'sedan'],
  [3, 'Honda', 'CR-V', 2018, 'P-927FRJ', 'Rojo', 99400, 'gasoline', 'automatic', '2.4', 'suv'],
]

// key, part number, name, category, qty on hand, min, unit, cost, price, location, tags
type Part = [string, string | null, string, string, number, number, string, number, number, string, string[]]
const partsData: Part[] = [
  ['oilYaris', '90915-YZZF2', 'Filtro de aceite Toyota 90915-YZZF2', 'Filtros', 14, 6, 'pcs', 45, 75, 'A-01', ['Toyota', 'Corolla', 'Yaris']],
  ['oilHilux', '90915-YZZD3', 'Filtro de aceite Toyota 90915-YZZD3', 'Filtros', 9, 4, 'pcs', 70, 115, 'A-02', ['Toyota', 'Hilux', 'Hiace']],
  ['oilHonda', '15400-PLM-A02', 'Filtro de aceite Honda 15400-PLM-A02', 'Filtros', 11, 4, 'pcs', 55, 90, 'A-03', ['Honda', 'Civic', 'CR-V']],
  ['oilNissan', '15208-65F0A', 'Filtro de aceite Nissan 15208-65F0A', 'Filtros', 7, 4, 'pcs', 50, 85, 'A-04', ['Nissan', 'Versa']],
  ['oilHyundai', '26300-35505', 'Filtro de aceite Hyundai/Kia 26300-35505', 'Filtros', 12, 5, 'pcs', 48, 80, 'A-05', ['Hyundai', 'Kia', 'Accent', 'Tucson', 'Sportage']],
  ['oilMazda', 'PE01-14-302A', 'Filtro de aceite Mazda PE01-14-302A', 'Filtros', 3, 4, 'pcs', 65, 105, 'A-06', ['Mazda', 'CX-5']],
  ['airCorolla', '17801-0T030', 'Filtro de aire Toyota 17801-0T030', 'Filtros', 5, 2, 'pcs', 130, 215, 'A-10', ['Toyota', 'Corolla']],
  ['airHilux', '17801-0L040', 'Filtro de aire Toyota 17801-0L040', 'Filtros', 4, 2, 'pcs', 180, 295, 'A-11', ['Toyota', 'Hilux']],
  ['oil5w30', null, 'Aceite Mobil 1 5W-30 sintético', 'Lubricantes', 62, 20, 'l', 78, 115, 'B-01', ['Gasolina']],
  ['oil15w40', null, 'Aceite Shell Rimula R4 X 15W-40', 'Lubricantes', 85, 30, 'l', 42, 68, 'B-02', ['Diésel']],
  ['oil10w30', null, 'Aceite Castrol GTX 10W-30', 'Lubricantes', 40, 15, 'l', 45, 70, 'B-03', ['Gasolina']],
  ['atf', null, 'Aceite de transmisión Toyota ATF WS', 'Lubricantes', 16, 8, 'l', 90, 140, 'B-04', ['Toyota']],
  ['coolant', null, 'Refrigerante Prestone 50/50', 'Fluidos', 24, 10, 'l', 38, 62, 'B-10', []],
  ['brakeFluid', null, 'Líquido de frenos Bosch DOT 4 (500 ml)', 'Fluidos', 13, 6, 'pcs', 42, 75, 'B-11', []],
  ['padsHilux', '04465-0K360', 'Pastillas delanteras Toyota 04465-0K360', 'Frenos', 3, 2, 'jgo', 420, 650, 'C-01', ['Toyota', 'Hilux']],
  ['padsCorolla', '04465-02220', 'Pastillas delanteras Toyota 04465-02220', 'Frenos', 4, 2, 'jgo', 350, 550, 'C-02', ['Toyota', 'Corolla']],
  ['padsBrembo', null, 'Pastillas de freno Brembo (delanteras)', 'Frenos', 6, 3, 'jgo', 290, 480, 'C-03', []],
  ['sparkNgk', 'BKR6E-11', 'Bujía NGK BKR6E-11', 'Encendido', 32, 12, 'pcs', 18, 35, 'D-01', ['Suzuki', 'Chevrolet']],
  ['sparkIridium', 'ILZKAR7B11', 'Bujía NGK Iridium ILZKAR7B11', 'Encendido', 16, 8, 'pcs', 75, 125, 'D-02', ['Honda', 'Civic']],
  ['sparkDenso', 'K20HR-U11', 'Bujía Denso K20HR-U11', 'Encendido', 6, 8, 'pcs', 24, 45, 'D-03', ['Toyota', 'Nissan']],
  ['battery', null, 'Batería Bosch S4 12V 70Ah', 'Eléctrico', 4, 2, 'pcs', 780, 1150, 'E-01', []],
  ['wiper', null, 'Plumillas Bosch Aerotwin (par)', 'Accesorios', 9, 4, 'jgo', 120, 210, 'E-05', []],
  ['shock', null, 'Amortiguador delantero Monroe', 'Suspensión', 2, 4, 'pcs', 410, 650, 'F-01', []],
  ['belt', '6PK1230', 'Faja de accesorios Gates 6PK1230', 'Motor', 5, 2, 'pcs', 135, 230, 'F-05', []],
  ['tireMichelin', null, 'Llanta Michelin LTX Force 265/65 R17', 'Llantas', 8, 4, 'pcs', 1180, 1550, 'G-01', ['Hilux', 'Ranger', 'D-Max']],
  ['tireBridgestone', null, 'Llanta Bridgestone Dueler H/T 225/65 R17', 'Llantas', 4, 4, 'pcs', 890, 1200, 'G-02', ['CR-V', 'CX-5', 'Tucson']],
]

// days, vehicle index, title, type, status, technician, labor [desc, hours], parts [key, qty], payment
type Job = [number, number, string, string, string, number, [string, number][], [string, number][], string?]
const RATE = 150
const jobs: Job[] = [
  [-168, 0, 'Servicio de 100,000 km', 'maintenance', 'completed', 0, [['Servicio mayor', 3]], [['oilHilux', 1], ['oil15w40', 7], ['airHilux', 1], ['coolant', 4]], 'card'],
  [-152, 9, 'Cambio de pastillas delanteras', 'repair', 'completed', 1, [['Cambio de pastillas y limpieza', 1.5]], [['padsCorolla', 1], ['brakeFluid', 1]], 'cash'],
  [-139, 4, 'Cambio de aceite y bujías', 'maintenance', 'completed', 2, [['Cambio de aceite y bujías', 1.2]], [['oilHonda', 1], ['oil5w30', 4], ['sparkIridium', 4]], 'card'],
  [-121, 14, 'Servicio de flota: aceite y filtros', 'maintenance', 'completed', 0, [['Servicio de flota', 1.5]], [['oilHilux', 1], ['oil15w40', 8]], 'transfer'],
  [-104, 7, 'Cambio de batería', 'repair', 'completed', 2, [['Diagnóstico e instalación', 0.6]], [['battery', 1]], 'cash'],
  [-92, 10, 'Cambio de 4 llantas y alineación', 'upgrade', 'completed', 1, [['Montaje, balanceo y alineación', 2]], [['tireMichelin', 4]], 'card'],
  [-78, 12, 'Afinación menor', 'maintenance', 'completed', 2, [['Afinación menor', 2]], [['sparkNgk', 4], ['oil10w30', 3.5]], 'cash'],
  [-66, 3, 'Cambio de amortiguadores delanteros', 'repair', 'completed', 0, [['Reemplazo de amortiguadores', 2.5]], [['shock', 2]], 'transfer'],
  [-54, 1, 'Servicio de 45,000 km', 'maintenance', 'completed', 1, [['Servicio preventivo', 1.5]], [['oilYaris', 1], ['oil5w30', 3.5]], 'card'],
  [-41, 15, 'Cambio de aceite y filtro', 'maintenance', 'completed', 2, [['Cambio de aceite', 0.8]], [['oilHyundai', 1], ['oil10w30', 3.5]], 'cash'],
  [-33, 16, 'Cambio de aceite y plumillas', 'maintenance', 'completed', 1, [['Cambio de aceite', 0.8]], [['oilNissan', 1], ['oil5w30', 4], ['wiper', 1]], 'card'],
  [-24, 5, 'Frenos delanteros y líquido', 'repair', 'completed', 0, [['Servicio de frenos', 2]], [['padsBrembo', 1], ['brakeFluid', 1]], 'transfer'],
  [-17, 2, 'Servicio de 35,000 km', 'maintenance', 'completed', 1, [['Servicio preventivo', 1.5]], [['oilMazda', 1], ['oil5w30', 4.5]], 'card'],
  [-10, 17, 'Faja de accesorios y refrigerante', 'repair', 'completed', 2, [['Cambio de faja y purga', 1.8]], [['belt', 1], ['coolant', 5]], 'cash'],
  [-4, 13, 'Servicio de 65,000 km', 'maintenance', 'completed', 0, [['Servicio preventivo', 2]], [['oil15w40', 8]]],
  [-2, 11, 'Fuga de refrigerante', 'repair', 'waiting-parts', 0, [['Diagnóstico de fuga', 1]], [['coolant', 2]]],
  [-1, 8, 'Embrague patina en segunda', 'repair', 'in-progress', 2, [['Diagnóstico de embrague', 1.5]], []],
  [0, 6, 'Servicio de 20,000 km', 'maintenance', 'pending', 1, [['Servicio preventivo', 1.2]], [['oilHyundai', 1], ['oil5w30', 4]]],
  [4, 14, 'Revisión de suspensión trasera', 'inspection', 'scheduled', 0, [], []],
  [6, 0, 'Servicio de 115,000 km', 'maintenance', 'scheduled', 1, [], []],
]

async function main() {
  const member = await db.organizationMember.findFirst({ where: { user: { email: EMAIL } } })
  if (!member) throw new Error(`No hay un taller para ${EMAIL}. Cree la cuenta en la app primero.`)
  const ORG = member.organizationId
  const USER = member.userId
  if (await db.vehicle.count({ where: { organizationId: ORG, licensePlate: 'P-214FKT' } })) throw new Error('Los datos ya fueron cargados')

  await db.$transaction(async (tx) => {
    const base = { organizationId: ORG }

    const scope = { where: base }
    const firstCustomer = nextNumber((await tx.customer.findMany({ ...scope, select: { customerNumber: true } })).map((c) => c.customerNumber), '', 1)
    const customers = []
    for (const [i, [name, phone, address, company]] of customersData.entries()) {
      const email = `${name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(' ').slice(0, 2).join('.')}@example.com`
      customers.push(await tx.customer.create({ data: { ...base, userId: USER, customerNumber: String(firstCustomer + i), name, phone: `+502 ${phone}`, email, address, company, createdAt: day(-180 + i * 6) } }))
    }

    const vehicles = []
    for (const [c, make, model, year, licensePlate, color, mileage, fuelType, transmission, engineSize, bodyType] of vehiclesData) {
      vehicles.push(await tx.vehicle.create({ data: { ...base, userId: USER, customerId: customers[c].id, make, model, year, licensePlate, color, mileage, fuelType, transmission, engineSize, bodyType, createdAt: day(-175 + vehicles.length * 4) } }))
    }

    const technicians = []
    for (const [i, [name, color, skills]] of [['Pedro Gómez', '#3b82f6', 'Diésel, frenos'], ['Mario Xicará', '#22c55e', 'Mantenimiento, llantas'], ['Kevin Ajú', '#f59e0b', 'Eléctrico, diagnóstico']].entries()) {
      technicians.push(await tx.technician.create({ data: { ...base, name, color, skills, sortOrder: i } }))
    }
    const bays = []
    for (const [i, name] of ['Elevador 1', 'Elevador 2', 'Alineación'].entries()) {
      bays.push(await tx.workBay.create({ data: { ...base, name, sortOrder: i } }))
    }

    // Stock is only taken off for jobs that are done, so the history adds up to what is on hand.
    const used: Record<string, number> = {}
    for (const j of jobs) if (j[4] === 'completed') for (const [k, q] of j[7]) used[k] = (used[k] ?? 0) + q

    const parts: Record<string, { id: string; row: Part; stock: number }> = {}
    for (const row of partsData) {
      const [key, partNumber, name, category, qty, minQuantity, unit, unitCost, sellPrice, location, tags] = row
      const start = qty + (used[key] ?? 0)
      const p = await tx.inventoryPart.create({ data: { ...base, userId: USER, partNumber, name, category, quantity: qty, minQuantity, unit, unitCost, sellPrice, location, tags, createdAt: day(-190) } })
      await tx.stockMovement.create({ data: { ...base, userId: USER, inventoryPartId: p.id, delta: start, quantityAfter: start, reason: 'manual_adjustment', note: 'Inventario inicial', createdAt: day(-190) } })
      parts[key] = { id: p.id, row, stock: start }
    }

    const prefix = `${today.getUTCFullYear()}-`
    let number = nextNumber((await tx.serviceRecord.findMany({ ...scope, select: { invoiceNumber: true } })).map((r) => r.invoiceNumber), prefix, 1001)
    for (const [offset, v, title, type, status, t, labor, used_, method] of jobs) {
      const vehicle = vehicles[v]
      const partItems = used_.map(([k, quantity]) => {
        const [, partNumber, name, category, , , unit, unitCost, unitPrice] = parts[k].row
        return { partNumber, name, category, unit, quantity, unitCost, unitPrice, total: round(quantity * unitPrice), inventoryPartId: parts[k].id }
      })
      const laborItems = labor.map(([description, hours]) => ({ description, hours, rate: RATE, total: round(hours * RATE) }))
      const total = round([...partItems, ...laborItems].reduce((s, x) => s + x.total, 0))
      const invoiceNumber = `${prefix}${number++}`
      const date = day(offset, 8 + (number % 6))
      const booked = status !== 'completed'
      const job = await tx.serviceRecord.create({
        data: {
          ...base, vehicleId: vehicle.id, title, type, status, invoiceNumber,
          serviceDate: date, startDateTime: date, endDateTime: new Date(date.getTime() + 2 * 3600_000), createdAt: day(Math.min(offset, 0), 8),
          invoiceDate: status === 'completed' ? date : null,
          technicianId: technicians[t].id, techName: technicians[t].name, workBayId: bays[t].id,
          mileage: status === 'scheduled' ? null : vehicle.mileage + Math.min(0, offset) * 35,
          cost: total, subtotal: total, totalAmount: total,
          partItems: { create: partItems }, laborItems: { create: laborItems },
          payments: method ? { create: { amount: total, method, date } } : undefined,
        },
      })
      if (!booked) {
        for (const [k, q] of used_) {
          parts[k].stock = round(parts[k].stock - q)
          await tx.stockMovement.create({ data: { ...base, userId: USER, inventoryPartId: parts[k].id, delta: -q, quantityAfter: parts[k].stock, reason: 'service_record', serviceRecordId: job.id, serviceRecordLabel: `${invoiceNumber} ${title}`, createdAt: date } })
        }
      }
    }

    const quotes: [number, string, string, string, number, [string, number][]][] = [
      [-6, 'Cambio de 4 llantas', 'sent', 'tireBridgestone', 17, [['Montaje y balanceo', 1.5]]],
      [-12, 'Frenos delanteros Hilux', 'accepted', 'padsHilux', 0, [['Cambio de pastillas', 1.5]]],
      [-1, 'Amortiguadores delanteros', 'draft', 'shock', 11, [['Reemplazo de amortiguadores', 2.5]]],
    ]
    let quoteNumber = nextNumber((await tx.quote.findMany({ ...scope, select: { quoteNumber: true } })).map((q) => q.quoteNumber), 'QT-', 1001)
    for (const [offset, title, status, key, v, labor] of quotes) {
      const [, partNumber, name, category, , , unit, unitCost, unitPrice] = parts[key].row
      const quantity = key === 'tireBridgestone' ? 4 : key === 'shock' ? 2 : 1
      const laborItems = labor.map(([description, hours]) => ({ description, hours, rate: RATE, total: hours * RATE }))
      const total = quantity * unitPrice + laborItems.reduce((s, x) => s + x.total, 0)
      await tx.quote.create({ data: { ...base, userId: USER, quoteNumber: `QT-${quoteNumber++}`, title, status, customerId: vehicles[v].customerId, vehicleId: vehicles[v].id, validUntil: day(offset + 30), createdAt: day(offset), subtotal: total, totalAmount: total, partItems: { create: { partNumber, name, category, unit, unitCost, unitPrice, quantity, total: quantity * unitPrice, inventoryPartId: parts[key].id } }, laborItems: { create: laborItems } } })
    }

    for (const [offset, hour, v, title] of [[3, 9, 4, 'Entrega de cotización'], [3, 14, 10, 'Prueba de manejo: ruido en tren delantero'], [5, 10, 13, 'Visita para revisión de flota'], [10, 8, 6, 'Consulta de garantía']] as const) {
      await tx.appointment.create({ data: { ...base, createdById: USER, title, startAt: day(offset, hour), endAt: day(offset, hour + 1), vehicleId: vehicles[v].id, customerId: vehicles[v].customerId } })
    }

    for (const [offset, v, title] of [[7, 1, 'Cambio de aceite'], [15, 6, 'Rotación de llantas'], [30, 2, 'Servicio de 40,000 km'], [-3, 12, 'Revisar frenos traseros']] as const) {
      await tx.reminder.create({ data: { ...base, title, dueDate: day(offset, 12), vehicleId: vehicles[v].id } })
    }
  }, { timeout: 60_000 })

  console.log({
    clientes: await db.customer.count({ where: { organizationId: ORG } }), vehiculos: await db.vehicle.count({ where: { organizationId: ORG } }), repuestos: await db.inventoryPart.count({ where: { organizationId: ORG } }),
    ordenes: await db.serviceRecord.count({ where: { organizationId: ORG } }), cotizaciones: await db.quote.count({ where: { organizationId: ORG } }), citas: await db.appointment.count({ where: { organizationId: ORG } }),
  })
}

main().finally(() => db.$disconnect())
