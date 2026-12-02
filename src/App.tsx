// Blow on It / 吹卡带 (cart.integ.life): an old television, a console gone yellow, and a cartridge that will not
// start. Take it out, blow, push it back in all the way, switch on. 「好了。原理不明。」
import { useEffect, useRef, useState } from 'react'
import { Hint } from './components/Hint'
import { applyMeta, locale, t, tx } from './i18n'
import { arrive, live, stats, trackLanding } from './share'
import { blowLender, blowName } from './lender'
import { Tag } from './components/Tag'
import { startAnalytics, track } from './analytics'
import { MoreMenu } from './components/MoreMenu'
import { type GameApi, type ViewName, startGame } from './game'

const Q = new URLSearchParams(location.search)
const SHOT = Q.get('shot')
const OG = SHOT === 'og'
/** the lender's name when this visit came from a friend's link (?n=, cut to width 8) */
const LENDER = blowLender()
/** the microphone pill only with ?mic=1 (or ?mic=fake) until it has been tried on real phones */
const MIC = Q.get('mic') === '1' || Q.get('mic') === 'fake'
const MINE_KEY = 'blow.name'
const savedName = () => {
  try {
    return blowName(localStorage.getItem(MINE_KEY))
  } catch {
    return ''
  }
}

type Line = { text: string; id: number; ms: number }

/** dark pills (blow keeps the dark menu) */
const PILL = 'inline-flex min-h-[40px] items-center rounded-full border border-white/10 bg-[#1A1820]/80 px-[14px] text-[15px] font-medium leading-none text-white/85 shadow-[0_4px_14px_rgba(0,0,0,.35)] backdrop-blur-md'
const ACTION = 'pointer-events-auto inline-flex min-h-[44px] items-center rounded-full border border-white/12 bg-[#1A1820]/85 px-5 text-[15px] font-medium text-white/85 shadow-[0_4px_14px_rgba(0,0,0,.4)] backdrop-blur-md active:scale-95 transition-transform'

/** cartridge 1's label: 「{n}的」 for a typed or lent name */
const labelOf = (n: string) => (blowName(n) ? t('blow_label_name', { n: blowName(n) }) : '')

