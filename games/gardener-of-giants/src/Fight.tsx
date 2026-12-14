import { useEffect, useRef, useState } from 'react'
import { BookOpen, Undo2, RotateCcw, Play } from "lucide-react"
import { arena, defaultMatch, encounters, squad, teams, visible } from "./combat"
import type { Hex, Matchup, Unit } from "./combat"
import { bombTargets, budget, costs, conflict, moves, destinations, forecast, opponents, playRound, position, used } from "./round"
import type { Lanes, Move, Order, Travel } from "./round"

import { BoardEvents, HealthChanges, Replay, radius, x, y } from './Replay'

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

function start(match = defaultMatch) {
  const units = squad(match)
  return { units, match, round: 1, enemies: forecast(units), outcome: null as string | null, history: [] as { round: number; lines: string[] }[] }
}

function Timeline({ lane }: { lane: Order[] }) {
  const left = budget - used(lane)
  return <span className="track">
    {lane.map((order, i) => {
      const target = 'to' in order ? order.to.id : shortName(order.target)
      return <span key={i} style={{ flexGrow: costs[order.move] }}
        className={order.move === 'Step' || order.move === 'Dash' ? 'travel' : 'attack'}>
        {order.move}<small>{target}</small>
      </span>
    })}
    {left > 0 && <span className="wait" style={{ flexGrow: left }}>
      {!lane.length ? 'Add actions' : left >= 15 ? 'Wait ' + left : left}
    </span>}
  </span>
}

