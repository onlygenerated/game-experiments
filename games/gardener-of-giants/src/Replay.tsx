import { useEffect } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react'
import { visible, type Hex } from './combat'
import type { playRound } from './round'

type Frame = ReturnType<typeof playRound>[number]

const pitch = 64
export const radius = pitch / Math.sqrt(3)
export const x = (cell: Hex) => pitch * (cell.q + cell.r / 2)
export const y = (cell: Hex) => radius * 1.5 * cell.r

// End the arrow at the token edge so the tip never hides its health.
export function Arrow({ from, to, kind }: { from: Hex; to: Hex; kind: string }) {
  const dx = x(to) - x(from)
  const dy = y(to) - y(from)
  const length = Math.hypot(dx, dy)
  if (!length) return null
  const angle = Math.atan2(dy, dx) * 180 / Math.PI
  const tip = length - 23
  return <g className={kind} transform={`translate(${x(from)} ${y(from)}) rotate(${angle})`}>
    <path d={`M22 0 H${tip}`} />
    <path d={`M${tip - 7} -5 l7 5 -7 5`} />
  </g>
}

export type Phase = 'aim' | 'move' | 'impact'

export function BoardEvents({ frame, phase }: { frame: Frame; phase: Phase }) {
  const { before, units, plans } = frame
  return <g className="events" aria-hidden="true">
    {before.map((actor, i) => {
      const order = plans[actor.name]
      if (!actor.hp || !order || !visible(before, actor.at, frame.beforeField)) return null
      if (order.kind === 'Move' && phase === 'aim') return null
      const target = before.findIndex(u => u.hp && u.at === order.to)
      let destination = order.to
      if (order.kind === 'Move') destination = units[i].at
      if ((order.kind === 'Mark' || order.kind === 'Salve') && target >= 0) destination = units[target].at
      const kind = order.kind === 'Move' ? 'motion' : actor.hero ? 'ability' : 'danger'
      return <g key={actor.name}>
        {order.kind === 'Bomb' && <circle className="blast" cx={x(order.to)} cy={y(order.to)} r="88" />}
        <Arrow from={actor.at} to={destination} kind={kind} />
      </g>
    })}
  </g>
}

export function HealthChanges({ frame }: { frame: Frame }) {
  const { units, before } = frame
  return <g className="events" aria-hidden="true">
    {units.map((unit, i) => {
      const change = unit.hp - before[i].hp
      if (!change || (!visible(before, unit.at, frame.beforeField) && !visible(units, unit.at, frame.field))) return null
      const label = !unit.hp ? 'KO' : change > 0 ? '+' + change : String(change)
      return <g key={unit.name} transform={`translate(${x(unit.at)} ${y(unit.at) - 24})`}>
        <rect className={change > 0 ? 'gain' : 'loss'} x="-17" y="-10" width="34" height="20" rx="6" />
        <text y="5">{label}</text>
      </g>
    })}
  </g>
}

interface ReplayProps {
  frames: Frame[]
  index: number
  paused: boolean
  seek: (index: number) => void
  finish: () => void
  retry: () => void
  running: boolean
  setRunning: (running: boolean) => void
  phase: Phase
  setPhase: (phase: Phase) => void
}

export function Replay({ frames, index, paused, seek, finish, retry, running, setRunning, phase, setPhase }: ReplayProps) {
  const frame = frames[index]
  const last = index === frames.length - 1

  const done = last && phase === 'impact'
  const changes = frame.units.flatMap((unit, i) => {
    const delta = unit.hp - frame.before[i].hp
    return delta ? [unit.name + (unit.hp ? ' ' + (delta > 0 ? '+' : '') + delta : ' falls')] : []
  })
  const dodges = frame.dodges.map(d => d.hero + ' dodged · ' + d.damage + ' HP saved')
  const misses = frame.log.filter(line => line.includes('dodges ') && line.includes(' shot') ||
    line.includes('misses') || line.includes('no target'))
  const terrain = frame.log.filter(line => line.includes(' cuts the vine') || line.includes(' lands in spores') || line.includes('cannot cut'))
  const summary = [...terrain, ...dodges, ...changes, ...misses].join(' · ') || frame.log.at(-1) || 'Hold position'
  useEffect(() => {
    if (paused || !running || done) return
    const timer = window.setTimeout(() => {
      if (phase === 'impact') {
        setPhase('aim')
        seek(index + 1)
      } else setPhase(phase === 'aim' ? 'move' : 'impact')
    }, phase === 'impact' ? 1400 : 420)
    return () => window.clearTimeout(timer)
  }, [paused, running, done, index, phase, seek, setPhase])

  function step(next: number) {
    setRunning(false)
    setPhase('impact')
    seek(next)
  }

  return <div className="replay">
    <div className="budget">
      <strong>Tick {frame.tick} / 60</strong>
      <span>{phase === 'aim' ? 'Aim' : phase === 'move' ? 'Move' : frame.outcome ?? 'Impact'}</span>
      <button className="retry" onClick={retry}><RotateCcw />Retry round</button>
    </div>
    <div className="scrubber" aria-label="Action ticks">
      {frames.map((event, i) =>
        <button key={event.tick} aria-label={`Tick ${event.tick}`} aria-pressed={i === index}
          onClick={() => step(i)}>{event.tick}</button>
      )}
    </div>
    <div className="impact" aria-live="polite">
      {phase === 'impact' ? summary : phase === 'aim' ? 'Targets locked' : 'Movement resolves before hits'}
    </div>
    <div className="transport">
      <button aria-label="Previous action" disabled={!index} onClick={() => step(index - 1)}><ChevronLeft /></button>
      {done ? <button onClick={() => { seek(0); setPhase('aim'); setRunning(true) }}><RotateCcw /> Replay</button> :
        <button onClick={() => setRunning(!running)}>
          {running ? <><Pause />Pause</> : <><Play />Play</>}
        </button>}
      <button aria-label="Next action" disabled={last} onClick={() => step(index + 1)}><ChevronRight /></button>
      <button className="center" onClick={finish}>{done ? frame.outcome ? 'Results' : 'Next round' : 'Skip'}</button>
    </div>
  </div>
}
