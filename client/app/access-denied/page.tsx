'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useI18n } from '@/components/I18nProvider'

export default function AccessDeniedPage() {
  const { t } = useI18n()
  const [area, setArea] = useState('')
  useEffect(() => {
    setArea(new URLSearchParams(window.location.search).get('area') ?? '')
  }, [])
  const body = area === 'business' ? t('admin.shell.businessDenied') : t('admin.shell.deniedBody')
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#F2F6FB] px-4 text-center dark:bg-[#0F0D0B]">
      <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#0066CC]">403</p>
      <h1 className="mt-2 font-display text-2xl font-semibold text-[#08122B] dark:text-[#EEF3F9]">{t('admin.denied')}</h1>
      <p className="mt-2 max-w-md text-[14px] text-[#33435F] dark:text-white/55">{body}</p>
      <Link href="/chat" className="mt-6 rounded-full bg-[#0066CC] px-5 py-2.5 text-[14px] font-medium text-white">
        {t('admin.shell.backApp')}
      </Link>
    </main>
  )
}
