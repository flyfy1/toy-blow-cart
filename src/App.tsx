// Blow on It / 吹卡带 (cart.integ.life): an old television, a console gone yellow, and a cartridge that will not
// start. Take it out, blow, push it back in all the way, switch on. 「好了。原理不明。」
import { useEffect, useRef, useState } from 'react'
import { Hint } from './components/Hint'
import { applyMeta, locale, t, tx } from './i18n'
import { live, trackLanding } from './share'
import { blowLender } from './lender'
import { startAnalytics, track } from './analytics'
import { MoreMenu } from './components/MoreMenu'
import { type GameApi, type ViewName, startGame } from './game'

const Q = new URLSearchParams(location.search)
const SHOT = Q.get('shot')
const OG = SHOT === 'og'
/** the lender's name when this visit came from a friend's link (?n=, cut to width 8) */
const LENDER = blowLender()

type Line = { text: string; id: number; ms: number }

/** dark pills (blow keeps the dark menu) */
const PILL = 'inline-flex min-h-[40px] items-center rounded-full border border-white/10 bg-[#1A1820]/80 px-[14px] text-[15px] font-medium leading-none text-white/85 shadow-[0_4px_14px_rgba(0,0,0,.35)] backdrop-blur-md'
const ACTION = 'pointer-events-auto inline-flex min-h-[44px] items-center rounded-full border border-white/12 bg-[#1A1820]/85 px-5 text-[15px] font-medium text-white/85 shadow-[0_4px_14px_rgba(0,0,0,.4)] backdrop-blur-md active:scale-95 transition-transform'

export default function App() {
  const ref = useRef<HTMLCanvasElement>(null)
  const game = useRef<GameApi | null>(null)
  const [cnt, setCnt] = useState({ b: 0, c: 0 })
  const [view, setView] = useState<ViewName>('set')
  const [touched, setTouched] = useState(false)
  const [line, setLine] = useState<Line | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const [card, setCard] = useState<string | null>(null)

  useEffect(() => {
    applyMeta('blow')
    if (!SHOT) {
      startAnalytics('blow')
      trackLanding()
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
      { lang: locale === 'zh-CN' ? 'zh' : 'en', cousin: t('blow_label_cousin'), named: LENDER ? t('blow_label_name', { n: LENDER }) : '' },
    )
    game.current = g
    return () => g.dispose()
  }, [])

  const count = `${t(cnt.b === 1 ? 'blow_breaths_one' : 'blow_breaths', { b: cnt.b })} · ${t(cnt.c === 1 ? 'blow_fixed_one' : 'blow_fixed', { c: cnt.c })}`

  return (
    <>
      <canvas ref={ref} />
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
      {!SHOT && <Hint text={t('hint_blow')} hidden={touched} />}
      {!(SHOT && (Q.has('bare') || OG || SHOT === 'card')) && <MoreMenu current="blow" />}
    </>
  )
}
