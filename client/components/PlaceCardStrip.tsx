'use client'

import { useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Globe, MapPin, Navigation, Star } from 'lucide-react'
import { MapsChooser } from './MapsChooser'
import type { Place } from '@/lib/types'
import { dedupePlaces, placeKey } from '@/lib/placeDedupe'
import { PlaceImage } from './PlaceImage'
import { DUR, EASE } from './ui/motion'

/** Stagger cap — beyond this many cards, later items no longer lag further. */
const STAGGER_CAP = 8
const STAGGER_STEP = 0.04

interface Props {
  places: Place[]
  activeIndex: number | null
  onSelect: (index: number) => void
  onShowDetails: (place: Place) => void
  /** Explicit route-from-my-location — only runs when the user taps it. */
  onRouteFromMe?: (index: number) => void
  onFocusPlace?: (place: Place) => void
  leftOffset?: number
  activePlaceId?: string | null
}

/** Horizontal place cards with photos — full-map bottom strip. */
export function PlaceCardStrip({ places, activeIndex, onSelect, onShowDetails, onRouteFromMe, onFocusPlace, leftOffset = 0, activePlaceId }: Props) {
  const reduced = useReducedMotion()
  const unique = dedupePlaces(places)
  if (unique.length === 0) return null

  return (
    <div
      data-map-pad="bottom"
      className="ios-glass-bar absolute bottom-0 right-0 z-[25] rounded-t-[26px] border-t border-[var(--ios-separator)] px-4 pb-4 pt-3"
      style={{ left: leftOffset }}
    >
      <div className="mb-2.5">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0A84FF]/10 px-3 py-1 text-[11px] font-medium tracking-wide text-[#0A84FF] dark:bg-[#0A84FF]/15 dark:text-[#3D9BFF]">
          <MapPin className="h-3 w-3" />
          Places · {unique.length}
        </span>
      </div>
      <div className="flex gap-3 overflow-x-auto pb-1 scrollbar-hide">
        {unique.map((place, i) => {
          const isActive = activePlaceId ? place.place_id === activePlaceId : activeIndex === i
          return (
            <motion.div
              key={placeKey(place)}
              // Pins dropping onto the map: rise + fade, staggered 40ms apart,
              // capped so a long results list doesn't leave late cards lagging.
              initial={reduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                delay: reduced ? 0 : Math.min(i, STAGGER_CAP) * STAGGER_STEP,
                duration: reduced ? 0 : DUR.base,
                ease: EASE,
              }}
              className={`w-[min(72vw,220px)] shrink-0 overflow-hidden rounded-2xl border bg-surface transition-all duration-200 motion-reduce:transition-none motion-reduce:transform-none ${
                isActive
                  ? 'border-[#0A84FF]/70 shadow-[0_8px_24px_rgba(10,132,255,0.18)] ring-2 ring-[#0A84FF]/60'
                  : 'border-border shadow-[0_2px_12px_rgba(0,0,0,0.06)] [@media(hover:hover)]:hover:-translate-y-1 hover:border-[#0A84FF]/40 hover:shadow-[0_10px_28px_rgba(0,0,0,0.14)] dark:shadow-[0_2px_12px_rgba(0,0,0,0.5)] dark:hover:shadow-[0_10px_28px_rgba(0,0,0,0.65)]'
              }`}
            >
              <button type="button" onClick={() => onSelect(i)} className="block w-full text-left">
                <PlaceCardPhoto place={place} />
                <div className="px-3 py-2">
                  <span className="font-mono text-[9px] uppercase tracking-wider text-[#0A84FF] dark:text-[#3D9BFF]">{i + 1}</span>
                  <p className="line-clamp-2 text-[13px] font-medium leading-snug tracking-tight text-text">{place.name}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                    {place.rating != null && (
                      <span className="flex items-center gap-1 text-[11px] text-text2">
                        <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                        {place.rating.toFixed(1)}
                      </span>
                    )}
                    {place.open_now != null && (
                      <span className={`text-[10px] font-semibold ${place.open_now ? 'text-[#1FA463]' : 'text-[#E5484D]'}`}>
                        {place.open_now ? 'Open now' : 'Closed'}
                      </span>
                    )}
                  </div>
                </div>
              </button>
              <div className="flex items-center gap-2 border-t border-border/60 px-2.5 py-2">
                <button
                  type="button"
                  onClick={() => onShowDetails(place)}
                  className="rounded-full bg-[#0A84FF]/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#0A84FF] transition-colors hover:bg-[#0A84FF]/20 max-md:py-2 dark:bg-[#0A84FF]/15 dark:text-[#3D9BFF] dark:hover:bg-[#0A84FF]/25"
                >
                  Details
                </button>
                {onRouteFromMe && (
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); onRouteFromMe(i) }}
                    title="Route from my location"
                    className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 text-[10px] font-medium uppercase tracking-wide text-text2 transition-colors hover:border-[#0A84FF]/40 hover:text-[#0A84FF] max-md:py-2"
                  >
                    <Navigation className="h-3 w-3" />
                    Route
                  </button>
                )}
                {place.website && (
                  <a
                    href={place.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    title="Restaurant website"
                    className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 text-[10px] font-medium uppercase tracking-wide text-text2 transition-colors hover:border-[#0A84FF]/40 hover:text-[#0A84FF] max-md:py-2"
                  >
                    <Globe className="h-3 w-3" />
                    Site
                  </a>
                )}
                <MapsChooser
                  place={place}
                  onViewInApp={onFocusPlace}
                  buttonClassName="ml-auto inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 text-[10px] font-medium uppercase tracking-wide text-text2 transition-colors hover:border-[#0A84FF]/40 hover:text-[#0A84FF] max-md:py-2"
                />
              </div>
            </motion.div>
          )
        })}
      </div>
      <style>{`
        .place-shimmer {
          background-color: rgb(0 0 0 / 0.06);
          background-image: linear-gradient(100deg, transparent 30%, rgb(255 255 255 / 0.55) 50%, transparent 70%);
          background-size: 200% 100%;
          background-repeat: no-repeat;
          animation: place-shimmer-slide 1.8s ease-in-out infinite;
        }
        .dark .place-shimmer {
          background-color: rgb(255 255 255 / 0.06);
          background-image: linear-gradient(100deg, transparent 30%, rgb(255 255 255 / 0.1) 50%, transparent 70%);
        }
        @keyframes place-shimmer-slide {
          from { background-position: 180% 0; }
          to   { background-position: -80% 0; }
        }
        @media (prefers-reduced-motion: reduce) {
          .place-shimmer { animation: none; }
        }
      `}</style>
    </div>
  )
}

function PlaceCardPhoto({ place }: { place: Place }) {
  const [loaded, setLoaded] = useState(false)
  return (
    <div className="relative h-28 w-full overflow-hidden sm:h-32">
      {!loaded && <div className="place-shimmer absolute inset-0" aria-hidden />}
      <PlaceImage
        place={place}
        width={440}
        height={260}
        className="relative h-full w-full object-cover"
        onLoad={() => setLoaded(true)}
      />
    </div>
  )
}
