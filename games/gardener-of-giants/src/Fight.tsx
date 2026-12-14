import { useEffect, useRef, useState } from 'react'
import { BookOpen, Undo2, RotateCcw, Play } from "lucide-react"
import { arena, atEdge, canRetreat, defaultMatch, distance, encounters, openField, squad, teams, thicket, visible } from "./combat"
import type { Field, Hex, Matchup, Unit } from "./combat"
import { bombTargets, budget, costs, conflict, duration, fieldAt, moves, destinations, forecast, opponents, playRound, position, preview, used } from "./round"
import type { Lanes, Move, Order, Travel } from "./round"

import type { Phase } from './Replay'
import { Arrow, BoardEvents, HealthChanges, Replay, radius, x, y } from './Replay'

const shape = Array.from({ length: 6 }, (_, i) => {
  const angle = Math.PI * i / 3
  return `${radius * Math.sin(angle)},${radius * Math.cos(angle)}`
}).join(' ')


const encounterInfo: Record<Matchup['foes'], [string, string]> = {
  Both: ['Moss-backed boar + hollow deer', 'Dodge the boar’s charge while the deer attacks from range.'],
  Tangle: ['Vine snake + puffcap', 'Avoid the snake’s two-hex lash. Finish the puffcap from a distance.'],
  Herd: ['Moss boar + vine snake', 'The boar absorbs 1 damage per hit. The snake can lash over it.'],
  Beetles: ['Glow beetle pair', 'Adjacent beetles deal 3 damage each. Knock one out to weaken the other.'],
  Boar: ['Moss-backed boar', 'Rushes two hexes in a straight line, then strikes up close.'],
  Deer: ['Hollow deer', 'Backs away and sends insects at the weakest hero in range.'],
  'Moss boar': ['Moss boar', 'Charges like its surface cousin. Armor absorbs 1 damage per hit.'],
  'Vine snake': ['Vine snake', 'Lashes for 3 damage from up to two hexes away.'],
  Puffcap: ['Puffcap', 'On defeat, spores deal 3 damage to every adjacent hero.'],
  Beetle: ['Single glow beetle', 'Without another beetle beside it, its bite deals only 1 damage.'],
}

function shortName(name: string) {
  if (name === 'Moss boar') return 'Moss'
  if (name === 'Vine snake') return 'Snake'
  return name.replace('Beetle ', 'Bug ')
}

function Token({ unit, selected }: { unit: Unit; selected: boolean }) {
  return <g className={unit.hero ? 'friend' : 'enemy'}>
    {selected && <circle r="27" className="active-ring" />}
    {unit.hero ? <circle r="22" /> : <rect x="-21" y="-21" width="42" height="42" rx="7" />}
    {unit.marked && <text className="marked" x="18" y="-14">+2</text>}
    <text className="unit-name" textLength={unit.hero ? 46 : 40} lengthAdjust="spacingAndGlyphs" y="0">{shortName(unit.name)}</text>
    <text className="hp" y="16">{unit.hp}/{unit.maxHp}</text>
  </g>
}

const practice: Matchup[] = [
  { team: 'Hunter', foes: 'Boar' }, defaultMatch, { team: 'Both', foes: 'Tangle' },
]
function start(match: Matchup = { ...defaultMatch, thicket: true }) {
  const units = squad(match)
  const field = match.thicket ? thicket : openField
  return { units, match, field, round: 1, enemies: forecast(units, field), outcome: null as string | null, history: [] as { round: number; lines: string[] }[] }
}

function Timeline({ lane, tick, field }: { lane: Order[]; tick?: number; field: Field }) {
  const left = budget - used(lane, field)
  return <span className="track">
    {lane.map((order, i) => {
      const target = 'to' in order ? order.to.id : shortName(order.target)
      return <span key={i} style={{ flexGrow: duration(order, field) }}
        className={order.move === 'Step' || order.move === 'Dash' ? 'travel' : 'attack'}>
        {order.move}<small>{target}</small>
      </span>
    })}
    {left > 0 && <span className="wait" style={{ flexGrow: left }}>
      {!lane.length ? 'Add actions' : left >= 15 ? 'Wait ' + left : left}
    </span>}
    {tick !== undefined && <i className="cursor" style={{ left: tick / budget * 100 + '%' }} />}
  </span>
}

