'use client'

/**
 * ConnectRwanda AI landing page, Apple-style edition.
 *
 * Principles: one idea per section, very large type, lots of space, real
 * app screens inside device frames, calm motion (fade and rise once, a
 * scroll-linked hero, a sticky phone whose screen changes with the text).
 *
 * Sections: hero, problem, features (sticky phone), live map (laptop),
 * voice, who it is for, numbers, call to action, footer.
 *
 * The page scrolls inside its own container because the app's global CSS
 * keeps <html>/<body> at overflow:hidden for the chat screens. Every
 * whileInView / useInView uses that container as its root.
 *
 * The previous design is kept in ConnectRwandaLanding.tsx.
 */

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { AnimatePresence, motion, useInView, useReducedMotion, useScroll, useTransform } from 'framer-motion'
import { Accessibility, ArrowRight, Bus, ChevronRight, MapPin, Mic, Navigation, Search } from 'lucide-react'
import { useI18n, type Lang } from '@/components/I18nProvider'
import { CR_DARK, CR_LIGHT, CRMark, LangSwitch, ThemeSwitch, paletteVars, useCrTheme, type Theme } from '@/components/landing/crTheme'
import { JOURNEY_CAMERA, type MapLabels } from '@/components/landing/CityMap'

const CityMap = dynamic(() => import('@/components/landing/CityMap'), { ssr: false })

const EASE = [0.16, 1, 0.3, 1] as const
const DISPLAY = 'font-[family-name:var(--font-inter)]'

/* ── Tones ─────────────────────────────────────────────────────────────── */

type Tone = { page: string; alt: string; text: string; sub: string; card: string; line: string; accent: string }
const TONES: Record<Theme, Tone> = {
  light: { page: '#FFFFFF', alt: '#F5F5F7', text: '#1D1D1F', sub: '#6E6E73', card: '#FFFFFF', line: 'rgba(0,0,0,0.08)', accent: '#0066CC' },
  dark: { page: '#000000', alt: '#161617', text: '#F5F5F7', sub: '#A1A1A6', card: '#1D1D1F', line: 'rgba(255,255,255,0.10)', accent: '#2997FF' },
}
/** Sections that stay dark in both themes (hero, laptop, voice, final call). */
const INK: Tone = { page: '#000000', alt: '#0B0B0C', text: '#F5F5F7', sub: '#A1A1A6', card: '#1D1D1F', line: 'rgba(255,255,255,0.12)', accent: '#2997FF' }

/* ── Texts ─────────────────────────────────────────────────────────────── */

