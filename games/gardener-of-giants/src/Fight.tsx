import { useEffect, useRef, useState } from 'react'
import { BookOpen, Footprints, Crosshair, Undo2, RotateCcw, ArrowRight } from 'lucide-react'
import { arena, squad, enemyPlans, needsMove, resolve, targets, visible } from './combat'
import type { Action, Hex, Plans, Unit } from './combat'

const pitch = 64
const radius = pitch / Math.sqrt(3)
const x = (cell: Hex) => pitch * (cell.q + cell.r / 2)
const y = (cell: Hex) => radius * 1.5 * cell.r
const shape = Array.from({ length: 6 }, (_, i) => {
  const angle = Math.PI * i / 3
  return `${radius * Math.sin(angle)},${radius * Math.cos(angle)}`
}).join(' ')

function describe(action?: Action) {
  return action ? `${action.kind} ${action.to.id}` : 'Wait'
}

function Token({ unit, selected }: { unit: Unit; selected: boolean }) {
  return <g className={unit.hero ? 'friend' : 'enemy'}>
    {selected && <circle r="27" className="active-ring" />}
    {unit.hero ? <circle r="22" /> : <rect x="-21" y="-21" width="42" height="42" rx="7" />}
    <text y="1">{unit.name[0]}</text>
    <text className="hp" y="16">{unit.hp}/{unit.maxHp}</text>
  </g>
}

function start() {
  const units = squad()
  return { units, turn: 1, orders: enemyPlans(units), outcome: null as string | null, history: [] as string[] }
}

