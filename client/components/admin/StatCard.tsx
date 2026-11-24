'use client'

import Link from 'next/link'
import { motion, useReducedMotion } from 'framer-motion'
import { memo, useEffect, useState } from 'react'
import { useI18n } from '@/components/I18nProvider'
import { cn } from '@/lib/design/cn'
import type { Trend } from '@/lib/trend'
import { ArrowDownRight, ArrowUpRight, Minus, type LucideIcon } from 'lucide-react'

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
  const body = (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: reduced ? 0 : index * 0.06, duration: reduced ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
      title={hint}
      className={cn(
        'group rounded-2xl border border-black/[0.07] bg-white px-5 py-4',
        'dark:border-white/[0.08] dark:bg-[#111A2E]',
        href && 'transition-colors duration-200 hover:border-black/[0.14] dark:hover:border-white/[0.16]',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13px] font-medium text-[#475467] dark:text-white/60">{label}</p>
        <Icon size={16} className="text-[#98A2B3] dark:text-white/40" aria-hidden />
      </div>
      <div className="mt-3 flex items-end justify-between gap-3">
        <p className="font-display text-[30px] font-semibold leading-none tracking-tight">
          <AnimatedNumber value={value} />
        </p>
        {(trend || typeof trendPct === 'number') && (
          <TrendLine trend={trend} trendPct={trendPct} value={value} newLabel={t('greet.trendNew')} noneLabel={t('admin.trend.none')} />
        )}
      </div>
      {trendLabel && (trend || typeof trendPct === 'number') && (
        <p className="mt-2 text-[11.5px] text-[#98A2B3] dark:text-white/40">{trendLabel}</p>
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
  const chip = 'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[12px] font-semibold'
  if (!resolved || resolved.kind === 'none') {
    return <span className={cn(chip, 'bg-black/[0.04] text-[#667085] dark:bg-white/[0.07] dark:text-white/55')}><Minus size={12} aria-hidden />{noneLabel}{label ? ` ${label}` : ''}</span>
  }
  if (resolved.kind === 'new') {
    return <span className={cn(chip, 'bg-[#0A8F55]/10 text-[#067647] dark:text-[#4ADE9B]')}><ArrowUpRight size={12} aria-hidden />{newLabel}{label ? ` ${label}` : ''}</span>
  }
  const pct = resolved.pct
  return (
    <span
      className={cn(
        chip,
        pct > 0 && 'bg-[#0A8F55]/10 text-[#067647] dark:text-[#4ADE9B]',
        pct < 0 && 'bg-red-500/10 text-[#B42318] dark:text-[#FCA5A5]',
        pct === 0 && 'bg-black/[0.04] text-[#667085] dark:bg-white/[0.07] dark:text-white/55',
      )}
    >
      {pct > 0 ? <ArrowUpRight size={12} aria-hidden /> : pct < 0 ? <ArrowDownRight size={12} aria-hidden /> : <Minus size={12} aria-hidden />}
      {pct > 0 ? '+' : ''}
      {pct}%{label ? ` ${label}` : ''}
    </span>
  )
}
