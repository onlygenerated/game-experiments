import { arena, clearLine, distance, enemyPlans, resolve, visible } from './combat.ts'
import type { Hex, Plans, Unit } from './combat.ts'

export const budget = 60
export const costs = { Step: 15, Dash: 25, Quick: 20, Aimed: 40 }
export type Move = keyof typeof costs
export type Travel = 'Step' | 'Dash'
export type Order =
  | { move: Travel; to: Hex }
  | { move: 'Quick' | 'Aimed'; target: string }
export type Lanes = Partial<Record<string, Order[]>>

export function used(lane: Order[]) {
  return lane.reduce((sum, order) => sum + costs[order.move], 0)
}

export function position(unit: Unit, lane: Order[], tick = budget) {
  let at = unit.at
  let start = 0
  for (const order of lane) {
    if (start > tick) break
    if ('to' in order) at = order.to
    start += costs[order.move]
  }
  return at
}

function midpoint(a: Hex, b: Hex) {
  return arena.find(h => h.q * 2 === a.q + b.q && h.r * 2 === a.r + b.r)
}

export function destinations(units: Unit[], lanes: Lanes, actor: Unit, move: Travel) {
  const lane = lanes[actor.name] ?? []
  const tick = used(lane)
  if (tick + costs[move] > budget) return []
  const from = position(actor, lane)
  return arena.filter(to => {
    if (to.cover || distance(from, to) !== (move === 'Step' ? 1 : 2)) return false
    const via = midpoint(from, to)
    if (move === 'Dash' && (!via || via.cover)) return false
    return !units.some(other => {
      if (!other.hp || other === actor) return false
      if (!other.hero) return other.at === to || other.at === via
      const ally = lanes[other.name] ?? []
      const occupied = position(other, ally, tick)
      // An idle ally can start a swap. A dash may never pass through them.
      return occupied === via || (occupied === to && ally.length > 0)
    })
  })
}

// Check all moments when positions change, including after undoing an ally's step.
export function conflict(units: Unit[], lanes: Lanes) {
  const [a, b] = units.filter(u => u.hero && u.hp)
  if (!b) return
  const left = lanes[a.name] ?? []
  const right = lanes[b.name] ?? []
  for (let tick = 0; tick < budget; tick++) {
    const at = position(a, left, tick)
    if (at === position(b, right, tick)) return `Both reach ${at.id}. Move one hero away or undo.`
  }
}

export function opponents(units: Unit[], actor: Unit, lane: Order[]) {
  const from = position(actor, lane)
  return units.filter(u => !u.hero && u.hp && visible(units, u.at) &&
    distance(from, u.at) <= actor.range && clearLine(from, u.at))
    .sort((a, b) => distance(from, a.at) - distance(from, b.at))
}

// Foes commit to three 20-tick actions before hero planning. Telegraph the
// actual target hexes, so a later step can dodge an incoming shot.
export function forecast(units: Unit[]) {
  const events = new Map<number, Plans>()
  let projected = units
  for (let tick = 0; tick < budget; tick += 20) {
    const plans = enemyPlans(projected)
    events.set(tick, plans)
    projected = projected.map(u => {
      const action = plans[u.name]
      return action?.kind === 'Move' ? { ...u, at: action.to } : u
    })
  }
  return events
}

export function playRound(units: Unit[], lanes: Lanes, enemies: Map<number, Plans>) {
  if (conflict(units, lanes)) throw new Error('Overlapping hero paths')
  const schedule = new Map<number, Map<string, Order>>()
  for (const hero of units.filter(u => u.hero)) {
    let tick = 0
    for (const order of lanes[hero.name] ?? []) {
      if (!schedule.has(tick)) schedule.set(tick, new Map())
      schedule.get(tick)!.set(hero.name, order)
      tick += costs[order.move]
    }
    if (tick > budget) throw new Error('Round budget exceeded')
  }

  const frames = []
  let current = units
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
        if (target) {
          plans[u.name] = { kind: 'Shoot', to: target.at, damage: order.move === 'Quick' ? u.power : u.power * 2 + 1 }
        } else notes.push(`${u.name} has no target.`)
      }
      if (order && 'to' in order) {
        const via = order.move === 'Dash' ? midpoint(u.at, order.to) : undefined
        plans[u.name] = { kind: 'Move', to: order.to, via }
      }
      // A previous clash can invalidate a later step. Never jump to catch up.
      const action = plans[u.name]
      if (action?.kind !== 'Move') continue
      const steps = order?.move === 'Dash' ? 2 : 1
      const blocked = current.some(v => v.hp && (v.at === action.via ||
        (u.hero !== v.hero && v.at === action.to)))
      if (distance(u.at, action.to) !== steps || blocked ||
          (steps === 2 && (!action.via || action.via.cover))) {
        delete plans[u.name]
        notes.push(`${u.name} is blocked.`)
      }
    }
    const result = resolve(current, plans)
    frames.push({ ...result, tick, log: [...notes, ...result.log] })
    current = result.units
    if (result.outcome) break
  }
  return frames
}