const COPY = {
  en: {
    nav: { features: 'Features', map: 'Live map', voice: 'Voice', who: 'For everyone' },
    start: 'Get started', open: 'Open the app', signin: 'Sign in',
    hero: { kicker: 'ConnectRwanda AI', title1: 'Kigali,', title2: 'in your pocket.', sub: 'Ask where to go. Get the bus, the route and the place, in your language.', cta: 'Try it free', more: 'See how it works' },
    chat: { ask: 'Which bus goes to Kimironko market?', reply: 'Take line 305 from Remera. It leaves in 4 min, the stop is a 3 min walk.', place: 'Kimironko Market', meta: 'Open now · Step-free entrance', input: 'Ask anything…' },
    problem: {
      title: 'Getting around should not be a guess.',
      sub: 'Every day, people in Kigali lose time to questions a phone should answer.',
      items: [
        ['Which bus?', 'Lines, stops and times are hard to find.'],
        ['Where exactly?', 'Many places have no clear address or photo.'],
        ['Can I get in?', 'Ramps and step-free entrances are rarely listed.'],
        ['In my language?', 'Most apps speak neither Kinyarwanda nor French.'],
      ],
    },
    features: {
      title: 'One assistant. Every trip.',
      steps: [
        ['Navigation', 'From where you stand to the door.', 'Walking, bus and moto legs on one map, with the time each one takes.'],
        ['Live buses', 'Know when it leaves.', 'Upcoming departures near you, refreshed as the buses move.'],
        ['Voice', 'Just say it.', 'Speak in Kinyarwanda, French or English. The answer is read back to you.'],
        ['Accessible places', 'Know before you go.', 'Ramps, step-free entrances and accessible toilets, confirmed by the community.'],
      ],
    },
    bus: { title: 'Departures', near: 'Near you · Remera', min: 'min', now: 'Now' },
    nav2: { eta: '12 min', legs: 'Walk 3 min · Bus 305 · 2 stops', go: 'Start' },
    voice: { listening: 'Listening…', said: 'Nshaka kujya ku isoko rya Kimironko.', meaning: 'I want to go to Kimironko market.' },
    access: { place: 'Kigali Convention Centre', b1: 'Ramp', b2: 'Step-free', b3: 'Accessible toilet', confirmed: 'Confirmed by 12 people' },
    map: { eyebrow: 'Live map', title: 'The whole city, moving.', sub: 'Bus lines, stops and vehicles on a real map of Kigali.' },
    voiceSec: { eyebrow: 'Voice', quote: '“Ndashaka bisi ijya i Nyabugogo.”', sub: 'Speak naturally. ConnectRwanda AI understands, answers and reads the answer aloud.', langs: ['Kinyarwanda', 'Français', 'English'] },
    who: {
      title: 'Made for everyone in Kigali.',
      cards: [
        ['Daily commuters', 'The right bus, the first time.', '/landing/kigali-street-real.jpg'],
        ['People with disabilities', 'Places you can actually enter.', '/landing/kigali-ramp.jpg'],
        ['Local businesses', 'Be found by the people nearby.', '/landing/kigali-market-real.jpg'],
        ['Visitors', 'A local guide that speaks your language.', '/landing/kigali-aerial.jpg'],
      ],
    },
    numbers: { title: 'Simple by design.', items: [['3', 'languages'], ['4', 'services in one app'], ['24/7', 'always available'], ['0', 'cost to try']] },
    final: { title: 'Your next trip starts here.', sub: 'Free. In your language. Ready now.', cta: 'Get started', alt: 'Sign in' },
    footer: { line: 'Smart and accessible mobility for Rwanda.', cols: [['Product', ['Features', 'Live map', 'Voice']], ['Account', ['Sign in', 'Create account']]], rights: 'All rights reserved.' },
  },
  fr: {
    nav: { features: 'Fonctions', map: 'Carte en direct', voice: 'Voix', who: 'Pour tous' },
    start: 'Commencer', open: "Ouvrir l'app", signin: 'Se connecter',
    hero: { kicker: 'ConnectRwanda AI', title1: 'Kigali,', title2: 'dans votre poche.', sub: 'Demandez où aller. Recevez le bus, le trajet et le lieu, dans votre langue.', cta: 'Essayer gratuitement', more: 'Voir comment ça marche' },
    chat: { ask: 'Quel bus va au marché de Kimironko ?', reply: 'Prenez la ligne 305 depuis Remera. Départ dans 4 min, l’arrêt est à 3 min à pied.', place: 'Marché de Kimironko', meta: 'Ouvert · Entrée sans marche', input: 'Posez une question…' },
    problem: {
      title: 'Se déplacer ne devrait pas être un pari.',
      sub: 'Chaque jour, à Kigali, on perd du temps sur des questions qu’un téléphone devrait résoudre.',
      items: [
        ['Quel bus ?', 'Lignes, arrêts et horaires sont difficiles à trouver.'],
        ['Où exactement ?', 'Beaucoup de lieux n’ont ni adresse claire ni photo.'],
        ['Puis-je entrer ?', 'Rampes et entrées sans marche sont rarement indiquées.'],
        ['Dans ma langue ?', 'La plupart des apps ne parlent ni kinyarwanda ni français.'],
      ],
    },
    features: {
      title: 'Un assistant. Tous vos trajets.',
      steps: [
        ['Navigation', 'De là où vous êtes jusqu’à la porte.', 'Marche, bus et moto sur une seule carte, avec la durée de chaque étape.'],
        ['Bus en direct', 'Sachez quand il part.', 'Les prochains départs près de vous, mis à jour au fil des bus.'],
        ['Voix', 'Dites-le simplement.', 'Parlez en kinyarwanda, français ou anglais. La réponse vous est lue.'],
        ['Lieux accessibles', 'Sachez avant d’y aller.', 'Rampes, entrées sans marche et toilettes accessibles, confirmées par la communauté.'],
      ],
    },
    bus: { title: 'Départs', near: 'Près de vous · Remera', min: 'min', now: 'Maint.' },
    nav2: { eta: '12 min', legs: 'Marche 3 min · Bus 305 · 2 arrêts', go: 'Partir' },
    voice: { listening: 'À l’écoute…', said: 'Nshaka kujya ku isoko rya Kimironko.', meaning: 'Je veux aller au marché de Kimironko.' },
    access: { place: 'Kigali Convention Centre', b1: 'Rampe', b2: 'Sans marche', b3: 'Toilettes accessibles', confirmed: 'Confirmé par 12 personnes' },
    map: { eyebrow: 'Carte en direct', title: 'Toute la ville, en mouvement.', sub: 'Lignes, arrêts et bus sur une vraie carte de Kigali.' },
    voiceSec: { eyebrow: 'Voix', quote: '« Ndashaka bisi ijya i Nyabugogo. »', sub: 'Parlez naturellement. ConnectRwanda AI comprend, répond et lit la réponse à voix haute.', langs: ['Kinyarwanda', 'Français', 'English'] },
    who: {
      title: 'Pensé pour tout Kigali.',
      cards: [
        ['Navetteurs', 'Le bon bus, du premier coup.', '/landing/kigali-street-real.jpg'],
        ['Personnes handicapées', 'Des lieux où l’on peut vraiment entrer.', '/landing/kigali-ramp.jpg'],
        ['Commerces locaux', 'Être trouvé par les gens du quartier.', '/landing/kigali-market-real.jpg'],
        ['Visiteurs', 'Un guide local qui parle votre langue.', '/landing/kigali-aerial.jpg'],
      ],
    },
    numbers: { title: 'Simple, par conception.', items: [['3', 'langues'], ['4', 'services en une app'], ['24/7', 'toujours disponible'], ['0', 'franc pour essayer']] },
    final: { title: 'Votre prochain trajet commence ici.', sub: 'Gratuit. Dans votre langue. Prêt maintenant.', cta: 'Commencer', alt: 'Se connecter' },
    footer: { line: 'Mobilité intelligente et accessible pour le Rwanda.', cols: [['Produit', ['Fonctions', 'Carte en direct', 'Voix']], ['Compte', ['Se connecter', 'Créer un compte']]], rights: 'Tous droits réservés.' },
  },
  rw: {
    nav: { features: 'Ibikorwa', map: 'Ikarita', voice: 'Ijwi', who: 'Kuri bose' },
    start: 'Tangira', open: 'Fungura porogaramu', signin: 'Injira',
    hero: { kicker: 'ConnectRwanda AI', title1: 'Kigali,', title2: 'mu ntoki zawe.', sub: 'Baza aho ujya. Ubone bisi, inzira n’aho hantu, mu rurimi rwawe.', cta: 'Gerageza ku buntu', more: 'Reba uko ikora' },
    chat: { ask: 'Ni iyihe bisi ijya ku isoko rya Kimironko?', reply: 'Fata umurongo 305 i Remera. Igenda mu minota 4, aho ihagarara ni iminota 3 n’amaguru.', place: 'Isoko rya Kimironko', meta: 'Rirafunguye · Nta ntambwe', input: 'Baza icyo ushaka…' },
    problem: {
      title: 'Kugenda ntibikwiye kuba amahirwe.',
      sub: 'Buri munsi i Kigali, abantu batakaza igihe ku bibazo telefone yakagombye gusubiza.',
      items: [
        ['Iyihe bisi?', 'Imirongo, aho zihagarara n’amasaha biragoye kubona.'],
        ['Ni he neza?', 'Ahantu henshi ntihagira aderesi isobanutse cyangwa ifoto.'],
        ['Nshobora kwinjira?', 'Inzira z’abafite ubumuga ntizikunze kugaragazwa.'],
        ['Mu rurimi rwanjye?', 'Porogaramu nyinshi ntizivuga Ikinyarwanda.'],
      ],
    },
    features: {
      title: 'Umufasha umwe. Ingendo zose.',
      steps: [
        ['Inzira', 'Kuva aho uri kugeza ku muryango.', 'Amaguru, bisi na moto ku ikarita imwe, n’igihe buri gice gifata.'],
        ['Bisi ako kanya', 'Menya igihe igenda.', 'Bisi zigiye kugenda hafi yawe, zivugururwa uko zigenda.'],
        ['Ijwi', 'Vuga gusa.', 'Vuga mu Kinyarwanda, Igifaransa cyangwa Icyongereza. Igisubizo kirasomwa.'],
        ['Ahantu hagerwaho', 'Menya mbere yo kujyayo.', 'Inzira zinyerera, kwinjira nta ntambwe n’ubwiherero, byemejwe n’abaturage.'],
      ],
    },
    bus: { title: 'Bisi zigenda', near: 'Hafi yawe · Remera', min: 'min', now: 'Ubu' },
    nav2: { eta: 'Iminota 12', legs: 'Amaguru 3 min · Bisi 305 · aho 2', go: 'Tangira' },
    voice: { listening: 'Ndumva…', said: 'Nshaka kujya ku isoko rya Kimironko.', meaning: 'Ndashaka kujya ku isoko rya Kimironko.' },
    access: { place: 'Kigali Convention Centre', b1: 'Inzira inyerera', b2: 'Nta ntambwe', b3: 'Ubwiherero', confirmed: 'Byemejwe n’abantu 12' },
    map: { eyebrow: 'Ikarita', title: 'Umujyi wose, ugenda.', sub: 'Imirongo ya bisi, aho zihagarara n’imodoka ku ikarita nyayo ya Kigali.' },
    voiceSec: { eyebrow: 'Ijwi', quote: '“Ndashaka bisi ijya i Nyabugogo.”', sub: 'Vuga uko usanzwe uvuga. ConnectRwanda AI irumva, igasubiza kandi igasoma igisubizo.', langs: ['Kinyarwanda', 'Français', 'English'] },
    who: {
      title: 'Yakorewe buri wese i Kigali.',
      cards: [
        ['Abagenda buri munsi', 'Bisi nyayo, ubwa mbere.', '/landing/kigali-street-real.jpg'],
        ['Abafite ubumuga', 'Ahantu ushobora kwinjira koko.', '/landing/kigali-ramp.jpg'],
        ['Abacuruzi', 'Mumenyekane ku bari hafi.', '/landing/kigali-market-real.jpg'],
        ['Abashyitsi', 'Umuyobozi uvuga ururimi rwawe.', '/landing/kigali-aerial.jpg'],
      ],
    },
    numbers: { title: 'Byoroshye.', items: [['3', 'indimi'], ['4', 'serivisi muri imwe'], ['24/7', 'igihe cyose'], ['0', 'ikiguzi cyo kugerageza']] },
    final: { title: 'Urugendo rwawe rutaha rutangirira hano.', sub: 'Ku buntu. Mu rurimi rwawe. Biteguye ubu.', cta: 'Tangira', alt: 'Injira' },
    footer: { line: 'Ingendo zoroshye kandi zigerwaho mu Rwanda.', cols: [['Porogaramu', ['Ibikorwa', 'Ikarita', 'Ijwi']], ['Konti', ['Injira', 'Fungura konti']]], rights: 'Uburenganzira bwose burabitswe.' },
  },
} as const
type Widen<T> = T extends string ? string : { [K in keyof T]: Widen<T[K]> }
type Copy = Widen<(typeof COPY)['en']>

