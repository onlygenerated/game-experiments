import { arena, openField, clearLine, distance, enemyPlans, resolve, visible } from './combat.ts'
import type { Field, Hex, Plans, Unit } from './combat.ts'

export const budget = 60
export const costs = { Step: 15, Dash: 25, Cut: 20, Quick: 20, Aimed: 40, Sling: 30, Mark: 20, Bomb: 30, Salve: 20 }
export type Move = keyof typeof costs
export type Travel = 'Step' | 'Dash'
export type Order =
  | { move: Travel | 'Cut'; to: Hex }
  | { move: 'Bomb'; to: Hex }
  | { move: 'Quick' | 'Aimed' | 'Sling' | 'Mark' | 'Salve'; target: string }

export const moves: Record<string, Move[]> = {
  Spotter: ['Step', 'Dash', 'Cut', 'Quick', 'Sling'],
  Hunter: ['Step', 'Dash', 'Cut', 'Quick', 'Aimed', 'Mark'],
  Brewer: ['Step', 'Dash', 'Cut', 'Quick', 'Bomb', 'Salve'],
}
export type Lanes = Partial<Record<string, Order[]>>

export function duration(order: Order, field = openField) {
  const slowed = (order.move === 'Step' || order.move === 'Dash') && field.roots.includes(order.to)
  return costs[order.move] + (slowed ? 10 : 0)
}

export function used(lane: Order[], field = openField) {
  return lane.reduce((sum, order) => sum + duration(order, field), 0)
}

export function position(unit: Unit, lane: Order[], tick = budget, field = openField) {
  let at = unit.at
  let start = 0
  for (const order of lane) {
    if (start > tick) break
    if (order.move === 'Step' || order.move === 'Dash') at = order.to
    start += duration(order, field)
  }
  return at
}

// A cut takes effect after its start tick, so simultaneous shots still see the vine.
export function fieldAt(field: Field, lanes: Lanes, tick: number) {
  if (!field.vines.length) return field
  const cuts = new Set<Hex>()
  for (const lane of Object.values(lanes)) {
    let start = 0
    for (const order of lane ?? []) {
      if (start >= tick) break
      if (order.move === 'Cut') cuts.add(order.to)
      start += duration(order, field)
    }
  }
  return cuts.size ? { ...field, vines: field.vines.filter(v => !cuts.has(v)) } : field
}

export function bombTargets(actor: Unit, lane: Order[], field = openField) {
  const from = position(actor, lane)
  return arena.filter(cell => !cell.cover && !field.vines.includes(cell) && distance(from, cell) <= actor.range && clearLine(from, cell, field))
}

function midpoint(a: Hex, b: Hex) {
  return arena.find(h => h.q * 2 === a.q + b.q && h.r * 2 === a.r + b.r)
}

export function destinations(units: Unit[], lanes: Lanes, actor: Unit, move: Travel, field = openField) {
  const lane = lanes[actor.name] ?? []
  const tick = used(lane, field)
  const { vines } = fieldAt(field, lanes, tick)
  if (tick + costs[move] > budget) return []
  const from = position(actor, lane)
  return arena.filter(to => {
    if (vines.includes(to) || tick + duration({ move, to }, field) > budget) return false
    if (to.cover || distance(from, to) !== (move === 'Step' ? 1 : 2)) return false
    const via = midpoint(from, to)
    if (move === 'Dash' && (!via || via.cover || vines.includes(via))) return false
    return !units.some(other => {
      if (!other.hp || other === actor) return false
      if (!other.hero) return other.at === to || other.at === via
      const ally = lanes[other.name] ?? []
      const occupied = position(other, ally, tick, field)
      // An idle ally can start a swap. A dash may never pass through them.
      return occupied === via || (occupied === to && ally.length > 0)
    })
  })
}

// Check all moments when positions change, including after undoing an ally's step.
export function conflict(units: Unit[], lanes: Lanes, field = openField) {
  const heroes = units.filter(u => u.hero && u.hp)
  for (let tick = 0; tick < budget; tick++) {
    const occupied = new Map<Hex, string>()
    for (const hero of heroes) {
      const at = position(hero, lanes[hero.name] ?? [], tick, field)
      const other = occupied.get(at)
      if (other) return `${other} and ${hero.name} reach ${at.id}. Move one or undo.`
      occupied.set(at, hero.name)
    }
  }
}

export function opponents(units: Unit[], actor: Unit, lane: Order[], field = openField) {
  const from = position(actor, lane)
  return units.filter(u => !u.hero && u.hp && visible(units, u.at, field) &&
    distance(from, u.at) <= actor.range && clearLine(from, u.at, field))
    .sort((a, b) => distance(from, a.at) - distance(from, b.at))
}

