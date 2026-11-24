'use client'

import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import {
  BarChart3,
  Bell,
  CheckCircle2,
  ChevronDown,
  Clock,
  LayoutDashboard,
  LogOut,
  Map as MapIcon,
  Megaphone,
  MessageSquare,
  Moon,
  PanelLeft,
  Pin,
  PinOff,
  Plus,
  Search,
  Settings,
  Star,
  Store,
  Sun,
  UserRound,
  Users,
  XCircle,
} from 'lucide-react'
import { useI18n } from '@/components/I18nProvider'
import { STATUS_DOT, statusKey } from '@/components/business/BusinessSection'
import { AccountAvatar } from '@/components/business/ProfileSection'
import { useBizTheme } from '@/components/business/theme'
import { CRMark } from '@/components/landing/crTheme'
import type { ListingTimeline, OwnedSummary, OwnerAccount, OwnerReview } from '@/components/business/types'
import { BIZ, BIZ_SCROLL, BIZ_SCROLL_ID } from '@/components/business/ui'

export const SECTIONS = [
  { id: 'overview', icon: LayoutDashboard },
  { id: 'business', icon: Store },
  { id: 'stats', icon: BarChart3 },
  { id: 'reviews', icon: MessageSquare },
  { id: 'team', icon: Users },
  { id: 'promotion', icon: Megaphone },
  { id: 'settings', icon: Settings },
  { id: 'profile', icon: UserRound },
] as const

/** Phone tab bar: keep primary ops; profile + settings stay in the avatar menu. */
const MOBILE_SECTIONS = SECTIONS.filter((row) => row.id !== 'profile' && row.id !== 'settings')

export type SectionId = (typeof SECTIONS)[number]['id']

export function isSection(value: string): value is SectionId {
  return SECTIONS.some((row) => row.id === value)
}

function useDismiss(ref: RefObject<HTMLElement | null>, open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close()
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [ref, open, close])
}

const SEEN_KEY = 'hodari_biz_seen'

type Seen = Record<string, { at: string; status: string }>

function readSeen(): Seen {
  try {
    const raw = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '{}')
    return raw && typeof raw === 'object' ? raw as Seen : {}
  } catch {
    return {}
  }
}

interface Notice {
  id: string
  kind: 'review' | 'validated' | 'edited' | 'rejected' | 'pending'
  text: string
  at: string
  unread: boolean
}

const NOTICE_STYLE: Record<Notice['kind'], { icon: typeof Star; tone: string }> = {
  review: { icon: Star, tone: 'bg-amber-50 text-amber-700' },
  validated: { icon: CheckCircle2, tone: 'bg-[#2E8B57]/10 text-[#1F6B43]' },
  edited: { icon: CheckCircle2, tone: 'bg-[#2E8B57]/10 text-[#1F6B43]' },
  rejected: { icon: XCircle, tone: 'bg-red-50 text-[#B91C1C]' },
  pending: { icon: Clock, tone: 'bg-[#FFF8E1] text-[#854D0E]' },
}

/** The latest moderation event, dated from the listing's own timestamps. */
function statusNotice(status: string, reason: string | undefined, timeline: ListingTimeline, t: (key: string) => string): Omit<Notice, 'unread'> | null {
  const { createdAt, moderatedAt, resubmittedAt } = timeline
  if (status === 'validated') {
    const edited = !!resubmittedAt && !!moderatedAt && resubmittedAt < moderatedAt
    return {
      id: `status-validated-${moderatedAt ?? ''}`,
      kind: edited ? 'edited' : 'validated',
      text: t(edited ? 'biz.notifications.editValidated' : 'biz.notifications.validated'),
      at: moderatedAt ?? '',
    }
  }
  if (status === 'changes_requested') {
    return {
      id: `status-changes-${moderatedAt ?? ''}`,
      kind: 'rejected',
      text: `${t('biz.notifications.changes')} ${reason?.trim() || ''}`.trim(),
      at: moderatedAt ?? '',
    }
  }
  if (status === 'rejected') {
    return {
      id: `status-rejected-${moderatedAt ?? ''}`,
      kind: 'rejected',
      text: `${t('biz.notifications.rejected')} ${reason?.trim() || ''}`.trim(),
      at: moderatedAt ?? '',
    }
  }
  const at = resubmittedAt ?? createdAt
  return at
    ? { id: `status-pending-${at}`, kind: 'pending', text: t(resubmittedAt ? 'biz.notifications.editPending' : 'biz.notifications.submitted'), at }
    : null
}