/* ── Scroll context ────────────────────────────────────────────────────── */

const ScrollCtx = createContext<RefObject<HTMLDivElement | null> | null>(null)
const useScroller = () => useContext(ScrollCtx)!

function Reveal({ children, delay = 0, className = '' }: { children: ReactNode; delay?: number; className?: string }) {
  const root = useScroller()
  const reduce = useReducedMotion()
  return (
    <motion.div className={className}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, root, margin: '0px 0px -12% 0px' }}
      transition={{ duration: 0.9, ease: EASE, delay }}>
      {children}
    </motion.div>
  )
}

function Section({ id, tone, children, className = '' }: { id?: string; tone: Tone; children: ReactNode; className?: string }) {
  return (
    <section id={id} className={`relative scroll-mt-12 px-5 sm:px-8 ${className}`} style={{ background: tone.page, color: tone.text }}>
      {children}
    </section>
  )
}

/* ── Device frames ─────────────────────────────────────────────────────── */

function Phone({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`relative mx-auto aspect-[9/19.3] w-[270px] sm:w-[300px] rounded-[3.1rem] bg-[#1d1d1f] p-[11px] shadow-[0_0_0_1.5px_#3a3a3c,0_50px_100px_-30px_rgba(0,0,0,0.55)] ${className}`}>
      <div className="relative h-full w-full overflow-hidden rounded-[2.5rem] bg-white text-[#1D1D1F]">
        <div className="absolute left-1/2 top-2.5 z-30 h-[26px] w-[92px] -translate-x-1/2 rounded-full bg-black" />
        <div className="absolute inset-x-0 top-0 z-20 flex h-11 items-center justify-between px-7 pt-1 text-[12px] font-semibold">
          <span>9:41</span><span className="flex items-center gap-1"><span className="h-2.5 w-4 rounded-[3px] border border-current p-[1px]"><span className="block h-full w-3/4 rounded-[1px] bg-current" /></span></span>
        </div>
        {children}
      </div>
    </div>
  )
}

