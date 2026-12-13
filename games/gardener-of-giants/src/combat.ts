// Axial hexes, ghost reservations and simultaneous movement adapted from
// Sightline classic. Each call to resolve handles one simultaneous event in the round.
interface Point { q: number; r: number }
export interface Hex extends Point { id: string; cover: boolean }

export function distance(a: Point, b: Point) {
  const q = a.q - b.q
  const r = a.r - b.r
  return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r))
}

export const arena: Hex[] = []
for (let r = -3; r <= 3; r++) {
  let column = 0
  for (let q = -3; q <= 3; q++) {
    if (distance({ q, r }, { q: 0, r: 0 }) > 3) continue
    const id = String.fromCharCode(68 + r) + ++column
    arena.push({ id, q, r, cover: id === 'C3' || id === 'E4' })
  }
}

export function hex(id: string) {
  return arena.find(cell => cell.id === id)!
}

// Round the interpolated cube coordinate with the largest error corrected
// so all three coordinates still sum to zero.
function rounded(q: number, r: number) {
  const s = -q - r
  const dq = Math.abs(q - Math.round(q))
  const dr = Math.abs(r - Math.round(r))
  const ds = Math.abs(s - Math.round(s))
  if (dq > dr && dq > ds) return { q: -Math.round(r) - Math.round(s), r: Math.round(r) }
  if (dr > ds) return { q: Math.round(q), r: -Math.round(q) - Math.round(s) }
  return { q: Math.round(q), r: Math.round(r) }
}

const rocks = arena.filter(cell => cell.cover)
export function clearLine(a: Hex, b: Hex) {
  const steps = distance(a, b)
  for (let i = 1; i < steps; i++) {
    const point = rounded((a.q * (steps-i) + b.q*i) / steps, (a.r * (steps-i) + b.r*i) / steps)
    if (rocks.some(rock => distance(point, rock) === 0)) return false
  }
  return true
}

export interface Unit {
  name: string
  hero: boolean
  at: Hex
  facing?: Hex
  hp: number
  maxHp: number
  range: number
  sight: number
  power: number
}
export interface Action { kind: 'Move' | 'Shoot'; to: Hex; damage?: number; via?: Hex }
export type Plans = Partial<Record<string, Action>>

export function squad(): Unit[] {
  function unit(name: string, hero: boolean, id: string, hp: number, range: number, sight: number, power: number) {
    return { name, hero, at: hex(id), hp, maxHp: hp, range, sight, power }
  }
  return [
    unit('Hunter', true, 'D2', 10, 4, 4, 2),
    unit('Brewer', true, 'E2', 10, 3, 3, 3),
    unit('Wolf', false, 'D6', 10, 2, 4, 2),
    unit('Lynx', false, 'C5', 10, 2, 4, 2),
  ]
}

export function visible(units: Unit[], cell: Hex) {
  return units.some(u => u.hero && u.hp > 0 && distance(u.at, cell) <= u.sight && clearLine(u.at, cell))
}

function inRange(from: Hex, to: Hex, range: number) {
  return distance(from, to) <= range && clearLine(from, to)
}

export function targets(units: Unit[], plans: Plans, actor: Unit, kind: Action['kind']) {
  return arena.filter(cell => {
    if (cell.cover || cell === actor.at || actor.hp <= 0) return false
    if (kind === 'Shoot') return inRange(actor.at, cell, actor.range)
    if (distance(actor.at, cell) !== 1) return false
    return !units.some(other => {
      if (other === actor || other.hp <= 0) return false
      if (other.hero !== actor.hero) return other.at === cell
      const plan = plans[other.name]
      // An unplanned ally can still move away, including a swap.
      if (!plan) return false
      return (plan.kind === 'Move' ? plan.to : other.at) === cell
    })
  })
}

// Lock enemy orders before the player plans. Search around cover for the
// nearest firing position, reserving the first step for each foe in turn.
export function enemyPlans(units: Unit[]): Plans {
  const orders: Plans = {}
  const heroes = units.filter(u => u.hero && u.hp > 0)
  for (const foe of units.filter(u => !u.hero && u.hp > 0)) {
    const victim = heroes.find(u => inRange(foe.at, u.at, foe.range))
    if (victim) {
      orders[foe.name] = { kind: 'Shoot', to: victim.at }
      continue
    }
    const queue = targets(units, orders, foe, 'Move')
      .filter(cell => !units.some(u => u.hp > 0 && u.at === cell))
      .map(cell => ({ cell, first: cell }))
    const visited = new Set([foe.at, ...queue.map(step => step.cell)])
    for (const { cell, first } of queue) {
      if (heroes.some(u => inRange(cell, u.at, foe.range))) {
        orders[foe.name] = { kind: 'Move', to: first }
        break
      }
      for (const next of arena) {
        if (visited.has(next) || next.cover || distance(cell, next) !== 1) continue
        if (units.some(u => u.hp > 0 && u.at === next)) continue
        visited.add(next)
        queue.push({ cell: next, first })
      }
    }
  }
  return orders
}

export function resolve(units: Unit[], orders: Plans) {
  const next = units.map(unit => ({ ...unit }))
  const alive = next.filter(u => u.hp > 0)
  const log: string[] = []
  const end = new Map<Unit, Hex>()
  for (const u of alive) {
    const action = orders[u.name]
    if (action) u.facing = action.to
    end.set(u, action?.kind === 'Move' ? action.to : u.at)
  }

  // Decide blocks from a snapshot. A stopped mover may in turn block
  // another unit following it. Every pass either stops a move or finishes.
  const clashed = new Set<Unit>()
  while (true) {
    const stopped = new Set<Unit>()
    for (const [i, a] of alive.entries()) {
      for (const b of alive.slice(i+1)) {
        if (end.get(a) !== end.get(b)) continue
        if (end.get(a) !== a.at) stopped.add(a)
        if (end.get(b) !== b.at) stopped.add(b)
        if (a.hero !== b.hero && end.get(a) !== a.at && end.get(b) !== b.at) {
          clashed.add(a)
          clashed.add(b)
          a.facing = b.at
          b.facing = a.at
          log.push(`${a.name} and ${b.name} clash.`)
        }
      }
    }
    if (!stopped.size) break
    for (const u of stopped) {
      const via = orders[u.name]?.via
      end.set(u, clashed.has(u) && via && end.get(u) !== via ? via : u.at)
    }
  }
  for (const u of alive) {
    const to = end.get(u)!
    if (to !== u.at && (u.hero || visible(units, u.at) || visible(units, to))) {
      log.push(`${u.name} moves to ${to.id}.`)
    }
    u.at = to
  }

  // The snapshot includes everyone alive at turn start, even on lethal trades.
  for (const u of alive) {
    const action = orders[u.name]
    if (action?.kind !== 'Shoot') continue
    const hit = alive.find(target => target.hero !== u.hero && target.at === action.to)
    if (hit && inRange(u.at, action.to, u.range)) {
      const damage = action.damage ?? u.power
      hit.hp = Math.max(0, hit.hp - damage)
      log.push(`${u.name} hits ${hit.name} for ${damage}.`)
    } else {
      log.push(`${u.name} misses at ${action.to.id}.`)
    }
  }
  for (const u of alive) if (!u.hp) log.push(`${u.name} falls.`)
  const heroes = alive.some(u => u.hero && u.hp > 0)
  const foes = alive.some(u => !u.hero && u.hp > 0)
  const outcome = heroes ? (foes ? null : 'Victory') : (foes ? 'Defeat' : 'Draw')
  return { units: next, log, outcome }
}
