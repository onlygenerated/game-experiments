import { useEffect, useRef, useState } from 'react'
import { BookOpen, Undo2, RotateCcw, Play } from "lucide-react"
import { arena, defaultMatch, squad, visible } from "./combat"
import type { Hex, Matchup, Unit } from "./combat"
import { bombTargets, budget, costs, conflict, moves, destinations, forecast, opponents, playRound, position, used } from "./round"
import type { Lanes, Move, Order, Travel } from "./round"

const pitch = 64
const radius = pitch / Math.sqrt(3)
const x = (cell: Hex) => pitch * (cell.q + cell.r / 2)
const y = (cell: Hex) => radius * 1.5 * cell.r
const shape = Array.from({ length: 6 }, (_, i) => {
  const angle = Math.PI * i / 3
  return `${radius * Math.sin(angle)},${radius * Math.cos(angle)}`
}).join(' ')


function Token({ unit, selected }: { unit: Unit; selected: boolean }) {
  return <g className={unit.hero ? 'friend' : 'enemy'}>
    {selected && <circle r="27" className="active-ring" />}
    {unit.hero ? <circle r="22" /> : <rect x="-21" y="-21" width="42" height="42" rx="7" />}
    {unit.marked && <text className="marked" x="18" y="-14">+2</text>}
    <text y="1">{unit.hero ? unit.name[0] : unit.name.slice(0, 2)}</text>
    <text className="hp" y="16">{unit.hp}/{unit.maxHp}</text>
  </g>
}

function start(match = defaultMatch) {
  const units = squad(match)
  return { units, match, round: 1, enemies: forecast(units), outcome: null as string | null, history: [] as string[] }
}

function Timeline({ lane, tick }: { lane: Order[]; tick: number | null }) {
  const left = budget - used(lane)
  return <span className="track">
    {lane.map((order, i) => {
      const target = 'to' in order ? order.to.id : order.target
      return <span key={i} style={{ flexGrow: costs[order.move] }}
        className={order.move === 'Step' || order.move === 'Dash' ? 'travel' : 'attack'}>
        {order.move}<small>{target}</small>
      </span>
    })}
    {left > 0 && <span className="wait" style={{ flexGrow: left }}>
      {!lane.length ? 'Add actions' : left >= 15 ? 'Wait ' + left : left}
    </span>}
    {tick !== null && <i style={{ left: tick / budget * 100 + '%' }} />}
  </span>
}