function Laptop({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[980px]">
      <div className="relative rounded-t-[1.4rem] bg-[#0d0d0d] p-[2.2%] shadow-[0_0_0_1.5px_#2c2c2e]">
        <div className="absolute left-1/2 top-[0.9%] h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-[#1f2a33]" />
        <div className="relative aspect-[16/10] overflow-hidden rounded-[0.4rem] bg-[#111]">{children}</div>
      </div>
      <div className="relative mx-[-6%] h-[14px] rounded-b-[1.2rem] bg-gradient-to-b from-[#d3d4d8] to-[#8e8f93] sm:h-[18px]">
        <div className="absolute left-1/2 top-0 h-[6px] w-[16%] -translate-x-1/2 rounded-b-lg bg-[#a7a8ac]" />
      </div>
    </div>
  )
}

/* ── App screens ───────────────────────────────────────────────────────── */

function AppHeader({ title }: { title: string }) {
  return (
    <div className="flex items-center gap-2 px-5 pt-12 pb-3">
      <CRMark size={24} />
      <span className="text-[15px] font-semibold tracking-tight">{title}</span>
    </div>
  )
}

/** Hero screen: a short conversation that plays itself while visible. */
function ChatScreen({ c }: { c: Copy }) {
  const root = useScroller()
  const box = useRef<HTMLDivElement>(null)
  const inView = useInView(box, { root, amount: 0.4 })
  const reduce = useReducedMotion()
  const [step, setStep] = useState(reduce ? 4 : 0)
  useEffect(() => {
    if (reduce) { setStep(4); return }
    if (!inView) return
    const at = [600, 1500, 3000, 3700, 11000]
    const timers = at.map((ms, i) => setTimeout(() => setStep(i === 4 ? 0 : i + 1), ms))
    const loop = setInterval(() => {
      setStep(0)
      at.slice(0, 4).forEach((ms, i) => timers.push(setTimeout(() => setStep(i + 1), ms)))
    }, 11600)
    return () => { timers.forEach(clearTimeout); clearInterval(loop) }
  }, [inView, reduce])
  const pop = { initial: { opacity: 0, y: 12, scale: 0.97 }, animate: { opacity: 1, y: 0, scale: 1 }, exit: { opacity: 0 }, transition: { duration: 0.5, ease: EASE } }
  return (
    <div ref={box} className="flex h-full flex-col bg-[#F5F5F7]">
      <AppHeader title="ConnectRwanda AI" />
      <div className="flex flex-1 flex-col gap-2.5 overflow-hidden px-3.5 pt-2">
        <AnimatePresence>
          {step >= 1 && (
            <motion.div key="ask" {...pop} className="ml-auto max-w-[82%] rounded-[1.15rem] rounded-br-md bg-[#0A84FF] px-3.5 py-2 text-[13px] leading-snug text-white">{c.chat.ask}</motion.div>
          )}
          {step === 2 && (
            <motion.div key="typing" {...pop} className="flex w-14 items-center gap-1 rounded-[1.15rem] bg-white px-3.5 py-3 shadow-sm">
              {[0, 1, 2].map((i) => (
                <motion.span key={i} className="h-1.5 w-1.5 rounded-full bg-[#8E8E93]" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1, repeat: Infinity, delay: i * 0.18 }} />
              ))}
            </motion.div>
          )}
          {step >= 3 && (
            <motion.div key="reply" {...pop} className="max-w-[88%] rounded-[1.15rem] rounded-bl-md bg-white px-3.5 py-2.5 text-[13px] leading-snug shadow-sm">{c.chat.reply}</motion.div>
          )}
          {step >= 4 && (
            <motion.div key="card" {...pop} className="max-w-[88%] overflow-hidden rounded-2xl bg-white shadow-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/landing/kigali-market-real.jpg" alt="" className="h-24 w-full object-cover" />
              <div className="px-3 py-2.5">
                <div className="text-[13px] font-semibold">{c.chat.place}</div>
                <div className="mt-0.5 text-[11px] text-[#6E6E73]">{c.chat.meta}</div>
                <div className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-[#0066CC]">
                  <Bus size={12} /> 305 <span className="h-[2px] flex-1 rounded-full bg-gradient-to-r from-[#0A84FF] to-[#34C759]" /> <MapPin size={12} />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className="m-3 flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-[12px] text-[#8E8E93] shadow-sm">
        <Search size={13} /> <span className="flex-1">{c.chat.input}</span>
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0A84FF] text-white"><Mic size={12} /></span>
      </div>
    </div>
  )
}

function NavScreen({ c, labels }: { c: Copy; labels: MapLabels }) {
  return (
    <div className="relative h-full">
      <CityMap theme="light" pal={CR_LIGHT} labels={labels} layers={{ journey: true, you: true }} camera={JOURNEY_CAMERA} fit="journey" interactive={false} className="absolute inset-0" />
      <div className="absolute inset-x-3 bottom-3 z-[500] rounded-2xl bg-white/95 p-4 shadow-lg">
        <div className="flex items-baseline justify-between">
          <span className="text-[22px] font-semibold tracking-tight">{c.nav2.eta}</span>
          <span className="rounded-full bg-[#0A84FF] px-3 py-1 text-[12px] font-semibold text-white">{c.nav2.go}</span>
        </div>
        <div className="mt-1 text-[12px] text-[#6E6E73]">{c.nav2.legs}</div>
      </div>
    </div>
  )
}