export default function Fight({ paused }: { paused: boolean }) {
  const [game, setGame] = useState(start)
  const { units, turn, outcome, history, orders } = game
  const [plans, setPlans] = useState<Plans>({})
  const [active, setActive] = useState('Hunter')
  const [kind, setKind] = useState<Action['kind']>('Move')
  const [message, setMessage] = useState('')
  const journal = useRef<HTMLDialogElement>(null)
  const heroes = units.filter(u => u.hero)
  const actor = heroes.find(u => u.name === active)!
  const choices = outcome ? [] : targets(units, plans, actor, kind)
  const required = needsMove(units, plans)
  const danger = Object.values(orders).flatMap(a => a?.kind === 'Shoot' ? [a.to] : [])
  const warnings = [...new Set(danger)].map(cell =>
    cell.id + ' × ' + danger.filter(target => target === cell).length).join(', ')

  function choose(hero: Unit) {
    if (!hero.hp || outcome) return
    setActive(hero.name)
    setKind('Move')
    setMessage('')
  }

  function cancel() {
    const next = { ...plans }
    delete next[active]
    setPlans(next)
    setMessage('')
  }

  function plan(cell: Hex) {
    if (outcome) return
    const ally = heroes.find(u => u.hp && u.at === cell)
    if (!choices.includes(cell)) {
      if (ally) return choose(ally)
      if (cell.cover) return setMessage('Rock blocks movement and shots.')
      if (units.some(u => !u.hero && u.hp && u.at === cell && visible(units, cell))) {
        if (targets(units, plans, actor, 'Shoot').includes(cell)) {
          setKind('Shoot')
          return setMessage('Tap again to aim here.')
        }
        return setMessage('Out of range or behind cover.')
      }
      return setMessage('Pick a highlighted hex.')
    }
    const next = { ...plans, [active]: { kind, to: cell } }
    setPlans(next)
    setMessage('')
    const other = heroes.find(u => u.hp && u !== actor && !next[u.name])
    if (other) choose(other)
  }

  function finishTurn() {
    if (outcome || required) return
    const result = resolve(units, { ...orders, ...plans })
    setGame({
      units: result.units, turn: result.outcome ? turn : turn + 1,
      orders: result.outcome ? {} : enemyPlans(result.units), outcome: result.outcome,
      history: [`Turn ${turn} · ${result.log.join(' ') || 'All units wait.'}`, ...history],
    })
    setPlans({})
    setMessage('')
    const first = result.units.find(u => u.hero && u.hp)
    if (first) choose(first)
  }

  function restart() {
    setGame(start())
    setActive('Hunter')
    setKind('Move')
    setPlans({})
    setMessage('')
  }

  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (paused || event.repeat || journal.current?.open || outcome || event.altKey || event.ctrlKey || event.metaKey) return
      if (event.key === '1' || event.key === '2') choose(heroes[Number(event.key) - 1])
      if (event.key === 'Escape') cancel()
      if (event.key === 'Enter' && !(event.target as Element).closest('button, [role="button"]')) finishTurn()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  const hint = required ? `${required.name} must move to free ${required.at.id}.` :
    kind === 'Move' ? 'Step one hex. Pick an ally to swap.' :
    `Aim at a hex · Range ${actor.range} · ${actor.power} damage`

  return <main className="fight" onClick={event => {
    // Pointer input returns Enter to the turn shortcut. Keep Tab navigation intact.
    const focused = document.activeElement
    if (event.detail && !journal.current?.open &&
      (focused instanceof HTMLElement || focused instanceof SVGElement)) focused.blur()
  }}>
    <section className="arena" aria-label="Combat board">
      {history.length > 0 && !outcome && <div className="summary" aria-live="polite">{history[0]}</div>}
      <svg viewBox="-226 -207 452 414" className="grid">
        {arena.map(cell => {
          const seen = visible(units, cell)
          const unit = units.find(u => u.hp && u.at === cell && seen)
          const ghost = heroes.find(u => plans[u.name]?.kind === 'Move' && plans[u.name]?.to === cell)
          const aimed = heroes.filter(u => plans[u.name]?.kind === 'Shoot' && plans[u.name]?.to === cell)
          const threatened = danger.includes(cell)
          const legal = choices.includes(cell)
          const label = [cell.id, seen ? unit?.name : 'Fog', cell.cover && seen && 'Rock',
            legal && kind, threatened && 'Danger'].filter(Boolean).join(' ')
          return <g key={cell.id} transform={`translate(${x(cell)} ${y(cell)})`}
            className={`tile ${seen ? '' : 'fog'} ${legal ? 'legal' : ''} ${threatened ? 'danger' : ''}`}
            role="button" aria-label={label} tabIndex={outcome ? -1 : 0}
            onClick={() => plan(cell)}
            onKeyDown={event => {
              if (event.repeat) return
              if (event.key === ' ' || event.key === 'Enter') {
                event.preventDefault()
                plan(cell)
              }
            }}>
            <polygon points={shape} />
            {cell.cover && seen && <path className="rock" d="M-21 12L-14 -8L-4 -15L9 -13L21 6L15 13Z M-14 -8L4 -2L9 -13 M4 -2L0 12" />}
            {!unit && !cell.cover && seen && <text className="coord" y="5">{cell.id}</text>}
            {unit && <Token unit={unit} selected={!outcome && unit === actor} />}
            {ghost && <g className="ghost" transform={unit ? 'translate(17 -15)' : ''}>
              <circle r="16"/><text y="6">{ghost.name[0]}</text>
            </g>}
            {aimed.length > 0 && <g className="aim" transform="translate(0 -21)">
              <rect x="-19" y="-9" width="38" height="18" rx="6"/>
              <text y="5">{aimed.map(u => u.name[0]).join('+')}</text>
            </g>}
            {threatened && <g className="warning" transform="translate(-18 -17)">
              <circle r="12"/><text y="6">!</text>
            </g>}
          </g>
        })}
      </svg>
    </section>
    <aside>
      <div className="round">
        <h2>{outcome || `Turn ${turn}`}</h2>
        <button onClick={() => journal.current?.showModal()}><BookOpen /> Log & rules</button>
      </div>
      {outcome ? <>
        <p>{history[0]}</p>
        <button className="center" onClick={restart}><RotateCcw /> Fight again</button>
      </> : <>
        <div className={warnings ? 'alert' : 'safe'} aria-live="polite">
          {warnings ? `Shots: ${warnings}` : 'No incoming shots'}
        </div>
        <div className="heroes">
          {heroes.map(u => <button key={u.name} aria-pressed={actor === u} disabled={!u.hp}
            onClick={() => choose(u)}>
            <strong>{u.name} · {u.hp}/{u.maxHp}</strong>
            {u.hp ? describe(plans[u.name]) : 'Fallen'}
          </button>)}
        </div>
        <div className="actions">
          <button aria-pressed={kind === 'Move'} onClick={() => { setKind('Move'); setMessage('') }}><Footprints />Move</button>
          <button aria-pressed={kind === 'Shoot'} onClick={() => { setKind('Shoot'); setMessage('') }}><Crosshair />Shoot</button>
          <button aria-label="Clear selected plan" disabled={!plans[active]} onClick={cancel}><Undo2 /></button>
        </div>
        <div className="hint" role="status">{message || hint}</div>
        <button className="center" disabled={!!required} onClick={finishTurn}>End turn <ArrowRight /></button>
        {history.length > 0 && <div className="latest">{history[0]}</div>}
      </>}
    </aside>
    <dialog ref={journal}>
      <button className="close" onClick={() => journal.current?.close()}>Close</button>
      <h2>Field rules</h2>
      <p>Choose Hunter (H) or Brewer (B), then Move or Shoot. Tap a highlighted hex. Each hero gets one action. A hero without a plan waits.</p>
      <p>Dashed letters mark moves. Move onto an idle ally, then move them away to swap or follow. Rivals heading for the same hex stop short.</p>
      <p>Wolf (W) and Lynx (L) shoot marked hexes for 2 damage. Everyone moves before shots land. Aim where foes will be. Allies are safe.</p>
      <p>Rocks block steps and sight. Dark hexes are beyond squad vision. Hunter sees 4 hexes, Brewer sees 3.</p>
      <p>1 or 2 selects a hero. Escape clears their plan. Enter ends the turn when the board has no focused control.</p>
      <h2>Combat log</h2>
      {history.map(line => <p key={line}>{line}</p>)}
      <button onClick={() => { journal.current?.close(); restart() }}><RotateCcw /> Restart fight</button>
    </dialog>
  </main>
}