export default function Fight({ paused }: { paused: boolean }) {
  const [game, setGame] = useState(start)
  const [lanes, setLanes] = useState<Lanes>({})
  const [active, setActive] = useState('Hunter')
  const [selection, setSelection] = useState<Travel | 'Bomb' | 'Salve' | null>(null)
  const [aim, setAim] = useState<string>()
  const [frames, setFrames] = useState<ReturnType<typeof playRound>>([])
  const [tick, setTick] = useState(0)
  const journal = useRef<HTMLDialogElement>(null)
  const setup = useRef<HTMLDialogElement>(null)
  const { round, history, outcome, enemies } = game
  const playing = frames.length > 0
  const frame = frames.filter(f => f.tick <= tick).at(-1)
  const units = frame?.units ?? game.units
  const heroes = units.filter(u => u.hero)
  const actor = heroes.find(u => u.name === active)!
  const lane = lanes[active] ?? []
  const left = budget - used(lane)
  const options = opponents(units, actor, lane)
  const target = options.find(u => u.name === aim) ?? options[0]
  const steps = destinations(units, lanes, actor, 'Step')
  const dashes = destinations(units, lanes, actor, 'Dash')
  const choices = {
    Step: steps,
    Dash: dashes,
    Bomb: bombTargets(actor, lane),
    Salve: heroes.filter(u => u.hp).map(u => u.at),
  }
  const reading = heroes.some(u => u.name === 'Hunter' && u.hp)
  const supplies = (move: 'Bomb' | 'Salve') =>
    (actor.supplies?.[move] ?? 0) - lane.filter(order => order.move === move).length
  const issue = conflict(units, lanes)
  const danger = [...enemies].filter(([at]) => reading || at === 0).flatMap(([at, plans]) =>
    Object.values(plans).flatMap(a => a?.kind === 'Shoot' ? [{ at, to: a.to }] : []))

  function choose(hero?: Unit) {
    if (!hero?.hp || playing || outcome) return
    setActive(hero.name)
    setSelection(null)
    setAim(undefined)
  }

  function edit(next: Order[]) {
    setSelection(null)
    if (used(next) <= budget) setLanes({ ...lanes, [active]: next })
  }

  function pick(cell: Hex) {
    if (playing || outcome) return
    const unit = units.find(u => u.at === cell && u.hp)
    if (selection && choices[selection].includes(cell)) {
      if (selection === 'Salve' && unit?.hero) edit([...lane, { move: 'Salve', target: unit.name }])
      else if (selection !== 'Salve') edit([...lane, { move: selection, to: cell }])
      return
    }
    if (unit?.hero) choose(unit)
    else if (unit && options.includes(unit)) {
      setSelection(null)
      setAim(unit.name)
    }
  }

  function add(move: Move) {
    if (move === 'Step' || move === 'Dash' || move === 'Bomb' || move === 'Salve') setSelection(selection === move ? null : move)
    else if (target) edit([...lane, { move, target: target.name }])
  }

  function restart(match = game.match) {
    const initial = start(match)
    setGame(initial)
    resetPlanner(initial.units)
  }

  function go() {
    if (issue || outcome || playing) return
    setSelection(null)
    setFrames(playRound(units, lanes, enemies))
  }

  function resetPlanner(next: Unit[]) {
    setActive(next.find(u => u.hero && u.hp)?.name ?? 'Hunter')
    setAim(undefined)
    setSelection(null)
    setLanes({})
    setFrames([])
    setTick(0)
  }

  useEffect(() => {
    if (!playing || paused) return
    const timer = window.setInterval(() => setTick(t => t + 1), 50)
    return () => window.clearInterval(timer)
  }, [playing, paused])

  useEffect(() => {
    if (!playing || tick < budget) return
    const last = frames[frames.length - 1]
    const lines = frames.map(f => `[${f.tick}] ${f.log.join(' ')}`)
    setGame({
      match: game.match, units: last.units.map(u => ({ ...u, marked: false })), round: last.outcome ? round : round + 1,
      enemies: forecast(last.units), outcome: last.outcome,
      history: [`Round ${round} · ${lines.join(' ')}`, ...history],
    })
    resetPlanner(last.units)
  }, [tick, frames, playing, round, history, game.match])

  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (paused || playing || event.repeat || setup.current?.open || journal.current?.open || outcome || event.altKey || event.ctrlKey || event.metaKey) return
      if (event.key === '1' || event.key === '2') choose(heroes[Number(event.key) - 1])
      if (event.key === 'Escape') {
        if (selection) setSelection(null)
        else edit(lane.slice(0, -1))
      }
      if (event.key === 'Enter' && !(event.target as Element).closest('button, [role="button"]')) go()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  const warnings = [...new Set(danger.map(d => d.to))].map(cell => {
    const shots = danger.filter(d => d.to === cell)
    const times = [...new Set(shots.map(d => d.at))]
    return cell.id + ' at ' + times.map(t => {
      const count = shots.filter(d => d.at === t).length
      return count > 1 ? t + '×' + count : t
    }).join(', ')
  })
  const prompts = {
    Step: 'Tap a blue hex to step one hex.',
    Dash: 'Tap a blue hex to dash two hexes.',
    Bomb: 'Tap a hex to hit it and its neighbors for 4.',
    Salve: 'Tap a hero to restore up to 4 HP.',
  }
  let hint = target ? `Aim: ${target.name}. Tap a foe to switch.` : 'Move closer for a clear shot.'
  if (actor.supplies) hint = `${supplies('Bomb')} bombs · ${supplies('Salve')} salves · ${target ? 'Aim: ' + target.name : 'No shot'}`
  if (left < costs.Step) hint = 'Choose another hero or press Go.'
  if (issue) hint = issue
  if (selection) hint = prompts[selection]

  return <main className="fight" onClick={event => {
    const focused = document.activeElement
    if (event.detail && !journal.current?.open && !setup.current?.open &&
      (focused instanceof HTMLElement || focused instanceof SVGElement)) focused.blur()
  }}>
    <section className="arena" aria-label="Combat board">
      <svg viewBox="-226 -207 452 414" className="grid">
        {arena.map(cell => {
          const seen = visible(units, cell)
          const unit = units.find(u => u.hp && u.at === cell && seen)
          const ghost = !playing && heroes.find(u => u.hp && u.at !== cell && position(u, lanes[u.name] ?? []) === cell)
          const aimed = !playing && !outcome && target && target === unit
          const threatened = !outcome && danger.some(d => d.to === cell && d.at >= tick)
          const legal = selection && choices[selection].includes(cell)
          const label = [cell.id, seen ? unit?.name : 'Fog', cell.cover && seen && 'Rock',
            legal && selection, threatened && 'Danger'].filter(Boolean).join(' ')
          return <g key={cell.id} transform={`translate(${x(cell)} ${y(cell)})`}
            className={`tile ${seen ? '' : 'fog'} ${legal ? 'legal' : ''} ${threatened ? 'danger' : ''}`}
            role="button" aria-label={label} tabIndex={outcome || playing ? -1 : 0}
            onClick={() => pick(cell)}
            onKeyDown={event => {
              if (event.repeat) return
              if (event.key === ' ' || event.key === 'Enter') {
                event.preventDefault()
                pick(cell)
              }
            }}>
            <polygon points={shape} />
            {cell.cover && seen && <path className="rock" d="M-21 12L-14 -8L-4 -15L9 -13L21 6L15 13Z M-14 -8L4 -2L9 -13 M4 -2L0 12" />}
            {!unit && !cell.cover && seen && <text className="coord" y="5">{cell.id}</text>}
            {unit && <Token unit={unit} selected={!playing && !outcome && unit === actor} />}
            {ghost && <g className="ghost" transform={unit ? 'translate(17 -15)' : ''}>
              <circle r="16"/><text y="6">{ghost.name[0]}</text>
            </g>}
            {aimed && <rect className="reticle" x="-25" y="-25" width="50" height="50" rx="9" />}
            {threatened && <g className="warning" transform="translate(-18 -17)">
              <circle r="12"/><text y="6">!</text>
            </g>}
          </g>
        })}
      </svg>
    </section>
    <aside>
      <div className="round">
        <h2>{outcome || `Round ${round}`}</h2>
        <button disabled={playing} onClick={() => { setup.current?.querySelector("form")?.reset(); setup.current?.showModal() }}>Arena</button>
        <button disabled={playing} onClick={() => journal.current?.showModal()}><BookOpen /> Rules & log</button>
      </div>
      {outcome ? <>
        <p>{history[0]}</p>
        <button className="center" onClick={() => restart()}><RotateCcw /> Fight again</button>
      </> : <>
        <div className="budget">
          <strong>{playing ? 'Playing' : active} · {playing ? tick : used(lane)} / {budget} ticks</strong>
          {!playing && <span>{left ? `${left} left` : 'Full'}</span>}
        </div>
        {heroes.map(u => <button key={u.name} className="lane" aria-pressed={actor === u}
          disabled={playing || !u.hp} onClick={() => choose(u)}>
          <span>{u.name}<small>{u.hp} HP</small></span>
          {u.hp || playing ? <Timeline lane={lanes[u.name] ?? []} tick={playing ? tick : null} /> : 'Fallen'}
        </button>)}
        <div className="moves">
          {moves[active].map(move => {
            let available = Boolean(target)
            if (move === 'Step') available = steps.length > 0
            if (move === 'Dash') available = dashes.length > 0
            if (move === 'Bomb' || move === 'Salve') available = supplies(move) > 0
            return <button key={move} aria-pressed={selection === move}
              disabled={playing || !available || costs[move] > left} onClick={() => add(move)}>
              {move}
              <small>{costs[move]} ticks</small>
            </button>
          })}
        </div>
        <div className="hint" role="status">{frame ? frame.log.join(' ') : hint}</div>
        <div className="actions">
          <button disabled={playing || !lane.length} onClick={() => edit(lane.slice(0, -1))}><Undo2 />Undo</button>
          <button disabled={playing || !lane.length} onClick={() => edit([])}>Clear</button>
          <button className="center" disabled={playing || !!issue} onClick={go}><Play />Go</button>
        </div>
        {!playing && danger.length > 0 && <div className="alert">
          Incoming · {warnings.join(' · ')}
        </div>}
      </>}
    </aside>
    <dialog ref={setup}>
      <button className="close" onClick={() => setup.current?.close()}>Cancel</button>
      <h2>Test arena</h2>
      <form onSubmit={event => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        setup.current?.close()
        restart({ team: data.get('team') as Matchup['team'], foes: data.get('foes') as Matchup['foes'] })
      }}>
        <label>Heroes<select name="team" defaultValue={game.match.team}>
          <option value="Both">Hunter and Brewer</option>
          <option>Hunter</option><option>Brewer</option>
        </select></label>
        <label>Enemies<select name="foes" defaultValue={game.match.foes}>
          <option value="Both">Both creatures</option>
          <option value="Boar">Moss-backed boar</option>
          <option value="Deer">Hollow deer</option>
        </select></label>
        <p>The boar rushes two hexes and strikes up close. The deer backs away and sends insects at the weakest hero in range.</p>
        <button className="center" type="submit">Start new fight</button>
      </form>
    </dialog>
    <dialog ref={journal}>
      <button className="close" onClick={() => journal.current?.close()}>Close</button>
      <h2>Plan 60 ticks</h2>
      <p>Tap a hero’s lane. Queue actions from left to right, then switch heroes. Go plays both lanes together. Unused time is Wait.</p>
      <p>Step one hex or Dash two in a straight line. Dashed circles show destinations. To swap, Step onto your ally, then plan their Step away at the same time.</p>
      <p>Tap a red foe to aim. Hunter shoots for 2 (Quick) or 5 (Aimed) at range 4. Mark adds 2 damage to each hit on that foe for the rest of the round, including hits at the same tick. Hunter reveals later attacks as well as immediate threats.</p>
      <p>Brewer shoots for 3 at range 3. Tap Bomb, then a hex to deal 4 to enemies there and one hex around it. Tap Salve, then a living hero to heal 4. Each fight starts with two of each.</p>
      <p>Each action starts at its left edge. Shots lock on before movement and land after it. Dodge marked hexes by the indicated tick. Rocks block sight and movement.</p>
      <p>1 or 2 selects a hero. Escape cancels targeting or undoes an action. Enter plays the round.</p>
      <h2>Combat log</h2>
      {history.map(line => <p key={line}>{line}</p>)}
      <button onClick={() => { journal.current?.close(); restart() }}><RotateCcw /> Restart fight</button>
    </dialog>
  </main>
}