function BusScreen({ c }: { c: Copy }) {
  const [tick, setTick] = useState(0)
  useEffect(() => { const id = setInterval(() => setTick((n) => n + 1), 4000); return () => clearInterval(id) }, [])
  const rows = [
    { line: '305', to: 'Kimironko', color: '#0A84FF', min: 4 },
    { line: '102', to: 'Nyabugogo', color: '#34C759', min: 7 },
    { line: '211', to: 'Kicukiro', color: '#FF9F0A', min: 11 },
    { line: '305', to: 'Remera', color: '#0A84FF', min: 16 },
    { line: '404', to: 'Gisozi', color: '#AF52DE', min: 22 },
  ]
  return (
    <div className="h-full bg-[#F5F5F7]">
      <AppHeader title={c.bus.title} />
      <div className="px-5 pb-2 text-[12px] text-[#6E6E73]">{c.bus.near}</div>
      <div className="mx-3 overflow-hidden rounded-2xl bg-white">
        {rows.map((r, i) => {
          const left = Math.max(0, r.min - (tick % 4))
          return (
            <div key={i} className="flex items-center gap-3 border-b border-black/5 px-4 py-3 last:border-0">
              <span className="flex h-8 w-11 items-center justify-center rounded-lg text-[12px] font-bold text-white" style={{ background: r.color }}>{r.line}</span>
              <span className="flex-1 text-[14px] font-medium">{r.to}</span>
              <motion.span key={left} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="text-[14px] font-semibold tabular-nums" style={{ color: left <= 1 ? '#34C759' : '#1D1D1F' }}>
                {left <= 1 ? c.bus.now : `${left} ${c.bus.min}`}
              </motion.span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Waveform({ bars = 28, color = '#0A84FF', height = 56 }: { bars?: number; color?: string; height?: number }) {
  const reduce = useReducedMotion()
  return (
    <div className="flex items-center justify-center gap-[3px]" style={{ height }} aria-hidden>
      {Array.from({ length: bars }, (_, i) => {
        const base = 0.25 + 0.75 * Math.abs(Math.sin(i * 1.7))
        return (
          <motion.span key={i} className="w-[3px] rounded-full" style={{ background: color, height: height * base }}
            animate={reduce ? undefined : { scaleY: [0.35, 1, 0.5, 0.9, 0.35] }}
            transition={{ duration: 1.4, repeat: Infinity, delay: (i % 7) * 0.09, ease: 'easeInOut' }} />
        )
      })}
    </div>
  )
}

function VoiceScreen({ c }: { c: Copy }) {
  return (
    <div className="flex h-full flex-col items-center bg-white px-6 pt-20 text-center">
      <div className="text-[13px] font-medium text-[#6E6E73]">{c.voice.listening}</div>
      <div className="mt-10"><Waveform /></div>
      <p className="mt-10 text-[20px] font-semibold leading-tight tracking-tight">{c.voice.said}</p>
      <p className="mt-3 text-[13px] text-[#6E6E73]">{c.voice.meaning}</p>
      <div className="mt-auto mb-12 flex h-16 w-16 items-center justify-center rounded-full bg-[#0A84FF] text-white shadow-[0_0_0_10px_rgba(10,132,255,0.15)]"><Mic size={26} /></div>
    </div>
  )
}

function AccessScreen({ c }: { c: Copy }) {
  return (
    <div className="h-full bg-[#F5F5F7]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/landing/kigali-ramp.jpg" alt="" className="h-[46%] w-full object-cover" />
      <div className="-mt-6 mx-3 rounded-2xl bg-white p-4 shadow-sm">
        <div className="text-[17px] font-semibold tracking-tight">{c.access.place}</div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {[c.access.b1, c.access.b2, c.access.b3].map((b) => (
            <span key={b} className="flex items-center gap-1 rounded-full bg-[#34C759]/12 px-2.5 py-1 text-[11px] font-semibold text-[#248A3D]">
              <Accessibility size={11} />{b}
            </span>
          ))}
        </div>
        <div className="mt-3 text-[11px] text-[#6E6E73]">{c.access.confirmed}</div>
      </div>
    </div>
  )
}

/* ── Sections ──────────────────────────────────────────────────────────── */

function Hero({ c, cta }: { c: Copy; cta: string }) {
  const root = useScroller()
  const ref = useRef<HTMLDivElement>(null)
  const reduce = useReducedMotion()
  const { scrollYProgress } = useScroll({ container: root, target: ref, offset: ['start start', 'end start'] })
  const phoneY = useTransform(scrollYProgress, [0, 1], reduce ? [0, 0] : [0, -120])
  const phoneScale = useTransform(scrollYProgress, [0, 0.6], reduce ? [1, 1] : [1, 1.08])
  const textOpacity = useTransform(scrollYProgress, [0, 0.35], [1, 0])
  const textY = useTransform(scrollYProgress, [0, 0.35], reduce ? [0, 0] : [0, -40])
  return (
    <Section tone={INK} className="overflow-hidden pt-28 sm:pt-36">
      <div ref={ref} className="mx-auto max-w-[1100px] text-center">
        <motion.div style={{ opacity: textOpacity, y: textY }}>
          <motion.p initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease: EASE }}
            className="text-[17px] font-semibold sm:text-[21px]" style={{ color: INK.accent }}>{c.hero.kicker}</motion.p>
          <motion.h1 initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1, ease: EASE, delay: 0.08 }}
            className={`${DISPLAY} mt-3 text-[48px] font-semibold leading-[1.02] tracking-[-0.035em] sm:text-[80px] lg:text-[96px]`}>
            {c.hero.title1}<br /><span className="bg-gradient-to-r from-[#2997FF] via-[#5AC8FA] to-[#34C759] bg-clip-text text-transparent">{c.hero.title2}</span>
          </motion.h1>
          <motion.p initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1, ease: EASE, delay: 0.18 }}
            className="mx-auto mt-6 max-w-[620px] text-[19px] leading-snug sm:text-[24px]" style={{ color: INK.sub }}>{c.hero.sub}</motion.p>
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1, ease: EASE, delay: 0.28 }}
            className="mt-9 flex flex-wrap items-center justify-center gap-x-7 gap-y-4">
            <Link href={cta} className="rounded-full bg-[#0071E3] px-6 py-3 text-[17px] font-medium text-white transition hover:bg-[#0077ED]">{c.hero.cta}</Link>
            <a href="#features" className="group flex items-center gap-1 text-[17px] font-medium" style={{ color: INK.accent }}>
              {c.hero.more}<ChevronRight size={18} className="transition group-hover:translate-x-0.5" />
            </a>
          </motion.div>
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 120 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1.4, ease: EASE, delay: 0.35 }}
          className="relative mt-16 pb-24 sm:mt-20">
          <div aria-hidden className="pointer-events-none absolute left-1/2 top-[30%] h-[520px] w-[720px] -translate-x-1/2 rounded-full"
            style={{ background: 'radial-gradient(closest-side, rgba(41,151,255,0.28), rgba(41,151,255,0) 70%)' }} />
          <motion.div style={{ y: phoneY, scale: phoneScale }}>
            <Phone><ChatScreen c={c} /></Phone>
          </motion.div>
        </motion.div>
      </div>
    </Section>
  )
}

