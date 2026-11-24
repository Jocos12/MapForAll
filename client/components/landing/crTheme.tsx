'use client'

/**
 * ConnectRwanda AI design tokens and brand pieces shared by the auth pages:
 * dark/light palettes, the logo mark and wordmark, the Rwanda flag, the
 * language and theme switches, and the theme preference (localStorage
 * `cr_theme`, the same key as the landing page).
 */

import { useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, ChevronDown, Moon, Sun } from 'lucide-react'
import { useI18n, type Lang } from '@/components/I18nProvider'
import type { Pal } from '@/components/landing/CityMap'

export type Theme = 'dark' | 'light'
export type Palette = Pal & {
  bg2: string; surface2: string; field: string; faint: string; yellowText: string; grid: string
  glass: string; glassLine: string; shadow: string; glow: string
  accent: string; seg: string; segThumb: string
}
export const CR_DARK: Palette = {
  bg: '#050A16', bg2: '#081022', surface: '#0C1629', surface2: '#111E36', field: '#0A1427',
  line: 'rgba(148,178,255,0.14)', text: '#EAF1FF', muted: '#9AABCB', faint: '#7387AB', grid: 'rgba(148,178,255,0.16)',
  blue: '#21B3F2', green: '#22C47A', yellow: '#FAD201', yellowText: '#FAD201', violet: '#B48CFF', red: '#FF7A7A',
  glass: 'rgba(12,22,41,0.82)', glassLine: 'rgba(255,255,255,0.10)',
  shadow: '0 30px 80px -50px rgba(0,0,0,0.9)', glow: '33',
  accent: '#0A84FF', seg: 'rgba(118,118,128,0.24)', segThumb: '#636366',
}
export const CR_LIGHT: Palette = {
  bg: '#F5F7FB', bg2: '#FFFFFF', surface: '#FFFFFF', surface2: '#F2F5FA', field: '#FFFFFF',
  line: 'rgba(16,24,40,0.10)', text: '#0B1220', muted: '#475467', faint: '#667085', grid: 'rgba(16,24,40,0.07)',
  blue: '#0A6BD6', green: '#0A8F55', yellow: '#F5C400', yellowText: '#7A5E00', violet: '#5B3FD0', red: '#C42F2F',
  glass: 'rgba(255,255,255,0.9)', glassLine: 'rgba(255,255,255,1)',
  shadow: '0 1px 2px rgba(16,24,40,0.05), 0 24px 60px -30px rgba(15,40,90,0.25)', glow: '24',
  accent: '#0A6BD6', seg: 'rgba(118,118,128,0.12)', segThumb: '#FFFFFF',
}
export const CR_EASE = [0.22, 1, 0.36, 1] as const
export const CR_DISPLAY = 'font-[family-name:var(--font-display)]'

export function paletteVars(P: Palette): React.CSSProperties {
  return Object.fromEntries(Object.entries(P).map(([k, v]) => [`--${k}`, v])) as React.CSSProperties
}

