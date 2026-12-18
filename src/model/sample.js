import { STAGE_ORDER } from './fields.js'

export const ORDER = {
  month: new Map(),
  quarter: new Map(),
  year: new Map(),
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const SEASON = [0.84, 0.8, 0.9, 0.96, 1.02, 1.06, 1, 0.98, 1.05, 1.1, 1.22, 1.38]

const CATALOG = [
  { category: 'Electronics', subcategory: 'Phones', product: 'Aero Phone', price: 820, base: 86, margin: 0.16 },
  { category: 'Electronics', subcategory: 'Computers', product: 'Aero Book', price: 1240, base: 44, margin: 0.14 },
  { category: 'Electronics', subcategory: 'Audio', product: 'Pulse Buds', price: 160, base: 130, margin: 0.28 },
  { category: 'Home', subcategory: 'Furniture', product: 'Oak Table', price: 540, base: 34, margin: 0.22 },
  { category: 'Home', subcategory: 'Lighting', product: 'Nova Lamp', price: 95, base: 78, margin: 0.34 },
  { category: 'Home', subcategory: 'Kitchen', product: 'Kettle Pro', price: 70, base: 104, margin: 0.3 },
  { category: 'Apparel', subcategory: 'Outerwear', product: 'Meridian Coat', price: 240, base: 48, margin: 0.42 },
  { category: 'Apparel', subcategory: 'Tops', product: 'Field Tee', price: 36, base: 190, margin: 0.48 },
  { category: 'Apparel', subcategory: 'Footwear', product: 'Run Knit', price: 120, base: 86, margin: 0.4 },
  { category: 'Grocery', subcategory: 'Beverage', product: 'Summit Coffee', price: 14, base: 380, margin: 0.18 },
  { category: 'Grocery', subcategory: 'Pantry', product: 'Citrus Oil', price: 9, base: 300, margin: 0.2 },
  { category: 'Grocery', subcategory: 'Snacks', product: 'Grain Bar', price: 3.5, base: 560, margin: 0.15 },
  { category: 'Sports', subcategory: 'Cycling', product: 'Trail Bike', price: 980, base: 20, margin: 0.2 },
  { category: 'Sports', subcategory: 'Court', product: 'Court Ball', price: 28, base: 140, margin: 0.36 },
  { category: 'Sports', subcategory: 'Fitness', product: 'Flex Mat', price: 42, base: 116, margin: 0.38 },
  { category: 'Beauty', subcategory: 'Skin', product: 'Lumen Serum', price: 48, base: 124, margin: 0.55 },
  { category: 'Beauty', subcategory: 'Skin', product: 'Clay Mask', price: 22, base: 150, margin: 0.5 },
  { category: 'Beauty', subcategory: 'Color', product: 'Soft Tint', price: 18, base: 170, margin: 0.52 },
]

const GEOS = [
  { region: 'North America', country: 'United States', weight: 1.45 },
  { region: 'North America', country: 'Canada', weight: 0.46 },
  { region: 'Europe', country: 'Germany', weight: 0.72 },
  { region: 'Europe', country: 'United Kingdom', weight: 0.64 },
  { region: 'Europe', country: 'France', weight: 0.52 },
  { region: 'Asia Pacific', country: 'Japan', weight: 0.68 },
  { region: 'Asia Pacific', country: 'Australia', weight: 0.4 },
  { region: 'Asia Pacific', country: 'Singapore', weight: 0.3 },
  { region: 'Latin America', country: 'Brazil', weight: 0.5 },
  { region: 'Latin America', country: 'Mexico', weight: 0.38 },
]

const CHANNELS = [
  { name: 'Online', weight: 1.12 },
  { name: 'Retail', weight: 0.86 },
  { name: 'Partner', weight: 0.52 },
]

const SEGMENTS = ['Consumer', 'Corporate', 'Small Business']
const PEOPLE = ['Maya Chen', 'Luis Ortega', 'Amina Shah', 'Stefan Novak', 'Ravi Idris', 'Klara Berg', 'Peter Okonkwo', 'Jonah Adler']

function mulberry32(seed) {
  let a = seed
  return function next() {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function buildMonths() {
  const months = []
  for (let index = 0; index < 24; index += 1) {
    const year = 2025 + Math.floor(index / 12)
    const month = index % 12
    const label = `${MONTH_NAMES[month]} ${year}`
    const quarter = `Q${Math.floor(month / 3) + 1} ${year}`
    months.push({ index, year: String(year), month: label, quarter, m: month })
    ORDER.month.set(label, index)
    ORDER.quarter.set(quarter, year * 4 + Math.floor(month / 3))
    ORDER.year.set(String(year), year)
  }
  return months
}

function seasonFor(product, month) {
  let value = SEASON[month]
  if (product.category === 'Apparel' && (month === 10 || month === 11)) value *= 1.3
  if (product.category === 'Electronics' && month === 10) value *= 1.22
  if (product.category === 'Beauty' && month === 1) value *= 1.16
  if (product.category === 'Sports' && (month === 4 || month === 5)) value *= 1.2
  if (product.category === 'Home' && (month === 3 || month === 4)) value *= 1.12
  return value
}

export function buildRows() {
  const rand = mulberry32(20251217)
  const months = buildMonths()
  const rows = []
  months.forEach((time) => {
    const growth = time.year === '2026' ? 1.14 : 1
    CATALOG.forEach((product, productIndex) => {
      GEOS.forEach((geo, geoIndex) => {
        CHANNELS.forEach((channel) => {
          const onlineLift = channel.name === 'Online' ? 1 + time.index * 0.008 : 1
          const retailDrift = channel.name === 'Retail' ? 1 - time.index * 0.003 : 1
          const noise = 0.86 + rand() * 0.28
          let units = product.base * geo.weight * channel.weight * seasonFor(product, time.m) * growth * onlineLift * retailDrift * noise
          if (product.product === 'Oak Table' && (time.m === 6 || time.m === 7)) units *= 0.72
          units = Math.max(0, Math.round(units))
          if (!units) return
          const discountRate = 0.03 + rand() * 0.08
          const revenue = units * product.price * (1 - discountRate)
          let margin = product.margin * (0.9 + rand() * 0.2)
          if (product.product === 'Oak Table' && (time.m === 6 || time.m === 7)) margin = -0.06
          const profit = revenue * margin
          const cost = revenue - profit
          const perOrder = product.price > 300 ? 1.2 : product.price > 50 ? 3.2 : 8
          const orders = Math.max(1, Math.round(units / perOrder))
          const targetUnits = product.base * geo.weight * channel.weight * seasonFor(product, time.m) * growth * onlineLift * retailDrift * 1.03
          const target = targetUnits * product.price * (1 - 0.05)
          rows.push({
            dataset: 'sales',
            month: time.month,
            quarter: time.quarter,
            year: time.year,
            category: product.category,
            subcategory: product.subcategory,
            product: product.product,
            region: geo.region,
            country: geo.country,
            segment: SEGMENTS[(productIndex + geoIndex + time.index) % SEGMENTS.length],
            channel: channel.name,
            salesperson: PEOPLE[(productIndex * 2 + geoIndex + time.m) % PEOPLE.length],
            stage: '',
            revenue,
            cost,
            profit,
            units,
            orders,
            discount: revenue * discountRate / (1 - discountRate),
            target,
            pipelineValue: 0,
            pipelineCount: 0,
          })
        })
      })
    })
  })

  const portions = [0.36, 0.24, 0.18, 0.13, 0.09]
  months.forEach((time) => {
    const growth = time.year === '2026' ? 1.1 : 1
    GEOS.forEach((geo, geoIndex) => {
      PEOPLE.forEach((person, personIndex) => {
        const personWeight = 0.72 + (personIndex % 5) * 0.11
        const opened = Math.round(78 * geo.weight * personWeight * SEASON[time.m] * growth * (0.86 + rand() * 0.28))
        STAGE_ORDER.forEach((stage, stageIndex) => {
          const pipelineCount = Math.max(0, Math.round(opened * portions[stageIndex] * (0.94 + rand() * 0.12)))
          if (!pipelineCount) return
          const pipelineValue = pipelineCount * (980 + rand() * 520) * (stage === 'Closed' ? 1.12 : 1)
          rows.push({
            dataset: 'pipeline',
            month: time.month,
            quarter: time.quarter,
            year: time.year,
            category: CATALOG[personIndex % CATALOG.length].category,
            subcategory: '',
            product: '',
            region: geo.region,
            country: geo.country,
            segment: SEGMENTS[(personIndex + geoIndex) % SEGMENTS.length],
            channel: CHANNELS[(personIndex + time.m) % CHANNELS.length].name,
            salesperson: person,
            stage,
            revenue: 0,
            cost: 0,
            profit: 0,
            units: 0,
            orders: 0,
            discount: 0,
            target: 0,
            pipelineValue,
            pipelineCount,
          })
        })
      })
    })
  })

  return rows
}

export const ROWS = buildRows()