function Problem({ c, tone }: { c: Copy; tone: Tone }) {
  return (
    <Section tone={tone} className="py-28 sm:py-40">
      <div className="mx-auto max-w-[1100px]">
        <Reveal>
          <h2 className={`${DISPLAY} max-w-[820px] text-[40px] font-semibold leading-[1.05] tracking-[-0.03em] sm:text-[64px]`}>{c.problem.title}</h2>
        </Reveal>
        <Reveal delay={0.08}><p className="mt-6 max-w-[640px] text-[19px] leading-snug sm:text-[24px]" style={{ color: tone.sub }}>{c.problem.sub}</p></Reveal>
        <div className="mt-16 grid gap-x-10 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
          {c.problem.items.map(([title, body], i) => (
            <Reveal key={title} delay={0.06 * i}>
              <div className="h-px w-full" style={{ background: tone.line }} />
              <h3 className="mt-6 text-[21px] font-semibold tracking-tight">{title}</h3>
              <p className="mt-2 text-[17px] leading-snug" style={{ color: tone.sub }}>{body}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </Section>
  )
}

const FEATURE_ICONS = [Navigation, Bus, Mic, Accessibility]

function Features({ c, tone, labels }: { c: Copy; tone: Tone; labels: MapLabels }) {
  const [active, setActive] = useState(0)
  const screens = [<NavScreen key="nav" c={c} labels={labels} />, <BusScreen key="bus" c={c} />, <VoiceScreen key="voice" c={c} />, <AccessScreen key="access" c={c} />]
  return (
    <Section id="features" tone={{ ...tone, page: tone.alt }} className="py-28 sm:py-40">
      <div className="mx-auto max-w-[1100px]">
        <Reveal><h2 className={`${DISPLAY} text-center text-[40px] font-semibold leading-[1.05] tracking-[-0.03em] sm:text-[64px]`}>{c.features.title}</h2></Reveal>
        <div className="mt-16 grid gap-10 lg:mt-24 lg:grid-cols-2 lg:gap-16">
          <div>
            {c.features.steps.map(([label, title, body], i) => (
              <FeatureStep key={label} index={i} active={active === i} onActive={setActive} tone={tone}
                icon={FEATURE_ICONS[i]} label={label} title={title} body={body} phone={screens[i]} />
            ))}
          </div>
          <div className="hidden lg:block">
            <div className="sticky top-[12vh]">
              <Phone>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div key={active} className="absolute inset-0" initial={{ opacity: 0, scale: 1.03 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }} transition={{ duration: 0.45, ease: EASE }}>
                    {screens[active]}
                  </motion.div>
                </AnimatePresence>
              </Phone>
            </div>
          </div>
        </div>
      </div>
    </Section>
  )
}

function FeatureStep({ index, active, onActive, tone, icon: Icon, label, title, body, phone }: {
  index: number; active: boolean; onActive: (i: number) => void; tone: Tone
  icon: typeof Navigation; label: string; title: string; body: string; phone: ReactNode
}) {
  const root = useScroller()
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { root, margin: '-45% 0px -45% 0px' })
  useEffect(() => { if (inView) onActive(index) }, [inView, index, onActive])
  return (
    <div ref={ref} className="flex flex-col justify-center py-10 lg:min-h-[78vh]">
      <motion.div animate={{ opacity: active ? 1 : 0.35 }} transition={{ duration: 0.5 }} className="max-lg:!opacity-100">
        <div className="flex items-center gap-2 text-[15px] font-semibold" style={{ color: tone.accent }}><Icon size={18} />{label}</div>
        <h3 className={`${DISPLAY} mt-3 text-[32px] font-semibold leading-[1.08] tracking-[-0.025em] sm:text-[44px]`}>{title}</h3>
        <p className="mt-4 max-w-[460px] text-[19px] leading-snug" style={{ color: tone.sub }}>{body}</p>
      </motion.div>
      <Reveal className="mt-10 lg:hidden"><Phone>{phone}</Phone></Reveal>
    </div>
  )
}

function LiveMap({ c, theme, labels }: { c: Copy; theme: Theme; labels: MapLabels }) {
  const root = useScroller()
  const ref = useRef<HTMLDivElement>(null)
  const near = useInView(ref, { root, once: true, margin: '400px 0px' })
  return (
    <Section id="map" tone={INK} className="py-28 sm:py-40">
      <div ref={ref} className="mx-auto max-w-[1100px] text-center">
        <Reveal><p className="text-[17px] font-semibold sm:text-[21px]" style={{ color: INK.accent }}>{c.map.eyebrow}</p></Reveal>
        <Reveal delay={0.05}><h2 className={`${DISPLAY} mt-3 text-[40px] font-semibold leading-[1.05] tracking-[-0.03em] sm:text-[64px]`}>{c.map.title}</h2></Reveal>
        <Reveal delay={0.1}><p className="mx-auto mt-5 max-w-[600px] text-[19px] leading-snug sm:text-[24px]" style={{ color: INK.sub }}>{c.map.sub}</p></Reveal>
        <Reveal delay={0.15} className="mt-16">
          <Laptop>
            {near && <CityMap theme={theme} pal={theme === 'dark' ? CR_DARK : CR_LIGHT} labels={labels} layers={{ lines: true, buses: true }} fit="lines" interactive={false} className="absolute inset-0" />}
          </Laptop>
        </Reveal>
      </div>
    </Section>
  )
}

function Voice({ c }: { c: Copy }) {
  return (
    <Section id="voice" tone={INK} className="pb-28 pt-8 sm:pb-40">
      <div className="mx-auto max-w-[1100px] border-t pt-28 text-center sm:pt-40" style={{ borderColor: INK.line }}>
        <Reveal><p className="text-[17px] font-semibold sm:text-[21px]" style={{ color: INK.accent }}>{c.voiceSec.eyebrow}</p></Reveal>
        <Reveal delay={0.05}>
          <blockquote className={`${DISPLAY} mx-auto mt-4 max-w-[900px] text-[40px] font-semibold leading-[1.08] tracking-[-0.03em] sm:text-[72px]`}>{c.voiceSec.quote}</blockquote>
        </Reveal>
        <Reveal delay={0.1} className="mt-12"><Waveform bars={48} color="#2997FF" height={72} /></Reveal>
        <Reveal delay={0.15}><p className="mx-auto mt-12 max-w-[620px] text-[19px] leading-snug sm:text-[24px]" style={{ color: INK.sub }}>{c.voiceSec.sub}</p></Reveal>
        <Reveal delay={0.2} className="mt-10 flex flex-wrap justify-center gap-3">
          {c.voiceSec.langs.map((l) => (
            <span key={l} className="rounded-full border px-5 py-2 text-[15px] font-medium" style={{ borderColor: INK.line, color: INK.text }}>{l}</span>
          ))}
        </Reveal>
      </div>
    </Section>
  )
}

function Who({ c, tone }: { c: Copy; tone: Tone }) {
  return (
    <Section id="who" tone={tone} className="py-28 sm:py-40">
      <div className="mx-auto max-w-[1100px]">
        <Reveal><h2 className={`${DISPLAY} text-center text-[40px] font-semibold leading-[1.05] tracking-[-0.03em] sm:text-[64px]`}>{c.who.title}</h2></Reveal>
        <div className="mt-16 grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          {c.who.cards.map(([title, body, img], i) => (
            <Reveal key={title} delay={0.06 * i} className={i === 0 || i === 3 ? 'lg:col-span-4' : 'lg:col-span-2'}>
              <div className="group relative h-[360px] overflow-hidden rounded-[28px] sm:h-[440px]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1.2s] ease-out group-hover:scale-[1.04]" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-black/0" />
                <div className="absolute inset-x-0 bottom-0 p-7 text-white">
                  <h3 className="text-[24px] font-semibold tracking-tight sm:text-[28px]">{title}</h3>
                  <p className="mt-1 text-[17px] text-white/80">{body}</p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </Section>
  )
}

function CountUp({ value }: { value: string }) {
  const root = useScroller()
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { root, once: true })
  const reduce = useReducedMotion()
  const target = /^\d+$/.test(value) ? Number(value) : null
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!inView || target === null) return
    if (reduce) { setN(target); return }
    let raf = 0
    const start = performance.now()
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / 1200)
      setN(Math.round(target * (1 - Math.pow(1 - p, 3))))
      if (p < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [inView, target, reduce])
  return <span ref={ref} className="tabular-nums">{target === null ? value : n}</span>
}