export default function Fight({ paused }: { paused: boolean }) {
  const [game, setGame] = useState(start)
  const [lanes, setLanes] = useState<Lanes>({})
  const [active, setActive] = useState('Hunter')
  const [selection, setSelection] = useState<Travel | 'Bomb' | 'Salve' | null>(null)
  const [aim, setAim] = useState<string>()
  const [frames, setFrames] = useState<ReturnType<typeof playRound>>([])
  const [index, setIndex] = useState(0)
  const journal = useRef<HTMLDialogElement>(null)
  const setup = useRef<HTMLDialogElement>(null)
  const [encounter, setEncounter] = useState<Matchup['foes']>(defaultMatch.foes)
  const { round, history, outcome, enemies } = game
  const playing = frames.length > 0
  const frame = frames[index]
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
    Object.entries(plans).flatMap(([foe, a]) => a?.kind === 'Shoot' ? [{ foe, at, to: a.to }] : []))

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
    const result = playRound(units, lanes, enemies)
    const events = result.filter(f => f.log.length || f.outcome)
    setFrames(events.length ? events : result.slice(-1))
  }

  function resetPlanner(next: Unit[]) {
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
      enemies: forecast(last.units), outcome: last.outcome,
      history: [{ round, lines }, ...history],
    })
    resetPlanner(last.units)
  }

  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (paused || playing || event.repeat || setup.current?.open || journal.current?.open || outcome || event.altKey || event.ctrlKey || event.metaKey) return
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

  const warnings = [...new Set(danger.map(d => d.foe))].map(foe => {
    const shots = danger.filter(d => d.foe === foe)
    const cell = shots[0].to
    const victim = heroes.find(u => u.hp && u.at === cell)
    const when = shots.length === 1 ? 'tick' : 'ticks'
    return `${foe} → ${victim?.name ?? cell.id} (${cell.id}) · ${when} ${shots.map(d => d.at).join(', ')}`
  })
  const prompts = {
    Step: 'Tap a blue hex to step one hex.',
    Dash: 'Tap a blue hex to dash two hexes.',
    Bomb: 'Tap a hex to hit it and its neighbors for 4.',
    Salve: 'Tap a hero to restore up to 4 HP.',
  }
  let hint = target ? `Aim: ${target.name}. Tap a foe to switch.` : 'Move closer for a clear shot.'
  if (actor.name === 'Spotter' && target) hint = `Aim: ${target.name} · Range 6 · Sling hits for 4`
  if (actor.supplies) hint = `${supplies('Bomb')} bombs · ${supplies('Salve')} salves · ${target ? 'Aim: ' + target.name : 'No shot'}`
  if (left < costs.Step) hint = heroes.some(u => u.hp && u !== actor && used(lanes[u.name] ?? []) <= budget - costs.Step)
    ? 'Choose another hero or press Go.' : 'Press Go to play the round.'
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
          const threatened = !playing && !outcome && danger.some(d => d.to === cell)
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
            {unit && !playing && <Token unit={unit} selected={!outcome && unit === actor} />}
            {ghost && <g className="ghost" transform={unit ? 'translate(17 -15)' : ''}>
              <circle r="16"/><text y="6">{ghost.name[0]}</text>
            </g>}
            {aimed && <rect className="reticle" x="-25" y="-25" width="50" height="50" rx="9" />}
            {threatened && <g className="warning" transform="translate(-17 -24)">
              <circle r="10"/><text y="6">!</text>
            </g>}
          </g>
        })}
        {frame && <>
          <BoardEvents frame={frame} />
          {units.filter(u => u.hp && visible(units, u.at)).map(u =>
            <g key={u.name} className="tile replay-token" transform={`translate(${x(u.at)} ${y(u.at)})`}>
              <Token unit={u} selected={false} />
            </g>
          )}
          <HealthChanges frame={frame} />
        </>}
      </svg>
    </section>
    <aside>
      <div className="round">
        <h2>{outcome || `Round ${round}`}</h2>
        <button disabled={playing} onClick={() => { setEncounter(game.match.foes); setup.current?.querySelector("form")?.reset(); setup.current?.showModal() }}>Arena</button>
        <button disabled={playing} onClick={() => journal.current?.showModal()}><BookOpen /> Rules & log</button>
      </div>
      {frame ? <Replay frames={frames} index={index} paused={paused} seek={setIndex} finish={finish} /> :
      outcome ? <>
        {history[0].lines.map(line => <p key={line}>{line}</p>)}
        <button className="center" onClick={() => restart()}><RotateCcw /> Fight again</button>
      </> : <>
        <div className="budget">
          <strong>{active} · {used(lane)} / {budget} ticks</strong>
          <span>{left ? `${left} left` : 'Full'}</span>
        </div>
        <div className={heroes.length === 3 ? 'party trio' : 'party'}>
        {heroes.map(u => <button key={u.name} className="lane" aria-pressed={actor === u}
          disabled={playing || !u.hp} onClick={() => choose(u)}>
          <span>{u.name}<small>{u.hp} HP<span className="lane-time"> · {used(lanes[u.name] ?? [])}/60</span></small></span>
          {u.hp ? <Timeline lane={lanes[u.name] ?? []} /> : 'Fallen'}
        </button>)}
        </div>
        {heroes.length === 3 && <div className="compact-track"><Timeline lane={lane} /></div>}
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
        <div className="hint" role="status">{hint}</div>
        <div className="actions">
          <button disabled={playing || !lane.length} onClick={() => edit(lane.slice(0, -1))}><Undo2 />Undo</button>
          <button disabled={playing || !lane.length} onClick={() => edit([])}>Clear</button>
          <button className="center" disabled={playing || !!issue} onClick={go}><Play />Go</button>
        </div>
        {warnings.length > 0 && <div className="alert">
          {warnings.map(line => <div key={line}>{line}</div>)}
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
        restart({ team: data.get('team') as Matchup['team'], foes: encounter })
      }}>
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
      <p>Tap a hero’s lane and queue actions from left to right. Go plays all lanes together. Pause or tap a tick to inspect it. Next round returns to planning.</p>
      <p>Step one hex or Dash two in a straight line. Dashed circles show destinations. To swap, Step onto your ally, then plan their Step away at the same time.</p>
      <p>Tap a red foe to aim. Hunter shoots for 2 (Quick) or 5 (Aimed) at range 4. Mark adds 2 damage to each hit on that foe for the rest of the round, including hits at the same tick. Hunter reveals later attacks as well as immediate threats.</p>
      <p>Brewer shoots for 3 at range 3. Tap Bomb, then a hex to deal 4 to enemies there and one hex around it. Tap Salve, then a living hero to heal 4. Each fight starts with two of each.</p>
      <p>Each action starts at its left edge. Shots lock on before movement and land after it. Dodge marked hexes by the indicated tick. The arena is open. Range limits still apply.</p>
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
