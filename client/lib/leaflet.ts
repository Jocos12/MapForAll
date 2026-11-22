export interface LeafletMarker {
  addTo: (map: LeafletMap) => LeafletMarker
  on: (event: string, handler: () => void) => LeafletMarker
  setLatLng: (latlng: [number, number]) => LeafletMarker
  getLatLng: () => { lat: number; lng: number }
}

export interface LeafletMap {
  remove: () => void
  setView: (center: [number, number], zoom: number) => LeafletMap
  on: (event: string, handler: (e: { latlng: { lat: number; lng: number } }) => void) => LeafletMap
  invalidateSize: () => void
  getZoom: () => number
}

export interface LeafletNS {
  map: (el: HTMLElement, opts: object) => LeafletMap
  tileLayer: (url: string, opts: object) => { addTo: (map: LeafletMap) => void }
  divIcon: (opts: { className: string; html: string; iconSize: [number, number]; iconAnchor: [number, number] }) => unknown
  marker: (latlng: [number, number], opts: object) => LeafletMarker
}

declare global {
  interface Window {
    L?: LeafletNS
  }
}

export const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'

const ESRI_CANVAS = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas'

/**
 * Free base map without a key. Light: OpenStreetMap. Dark: Esri Dark Gray Canvas
 * (base + labels), a real dark style instead of the old CSS invert filter on the
 * tiles, which made every pan and zoom slow. (CARTO now requires an API key.)
 */
export function baseTiles(dark: boolean): { url: string; opts: Record<string, unknown> }[] {
  if (!dark) {
    return [{ url: OSM_TILES, opts: { maxZoom: 19, attribution: '© OpenStreetMap' } }]
  }
  const common = { maxZoom: 19, maxNativeZoom: 16, attribution: '© Esri · OpenStreetMap' }
  return [
    { url: `${ESRI_CANVAS}/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}`, opts: common },
    { url: `${ESRI_CANVAS}/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}`, opts: { ...common, attribution: undefined } },
  ]
}

export function isDarkTheme(): boolean {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
}

let loading: Promise<LeafletNS> | null = null

/** Leaflet is self-hosted under /vendor and loaded once, on demand. */
export function loadLeaflet(): Promise<LeafletNS> {
  if (typeof window === 'undefined') return Promise.reject(new Error('no window'))
  if (window.L) return Promise.resolve(window.L)
  if (loading) return loading
  loading = new Promise((resolve, reject) => {
    if (!document.querySelector('link[data-leaflet]')) {
      const css = document.createElement('link')
      css.rel = 'stylesheet'
      css.href = '/vendor/leaflet/leaflet.css'
      css.dataset.leaflet = '1'
      document.head.appendChild(css)
    }
    const script = document.createElement('script')
    script.src = '/vendor/leaflet/leaflet.js'
    script.async = true
    script.onload = () => (window.L ? resolve(window.L) : reject(new Error('Leaflet missing')))
    script.onerror = () => {
      loading = null
      reject(new Error('Leaflet failed to load'))
    }
    document.body.appendChild(script)
  })
  return loading
}
