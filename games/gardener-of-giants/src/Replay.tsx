import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react'
import { visible, type Hex } from './combat'
import type { playRound } from './round'

type Frame = ReturnType<typeof playRound>[number]

const pitch = 64
export const radius = pitch / Math.sqrt(3)
export const x = (cell: Hex) => pitch * (cell.q + cell.r / 2)
export const y = (cell: Hex) => radius * 1.5 * cell.r

// End the arrow at the token edge so the tip never hides its health.
function Arrow({ from, to, kind }: { from: Hex; to: Hex; kind: string }) {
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

export function BoardEvents({ frame }: { frame: Frame }) {
  const { before, units, plans } = frame
  return <g className="events" aria-hidden="true">
    {before.map((actor, i) => {
      const order = plans[actor.name]
      if (!actor.hp || !order || !visible(before, actor.at)) return null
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
      if (!change || (!visible(before, unit.at) && !visible(units, unit.at))) return null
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
}

export function Replay({ frames, index, paused, seek, finish }: ReplayProps) {
  const [running, setRunning] = useState(true)
  const frame = frames[index]
  const last = index === frames.length - 1

  useEffect(() => {
    if (paused || !running || last) return
    const delay = Math.max(2100, frame.log.length * 850)
    const timer = window.setTimeout(() => seek(index + 1), delay)
    return () => window.clearTimeout(timer)
  }, [paused, running, last, index, frame, seek])

  function step(next: number) {
    setRunning(false)
    seek(next)
  }

  return <div className="replay">
    <div className="budget">
      <strong>Tick {frame.tick} / 60</strong>
      <span>Step {index + 1} of {frames.length}</span>
    </div>
    <div className="scrubber" aria-label="Action ticks">
      {frames.map((event, i) =>
        <button key={event.tick} aria-label={`Tick ${event.tick}`} aria-pressed={i === index}
          onClick={() => step(i)}>{event.tick}</button>
      )}
    </div>
    <ul className="events-list" key={index} aria-live="polite">
      {frame.log.map((line, i) => <li key={i}>{line}</li>)}
    </ul>
    <div className="transport">
      <button aria-label="Previous action" disabled={!index} onClick={() => step(index - 1)}><ChevronLeft /></button>
      {last ? <button onClick={() => { seek(0); setRunning(true) }}><RotateCcw /> Replay</button> :
        <button onClick={() => setRunning(!running)}>
          {running ? <><Pause />Pause</> : <><Play />Play</>}
        </button>}
      <button aria-label="Next action" disabled={last} onClick={() => step(index + 1)}><ChevronRight /></button>
      <button className="center" onClick={finish}>{last ? frame.outcome ? 'Results' : 'Next round' : 'Skip'}</button>
    </div>
  </div>
}
