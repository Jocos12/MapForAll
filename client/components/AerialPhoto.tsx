'use client'

/**
 * A real picture of the exact spot, seen from above: Esri World Imagery tiles
 * centred on the place, with a pin. Shown when no photo of the place exists, so
 * every card and the details panel always show the real location (and say it is
 * a satellite view, never pretending to be a photo of the business).
 */

const TILE = 256
const URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile'

export function AerialPhoto({ lat, lng, zoom = 18, label, className = '' }: { lat: number; lng: number; zoom?: number; label?: string; className?: string }) {
  const n = 2 ** zoom
  const x = ((lng + 180) / 360) * n
  const r = (lat * Math.PI) / 180
  const y = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n
  const tiles: { tx: number; ty: number }[] = []
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) tiles.push({ tx: Math.floor(x) + dx, ty: Math.floor(y) + dy })
  return (
    <div className={`absolute inset-0 overflow-hidden bg-[#1b2230] ${className}`} aria-hidden>
      {tiles.map(({ tx, ty }) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={`${tx}-${ty}`} src={`${URL}/${zoom}/${ty}/${tx}`} alt="" loading="lazy" decoding="async" draggable={false}
          className="absolute max-w-none select-none"
          style={{ width: TILE, height: TILE, left: `calc(50% + ${Math.round((tx - x) * TILE)}px)`, top: `calc(50% + ${Math.round((ty - y) * TILE)}px)` }}
          onError={(e) => { e.currentTarget.style.visibility = 'hidden' }} />
      ))}
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0)_45%,rgba(0,0,0,0.45)_100%)]" />
      {/* the place */}
      <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-full">
        <svg width="30" height="38" viewBox="0 0 26 34" className="drop-shadow-[0_6px_10px_rgba(0,0,0,0.45)]">
          <path d="M13 0C5.8 0 0 5.6 0 12.6 0 22 13 34 13 34s13-12 13-21.4C26 5.6 20.2 0 13 0z" fill="#0A84FF" stroke="#fff" strokeWidth="2" />
          <circle cx="13" cy="12.5" r="4.6" fill="#fff" />
        </svg>
      </span>
      {label && (
        <span className="absolute bottom-2 left-2 rounded-full bg-black/55 px-2 py-0.5 text-[10.5px] font-medium text-white">{label}</span>
      )}
    </div>
  )
}
