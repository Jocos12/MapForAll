'use client'

import Link from 'next/link'
import { motion, useReducedMotion } from 'framer-motion'
import { memo, useEffect, useState } from 'react'
import { useI18n } from '@/components/I18nProvider'
import { cn } from '@/lib/design/cn'
import type { Trend } from '@/lib/trend'
import type { LucideIcon } from 'lucide-react'

function AnimatedNumber({ value }: { value: number }) {
  const reduced = useReducedMotion()
  const [n, setN] = useState(reduced ? value : 0)
  useEffect(() => {
    if (reduced) {
      setN(value)
      return
    }
    const start = performance.now()
    const from = n
    const dur = 600
    let raf = 0
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / dur)
      const eased = 1 - (1 - p) ** 3
      setN(Math.round(from + (value - from) * eased))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- animate from last displayed value
  }, [value, reduced])
  return <span>{n.toLocaleString()}</span>
}

/* One colour per card, in the brand palette, so a row of figures is easy to scan. */
const TONES = ['#0A6BD6', '#E0A100', '#0A8F55', '#6D4DE0', '#0891B2', '#D9485F']

export const StatCard = memo(function StatCard({
  label,
  value,
  href,
  icon: Icon,
  trend,
  trendPct,
  trendLabel,
  hint,
  index = 0,
}: {
  label: string
  value: number
  href?: string
  icon: LucideIcon
  trend?: Trend | null
  /** Legacy numeric percent. Ignored when it would read as −100% beside a positive value. */
  trendPct?: number | null
  trendLabel?: string
  hint?: string
  index?: number
}) {
  const { t } = useI18n()
  const reduced = useReducedMotion()
  const tone = TONES[index % TONES.length]
  const body = (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: reduced ? 0 : index * 0.06, duration: reduced ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
      title={hint}
      className={cn(
        'group relative overflow-hidden rounded-[20px] border border-black/[0.06] bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_12px_32px_-20px_rgba(16,24,40,0.18)]',
        'dark:border-white/[0.08] dark:bg-[#111A2E] dark:shadow-none',
        href && 'transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_1px_2px_rgba(16,24,40,0.05),0_20px_40px_-22px_rgba(16,24,40,0.28)]',
      )}
    >
      <span aria-hidden className="absolute inset-x-0 top-0 h-[3px]" style={{ background: tone }} />
      <span aria-hidden className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full opacity-[0.10] blur-2xl" style={{ background: tone }} />
      <div className="relative flex items-start justify-between gap-2">
        <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#475467] dark:text-white/55">
          {label}
        </p>
        <span className="flex h-10 w-10 items-center justify-center rounded-[12px] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]" style={{ background: tone }}>
          <Icon size={18} />
        </span>
      </div>
      <p className="relative mt-2 font-display text-[36px] font-semibold leading-none tracking-tight">
        <AnimatedNumber value={value} />
      </p>
      {(trend || typeof trendPct === 'number') && (
        <TrendLine trend={trend} trendPct={trendPct} value={value} label={trendLabel} newLabel={t('greet.trendNew')} noneLabel={t('admin.trend.none')} />
      )}
    </motion.div>
  )
  return href ? <Link href={href}>{body}</Link> : body
})

function TrendLine({
  trend,
  trendPct,
  value,
  label,
  newLabel,
  noneLabel,
}: {
  trend?: Trend | null
  trendPct?: number | null
  value: number
  label?: string
  newLabel: string
  noneLabel: string
}) {
  const resolved: Trend | null = trend
    ?? (typeof trendPct === 'number'
      ? (value > 0 && trendPct <= -100 ? { kind: 'none' } : { kind: 'pct', pct: trendPct })
      : null)
  if (!resolved || resolved.kind === 'none') {
    return <p className="relative mt-3 text-[12px] font-medium text-[#475467] dark:text-white/50"><span className="rounded-full bg-black/[0.05] px-2 py-0.5 dark:bg-white/10">{noneLabel}</span>{label ? ` ${label}` : ''}</p>
  }
  if (resolved.kind === 'new') {
    return <p className="relative mt-3 text-[12px] font-medium text-[#475467] dark:text-white/55"><span className="rounded-full bg-[#0A8F55]/12 px-2 py-0.5 font-semibold text-[#0A8F55] dark:text-[#4ADE9B]">{newLabel}</span>{label ? ` ${label}` : ''}</p>
  }
  const pct = resolved.pct
  return (
    <p
      className={cn(
        'relative mt-3 text-[12px] font-medium',
        pct > 0 && 'text-[#1F8A5B]',
        pct < 0 && 'text-red-600',
        pct === 0 && 'text-[#33435F] dark:text-white/50',
      )}
    >
      {pct > 0 ? '+' : ''}
      {pct}%{label ? ` ${label}` : ''}
    </p>
  )
}