export default function Fight({ paused }: { paused: boolean }) {
  const [game, setGame] = useState(start)
  const [lanes, setLanes] = useState<Lanes>({})
  const [active, setActive] = useState('Hunter')
  const [selection, setSelection] = useState<Travel | 'Cut' | 'Bomb' | 'Salve' | null>(null)
  const [aim, setAim] = useState<string>()
  const [frames, setFrames] = useState<ReturnType<typeof playRound>>([])
  const [index, setIndex] = useState(0)
  const [inspect, setInspect] = useState<number>()
  const [running, setRunning] = useState(false)
  const [phase, setPhase] = useState<Phase>('impact')
  const [lastRound, setLastRound] = useState<{ game: typeof game; lanes: Lanes; active: string }>()
  const retreat = useRef<HTMLDialogElement>(null)
  const [showEdge, setShowEdge] = useState(false)
  const journal = useRef<HTMLDialogElement>(null)
  const setup = useRef<HTMLDialogElement>(null)
  const [encounter, setEncounter] = useState<Matchup['foes']>(defaultMatch.foes)
  const { round, history, outcome, enemies } = game
  const playing = frames.length > 0
  const frame = frames[index]
  const units = frame ? phase === 'impact' ? frame.units : frame.before : game.units
  const destination = game.match.thicket ? 'Previous chamber' : 'Camp'
  const withdrawn = outcome === destination
  const stage = game.match.thicket ? -1 : practice.findIndex(m => m.team === game.match.team && m.foes === game.match.foes)
  const nextMatch = stage >= 0 ? practice[stage + 1] : undefined
  const heroes = units.filter(u => u.hero)
  const actor = heroes.find(u => u.name === active)!
  const lane = lanes[active] ?? []
  const tick = used(lane, game.field)
  const left = budget - tick
  const field = frame ? (phase === 'impact' ? frame.field : frame.beforeField) : fieldAt(game.field, lanes, tick)
  const sight = !playing && lane.length ? units.map(u =>
    u === actor ? { ...u, at: position(actor, lane) } : u) : units
  const options = opponents(sight, actor, lane, field)
  const target = options.find(u => u.name === aim) ?? options[0]
  const steps = destinations(units, lanes, actor, 'Step', game.field)
  const dashes = destinations(units, lanes, actor, 'Dash', game.field)
  const choices = {
    Step: steps,
    Dash: dashes,
    Cut: field.vines.filter(cell => distance(position(actor, lane), cell) === 1),
    Bomb: bombTargets(actor, lane, field),
    Salve: heroes.filter(u => u.hp).map(u => u.at),
  }
  const reading = heroes.some(u => u.name === 'Hunter' && u.hp)
  const supplies = (move: 'Bomb' | 'Salve') =>
    (actor.supplies?.[move] ?? 0) - lane.filter(order => order.move === move).length
  const issue = conflict(units, lanes, game.field)
  const plan = !playing && !outcome && !issue ? preview(units, lanes, enemies, game.field) : undefined
  const danger = plan?.threats ?? []
  const viewed = danger.find(d => d.tick === inspect)?.frame
  const board = viewed?.field ?? field
  const cursor = frame?.tick ?? viewed?.tick
  const motion = plan?.frames.find(f => f.tick === tick)
  const moving = target && motion && motion.units.some((u, i) =>
    u.name === target.name && u.at !== motion.before[i].at)
  const future = heroes.map(u => ({ ...u, at: position(u, lanes[u.name] ?? []) }))
  const currentLog = frames.slice(0, index + (phase === 'impact' ? 1 : 0)).map(f => 'Tick ' + f.tick + ' · ' + f.log.join(' '))

  function choose(hero?: Unit) {
    if (!hero?.hp || playing || outcome) return
    setInspect(undefined)
    setActive(hero.name)
    setSelection(null)
    setAim(undefined)
  }

  function edit(next: Order[]) {
    setInspect(undefined)
    setSelection(null)
    if (used(next, game.field) <= budget) setLanes({ ...lanes, [active]: next })
  }

  function pick(cell: Hex) {
    setInspect(undefined)
    if (playing || outcome || viewed) return
    const unit = units.find(u => u.at === cell && u.hp)
    if (selection && choices[selection].includes(cell)) {
      if (selection === 'Salve' && unit?.hero) edit([...lane, { move: 'Salve', target: unit.name }])
      else if (selection !== 'Salve') edit([...lane, { move: selection, to: cell }])
      return
    }
    if (!selection && choices.Cut.includes(cell) && left >= costs.Cut) {
      edit([...lane, { move: 'Cut', to: cell }])
      return
    }
    if (unit?.hero) choose(unit)
    else if (unit && options.includes(unit)) {
      setSelection(null)
      setAim(unit.name)
    }
  }

  function add(move: Move) {
    setInspect(undefined)
    if (move === 'Step' || move === 'Dash' || move === 'Cut' || move === 'Bomb' || move === 'Salve') setSelection(selection === move ? null : move)
    else if (target) edit([...lane, { move, target: target.name }])
  }

  function restart(match = game.match) {
    const initial = start(match)
    setLastRound(undefined)
    setGame(initial)
    resetPlanner(initial.units)
  }

  function go() {
    if (issue || outcome || playing) return
    setSelection(null)
    setInspect(undefined)
    setShowEdge(false)
    setRunning(true)
    setPhase('aim')
    setLastRound({ game, lanes, active })
    const result = playRound(units, lanes, enemies, game.field)
    const events = result.filter(f => f.log.length || f.outcome)
    setFrames(events.length ? events : result.slice(-1))
  }

  function retry() {
    if (!lastRound) return
    setGame(lastRound.game)
    resetPlanner(lastRound.game.units)
    setLanes(lastRound.lanes)
    setActive(lastRound.active)
    setLastRound(undefined)
  }

  function resetPlanner(next: Unit[]) {
    setInspect(undefined)
    setShowEdge(false)
    setRunning(false)
    const party = next.filter(u => u.hero)
    setActive((party.find(u => u.hp) ?? party[0]).name)
    setAim(undefined)
    setSelection(null)
    setLanes({})
    setFrames([])
    setIndex(0)
  }

  function finish() {
    const last = frames[frames.length - 1]
    const lines = frames.map(f => `Tick ${f.tick} · ${f.log.join(' ')}`)
    setGame({
      match: game.match, units: last.units.map(u => ({ ...u, marked: false })),
      round: last.outcome ? round : round + 1,
      field: last.field, enemies: forecast(last.units, last.field), outcome: last.outcome,
      history: [{ round, lines }, ...history],
    })
    resetPlanner(last.units)
  }

  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (paused || playing || event.repeat || setup.current?.open || retreat.current?.open || journal.current?.open || outcome || event.altKey || event.ctrlKey || event.metaKey) return
      if (['1', '2', '3'].includes(event.key)) choose(heroes[Number(event.key) - 1])
      if (event.key === 'Escape') {
        if (selection) setSelection(null)
        else edit(lane.slice(0, -1))
      }
      if (event.key === 'Enter' && !(event.target as Element).closest('button, [role="button"]')) go()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  const prompts = {
    Cut: 'Tap an adjacent vine. It clears after this tick.',
    Step: game.match.thicket ? 'Step costs 15 ticks, or 25 on roots. Spores cost 2 HP.' : 'Tap a blue hex to step one hex.',
    Dash: game.match.thicket ? 'Dash costs 25 ticks, or 35 on roots. Only landing counts.' : 'Tap a blue hex to dash two hexes.',
    Bomb: 'Tap a hex to hit it and its neighbors for 4.',
    Salve: 'Tap a hero to restore up to 4 HP.',
  }
  let hint = target ? `Aim: ${target.name}. Tap a foe to switch.` : 'Move closer for a clear shot.'
  if (actor.name === 'Spotter' && target) hint = `Aim: ${target.name} · Range 6 · Sling hits for 4`
  if (actor.supplies) hint = `${supplies('Bomb')} bombs · ${supplies('Salve')} salves · ${target ? 'Aim: ' + target.name : 'No shot'}`
  if (moving && target) hint = shortName(target.name) + ' moves at ' + tick + '. Shots miss.' +
    (active === 'Hunter' ? ' Mark follows.' : actor.supplies && supplies('Bomb') ? ' Try Bomb.' : '')
  if (stage === 0 && round === 1 && !tick) hint = 'Boar charges at 0. Shots miss. Try Mark first.'
  if (stage === 0 && round === 1 && tick === 20) hint = 'Step now to dodge the hit at tick 20.'
  if (stage === 0 && round === 1 && tick === 35 && !danger.some(d => d.victim)) hint = 'You’re clear. Quick fits before the round ends.'
  if (left >= costs.Cut && choices.Cut.length && !target && !actor.supplies) hint = 'Tap a neighboring vine to cut it for 20 ticks.'
  if (showEdge) hint = 'End the round on a gold edge hex, then tap Retreat.'
  if (left < costs.Step) hint = heroes.some(u => u.hp && u !== actor && used(lanes[u.name] ?? [], game.field) <= budget - costs.Step)
    ? 'Choose another hero or press Go.' : 'Press Go to play the round.'
  if (viewed) hint = danger.filter(d => d.tick === viewed.tick).map(d => shortName(d.foe) + ' → ' + d.cell.id).join(', ') + ' · ' + viewed.units.filter(u => u.hero && u.hp).map(u => u.name + ' ' + u.at.id).join(' · ')
  if (issue) hint = issue
  if (selection) hint = prompts[selection]

  return <main className="fight" onClick={event => {
    const focused = document.activeElement
    if (event.detail && !journal.current?.open && !setup.current?.open &&
      (focused instanceof HTMLElement || focused instanceof SVGElement)) focused.blur()
  }}>
    <section className="arena" aria-label="Combat board">
      <div className="board-label">
        {viewed ? 'Tick ' + viewed.tick + ' · projected positions' : frame ? 'Tick ' + frame.tick + ' · ' + phase :
          outcome || (game.match.thicket ? 'Living thicket' : stage === 0 ? 'Dodge the charge' : stage === 1 ? 'Catch both in the blast' :
          stage === 2 ? 'Watch both flanks' : encounterInfo[game.match.foes][0])}
      </div>
      <svg viewBox="-226 -207 452 414" className="grid">
        {arena.map(cell => {
          const seen = visible(viewed?.units ?? sight, cell, board) || heroes.some(u => u.hp && u.at === cell)
          const terrain = board.vines.includes(cell) ? 'Vine' : board.roots.includes(cell) ? 'Roots' : board.spores.includes(cell) ? 'Spores' : ''
          const edge = showEdge && atEdge(cell)
          const unit = (viewed?.units ?? units).find(u => u.hp && u.at === cell && seen)
          const ghost = !playing && !viewed && future.find(u => u.hero && u.hp && u.at === cell && u.name !== unit?.name)
          const aimed = !playing && !outcome && target && target === unit
          const attacks = danger.filter(d => d.cell === cell && (!viewed || d.tick === viewed.tick))
          const threatened = attacks.some(d => d.victim)
          const clear = attacks.length > 0 && !threatened
          const legal = selection && choices[selection].includes(cell)
          const label = [cell.id, terrain, edge && 'Exit', seen ? unit?.name : 'Fog', cell.cover && seen && 'Rock',
            legal && selection, threatened && 'Danger'].filter(Boolean).join(' ')
          return <g key={cell.id} transform={`translate(${x(cell)} ${y(cell)})`}
            className={`tile ${terrain} ${edge ? 'edge' : ''} ${seen ? '' : 'fog'} ${legal ? 'legal' : ''} ${threatened ? 'danger' : clear ? 'safe' : ''}`}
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
            {terrain && !unit && !ghost && <g className="terrain">
              <text y="-3">{terrain}</text>
              <text y="14">{terrain === 'Roots' ? '+10t' : terrain === 'Spores' ? '−2 HP' : 'Cut'}</text>
            </g>}
            {!terrain && !unit && !ghost && !cell.cover && seen && (legal || attacks.length > 0 || lanes.Brewer?.some(o => o.move === 'Bomb' && o.to === cell)) && <text className="coord" y="5">{cell.id}</text>}
            {unit && !playing && <Token unit={unit} selected={!outcome && unit.name === active} />}
            {ghost && <g className="ghost" transform={unit ? 'translate(17 -15)' : ''}>
              <circle r="16"/><text y="6">{ghost.name[0]}</text>
            </g>}
            {aimed && <rect className="reticle" x="-25" y="-25" width="50" height="50" rx="9" />}
            {threatened && <g className="warning" transform="translate(-17 -24)">
              <circle r="10"/><text y="6">!</text>
            </g>}
          </g>
        })}
        {plan && <g className="events forecast" aria-hidden="true">
          {!viewed && plan.frames[0].before.map(u => {
            const action = plan.frames[0].plans[u.name]
            if (u.hero || !u.hp || !visible(units, u.at, board) || action?.kind !== 'Move') return null
            return <Arrow key={u.name} from={u.at} to={action.to} kind="motion" />
          })}
          {viewed && danger.filter(d => d.tick === viewed.tick).map(d =>
            <Arrow key={d.foe} from={viewed.before.find(u => u.name === d.foe)!.at} to={d.cell} kind={d.victim ? 'danger' : 'motion'} />
          )}
        </g>}
        {frame && <>
          <BoardEvents frame={frame} phase={phase} />
          {units.map((u, i) => {
            if (!u.hp || !visible(units, u.at, board)) return null
            const at = phase === 'move' ? frame.units[i].at : u.at
            return <g key={u.name} className={phase === 'move' ? 'tile replay-token sliding' : 'tile replay-token'} style={{ transform: `translate(${x(at)}px, ${y(at)}px)` }}>
              <Token unit={u} selected={false} />
            </g>
          })}
          {phase === 'impact' && <HealthChanges frame={frame} />}
        </>}
      </svg>
    </section>
    <aside>
      <div className="round">
        <h2>{outcome || `Round ${round}`}</h2>
        <button disabled={playing} onClick={() => { setEncounter(game.match.foes); setup.current?.querySelector("form")?.reset(); setup.current?.showModal() }}>Arena</button>
        {!outcome && !playing && <button className="withdraw" onClick={() => retreat.current?.showModal()}>Retreat</button>}
        <button className="rules" aria-label="Rules & log" onClick={() => { setRunning(false); journal.current?.showModal() }}><BookOpen /><span>Rules & log</span></button>
      </div>
      {outcome ? <>
        <p>{game.units.filter(u => u.hero).map(u => u.name + ' ' + u.hp + '/' + u.maxHp + ' HP').join(' · ')}</p>
        {withdrawn ? <>
          <p>Your squad withdrew safely. The arena keeps this fight paused here for practice.</p>
          <button className="center" onClick={() => setGame({ ...game, outcome: null })}>Re-enter fight</button>
        </> : <>
        {outcome === 'Victory' && nextMatch &&
          <button className="center" onClick={() => restart(nextMatch)}>Next fight · {encounterInfo[nextMatch.foes][0]}</button>}
        <div className="actions">
          <button onClick={retry}>Retry round</button>
          <button onClick={() => restart()}><RotateCcw />Fight again</button>
        </div>
        </>}
      </> : <>
        {!playing && <div className="threats" aria-label="Incoming attacks">
          {[...new Set(danger.map(d => d.tick))].map(at => {
            const shots = danger.filter(d => d.tick === at)
            const cells = [...new Set(shots.map(d => d.cell))]
            return <button key={at} className={shots.some(d => d.victim) ? 'risk' : 'clear'}
              aria-label={'Tick ' + at + ' · ' + shots.map(d => d.foe + ' → ' + d.cell.id + ' ' + (d.victim?.name ?? 'clear')).join(', ')}
              aria-pressed={inspect === at} onClick={() => { setSelection(null); setInspect(inspect === at ? undefined : at) }}>
              <b>{shots.length === 1 ? shortName(shots[0].foe) : '×' + shots.length} · T{at}</b>
              <span>{cells.map(cell => cell.id + ' ' + (shots.find(d => d.cell === cell)?.victim?.name ?? 'clear')).join(' · ')}</span>
            </button>
          })}
          {!danger.length && <span>{issue ? 'Paths overlap' : reading ? 'No incoming attacks' : 'Only tick 0 is visible without Hunter'}</span>}
        </div>}
        <div className={heroes.length === 3 ? 'party trio' : 'party'}>
        {heroes.map(u => <button key={u.name} className="lane" aria-pressed={actor === u}
          disabled={playing || !u.hp} onClick={() => choose(u)}>
          <span>{u.name}<small>{u.hp} HP<span className="lane-time"> · {used(lanes[u.name] ?? [], game.field)}/60</span></small></span>
          {u.hp || playing ? <Timeline field={game.field} tick={cursor} lane={lanes[u.name] ?? []} /> : 'Fallen'}
        </button>)}
        </div>
        {heroes.length === 3 && <div className="compact-track"><Timeline field={game.field} tick={cursor} lane={lane} /></div>}
        {frame ? <Replay frames={frames} index={index} paused={paused} seek={setIndex} finish={finish}
          running={running} setRunning={setRunning} phase={phase} setPhase={setPhase} retry={retry} /> : <>
        <div className="budget">
          <strong>{active} · {tick} / {budget} ticks</strong>
          <span>{left >= costs.Step ? 'Next at tick ' + tick + ' · ' + left + ' left' : left ? 'Wait ' + left : 'Full'}</span>
        </div>
        <div className="moves">
          {moves[active].map(move => {
            let available = Boolean(target)
            if (move === 'Cut' && !game.match.thicket) return null
            if (move === 'Cut') available = choices.Cut.length > 0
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
        <div className="hint" role="status">{hint}</div>
        <div className="actions">
          <button disabled={playing || !lane.length} onClick={() => edit(lane.slice(0, -1))}><Undo2 />Undo</button>
          <button disabled={playing || !lane.length} onClick={() => edit([])}>Clear</button>
          <button className="center" disabled={playing || !!issue} onClick={go}><Play />Go</button>
        </div>
        </>}
      </>}
    </aside>
    <dialog ref={retreat}>
      <button className="close" onClick={() => retreat.current?.close()}>Cancel</button>
      <h2>Retreat</h2>
      {canRetreat(game.units) ? <>
        <p>A hero reached the edge. Withdraw the squad to {game.match.thicket ? 'the previous chamber' : 'camp'}? Unplayed actions will be cleared.</p>
        <button className="center" onClick={() => {
          retreat.current?.close()
          resetPlanner(game.units)
          setGame({ ...game, outcome: destination })
        }}>Withdraw squad</button>
      </> : <>
        <p>Finish a round with one living hero on the outer rim. Then tap Retreat to withdraw everyone.</p>
        <button className="center" onClick={() => { setShowEdge(true); retreat.current?.close() }}>Show exits</button>
      </>}
    </dialog>
    <dialog ref={setup}>
      <button className="close" onClick={() => setup.current?.close()}>Cancel</button>
      <h2>Test arena</h2>
      <form onSubmit={event => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        setup.current?.close()
        restart({ team: data.get('team') as Matchup['team'], foes: encounter, thicket: data.get('field') === 'thicket' })
      }}>
        <label>Board<select name="field" defaultValue={game.match.thicket ? 'thicket' : 'open'}>
          <option value="thicket">Living thicket</option>
          <option value="open">Open arena</option>
        </select></label>
        <label>Heroes<select name="team" defaultValue={game.match.team}>
          {Object.entries(teams).map(([key, names]) =>
            <option key={key} value={key}>{names.join(' + ')}</option>)}
        </select></label>
        <label>Enemies<select name="foes" value={encounter}
          onChange={event => setEncounter(event.target.value as Matchup['foes'])}>
          {(Object.keys(encounters) as Matchup['foes'][]).map(key =>
            <option key={key} value={key}>{encounterInfo[key][0]}</option>)}
        </select></label>
        <p>{encounterInfo[encounter][1]}</p>
        <button className="center" type="submit">Start new fight</button>
      </form>
    </dialog>
    <dialog ref={journal}>
      <button className="close" onClick={() => journal.current?.close()}>Close</button>
      <h2>Plan 60 ticks</h2>
      {lastRound && !playing && !outcome && <button className="retry" onClick={() => { journal.current?.close(); retry() }}>Retry previous round</button>}
      {playing && <section><h3>Round {round}</h3>{currentLog.map(line => <p key={line}>{line}</p>)}</section>}
      {game.match.thicket && <p>Roots add 10 ticks to a hero’s Step or Dash. Landing on spores costs anyone 2 HP. Vines block movement and sight. Cut a neighboring vine for 20 ticks to open the path for later actions.</p>}
      <p>Finish a round at the edge with any living hero to retreat.</p>
      <p>Tap an incoming tick to check positions after movement. Green means your plan clears that hex. Forecasts assume everyone survives. Dashed arrows show enemy movement.</p>
      <p>Tap a hero’s lane and queue actions from left to right. Go plays all lanes together. Pause or tap a tick to inspect it. Next round returns to planning.</p>
      <p>Step one hex or Dash two in a straight line. Dashed circles show destinations. To swap, Step onto your ally, then plan their Step away at the same time.</p>
      <p>Tap a red foe to aim. Hunter shoots for 2 (Quick) or 5 (Aimed) at range 4. Mark adds 2 damage to each hit on that foe for the rest of the round, including hits at the same tick. Hunter reveals later attacks as well as immediate threats.</p>
      <p>Brewer shoots for 3 at range 3. Tap Bomb, then a hex to deal 4 to enemies there and one hex around it. Tap Salve, then a living hero to heal 4. Each fight starts with two of each.</p>
      <p>Each action starts at its left edge. Shots lock on before movement and land after it. Dodge marked hexes by the indicated tick. Range limits still apply.</p>
      <p>Spotter can reach six hexes. Quick deals 2 damage in 20 ticks and Sling deals 4 in 30 ticks.</p>
      <p>{encounterInfo[game.match.foes][1]}</p>
      <p>1, 2 or 3 selects a hero. Escape cancels targeting or undoes an action. Enter plays the round.</p>
      <h2>Combat log</h2>
      {history.map(entry => <section key={entry.round}>
        <h3>Round {entry.round}</h3>
        {entry.lines.map(line => <p key={line}>{line}</p>)}
      </section>)}
      <button onClick={() => { journal.current?.close(); restart() }}><RotateCcw /> Restart fight</button>
    </dialog>
  </main>
}