function NotificationsBell({
  placeId,
  status,
  reason,
  timeline,
  reviews,
  onOpenReviews,
  onOpenOverview,
}: {
  placeId: string
  status: string
  reason?: string
  timeline: ListingTimeline
  reviews: OwnerReview[]
  onOpenReviews: () => void
  onOpenOverview: () => void
}) {
  const { t, lang } = useI18n()
  const [open, setOpen] = useState(false)
  const [seen, setSeen] = useState<Seen>({})
  const box = useRef<HTMLDivElement>(null)
  useDismiss(box, open, () => setOpen(false))
  useEffect(() => setSeen(readSeen()), [])

  const mark = seen[placeId]
  const since = Date.now() - 30 * 86_400_000
  const isNew = (at: string) => !!at && (!mark || at > mark.at)
  const notices: Notice[] = []
  const moderation = statusNotice(status, reason, timeline, t)
  if (moderation) {
    notices.push({ ...moderation, unread: moderation.at ? isNew(moderation.at) : !!mark && mark.status !== status })
  }
  for (const review of reviews) {
    if (!review.createdAt || Date.parse(review.createdAt) < since) continue
    notices.push({
      id: review.key,
      kind: 'review',
      text: t('biz.notifications.review').replace('{name}', review.firstName).replace('{n}', String(review.rating)),
      at: review.createdAt,
      unread: isNew(review.createdAt),
    })
  }
  notices.sort((a, b) => b.at.localeCompare(a.at))
  notices.splice(8)
  const unread = notices.filter((row) => row.unread).length
  const locale = lang === 'rw' ? 'en' : lang

  function toggle() {
    const next = !open
    setOpen(next)
    if (next) {
      const updated = { ...readSeen(), [placeId]: { at: new Date().toISOString(), status } }
      try { localStorage.setItem(SEEN_KEY, JSON.stringify(updated)) } catch { /* ignore */ }
      window.setTimeout(() => setSeen(updated), 1500)
    }
  }

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={unread ? t('biz.notifications.unread').replace('{n}', String(unread)) : t('biz.notifications.title')}
        className={`relative flex h-10 w-10 items-center justify-center rounded-lg text-[#3F3F46] transition-colors hover:bg-[#F4F4F5] ${BIZ.focus}`}
      >
        <Bell size={19} />
        {unread > 0 && (
          <span className="absolute right-1.5 top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#0A84FF] px-1 text-[10.5px] font-bold text-white ring-2 ring-white">
            {unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-12 z-50 w-[min(22rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl border border-[#E4E4E7] bg-white shadow-xl">
          <p className="border-b border-[#F4F4F5] px-4 py-3 text-[13.5px] font-semibold text-[#18181B]">{t('biz.notifications.title')}</p>
          {notices.length === 0 ? (
            <p className="px-4 py-6 text-center text-[13px] text-[#52525B]">{t('biz.notifications.empty')}</p>
          ) : (
            <ul className="max-h-80 overflow-y-auto">
              {notices.map((row) => {
                const { icon: Icon, tone } = NOTICE_STYLE[row.kind]
                return (
                  <li key={row.id}>
                    <button
                      type="button"
                      onClick={() => { setOpen(false); if (row.kind === 'review') onOpenReviews(); else onOpenOverview() }}
                      className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-[#F7F7F8] ${row.unread ? 'bg-[#E3EEFB]' : ''} ${BIZ.focus}`}
                    >
                      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${tone}`}><Icon size={15} /></span>
                      <span className="min-w-0 flex-1">
                        <span className={`block text-[13px] ${row.unread ? 'font-semibold text-[#18181B]' : 'text-[#27272A]'}`}>{row.text}</span>
                        {row.at && (
                          <span className="block text-[11.5px] text-[#52525B]">
                            {new Date(row.at).toLocaleDateString(locale, { day: 'numeric', month: 'short' })}
                          </span>
                        )}
                      </span>
                      {row.unread && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#0066CC]" aria-label={t('biz.notifications.new')} />}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

function PlaceSwitcher({
  places,
  activeId,
  onSwitch,
  loading,
}: {
  places: OwnedSummary[]
  activeId: string
  onSwitch: (id: string) => void
  loading?: boolean
}) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useDismiss(box, open, () => setOpen(false))
  const active = places.find((row) => row.place_id === activeId)

  return (
    <div ref={box} className="relative min-w-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`flex min-h-11 min-w-0 max-w-full items-center gap-2 rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-left transition-colors hover:border-[#A1A1AA] ${BIZ.focus}`}
      >
        <span className="hidden shrink-0 text-[12.5px] text-[#52525B] sm:inline">{t('biz.header.managing')}</span>
        <span className="truncate text-[13.5px] font-semibold text-[#18181B]">{loading ? t('biz.loading') : (active?.name ?? '-')}</span>
        <ChevronDown size={15} className={`shrink-0 text-[#52525B] transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && (
        <div className="absolute left-0 top-12 z-50 w-72 overflow-hidden rounded-xl border border-[#E4E4E7] bg-white shadow-xl">
          <ul role="listbox" aria-label={t('biz.places.title')} className="max-h-72 overflow-y-auto py-1">
            {places.map((row) => {
              const key = statusKey(row)
              const selected = row.place_id === activeId
              return (
                <li key={row.place_id} role="option" aria-selected={selected}>
                  <button
                    type="button"
                    onClick={() => { setOpen(false); if (!selected) onSwitch(row.place_id) }}
                    className={`flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-[13.5px] hover:bg-[#F7F7F8] ${selected ? 'font-semibold text-[#18181B]' : 'text-[#27272A]'} ${BIZ.focus}`}
                  >
                    <span className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT[key]}`} aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{row.name}</span>
                    <span className="shrink-0 text-[11.5px] font-normal text-[#52525B]">{t(`biz.status.${key}`)}</span>
                  </button>
                </li>
              )
            })}
          </ul>
          {places.length < 5 && (
            <a href="/business/onboarding?new=1" className={`flex items-center gap-2 border-t border-[#F4F4F5] px-4 py-3 text-[13px] font-semibold text-[#0052A3] hover:bg-[#E3EEFB] ${BIZ.focus}`}>
              <Plus size={15} aria-hidden />
              {t('biz.places.add')}
            </a>
          )}
        </div>
      )}
    </div>
  )
}

function ThemeToggle() {
  const { t } = useI18n()
  const { dark, toggle } = useBizTheme()
  const label = t(dark ? 'biz.header.lightMode' : 'biz.header.darkMode')
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className={`flex h-10 w-10 items-center justify-center rounded-lg text-[#3F3F46] transition-colors hover:bg-[#F4F4F5] ${BIZ.focus}`}
    >
      {dark ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}
    </button>
  )
}

function ProfileMenu({ account, onProfile, onSettings, onLogout }: { account: OwnerAccount | null; onProfile: () => void; onSettings: () => void; onLogout: () => void }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useDismiss(box, open, () => setOpen(false))
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={t('biz.header.profile')}
        className={`flex h-10 w-10 items-center justify-center rounded-full text-[14px] ${BIZ.focus}`}
      >
        <span className="[.biz-dark_&>span>span]:!bg-[#0A84FF]/25 [.biz-dark_&>span>span]:!text-white"><AccountAvatar account={account} size={40} /></span>
      </button>
      {open && (
        <div className="absolute right-0 top-12 z-50 w-64 overflow-hidden rounded-xl border border-[#E4E4E7] bg-white shadow-xl">
          <div className="border-b border-[#F4F4F5] px-4 py-3">
            <p className="truncate text-[13.5px] font-semibold text-[#18181B]">{account?.name || '-'}</p>
            <p className="truncate text-[12px] text-[#52525B]">{account?.email}</p>
          </div>
          <button type="button" onClick={() => { setOpen(false); onProfile() }} className={`flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-[13px] text-[#27272A] hover:bg-[#F7F7F8] ${BIZ.focus}`}>
            <UserRound size={15} aria-hidden />{t('biz.nav.profile')}
          </button>
          <button type="button" onClick={() => { setOpen(false); onSettings() }} className={`flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-[13px] text-[#27272A] hover:bg-[#F7F7F8] ${BIZ.focus}`}>
            <Settings size={15} aria-hidden />{t('biz.nav.settings')}
          </button>
          <button type="button" onClick={onLogout} className={`flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-[13px] text-[#27272A] hover:bg-[#F7F7F8] ${BIZ.focus}`}>
            <LogOut size={15} aria-hidden />{t('biz.nav.logout')}
          </button>
        </div>
      )}
    </div>
  )
}

/* ── Sidebar groups ────────────────────────────────────────────────────── */
const GROUPS: { id: 'workspace' | 'growth' | 'account'; items: SectionId[] }[] = [
  { id: 'workspace', items: ['overview', 'business', 'stats', 'reviews'] },
  { id: 'growth', items: ['promotion', 'team'] },
  { id: 'account', items: ['settings', 'profile'] },
]
const ICON_OF = Object.fromEntries(SECTIONS.map((row) => [row.id, row.icon])) as Record<SectionId, (typeof SECTIONS)[number]['icon']>
const PIN_KEY = 'hodari_biz_sidebar_pinned'
const SIDEBAR_W = 'w-[272px]'

function fold(text: string) {
  return text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

/* ── Global search: pages, businesses and actions (Ctrl/Cmd + K) ───────── */
type SearchItem = { id: string; group: 'sections' | 'places' | 'actions'; label: string; hint?: string; icon: typeof Search; run: () => void }

function GlobalSearch({ items }: { items: SearchItem[] }) {
  const { t } = useI18n()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [cursor, setCursor] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  useDismiss(box, open, () => setOpen(false))

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); input.current?.focus(); setOpen(true) }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const q = fold(query.trim())
  const results = q ? items.filter((row) => fold(`${row.label} ${row.hint ?? ''}`).includes(q)) : items
  const groups = (['sections', 'places', 'actions'] as const).map((g) => ({ g, rows: results.filter((row) => row.group === g) })).filter((x) => x.rows.length)
  const flat = groups.flatMap((x) => x.rows)
  const pick = (row: SearchItem) => { setOpen(false); setQuery(''); input.current?.blur(); row.run() }

  return (
    <div ref={box} className="relative w-full max-w-[520px]">
      <label className={`group flex h-10 items-center gap-2.5 rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3 text-[#52525B] transition-colors focus-within:border-[#0066CC] focus-within:bg-white focus-within:ring-4 focus-within:ring-[#0066CC]/10`}>
        <Search size={16} aria-hidden className="shrink-0" />
        <input
          ref={input}
          value={query}
          onChange={(e) => { setQuery(e.target.value); setCursor(0); setOpen(true) }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setCursor((c) => Math.min(c + 1, flat.length - 1)) }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setCursor((c) => Math.max(c - 1, 0)) }
            else if (e.key === 'Enter' && flat[cursor]) { e.preventDefault(); pick(flat[cursor]) }
            else if (e.key === 'Escape') { setOpen(false); input.current?.blur() }
          }}
          placeholder={t('biz.header.search')}
          aria-label={t('biz.header.search')}
          role="combobox"
          aria-expanded={open}
          aria-controls="biz-search-list"
          className="min-w-0 flex-1 bg-transparent text-[13.5px] text-[#18181B] outline-none placeholder:text-[#A1A1AA]"
        />
        <kbd className="hidden shrink-0 rounded-md border border-[#E4E4E7] bg-white px-1.5 py-0.5 font-sans text-[11px] font-medium text-[#71717A] lg:inline">Ctrl K</kbd>
      </label>
      {open && (
        <div id="biz-search-list" role="listbox" className="absolute inset-x-0 top-12 z-50 max-h-[min(26rem,70vh)] overflow-y-auto rounded-xl border border-[#E4E4E7] bg-white p-1.5 shadow-[0_20px_50px_-20px_rgba(15,30,60,0.35)]">
          {groups.length === 0 && <p className="px-3 py-6 text-center text-[13px] text-[#52525B]">{t('biz.search.empty')}</p>}
          {groups.map(({ g, rows }) => (
            <div key={g} className="py-1">
              <p className="px-3 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">{t(`biz.search.${g}`)}</p>
              {rows.map((row) => {
                const i = flat.indexOf(row)
                const Icon = row.icon
                return (
                  <button key={row.id} type="button" role="option" aria-selected={i === cursor} onMouseEnter={() => setCursor(i)} onClick={() => pick(row)}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[13.5px] ${i === cursor ? 'bg-[#F4F4F5] text-[#18181B]' : 'text-[#27272A]'}`}>
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#E4E4E7] bg-white text-[#52525B]"><Icon size={15} aria-hidden /></span>
                    <span className="min-w-0 flex-1 truncate">{row.label}</span>
                    {row.hint && <span className="shrink-0 text-[11.5px] text-[#71717A]">{row.hint}</span>}
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

interface ShellProps {
  section: SectionId
  onSection: (id: SectionId) => void
  places: OwnedSummary[]
  placesLoading?: boolean
  activeId: string | null
  onSwitch: (id: string) => void
  status: string
  reason?: string
  timeline: ListingTimeline
  reviews: OwnerReview[]
  account: OwnerAccount | null
  onLogout: () => void
  children: ReactNode
}

export function BizShell({ section, onSection, places, placesLoading, activeId, onSwitch, status, reason, timeline, reviews, account, onLogout, children }: ShellProps) {
  const { t } = useI18n()
  const { toggle: toggleTheme } = useBizTheme()
  const unanswered = reviews.filter((row) => !row.reply).length

  /* Pinned: the sidebar always shows. Unpinned: hidden, it slides in while the
   * pointer is on the left edge or on the sidebar, and leaves with it; the
   * header and the page move aside with it so nothing is covered. */
  const [pinned, setPinned] = useState(true)
  const [peek, setPeek] = useState(false)
  useEffect(() => { try { setPinned(localStorage.getItem(PIN_KEY) !== '0') } catch { /* private mode */ } }, [])
  const togglePin = () => {
    setPinned((p) => {
      const next = !p
      try { localStorage.setItem(PIN_KEY, next ? '1' : '0') } catch { /* private mode */ }
      return next
    })
    setPeek(false)
  }
  const shown = pinned || peek
  // The page always makes room for the sidebar while it is visible, pinned or not.
  const offset = shown ? 'md:ml-[272px]' : 'md:ml-0'

  const searchItems: SearchItem[] = [
    ...SECTIONS.map(({ id, icon }) => ({ id: `s-${id}`, group: 'sections' as const, label: t(`biz.nav.${id}`), icon, run: () => onSection(id) })),
    ...places.map((row) => ({ id: `p-${row.place_id}`, group: 'places' as const, label: row.name, hint: t(`biz.status.${statusKey(row)}`), icon: Store, run: () => onSwitch(row.place_id) })),
    { id: 'a-add', group: 'actions', label: t('biz.search.addPlace'), icon: Plus, run: () => { window.location.href = '/business/onboarding?new=1' } },
    { id: 'a-map', group: 'actions', label: t('biz.header.map'), icon: MapIcon, run: () => { window.location.href = '/chat' } },
    { id: 'a-theme', group: 'actions', label: t('biz.search.theme'), icon: Moon, run: toggleTheme },
  ]

  return (
    <div id={BIZ_SCROLL_ID} className={`${BIZ_SCROLL} ${BIZ.bg} text-[#18181B]`}>
      <a href="#biz-main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[400] focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-[13px] focus:shadow">
        {t('biz.header.skip')}
      </a>

      {/* hover strip that brings the sidebar back when it is unpinned */}
      {!pinned && <div aria-hidden className="fixed inset-y-0 left-0 z-40 hidden w-3 md:block" onMouseEnter={() => setPeek(true)} />}

      <aside
        onMouseLeave={() => { if (!pinned) setPeek(false) }}
        onFocus={() => { if (!pinned) setPeek(true) }}
        onKeyDown={(e) => { if (e.key === 'Escape' && !pinned) setPeek(false) }}
        className={`fixed inset-y-0 left-0 z-50 hidden ${SIDEBAR_W} flex-col bg-[#0A1226] text-[#E2E8F0] transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] md:flex ${shown ? 'translate-x-0' : '-translate-x-full'}`}
        style={{ backgroundImage: 'radial-gradient(120% 50% at 0% 0%, rgba(10,132,255,0.16), transparent 60%), radial-gradient(100% 40% at 100% 100%, rgba(34,196,122,0.08), transparent 60%)' }}
        aria-label={t('biz.nav.kicker')}
      >
        {/* brand */}
        <div className="flex h-[68px] items-center gap-3 border-b border-white/[0.07] pl-5 pr-3">
          <CRMark size={34} />
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-[15px] font-semibold tracking-[-0.01em] text-white">ConnectRwanda AI</span>
            <span className="mt-0.5 inline-flex rounded-[5px] bg-[#0A84FF]/20 px-1.5 py-px text-[10px] font-bold uppercase tracking-[0.12em] text-[#7CC0FF]">Business</span>
          </span>
          <button type="button" onClick={togglePin} aria-pressed={pinned} aria-label={t(pinned ? 'biz.nav.unpin' : 'biz.nav.pin')} title={t(pinned ? 'biz.nav.unpin' : 'biz.nav.pin')}
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A84FF] ${pinned ? 'bg-white/10 text-white' : 'text-[#94A3B8] hover:bg-white/[0.06] hover:text-white'}`}>
            {pinned ? <PinOff size={15} aria-hidden /> : <Pin size={15} aria-hidden />}
          </button>
        </div>

        {/* grouped menu */}
        <nav className="flex-1 overflow-y-auto px-3 py-4">
          {GROUPS.map((group, gi) => (
            <div key={group.id} className={gi ? 'mt-5' : ''}>
              <p className="px-3 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#64748B]">{t(`biz.nav.groups.${group.id}`)}</p>
              <div className="flex flex-col gap-0.5">
                {group.items.map((id) => {
                  const Icon = ICON_OF[id]
                  const active = section === id
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => { onSection(id); if (!pinned) setPeek(false) }}
                      aria-current={active ? 'page' : undefined}
                      className={`group relative flex h-10 items-center gap-3 rounded-[10px] px-3 text-left text-[13.5px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A84FF] ${
                        active ? 'bg-white/[0.09] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]' : 'text-[#B6C2D4] hover:bg-white/[0.05] hover:text-white'
                      }`}
                    >
                      {active && <span className="absolute inset-y-2 left-0 w-[3px] rounded-r-full bg-[#0A84FF]" aria-hidden />}
                      <Icon size={17} aria-hidden className={active ? 'text-[#4DA3FF]' : 'text-[#8796AD] group-hover:text-white'} />
                      <span className="flex-1 truncate">{t(`biz.nav.${id}`)}</span>
                      {id === 'reviews' && unanswered > 0 && (
                        <span className="min-w-[20px] rounded-full bg-[#0A84FF] px-1.5 text-center text-[10.5px] font-bold leading-[18px] text-white" aria-label={t('biz.overview.unanswered').replace('{n}', String(unanswered))}>
                          {unanswered}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* who is signed in, and sign out */}
        <div className="border-t border-white/[0.07] p-3">
          <button type="button" onClick={() => onSection('profile')}
            className="flex w-full items-center gap-3 rounded-[12px] p-2 text-left transition-colors hover:bg-white/[0.05] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A84FF]">
            <span className="biz-native shrink-0 [&>span>span]:!border-white/15 [&>span>span]:!bg-[#0A84FF]/25 [&>span>span]:!text-white"><AccountAvatar account={account} size={38} /></span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-[13.5px] font-semibold text-white">{account?.name || '-'}</span>
              <span className="mt-0.5 block truncate text-[12px] text-[#94A3B8]">{account ? t(`biz.role.${account.role}`) : ''}</span>
            </span>
          </button>
          <button type="button" onClick={onLogout}
            className="mt-1 flex h-10 w-full items-center gap-3 rounded-[10px] px-3 text-[13.5px] text-[#FCA5A5] transition-colors hover:bg-[#EF4444]/10 hover:text-[#FECACA] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A84FF]">
            <LogOut size={17} aria-hidden />{t('biz.nav.logout')}
          </button>
        </div>
      </aside>

      <header className={`biz-surface sticky top-0 z-30 border-b border-[#E4E4E7] bg-white/95 backdrop-blur transition-[margin] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${offset}`}>
        <div className="flex h-[68px] items-center gap-3 px-3 sm:px-6">
          <span className="flex shrink-0 items-center md:hidden"><CRMark size={30} /></span>
          {!shown && (
            <button type="button" onClick={() => setPeek(true)} aria-label={t('biz.nav.open')} title={t('biz.nav.open')}
              className={`hidden h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#3F3F46] transition-colors hover:bg-[#F4F4F5] md:flex ${BIZ.focus}`}>
              <PanelLeft size={18} aria-hidden />
            </button>
          )}
          <div className="min-w-0 shrink">
            {(activeId || placesLoading) && (
              <PlaceSwitcher places={places} activeId={activeId ?? ''} onSwitch={onSwitch} loading={!!placesLoading && places.length === 0} />
            )}
          </div>
          <div className="hidden min-w-0 flex-1 justify-center px-2 sm:flex"><GlobalSearch items={searchItems} /></div>
          <div className="ml-auto flex shrink-0 items-center gap-1 sm:ml-0">
            <a href="/chat" className={`hidden h-10 items-center gap-2 rounded-lg border border-[#E4E4E7] bg-white px-3 text-[13px] font-medium text-[#27272A] transition-colors hover:border-[#A1A1AA] lg:flex ${BIZ.focus}`}>
              <MapIcon size={16} aria-hidden />{t('biz.header.map')}
            </a>
            <ThemeToggle />
            {activeId && (
              <NotificationsBell
                placeId={activeId}
                status={status}
                reason={reason}
                timeline={timeline}
                reviews={reviews}
                onOpenReviews={() => onSection('reviews')}
                onOpenOverview={() => onSection('overview')}
              />
            )}
            <ProfileMenu account={account} onProfile={() => onSection('profile')} onSettings={() => onSection('settings')} onLogout={onLogout} />
          </div>
        </div>
      </header>

      <main id="biz-main" className={`biz-surface px-3 pb-28 pt-5 transition-[margin] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:px-6 md:pb-10 md:pt-8 ${offset}`}>
        <div className="mx-auto w-full max-w-6xl">{children}</div>
      </main>

      <nav
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t border-white/10 bg-[#0A1226] pb-[env(safe-area-inset-bottom)] md:hidden"
        aria-label={t('biz.nav.kicker')}
      >
        {MOBILE_SECTIONS.map(({ id, icon: Icon }) => {
          const active = section === id
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSection(id)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#0A84FF] ${
                active ? 'text-white' : 'text-[#94A3B8]'
              }`}
            >
              {active && <span className="absolute inset-x-3 top-0 h-[3px] rounded-b bg-[#0A84FF]" aria-hidden />}
              <Icon size={19} aria-hidden className={active ? 'text-[#4DA3FF]' : ''} />
              <span className="max-w-full truncate px-0.5">{t(`biz.nav.short.${id}`)}</span>
              {id === 'reviews' && unanswered > 0 && (
                <span className="absolute right-[18%] top-1 h-2 w-2 rounded-full bg-[#0A84FF]" aria-hidden />
              )}
            </button>
          )
        })}
      </nav>
    </div>
  )
}
