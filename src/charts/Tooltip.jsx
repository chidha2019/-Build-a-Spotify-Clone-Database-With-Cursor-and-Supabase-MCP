export function Tooltip({ tip, bounds }) {
  if (!tip || !bounds.width) return null
  const width = 196
  const left = tip.x + 14 + width > bounds.width ? Math.max(8, tip.x - width - 8) : tip.x + 14
  const top = Math.max(8, Math.min(tip.y - 12, Math.max(8, bounds.height - 28 - tip.rows.length * 18)))
  return (
    <div className="tip" style={{ left, top }}>
      <div className="tip-title">{tip.title}</div>
      {tip.rows.map((row) => (
        <div className="tip-row" key={row.name}>
          <i style={{ background: row.color || '#118DFF' }} />
          <span>{row.name}</span>
          <strong>{row.value}</strong>
        </div>
      ))}
    </div>
  )
}
