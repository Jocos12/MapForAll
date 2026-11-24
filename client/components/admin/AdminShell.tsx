'use client'

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  Activity,
  BarChart3,
  Bell,
  Building2,
  ClipboardList,
  Flag,
  FolderTree,
  Gauge,
  Languages,
  LayoutDashboard,
  LogOut,
  MapPinned,
  Menu,
  MessageSquareWarning,
  Moon,
  PanelLeft,
  Pin,
  PinOff,
  Scale,
  Search,
  Settings,
  Shield,
  Sparkles,
  Sun,
  Users,
  X,
} from 'lucide-react'
import { useI18n } from '@/components/I18nProvider'
import { Avatar } from '@/components/ui/Avatar'
import { logoutAndRedirect } from '@/lib/authClient'
import { ToastProvider } from '@/components/ui/Toast'
import { AdminNavProgress } from '@/components/admin/AdminNavProgress'
import { CR_DARK, CR_LIGHT, CRMark, LangSwitch, paletteVars } from '@/components/landing/crTheme'

export const ADMIN_NAV = [
  { href: '/admin/dashboard', icon: LayoutDashboard, key: 'dashboard' },
  { href: '/admin/moderation', icon: Shield, key: 'moderation' },
  { href: '/admin/places', icon: MapPinned, key: 'places' },
  { href: '/admin/businesses', icon: Building2, key: 'businesses' },
  { href: '/admin/users', icon: Users, key: 'users' },
  { href: '/admin/reports', icon: Flag, key: 'reports' },
  { href: '/admin/reviews', icon: MessageSquareWarning, key: 'reviews' },
  { href: '/admin/categories', icon: FolderTree, key: 'categories' },
  { href: '/admin/translations', icon: Languages, key: 'translations' },
  { href: '/admin/impact', icon: BarChart3, key: 'impact' },
  { href: '/admin/insights', icon: Sparkles, key: 'insights' },
  { href: '/admin/scoring', icon: Gauge, key: 'scoring' },
  { href: '/admin/audit', icon: ClipboardList, key: 'audit' },
  { href: '/admin/settings', icon: Settings, key: 'settings' },
] as const

/* Sidebar sections: what the team looks at, what it moderates, who, and how it is set up. */
const ADMIN_GROUPS: { id: 'overview' | 'content' | 'people' | 'config'; keys: string[] }[] = [
  { id: 'overview', keys: ['dashboard', 'insights', 'impact'] },
  { id: 'content', keys: ['moderation', 'places', 'businesses', 'reviews', 'reports'] },
  { id: 'people', keys: ['users'] },
  { id: 'config', keys: ['categories', 'scoring', 'translations', 'settings', 'audit'] },
]

type Notif = { id: string; title: string; href: string; at: string }

function useTheme() {
  const [dark, setDark] = useState(false)
  useEffect(() => {
    const stored = localStorage.getItem('hodari_theme') === 'dark'
    setDark(stored)
    document.documentElement.classList.toggle('dark', stored)
  }, [])
  const toggle = useCallback(() => {
    setDark((prev) => {
      const next = !prev
      localStorage.setItem('hodari_theme', next ? 'dark' : 'light')
      document.documentElement.classList.toggle('dark', next)
      return next
    })
  }, [])
  return { dark, toggle }
}