/** Theme preference shared with the landing page. */
export function useCrTheme() {
  const [theme, setTheme] = useState<Theme>('dark')
  useEffect(() => {
    try {
      const saved = localStorage.getItem('cr_theme')
      setTheme(saved === 'light' || saved === 'dark' ? saved : (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'))
    } catch { /* storage unavailable */ }
  }, [])
  const toggle = () => setTheme((th) => {
    const next: Theme = th === 'dark' ? 'light' : 'dark'
    try { localStorage.setItem('cr_theme', next) } catch { /* ignore */ }
    return next
  })
  return { theme, toggle, P: theme === 'dark' ? CR_DARK : CR_LIGHT }
}

export function CRMark({ size = 36 }: { size?: number }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden className="shrink-0">
      <defs>
        <linearGradient id={`m${id}`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#22C47A" />
          <stop offset="1" stopColor="#21B3F2" />
        </linearGradient>
      </defs>
      <rect x="0.5" y="0.5" width="39" height="39" rx="11" fill="#0B1630" stroke="rgba(255,255,255,0.14)" />
      <path d="M27.78 27.78 A11 11 0 1 1 27.78 12.22" fill="none" stroke={`url(#m${id})`} strokeWidth="3.6" strokeLinecap="round" />
      <circle cx="27.78" cy="12.22" r="3.4" fill="#FAD201" stroke="#0B1630" strokeWidth="1.6" />
      <circle cx="20" cy="20" r="2.6" fill="#EAF1FF" />
    </svg>
  )
}

export function Wordmark({ light = false }: { light?: boolean }) {
  return (
    <span className="flex items-center gap-2.5 whitespace-nowrap">
      <CRMark size={34} />
      <span className={`${CR_DISPLAY} text-[17px] font-semibold tracking-[-0.02em] ${light ? 'text-white' : 'text-[var(--text)]'}`}>ConnectRwanda</span>
      <span className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-[0.08em] ${light ? 'border-white/25 text-white/80' : 'border-[var(--line)] text-[var(--muted)]'}`}>AI</span>
    </span>
  )
}

export function RwandaFlag({ className = '' }: { className?: string }) {
  const rays = Array.from({ length: 48 }).map((_, i) => {
    const r = i % 2 === 0 ? 112 : 74
    const a = (i * Math.PI) / 24 - Math.PI / 2
    return `${846 + r * Math.cos(a)},${186 + r * Math.sin(a)}`
  }).join(' ')
  return (
    <svg viewBox="0 0 1080 720" className={className} role="img" aria-label="Flag of Rwanda" preserveAspectRatio="xMidYMid slice">
      <rect width="1080" height="360" fill="#00A1DE" />
      <rect y="360" width="1080" height="180" fill="#FAD201" />
      <rect y="540" width="1080" height="180" fill="#20603D" />
      <polygon points={rays} fill="#E5BE01" />
      <circle cx="846" cy="186" r="66" fill="#00A1DE" />
      <circle cx="846" cy="186" r="56" fill="#E5BE01" />
    </svg>
  )
}

const LANGS: { code: Lang; name: string }[] = [
  { code: 'rw', name: 'Kinyarwanda' },
  { code: 'fr', name: 'Français' },
  { code: 'en', name: 'English' },
]

export function FranceFlag({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 3 2" className={className} role="img" aria-label="Flag of France" preserveAspectRatio="xMidYMid slice">
      <rect width="1" height="2" fill="#0055A4" /><rect x="1" width="1" height="2" fill="#FFFFFF" /><rect x="2" width="1" height="2" fill="#EF4135" />
    </svg>
  )
}

export function UKFlag({ className = '' }: { className?: string }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg viewBox="0 0 60 30" className={className} role="img" aria-label="Flag of the United Kingdom" preserveAspectRatio="xMidYMid slice">
      <clipPath id={`uk-t-${id}`}><path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z" /></clipPath>
      <rect width="60" height="30" fill="#012169" />
      <path d="M0,0 L60,30 M60,0 L0,30" stroke="#FFFFFF" strokeWidth="6" />
      <path d="M0,0 L60,30 M60,0 L0,30" clipPath={`url(#uk-t-${id})`} stroke="#C8102E" strokeWidth="4" />
      <path d="M30,0 v30 M0,15 h60" stroke="#FFFFFF" strokeWidth="10" />
      <path d="M30,0 v30 M0,15 h60" stroke="#C8102E" strokeWidth="6" />
    </svg>
  )
}

export function LangFlag({ code, className = '' }: { code: Lang; className?: string }) {
  const box = `block overflow-hidden rounded-[3px] shadow-[0_0_0_1px_rgba(0,0,0,0.12)] ${className}`
  return (
    <span className={box}>
      {code === 'rw' ? <RwandaFlag className="h-full w-full" /> : code === 'fr' ? <FranceFlag className="h-full w-full" /> : <UKFlag className="h-full w-full" />}
    </span>
  )
}

/**
 * Language picker: a button with the current flag, and a dropdown with the
 * flag and name of each language. `up` opens it above the button (footer,
 * mobile menu). Closes on outside click, Escape, or a choice.
 */
export function LangSwitch({ id, up = false }: { id: string; up?: boolean }) {
  const { lang, setLang, t } = useI18n()
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const listId = `cr-lang-list-${id}`
  const current = LANGS.find((l) => l.code === lang) ?? LANGS[0]

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])

  const choose = (code: Lang) => { setLang(code); setOpen(false) }
  const onListKey = (e: React.KeyboardEvent<HTMLUListElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('button'))
    const i = items.indexOf(document.activeElement as HTMLButtonElement)
    items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
  }

  return (
    <div ref={root} className="relative shrink-0">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={open} aria-controls={listId}
        aria-label={`${t('landing.nav.lang')}: ${current.name}`}
        className="flex min-h-[36px] items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--surface)] py-1 pl-2.5 pr-2 text-[13px] font-semibold text-[var(--text)] transition-colors hover:border-[var(--muted)]">
        <LangFlag code={current.code} className="h-[14px] w-[21px]" />
        <span className="uppercase tracking-wide">{current.code}</span>
        <ChevronDown size={14} className={`text-[var(--muted)] transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul id={listId} role="listbox" aria-label={t('landing.nav.lang')} onKeyDown={onListKey}
            initial={{ opacity: 0, y: up ? 6 : -6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: up ? 6 : -6, scale: 0.97 }}
            transition={{ duration: 0.18, ease: CR_EASE }}
            className={`absolute right-0 z-[60] min-w-[190px] overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-1.5 shadow-[0_18px_50px_-18px_rgba(0,0,0,0.45)] ${up ? 'bottom-full mb-2 origin-bottom-right' : 'top-full mt-2 origin-top-right'}`}>
            {LANGS.map((l) => (
              <li key={l.code} role="option" aria-selected={lang === l.code}>
                <button type="button" onClick={() => choose(l.code)} autoFocus={lang === l.code}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[14px] transition-colors hover:bg-[var(--bg)] focus:bg-[var(--bg)] focus:outline-none ${lang === l.code ? 'font-semibold text-[var(--text)]' : 'text-[var(--muted)] hover:text-[var(--text)]'}`}>
                  <LangFlag code={l.code} className="h-[16px] w-[24px]" />
                  <span className="flex-1">{l.name}</span>
                  {lang === l.code && <Check size={15} className="text-[var(--accent,var(--blue))]" />}
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  )
}

export function ThemeSwitch({ theme, onToggle }: { theme: Theme; onToggle: () => void }) {
  const { t } = useI18n()
  const label = t(theme === 'dark' ? 'cr.theme.light' : 'cr.theme.dark')
  return (
    <button type="button" onClick={onToggle} aria-label={label} title={label}
      className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--line)] bg-[var(--surface)] text-[var(--text)]">
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={theme} initial={{ y: 16, rotate: -90, opacity: 0 }} animate={{ y: 0, rotate: 0, opacity: 1 }} exit={{ y: -16, rotate: 90, opacity: 0 }} transition={{ duration: 0.35, ease: CR_EASE }}>
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </motion.span>
      </AnimatePresence>
    </button>
  )
}
