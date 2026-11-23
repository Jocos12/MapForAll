'use client'

import { useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Bookmark, MapPin, Navigation, Star } from 'lucide-react'
import { MapsChooser } from './MapsChooser'
import { PlaceBadges } from './PlaceBadges'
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
  onSave?: (place: Place) => void
  /** Explicit route-from-my-location — only runs when the user taps it. */
  onRouteFromMe?: (index: number) => void
  onFocusPlace?: (place: Place) => void
  savedIds?: Set<string>
  activePlaceId?: string | null
}

export function PlaceListPanel({ places, activeIndex, onSelect, onShowDetails, onSave, onRouteFromMe, onFocusPlace, savedIds, activePlaceId }: Props) {
  const reduced = useReducedMotion()
  const unique = dedupePlaces(places)
  if (unique.length === 0) return null

  return (
    <div className="flex min-h-0 flex-1 flex-col border-t border-border bg-surface/80 backdrop-blur-sm">
      <div className="shrink-0 px-3 py-2.5">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0A84FF]/10 px-3 py-1 text-[11px] font-medium tracking-wide text-[#0A84FF] dark:bg-[#0A84FF]/15 dark:text-[#3D9BFF]">
          <MapPin className="h-3 w-3" />
          Places · {unique.length}
        </span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3 scrollbar-hide">
        <ol className="space-y-3">
          {unique.map((place, i) => {
            const isActive = activePlaceId ? place.place_id === activePlaceId : activeIndex === i
            return (
              <motion.li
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
              >
                <div
                  className={`w-full overflow-hidden rounded-2xl border text-left transition-all duration-200 motion-reduce:transition-none motion-reduce:transform-none ${
                    isActive
                      ? 'border-[#0A84FF]/60 bg-[#0A84FF]/[0.06] shadow-[0_6px_20px_rgba(10,132,255,0.16)] ring-1 ring-[#0A84FF]/50 dark:bg-[#0A84FF]/10'
                      : 'border-border bg-surface shadow-[0_2px_12px_rgba(0,0,0,0.06)] [@media(hover:hover)]:hover:-translate-y-0.5 hover:border-[#0A84FF]/40 hover:shadow-[0_8px_24px_rgba(0,0,0,0.12)] dark:shadow-[0_2px_12px_rgba(0,0,0,0.5)] dark:hover:shadow-[0_8px_24px_rgba(0,0,0,0.6)]'
                  }`}
                >
                  <button type="button" onClick={() => onSelect(i)} className="block w-full text-left">
                    <PlaceCardPhoto place={place} />
                    <div className="px-3 py-2.5">
                      <span className="font-mono text-[9px] uppercase tracking-wider text-[#0A84FF] dark:text-[#3D9BFF]">
                        {i + 1}
                      </span>
                      <p className="mt-0.5 text-[14px] font-medium leading-snug tracking-tight text-text">{place.name}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                        {place.rating != null && (
                          <span className="flex items-center gap-1 text-[11px] text-text2">
                            <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                            {place.rating.toFixed(1)}
                          </span>
                        )}
                        <PlaceBadges place={place} />
                        {place.open_now != null && (
                          <span className={`text-[10px] font-semibold ${place.open_now ? 'text-[#1FA463]' : 'text-[#E5484D]'}`}>
                            {place.open_now ? 'Open now' : 'Closed'}
                          </span>
                        )}
                      </div>
                      {place.address && (
                        <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-text2">{place.address}</p>
                      )}
                    </div>
                  </button>
                  <div className="flex items-center gap-2 border-t border-border/60 px-3 py-2">
                    <button
                      type="button"
                      onClick={() => onShowDetails(place)}
                      className="rounded-full bg-[#0A84FF]/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#0A84FF] transition-colors hover:bg-[#0A84FF]/20 dark:bg-[#0A84FF]/15 dark:text-[#3D9BFF] dark:hover:bg-[#0A84FF]/25"
                    >
                      Details
                    </button>
                    {onRouteFromMe && (
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); onRouteFromMe(i) }}
                        title="Route from my location"
                        className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 text-[10px] font-medium uppercase tracking-wide text-text2 transition-colors hover:border-[#0A84FF]/40 hover:text-[#0A84FF]"
                      >
                        <Navigation className="h-3 w-3" />
                        Route
                      </button>
                    )}
                    {onSave && (
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); onSave(place) }}
                        title={savedIds?.has(place.place_id) ? 'Remove from saved' : 'Save place'}
                        className={`rounded-full p-1.5 transition-colors ${
                          savedIds?.has(place.place_id)
                            ? 'text-[#0A84FF] hover:text-[#D45400] dark:text-[#3D9BFF]'
                            : 'text-text3 hover:text-[#0A84FF]'
                        }`}
                      >
                        <Bookmark className={`h-3.5 w-3.5 ${savedIds?.has(place.place_id) ? 'fill-current' : ''}`} />
                      </button>
                    )}
                    <MapsChooser
                      place={place}
                      onViewInApp={onFocusPlace}
                      buttonClassName="ml-auto inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 text-[10px] font-medium uppercase tracking-wide text-text2 transition-colors hover:border-[#0A84FF]/40 hover:text-[#0A84FF]"
                    />
                  </div>
                </div>
              </motion.li>
            )
          })}
        </ol>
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
    <div className="relative h-36 w-full overflow-hidden sm:h-40">
      {!loaded && <div className="place-shimmer absolute inset-0" aria-hidden />}
      <PlaceImage
        place={place}
        width={480}
        height={280}
        className="relative h-full w-full object-cover"
        onLoad={() => setLoaded(true)}
      />
    </div>
  )
}