function Numbers({ c, tone }: { c: Copy; tone: Tone }) {
  return (
    <Section tone={{ ...tone, page: tone.alt }} className="py-28 sm:py-36">
      <div className="mx-auto max-w-[1100px]">
        <Reveal><h2 className={`${DISPLAY} text-center text-[40px] font-semibold tracking-[-0.03em] sm:text-[56px]`}>{c.numbers.title}</h2></Reveal>
        <div className="mt-16 grid grid-cols-2 gap-y-14 lg:grid-cols-4">
          {c.numbers.items.map(([value, label], i) => (
            <Reveal key={label} delay={0.06 * i} className="text-center">
              <div className={`${DISPLAY} text-[56px] font-semibold leading-none tracking-[-0.04em] sm:text-[80px]`} style={{ color: tone.text }}><CountUp value={value} /></div>
              <div className="mt-3 text-[17px]" style={{ color: tone.sub }}>{label}</div>
            </Reveal>
          ))}
        </div>
      </div>
    </Section>
  )
}

function FinalCta({ c, cta }: { c: Copy; cta: string }) {
  return (
    <Section tone={INK} className="py-32 text-center sm:py-44">
      <div className="mx-auto max-w-[900px]">
        <Reveal><div className="flex justify-center"><CRMark size={64} /></div></Reveal>
        <Reveal delay={0.05}><h2 className={`${DISPLAY} mt-8 text-[44px] font-semibold leading-[1.04] tracking-[-0.035em] sm:text-[80px]`}>{c.final.title}</h2></Reveal>
        <Reveal delay={0.1}><p className="mt-5 text-[19px] sm:text-[24px]" style={{ color: INK.sub }}>{c.final.sub}</p></Reveal>
        <Reveal delay={0.15} className="mt-10 flex flex-wrap items-center justify-center gap-x-7 gap-y-4">
          <Link href={cta === '/chat' ? '/chat' : '/login?mode=signup'} className="rounded-full bg-[#0071E3] px-7 py-3.5 text-[17px] font-medium text-white transition hover:bg-[#0077ED]">{c.final.cta}</Link>
          <Link href="/login" className="group flex items-center gap-1 text-[17px] font-medium" style={{ color: INK.accent }}>
            {c.final.alt}<ArrowRight size={17} className="transition group-hover:translate-x-0.5" />
          </Link>
        </Reveal>
      </div>
    </Section>
  )
}