export default function App() {
  const ref = useRef<HTMLCanvasElement>(null)
  const game = useRef<GameApi | null>(null)
  const [cnt, setCnt] = useState({ b: 0, c: 0 })
  const [view, setView] = useState<ViewName>('set')
  const [touched, setTouched] = useState(false)
  const [line, setLine] = useState<Line | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const [card, setCard] = useState<string | null>(null)
  const [name, setName] = useState(() => (LENDER ? '' : savedName()))
  const [panel, setPanel] = useState(false)
  const [mic, setMic] = useState<'off' | 'opening' | 'on' | 'no'>('off')
  const nameTimer = useRef<number | undefined>(undefined)
  const gaTimer = useRef<number | undefined>(undefined)

  useEffect(() => {
    applyMeta('blow')
    if (!SHOT) {
      startAnalytics('blow')
      trackLanding()
      // a portal visit (hop's deskmate's cartridge): a tag below the line toasts and the lender's tag (top-[4.25rem])
      arrive('blow', ['top-[7.5rem]', 'bg-[#F1EAD6] text-[#2B2620] font-medium'])
    }
    const g = startGame(
      ref.current!,
      {
        onCount: (b, c) => setCnt({ b, c }),
        onView: setView,
        onReady: () => {
          if (SHOT === 'card') {
            void import('./card').then(async (m) => {
              const cd = await m.makeCard('blow', { snap: live.snap?.() ?? null, data: live.data?.() ?? { b: 6, c: 1, s: 0 } } as never)
              setCard(cd.url)
              document.body.dataset.ready = '1'
            })
            return
          }
          document.body.dataset.ready = '1'
        },
        onFirst() {
          setTouched(true)
          track('play_start')
        },
        onLine(key, vars = {}, ms = 3200) {
          if (!key) return setLine(null)
          setLine({ text: tx(key, vars), id: performance.now(), ms })
          window.clearTimeout(timer.current)
          if (ms < 1e8) timer.current = window.setTimeout(() => setLine(null), ms)
        },
      },
      // a friend's link (?n=) puts their name on cartridge 1's label; the typed name (stats.name) comes in phase 2
      { lang: locale === 'zh-CN' ? 'zh' : 'en', cousin: t('blow_label_cousin'), named: labelOf(LENDER || name) },
    )
    stats.name = LENDER ? '' : name
    game.current = g
    // the game stops the microphone when the page is hidden; the pill follows
    const onHide = () => document.hidden && setMic((m) => (m === 'on' ? 'off' : m))
    document.addEventListener('visibilitychange', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      g.dispose()
    }
  }, [])

  const onName = (v: string) => {
    setName(v)
    const clean = blowName(v)
    stats.name = clean
    window.clearTimeout(nameTimer.current)
    nameTimer.current = window.setTimeout(() => {
      game.current?.setNamed(labelOf(clean || LENDER))
      try {
        localStorage.setItem(MINE_KEY, clean)
      } catch {
        /* private mode */
      }
    }, 250)
    window.clearTimeout(gaTimer.current)
    if (clean) gaTimer.current = window.setTimeout(() => track('name_set', { len: [...clean].length }), 1500)
  }

  const toggleMic = async () => {
    if (mic === 'on') {
      game.current?.setMic(null)
      setMic('off')
      track('mic', { state: 'off' })
      return
    }
    if (mic === 'opening') return
    setMic('opening')
    try {
      const m = await import('./mic').then((x) => x.openMic(Q.get('mic') === 'fake'))
      game.current?.setMic(m)
      setMic('on')
      track('mic', { state: 'on' })
    } catch {
      setMic('no')
      track('mic', { state: 'denied' })
    }
  }

  const count = `${t(cnt.b === 1 ? 'blow_breaths_one' : 'blow_breaths', { b: cnt.b })} · ${t(cnt.c === 1 ? 'blow_fixed_one' : 'blow_fixed', { c: cnt.c })}`

  return (
    <>
      <canvas ref={ref} />
      {OG && (
        <div className="pointer-events-none fixed inset-y-0 left-0 flex w-[46%] flex-col justify-center gap-3 pl-[5%] text-[#F1EAD6]">
          <div className="text-[72px] font-extrabold leading-none tracking-tight">{t('name_blow')}</div>
          <div className="max-w-[16ch] text-[30px] leading-snug text-[#F1EAD6]/80">{t('blow_l1')}</div>
          <div className="mt-2 font-mono text-[18px] text-[#D8B04A]">cart.integ.life</div>
        </div>
      )}
      {card && <img src={card} alt="" className="fixed inset-0 z-30 m-auto max-h-full max-w-full bg-[#131218] object-contain" />}
      {!OG && !card && SHOT !== 'card' && (
        <div className="pointer-events-none fixed inset-x-0 top-3 z-10 flex justify-center select-none">
          <span className={`${PILL} tabular-nums`}>{count}</span>
        </div>
      )}
      {line && !OG && (
        <div key={line.id} style={{ animationDuration: `${line.ms}ms` }} className={`${SHOT ? '' : 'blow-line'} pointer-events-none fixed inset-x-0 top-[4.25rem] z-10 flex justify-center px-6 select-none`}>
          <span className="max-w-[340px] rounded-2xl bg-[#14131A]/88 px-3.5 py-1.5 text-center text-[16px] font-medium tracking-wide text-[#F1EAD6] shadow-[0_4px_14px_rgba(0,0,0,.4)]">{line.text}</span>
        </div>
      )}
      {view === 'blow' && !OG && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[84px] z-10 flex justify-center select-none">
          <button type="button" className={ACTION} onClick={() => game.current?.putBack()}>
            {t('blow_put_back')}
          </button>
        </div>
      )}
      {!SHOT && <Hint text={t('hint_blow')} hidden={touched || !!LENDER} />}
      {!SHOT && LENDER && <Tag text={t('blow_lent', { n: LENDER })} className="top-[4.25rem]" paper="bg-[#F1EAD6] text-[#2B2620] font-medium" />}
      {!SHOT && (
        <div className="fixed left-3 top-3 z-20 select-none" onPointerDown={(e) => e.stopPropagation()}>
          <button type="button" aria-label={t('blow_name_ph')} onClick={() => setPanel((p) => !p)} className={`${PILL} ${blowName(name) ? '' : '!w-10 justify-center !px-0'}`}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M3 13l1-3.5L11 2.5l2.5 2.5L6.5 12z" /><path d="M9.5 4l2.5 2.5" /></svg>
            {blowName(name) ? <span className="ml-1.5 max-w-[7rem] truncate">{blowName(name)}</span> : null}
          </button>
          {panel && (
            <div data-busy="" className="mt-2 w-60 rounded-2xl border border-white/10 bg-[#1A1820]/92 p-3 text-white/85 shadow-lg backdrop-blur-md">
              <input
                value={name}
                maxLength={16}
                autoFocus
                placeholder={t('blow_name_ph')}
                enterKeyHint="done"
                onChange={(e) => onName(e.target.value)}
                onBlur={() => setPanel(false)}
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                className="w-full rounded-full border border-white/15 bg-black/30 px-3.5 py-1.5 text-base text-white outline-none placeholder-white/35 focus:border-white/35"
              />
            </div>
          )}
        </div>
      )}
      {MIC && view === 'blow' && !SHOT && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[140px] z-10 flex flex-col items-center gap-1 select-none">
          <button type="button" className={`${ACTION} ${mic === 'on' ? '!border-[#F1EAD6]/50' : ''}`} onClick={() => void toggleMic()}>
            {mic === 'no' ? t('blow_mic_no') : t('blow_mic')}
          </button>
          {mic === 'on' && <span className="text-[12px] text-white/55">{t('blow_mic_note')}</span>}
        </div>
      )}
      {!(SHOT && (Q.has('bare') || OG || SHOT === 'card')) && <MoreMenu current="blow" />}
    </>
  )
}
