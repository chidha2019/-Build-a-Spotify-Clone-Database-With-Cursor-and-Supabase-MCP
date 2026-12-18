export const PALETTE = [
  '#118DFF',
  '#12239E',
  '#E66C37',
  '#6B007B',
  '#E044A7',
  '#744EC2',
  '#D9B300',
  '#D64550',
  '#197278',
  '#1AAB40',
  '#7F8C9B',
  '#4A6FA5',
]

export const NAMED = {
  Electronics: '#118DFF',
  Home: '#12239E',
  Apparel: '#E66C37',
  Grocery: '#6B007B',
  Sports: '#1AAB40',
  Beauty: '#E044A7',
  Online: '#118DFF',
  Retail: '#E66C37',
  Partner: '#744EC2',
  Consumer: '#118DFF',
  Corporate: '#12239E',
  'Small Business': '#E66C37',
  'North America': '#118DFF',
  Europe: '#12239E',
  'Asia Pacific': '#E66C37',
  'Latin America': '#1AAB40',
  Lead: '#12239E',
  Qualified: '#118DFF',
  Proposal: '#744EC2',
  Negotiation: '#E66C37',
  Closed: '#1AAB40',
  Revenue: '#118DFF',
  Profit: '#1AAB40',
  Cost: '#E66C37',
  Units: '#744EC2',
  Orders: '#12239E',
  Discount: '#D64550',
  Target: '#7F8C9B',
  'Margin %': '#6B007B',
  'Avg Order': '#197278',
  'Pipeline value': '#118DFF',
  'Pipeline count': '#12239E',
  'Win rate': '#1AAB40',
}

export function colorFor(name, index = 0) {
  if (NAMED[name]) return NAMED[name]
  return PALETTE[Math.abs(index) % PALETTE.length]
}

export function statusColor(ratio) {
  if (ratio >= 1) return '#1AAB40'
  if (ratio >= 0.85) return '#C19C00'
  return '#D64550'
}

export function inkFor(hex) {
  const raw = hex.replace('#', '')
  const r = parseInt(raw.slice(0, 2), 16)
  const g = parseInt(raw.slice(2, 4), 16)
  const b = parseInt(raw.slice(4, 6), 16)
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return luminance > 0.64 ? '#201F1E' : '#FFFFFF'
}

export function trimLabel(text, max = 18) {
  const value = String(text ?? '')
  if (value.length <= max) return value
  return `${value.slice(0, max - 1)}…`
}
