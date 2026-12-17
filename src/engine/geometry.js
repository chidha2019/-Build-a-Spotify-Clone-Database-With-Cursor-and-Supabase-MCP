export function niceDomain(min, max, tickCount = 4) {
  let lo = Number.isFinite(min) ? min : 0
  let hi = Number.isFinite(max) ? max : 1
  if (lo === hi) {
    if (lo === 0) hi = 1
    else if (lo > 0) lo = 0
    else hi = 0
  }
  const span = hi - lo || 1
  const rough = span / tickCount
  const exp = Math.pow(10, Math.floor(Math.log10(Math.abs(rough))))
  const fraction = rough / exp
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10
  const step = nice * exp
  const niceMin = Math.floor(lo / step) * step
  const niceMax = Math.ceil(hi / step) * step
  const ticks = []
  for (let value = niceMin; value <= niceMax + step * 0.5; value += step) {
    ticks.push(Number(value.toFixed(8)))
    if (ticks.length > 12) break
  }
  return { min: niceMin, max: niceMax || 1, ticks }
}

export function arcPath(cx, cy, outer, inner, start, end) {
  const span = end - start
  if (span <= 0.0001) return ''
  const large = span > Math.PI ? 1 : 0
  const point = (radius, angle) => [cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius]
  const [x0, y0] = point(outer, start)
  const [x1, y1] = point(outer, end)
  const [x2, y2] = point(inner, end)
  const [x3, y3] = point(inner, start)
  return `M ${x0} ${y0} A ${outer} ${outer} 0 ${large} 1 ${x1} ${y1} L ${x2} ${y2} A ${inner} ${inner} 0 ${large} 0 ${x3} ${y3} Z`
}

function worst(row, side) {
  const sum = row.reduce((total, item) => total + item.area, 0)
  const thickness = sum / side
  let max = 0
  row.forEach((item) => {
    const length = item.area / thickness
    const aspect = Math.max(length / thickness, thickness / length)
    if (aspect > max) max = aspect
  })
  return max
}

function layout(nodes, x, y, width, height, out) {
  if (!nodes.length || width <= 0 || height <= 0) return
  if (nodes.length === 1) {
    out.push({ ...nodes[0], x, y, w: width, h: height })
    return
  }
  const vertical = width < height
  const side = vertical ? height : width
  const row = []
  let index = 0
  while (index < nodes.length) {
    const candidate = row.concat(nodes[index])
    if (!row.length || worst(row, side) >= worst(candidate, side)) {
      row.push(nodes[index])
      index += 1
    } else break
  }
  const rowArea = row.reduce((total, item) => total + item.area, 0)
  const thickness = rowArea / side
  let offset = 0
  row.forEach((node) => {
    const length = node.area / thickness
    if (vertical) out.push({ ...node, x, y: y + offset, w: thickness, h: length })
    else out.push({ ...node, x: x + offset, y, w: length, h: thickness })
    offset += length
  })
  if (vertical) layout(nodes.slice(index), x + thickness, y, width - thickness, height, out)
  else layout(nodes.slice(index), x, y + thickness, width, height - thickness, out)
}

export function squarify(data, bounds) {
  const items = data.filter((item) => item.value > 0)
  const total = items.reduce((sum, item) => sum + item.value, 0)
  if (!total || bounds.w <= 0 || bounds.h <= 0) return []
  const area = bounds.w * bounds.h
  const nodes = items
    .slice()
    .sort((a, b) => b.value - a.value)
    .map((item) => ({ ...item, area: (item.value / total) * area }))
  const out = []
  layout(nodes, bounds.x, bounds.y, bounds.w, bounds.h, out)
  return out
}