// Foes commit to three 20-tick actions before hero planning. Telegraph the
// actual target hexes, so a later step can dodge an incoming shot.
export function forecast(units: Unit[], field = openField) {
  const events = new Map<number, Plans>()
  let projected = units
  for (let tick = 0; tick < budget; tick += 20) {
    const plans = enemyPlans(projected, field)
    events.set(tick, plans)
    projected = projected.map(u => {
      const action = plans[u.name]
      return action?.kind === 'Move' ? { ...u, at: action.to } : u
    })
  }
  return events
}

// Trace positions with the same collision rules as Go, without revealing damage or deaths.
export function preview(units: Unit[], lanes: Lanes, enemies: Map<number, Plans>, field = openField) {
  const hunter = units.some(u => u.hero && u.name === 'Hunter' && u.hp)
  const known = new Map([...enemies].filter(([tick]) => hunter || tick === 0))
  const frames = playRound(units, lanes, known, field, true)
  const threats = [...known].flatMap(([tick, orders]) => {
    const frame = frames.find(f => f.tick === tick)!
    return Object.entries(orders).flatMap(([foe, action]) => {
      if (action?.kind !== 'Shoot') return []
      const victim = frame.units.find(u => u.hero && u.hp && u.at === action.to)
      return [{ tick, foe, cell: action.to, victim, frame }]
    })
  })
  return { frames, threats }
}

export function playRound(units: Unit[], lanes: Lanes, enemies: Map<number, Plans>, field = openField, movementOnly = false) {
  if (conflict(units, lanes, field)) throw new Error('Overlapping hero paths')
  const schedule = new Map<number, Map<string, Order>>()
  for (const hero of units.filter(u => u.hero)) {
    let tick = 0
    const remaining = { ...hero.supplies }
    for (const order of lanes[hero.name] ?? []) {
      if (!moves[hero.name].includes(order.move)) throw new Error('Unavailable ability')
      if (order.move === 'Bomb' || order.move === 'Salve') {
        const count = remaining[order.move] ?? 0
        if (!count) throw new Error('No supplies left')
        remaining[order.move] = count - 1
      }
      if (!schedule.has(tick)) schedule.set(tick, new Map())
      schedule.get(tick)!.set(hero.name, order)
      tick += duration(order, field)
    }
    if (tick > budget) throw new Error('Round budget exceeded')
  }

  const frames = []
  let current: Unit[] = units.map(u => ({ ...u, marked: false }))
  for (let tick = 0; tick < budget; tick++) {
    if (!schedule.has(tick) && !enemies.has(tick)) continue
    const plans: Plans = { ...enemies.get(tick) }
    const notes: string[] = []
    for (const u of current) {
      if (!u.hp) continue
      const order = schedule.get(tick)?.get(u.name)
      if (order && 'target' in order) {
        // Lock aim now, before simultaneous movement. A fallen target is lost.
        const target = current.find(v => v.name === order.target && v.hp)
        if (!target || target.hero !== (order.move === 'Salve')) {
          notes.push(`${u.name} has no target.`)
        } else if (order.move === 'Salve' || order.move === 'Mark') {
          plans[u.name] = { kind: order.move, to: target.at }
        } else {
          const damage = { Quick: u.power, Aimed: u.power * 2 + 1, Sling: 4 }
          plans[u.name] = { kind: 'Shoot', shot: order.move, to: target.at, damage: damage[order.move] }
        }
      }
      if (order?.move === 'Bomb' || order?.move === 'Cut') {
        plans[u.name] = { kind: order.move, to: order.to }
      } else if (order && 'to' in order) {
        const via = order.move === 'Dash' ? midpoint(u.at, order.to) : undefined
        plans[u.name] = { kind: 'Move', to: order.to, via }
      }
      // A previous clash can invalidate a later step. Never jump to catch up.
      const action = plans[u.name]
      if (action?.kind !== 'Move') continue
      const steps = action.via || order?.move === 'Dash' ? 2 : 1
      const blocked = field.vines.includes(action.to) || (action.via && field.vines.includes(action.via)) ||
        current.some(v => v.hp && (v.at === action.via || (u.hero !== v.hero && v.at === action.to)))
      if (distance(u.at, action.to) !== steps || blocked ||
          (steps === 2 && (!action.via || action.via.cover))) {
        delete plans[u.name]
        notes.push(`${u.name} is blocked.`)
      }
    }
    if (movementOnly) {
      for (const name in plans) if (plans[name]?.kind !== 'Move' && plans[name]?.kind !== 'Cut') delete plans[name]
    }
    const result = resolve(current, plans, field, movementOnly)
    frames.push({ ...result, before: current, beforeField: field, plans, tick, log: [...notes, ...result.log] })
    field = result.field
    current = result.units
    if (result.outcome) break
  }
  return frames
}