export function AdminShell({
  children,
  actor,
}: {
  children: ReactNode
  actor: { name: string | null; email: string; role: string }
}) {
  const { t } = useI18n()
  const pathname = usePathname()
  const router = useRouter()
  const reduced = useReducedMotion()
  const { dark, toggle } = useTheme()
  /* Same behaviour as the business portal: pinned, the sidebar always shows; unpinned,
   * it hides and slides in while the pointer is on the left edge or on it, and the
   * page moves aside with it so nothing is covered. */
  const collapsed = false
  const [pinned, setPinned] = useState(true)
  const [peek, setPeek] = useState(false)
  useEffect(() => { try { setPinned(localStorage.getItem('hodari_admin_sidebar_pinned') !== '0') } catch { /* private mode */ } }, [])
  const togglePin = () => {
    setPinned((p) => {
      const next = !p
      try { localStorage.setItem('hodari_admin_sidebar_pinned', next ? '1' : '0') } catch { /* private mode */ }
      return next
    })
    setPeek(false)
  }
  const shown = pinned || peek
  const [mobileOpen, setMobileOpen] = useState(false)
  const [cmdOpen, setCmdOpen] = useState(false)
  const [cmdQuery, setCmdQuery] = useState('')
  const [notifs, setNotifs] = useState<Notif[]>([])
  const [bellOpen, setBellOpen] = useState(false)
  const [avatarOpen, setAvatarOpen] = useState(false)
  const [photo, setPhoto] = useState<string | null>(null)
  const [displayName, setDisplayName] = useState(actor.name || '')

  const active = useMemo(
    () => ADMIN_NAV.find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`)) ?? ADMIN_NAV[0],
    [pathname],
  )

  useEffect(() => {
    document.documentElement.classList.add('admin-app')
    return () => {
      document.documentElement.classList.remove('admin-app')
      // Never leave body locked if a modal was mid-open during unmount.
      document.body.style.overflow = ''
    }
  }, [])

  useEffect(() => {
    void fetch('/api/account', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        const profile = json?.profile
        if (!profile) return
        if (typeof profile.name === 'string') setDisplayName(profile.name)
        if (typeof profile.avatar === 'string' || profile.avatar === null) setPhoto(profile.avatar)
      })
      .catch(() => {})
    const onLocal = (event: Event) => setPhoto((event as CustomEvent<string | null>).detail)
    window.addEventListener('hodari-avatar', onLocal)
    let channel: BroadcastChannel | null = null
    try {
      channel = new BroadcastChannel('hodari-avatar')
      channel.onmessage = (event) => setPhoto(event.data?.url ?? null)
    } catch { /* unsupported */ }
    return () => {
      window.removeEventListener('hodari-avatar', onLocal)
      channel?.close()
    }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCmdOpen(true)
      }
      if (e.key === 'Escape') {
        setCmdOpen(false)
        setBellOpen(false)
        setAvatarOpen(false)
        setMobileOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (!cmdOpen && !mobileOpen) {
      document.body.style.overflow = ''
      return
    }
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [cmdOpen, mobileOpen])
  useEffect(() => {
    let cancelled = false
    async function loadNotifs() {
      try {
        const res = await fetch('/api/admin/notifications', { cache: 'no-store', credentials: 'include' })
        if (!res.ok) return
        const data = await res.json()
        if (!cancelled) setNotifs(Array.isArray(data.items) ? data.items : [])
      } catch { /* ignore */ }
    }
    void loadNotifs()
    const id = window.setInterval(loadNotifs, 15_000)
    return () => { cancelled = true; window.clearInterval(id) }
  }, [])

  const filteredNav = useMemo(() => {
    const q = cmdQuery.trim().toLowerCase()
    if (!q) return ADMIN_NAV
    return ADMIN_NAV.filter((item) => t(`admin.nav.${item.key}`).toLowerCase().includes(q) || item.key.includes(q))
  }, [cmdQuery, t])

  const crumb = t(`admin.nav.${active.key}`)

  const sidebar = (
    <aside
      className={`relative flex h-full flex-col bg-[#0A1226] text-[#E2E8F0] transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${collapsed ? 'w-[76px]' : 'w-[268px]'}`}
      style={{ backgroundImage: 'radial-gradient(120% 50% at 0% 0%, rgba(10,132,255,0.16), transparent 60%), radial-gradient(100% 40% at 100% 100%, rgba(34,196,122,0.08), transparent 60%)' }}
    >
      {/* brand */}
      <div className={`flex h-[68px] shrink-0 items-center gap-3 border-b border-white/[0.07] ${collapsed ? 'justify-center px-2' : 'pl-5 pr-3'}`}>
        <CRMark size={34} />
        {!collapsed && (
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-[15px] font-semibold tracking-[-0.01em] text-white">ConnectRwanda AI</p>
            <span className="mt-0.5 inline-flex rounded-[5px] bg-[#0A84FF]/20 px-1.5 py-px text-[10px] font-bold uppercase tracking-[0.12em] text-[#7CC0FF]">{t('admin.shell.console')}</span>
          </div>
        )}
        <button type="button" onClick={togglePin} aria-pressed={pinned} aria-label={t(pinned ? 'admin.shell.unpin' : 'admin.shell.pin')} title={t(pinned ? 'admin.shell.unpin' : 'admin.shell.pin')}
          className={`hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors md:flex ${pinned ? 'bg-white/10 text-white' : 'text-[#94A3B8] hover:bg-white/[0.06] hover:text-white'}`}>
          {pinned ? <PinOff size={15} aria-hidden /> : <Pin size={15} aria-hidden />}
        </button>
      </div>

      {/* grouped menu */}
      <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label={t('admin.shell.nav')}>
        {ADMIN_GROUPS.map((group, gi) => (
          <div key={group.id} className={gi ? 'mt-5' : ''}>
            {collapsed
              ? gi > 0 && <div aria-hidden className="mx-3 mb-3 h-px bg-white/[0.08]" />
              : <p className="px-3 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#64748B]">{t(`admin.shell.groups.${group.id}`)}</p>}
            <div className="flex flex-col gap-0.5">
              {group.keys.map((key) => {
                const item = ADMIN_NAV.find((row) => row.key === key)
                if (!item) return null
                const on = pathname === item.href || pathname.startsWith(`${item.href}/`)
                const Icon = item.icon
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch
                    onClick={() => setMobileOpen(false)}
                    title={t(`admin.nav.${item.key}`)}
                    aria-current={on ? 'page' : undefined}
                    className={`group relative flex h-10 items-center gap-3 rounded-[10px] px-3 text-[13.5px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A84FF] ${
                      on ? 'bg-white/[0.09] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]' : 'text-[#B6C2D4] hover:bg-white/[0.05] hover:text-white'
                    } ${collapsed ? 'justify-center' : ''}`}
                  >
                    {on && <span className="absolute inset-y-2 left-0 w-[3px] rounded-r-full bg-[#0A84FF]" aria-hidden />}
                    <Icon size={17} strokeWidth={on ? 2.2 : 1.8} className={`shrink-0 ${on ? 'text-[#4DA3FF]' : 'text-[#8796AD] group-hover:text-white'}`} aria-hidden />
                    {!collapsed && <span className="truncate">{t(`admin.nav.${item.key}`)}</span>}
                  </Link>
                )
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* who is signed in, sign out, collapse */}
      <div className="shrink-0 border-t border-white/[0.07] p-3">
        <Link href="/admin/settings" title={displayName || actor.email}
          className={`flex items-center gap-3 rounded-[12px] p-2 transition-colors hover:bg-white/[0.05] ${collapsed ? 'justify-center' : ''}`}>
          <span className="shrink-0 [&>span>span]:!border-white/15 [&>span>span]:!bg-[#0A84FF]/25 [&>span>span]:!text-white">
            <Avatar src={photo} name={displayName || actor.email} seed={actor.email} size="md" />
          </span>
          {!collapsed && (
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-[13.5px] font-semibold text-white">{displayName || actor.email}</span>
              <span className="mt-0.5 block truncate text-[12px] text-[#94A3B8]">{t(`admin.shell.role.${actor.role === 'moderator' ? 'moderator' : 'admin'}`)}</span>
            </span>
          )}
        </Link>
        <button type="button" onClick={() => void logoutAndRedirect('/login')} title={t('admin.shell.logout')}
          className={`mt-1 flex h-10 w-full items-center gap-3 rounded-[10px] px-3 text-[13.5px] font-medium text-[#F87171] transition-colors hover:bg-[#EF4444]/12 hover:text-[#FCA5A5] ${collapsed ? 'justify-center' : ''}`}>
          <LogOut size={17} aria-hidden />{!collapsed && t('admin.shell.logout')}
        </button>
      </div>
    </aside>
  )

  return (
    <div className="flex h-dvh max-h-dvh overflow-hidden bg-[#F5F7FB] text-[#0B1220] dark:bg-[#0B1220] dark:text-[#EEF3F9]">
      <AdminNavProgress />
      {!pinned && <div aria-hidden className="fixed inset-y-0 left-0 z-40 hidden w-3 md:block" onMouseEnter={() => setPeek(true)} />}
      <div
        className={`hidden h-full shrink-0 overflow-hidden transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] md:block ${shown ? 'w-[268px]' : 'w-0'}`}
        onMouseLeave={() => { if (!pinned) setPeek(false) }}
        onFocus={() => { if (!pinned) setPeek(true) }}
      >
        {sidebar}
      </div>
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            className="fixed inset-0 z-40 md:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <button type="button" className="absolute inset-0 bg-black/50" aria-label={t('admin.shell.closeMenu')} onClick={() => setMobileOpen(false)} />
            <motion.div
              className="absolute inset-y-0 left-0"
              initial={reduced ? false : { x: -260 }}
              animate={{ x: 0 }}
              exit={reduced ? undefined : { x: -260 }}
              transition={{ duration: reduced ? 0 : 0.2 }}
            >
              {sidebar}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <header style={paletteVars(dark ? CR_DARK : CR_LIGHT)} className="sticky top-0 z-30 flex h-[68px] shrink-0 items-center gap-3 border-b border-black/[0.06] bg-white/95 px-3 dark:border-white/[0.08] dark:bg-[#0B1220]/95 md:px-6">
          <div className="flex min-w-0 flex-1 basis-0 items-center gap-2">
          <button type="button" className="rounded-lg p-2 hover:bg-black/5 md:hidden dark:hover:bg-white/10" onClick={() => setMobileOpen(true)} aria-label={t('admin.shell.openMenu')}>
            <Menu size={18} />
          </button>
          {!shown && (
            <button type="button" className="hidden rounded-lg p-2 hover:bg-black/5 md:flex dark:hover:bg-white/10" onClick={() => setPeek(true)} aria-label={t('admin.shell.openMenu')} title={t('admin.shell.openMenu')}>
              <PanelLeft size={18} />
            </button>
          )}
          <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
            <ol className="flex items-center gap-1.5 truncate text-[13px] text-[#33435F] dark:text-white/50">
              <li><Link href="/admin/dashboard" className="hover:text-[#0066CC]">{t('admin.shell.console')}</Link></li>
              <li aria-hidden>/</li>
              <li className="truncate font-medium text-[#08122B] dark:text-white">{crumb}</li>
            </ol>
          </nav>
          </div>

          <button
            type="button"
            onClick={() => setCmdOpen(true)}
            className="hidden h-10 w-full max-w-[460px] shrink items-center gap-2.5 rounded-xl border border-black/[0.08] bg-[#F5F7FB] px-3 text-[13px] text-[#667085] transition-colors hover:border-[#0A6BD6]/40 sm:flex dark:border-white/10 dark:bg-white/[0.05] dark:text-white/55"
          >
            <Search size={16} />
            <span className="flex-1 text-left">{t('admin.shell.search')}</span>
            <kbd className="rounded-md border border-black/[0.08] bg-white px-1.5 py-0.5 font-sans text-[11px] dark:border-white/10 dark:bg-white/10">Ctrl K</kbd>
          </button>

          <div className="flex flex-1 basis-0 items-center justify-end gap-1">
          <LangSwitch id="admin" />

          <button type="button" onClick={toggle} className="rounded-lg p-2 hover:bg-black/5 dark:hover:bg-white/10" aria-label={t('admin.shell.theme')}>
            {dark ? <Sun size={17} /> : <Moon size={17} />}
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => { setBellOpen((v) => !v); setAvatarOpen(false) }}
              className="relative rounded-lg p-2 hover:bg-black/5 dark:hover:bg-white/10"
              aria-label={t('admin.shell.notifications')}
            >
              <Bell size={17} />
              {notifs.length > 0 && (
                <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#0066CC] px-1 text-[10px] font-semibold text-white">
                  {notifs.length > 9 ? '9+' : notifs.length}
                </span>
              )}
            </button>
            <AnimatePresence>
              {bellOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  className="absolute right-0 mt-2 w-80 overflow-hidden rounded-2xl border border-black/10 bg-white shadow-xl dark:border-white/10 dark:bg-[#08122B]"
                >
                  <p className="border-b border-black/5 px-3 py-2 text-[12px] font-semibold dark:border-white/10">{t('admin.shell.notifications')}</p>
                  {notifs.length === 0 ? (
                    <p className="px-3 py-6 text-center text-[13px] text-[#33435F]">{t('admin.shell.noNotifs')}</p>
                  ) : (
                    <ul className="max-h-72 overflow-y-auto">
                      {notifs.map((n) => (
                        <li key={n.id}>
                          <Link href={n.href} onClick={() => setBellOpen(false)} className="block px-3 py-2.5 text-[13px] hover:bg-[#0066CC]/8">
                            <span className="font-medium">{n.title}</span>
                            <span className="mt-0.5 block text-[11px] text-[#33435F]">{n.at}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => { setAvatarOpen((v) => !v); setBellOpen(false) }}
              className="flex h-11 w-11 items-center justify-center rounded-full"
              aria-label={t('admin.shell.account')}
            >
              <Avatar src={photo} name={displayName || actor.email} seed={actor.email} size="md" />
            </button>
            <AnimatePresence>
              {avatarOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  className="absolute right-0 mt-2 w-56 overflow-hidden rounded-2xl border border-black/10 bg-white py-1 shadow-xl dark:border-white/10 dark:bg-[#08122B]"
                >
                  <div className="border-b border-black/5 px-3 py-2 dark:border-white/10">
                    <p className="truncate text-[13px] font-medium">{displayName || actor.email}</p>
                    <p className="truncate text-[11px] text-[#33435F]">{actor.role}</p>
                  </div>
                  <Link href="/admin/settings" onClick={() => setAvatarOpen(false)} className="flex items-center gap-2 px-3 py-2 text-[13px] hover:bg-black/[0.04] dark:hover:bg-white/5">
                    <Settings size={14} /> {t('admin.nav.settings')}
                  </Link>
                  <button
                    type="button"
                    onClick={() => void logoutAndRedirect('/login')}
                    className="flex w-full items-center gap-2 px-3 py-2 text-[13px] text-[#B91C1C] hover:bg-red-50 dark:hover:bg-red-500/10"
                  >
                    <LogOut size={14} /> {t('admin.shell.logout')}
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          </div>
        </header>

        <main className="admin-scroll min-h-0 flex-1 overflow-x-hidden overflow-y-auto p-4 md:p-6">
          <ToastProvider>
            <AnimatePresence>
              <motion.div
                key={pathname}
                initial={reduced ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduced ? undefined : { opacity: 0 }}
                transition={{ duration: 0.18 }}
              >
                {children}
              </motion.div>
            </AnimatePresence>
          </ToastProvider>
        </main>
      </div>

      <AnimatePresence>
        {cmdOpen && (
          <motion.div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 px-4 pt-[12vh]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <button type="button" className="absolute inset-0" aria-label={t('admin.shell.closeMenu')} onClick={() => setCmdOpen(false)} />
            <motion.div
              role="dialog"
              aria-label={t('admin.shell.command')}
              initial={reduced ? false : { opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduced ? undefined : { opacity: 0, y: 8 }}
              transition={{ duration: reduced ? 0 : 0.2 }}
              className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-black/10 bg-white shadow-2xl dark:border-white/10 dark:bg-[#08122B]"
            >
              <div className="flex items-center gap-2 border-b border-black/5 px-3 dark:border-white/10">
                <Search size={16} className="text-[#33435F]" />
                <input
                  autoFocus
                  value={cmdQuery}
                  onChange={(e) => setCmdQuery(e.target.value)}
                  placeholder={t('admin.shell.commandHint')}
                  className="h-12 flex-1 bg-transparent text-[14px] outline-none"
                />
                <button type="button" onClick={() => setCmdOpen(false)} className="rounded-lg p-1.5 hover:bg-black/5 dark:hover:bg-white/10"><X size={16} /></button>
              </div>
              <ul className="max-h-72 overflow-y-auto py-1">
                {filteredNav.map((item) => {
                  const Icon = item.icon
                  return (
                    <li key={item.href}>
                      <button
                        type="button"
                        className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-[13.5px] hover:bg-[#0066CC]/10"
                        onClick={() => { setCmdOpen(false); setCmdQuery(''); router.push(item.href) }}
                      >
                        <Icon size={16} className="text-[#0066CC]" />
                        {t(`admin.nav.${item.key}`)}
                      </button>
                    </li>
                  )
                })}
                {filteredNav.length === 0 && (
                  <li className="px-3 py-6 text-center text-[13px] text-[#33435F]">{t('admin.shell.noResults')}</li>
                )}
              </ul>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function AdminComingSoon({ section }: { section: string }) {
  const { t } = useI18n()
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center rounded-3xl border border-dashed border-black/10 bg-white/60 px-6 text-center dark:border-white/10 dark:bg-white/5">
      <Activity className="mb-3 text-[#0066CC]" size={28} />
      <h1 className="font-display text-xl font-semibold">{t(`admin.nav.${section}`)}</h1>
      <p className="mt-2 max-w-md text-[14px] text-[#33435F] dark:text-white/55">{t('admin.shell.comingSoon')}</p>
      <Scale className="mt-6 text-black/10 dark:text-white/10" size={48} />
    </div>
  )
}