function Footer({ c, tone }: { c: Copy; tone: Tone }) {
  const hrefs = [['#features', '#map', '#voice'], ['/login', '/login?mode=signup']]
  return (
    <footer className="px-5 py-12 text-[12px] sm:px-8" style={{ background: tone.alt, color: tone.sub }}>
      <div className="mx-auto max-w-[1100px]">
        <div className="flex flex-col gap-10 border-b pb-8 sm:flex-row sm:justify-between" style={{ borderColor: tone.line }}>
          <div className="max-w-[320px]">
            <div className="flex items-center gap-2 text-[14px] font-semibold" style={{ color: tone.text }}><CRMark size={22} />ConnectRwanda AI</div>
            <p className="mt-3 leading-relaxed">{c.footer.line}</p>
          </div>
          <div className="flex gap-16">
            {c.footer.cols.map(([head, links], ci) => (
              <div key={head}>
                <div className="font-semibold" style={{ color: tone.text }}>{head}</div>
                <ul className="mt-3 space-y-2">
                  {links.map((l, li) => <li key={l}><a href={hrefs[ci][li]} className="hover:underline">{l}</a></li>)}
                </ul>
              </div>
            ))}
          </div>
        </div>
        <p className="pt-6">© {new Date().getFullYear()} ConnectRwanda AI. {c.footer.rights}</p>
      </div>
    </footer>
  )
}

/* ── Page ──────────────────────────────────────────────────────────────── */

export default function AppleLanding() {
  const { t, lang } = useI18n()
  const { theme, toggle, P } = useCrTheme()
  const scroller = useRef<HTMLDivElement>(null)
  const [signedIn, setSignedIn] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => { try { setSignedIn(!!localStorage.getItem('hodari_email')) } catch { /* storage unavailable */ } }, [])
  useEffect(() => {
    const el = scroller.current
    if (!el) return
    const on = () => { const s = el.scrollTop > 8; setScrolled((p) => (p === s ? p : s)) }
    el.addEventListener('scroll', on, { passive: true })
    return () => el.removeEventListener('scroll', on)
  }, [])

  const c: Copy = COPY[lang as Lang] ?? COPY.en
  const tone = TONES[theme]
  const cta = signedIn ? '/chat' : '/login'
  const labels = useMemo<MapLabels>(() => ({ you: t('cr.navigate.you'), confirmed: t('cr.access.confirmed'), min: t('landing.transit.min'), dest: 'Kimironko Market' }), [t])
  const go = (hash: string) => (e: React.MouseEvent) => {
    const el = scroller.current?.querySelector(hash)
    if (!el) return
    e.preventDefault()
    el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const links: [string, string][] = [['#features', c.nav.features], ['#map', c.nav.map], ['#voice', c.nav.voice], ['#who', c.nav.who]]
  // The nav sits over the dark hero first, then over the page tone.
  const navTone = scrolled ? tone : INK

  return (
    <ScrollCtx.Provider value={scroller}>
      <div ref={scroller} className="fixed inset-0 overflow-y-auto overflow-x-hidden antialiased font-[family-name:var(--font-inter)]"
        style={{ ...paletteVars(P), background: tone.page, color: tone.text, scrollBehavior: 'smooth' }}>
        <header className="fixed inset-x-0 top-0 z-50 transition-colors duration-300"
          style={{ background: scrolled ? `color-mix(in srgb, ${navTone.page} 78%, transparent)` : 'transparent', backdropFilter: scrolled ? 'saturate(180%) blur(20px)' : undefined, WebkitBackdropFilter: scrolled ? 'saturate(180%) blur(20px)' : undefined, borderBottom: `1px solid ${scrolled ? navTone.line : 'transparent'}`, color: navTone.text }}>
          <nav className="mx-auto flex h-12 max-w-[1100px] items-center gap-6 px-5 sm:px-8">
            <a href="#top" onClick={go('#top')} className="flex items-center gap-2 text-[14px] font-semibold tracking-tight"><CRMark size={22} /><span className="hidden sm:inline">ConnectRwanda AI</span></a>
            <div className="hidden flex-1 justify-center gap-8 md:flex">
              {links.map(([href, label]) => (
                <a key={href} href={href} onClick={go(href)} className="text-[12px] opacity-80 transition hover:opacity-100">{label}</a>
              ))}
            </div>
            <div className="ml-auto flex items-center gap-2 md:ml-0" style={scrolled ? undefined : paletteVars(CR_DARK)}>
              <div className="hidden sm:block"><LangSwitch id="apple-nav" /></div>
              <ThemeSwitch theme={theme} onToggle={toggle} />
              <Link href={cta} className="rounded-full bg-[#0071E3] px-3.5 py-1.5 text-[12px] font-medium text-white transition hover:bg-[#0077ED]">
                {signedIn ? c.open : c.start}
              </Link>
            </div>
          </nav>
        </header>

        <main id="top">
          <Hero c={c} cta={cta} />
          <Problem c={c} tone={tone} />
          <Features c={c} tone={tone} labels={labels} />
          <LiveMap c={c} theme={theme} labels={labels} />
          <Voice c={c} />
          <Who c={c} tone={tone} />
          <Numbers c={c} tone={tone} />
          <FinalCta c={c} cta={cta} />
        </main>
        <Footer c={c} tone={tone} />
        <div className="sm:hidden fixed bottom-4 left-1/2 z-40 -translate-x-1/2" style={paletteVars(P)}><LangSwitch id="apple-mobile" /></div>
      </div>
    </ScrollCtx.Provider>
  )
}
