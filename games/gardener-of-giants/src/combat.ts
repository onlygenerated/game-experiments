// Axial hexes, ghost reservations and simultaneous movement adapted from
// Sightline classic. Each call to resolve handles one simultaneous event in the round.
interface Point { q: number; r: number }
export interface Hex extends Point { id: string; cover: boolean }

export function distance(a: Point, b: Point) {
  const q = a.q - b.q
  const r = a.r - b.r
  return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r))
}

// Open playtest layout. The old clearing used rocks at C3 and E4.
const layout = { rocks: new Set<string>(), fog: false }
export const arena: Hex[] = []
for (let r = -3; r <= 3; r++) {
  let column = 0
  for (let q = -3; q <= 3; q++) {
    if (distance({ q, r }, { q: 0, r: 0 }) > 3) continue
    const id = String.fromCharCode(68 + r) + ++column
    arena.push({ id, q, r, cover: layout.rocks.has(id) })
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

export interface Field {
  roots: readonly Hex[]
  spores: readonly Hex[]
  vines: readonly Hex[]
}
export const openField: Field = { roots: [], spores: [], vines: [] }
export const thicket: Field = {
  roots: ['C2', 'E3', 'B4'].map(hex),
  spores: ['E1', 'C4', 'F5'].map(hex),
  vines: ['D3', 'F3'].map(hex),
}

export function atEdge(cell: Hex) {
  return distance(cell, hex('D4')) === 3
}

export function canRetreat(units: Unit[]) {
  return units.some(u => u.hero && u.hp > 0 && atEdge(u.at))
}

const rocks = arena.filter(cell => cell.cover)
export function clearLine(a: Hex, b: Hex, field = openField) {
  const steps = distance(a, b)
  for (let i = 1; i < steps; i++) {
    const point = rounded((a.q * (steps-i) + b.q*i) / steps, (a.r * (steps-i) + b.r*i) / steps)
    if (rocks.some(rock => distance(point, rock) === 0) || field.vines.some(v => distance(point, v) === 0)) return false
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
  marked?: boolean
  supplies?: { Bomb: number; Salve: number }
}
export interface Action { kind: 'Move' | 'Cut' | 'Shoot' | 'Salve' | 'Mark' | 'Bomb'; to: Hex; damage?: number; via?: Hex; shot?: 'Quick' | 'Aimed' | 'Sling' }
export type Plans = Partial<Record<string, Action>>

export const teams = {
  Both: ['Hunter', 'Brewer'],
  Scouts: ['Hunter', 'Spotter'],
  Support: ['Brewer', 'Spotter'],
  All: ['Hunter', 'Brewer', 'Spotter'],
  Hunter: ['Hunter'],
  Brewer: ['Brewer'],
  Spotter: ['Spotter'],
} as const

export const encounters = {
  Both: ['Boar', 'Deer'],
  Tangle: ['Vine snake', 'Puffcap'],
  Herd: ['Moss boar', 'Vine snake'],
  Beetles: ['Beetle 1', 'Beetle 2'],
  Boar: ['Boar'],
  Deer: ['Deer'],
  'Moss boar': ['Moss boar'],
  'Vine snake': ['Vine snake'],
  Puffcap: ['Puffcap'],
  Beetle: ['Beetle 1'],
} as const

export type Matchup = { team: keyof typeof teams; foes: keyof typeof encounters; thicket?: boolean }
export const defaultMatch: Matchup = { team: 'Both', foes: 'Both' }

export function squad(match: Matchup = defaultMatch): Unit[] {
  function unit(name: string, hero: boolean, id: string, hp: number, range: number, sight: number, power: number) {
    return { name, hero, at: hex(id), hp, maxHp: hp, range, sight, power }
  }
  const roster = {
    Hunter: unit('Hunter', true, 'D2', 10, 4, 4, 2),
    Brewer: { ...unit('Brewer', true, match.team === 'Brewer' && !match.thicket ? 'D3' : 'E2', 10, 3, 3, 3), supplies: { Bomb: 2, Salve: 2 } },
    Spotter: unit('Spotter', true, 'C1', 8, 6, 6, 2),
    Boar: unit('Boar', false, match.foes === 'Boar' ? 'D5' : 'D6', 12, 1, 4, 3),
    Deer: unit('Deer', false, match.foes === 'Deer' ? 'B3' : 'C5', 10, 3, 4, 2),
    'Moss boar': unit('Moss boar', false, 'D6', 14, 1, 4, 3),
    'Vine snake': unit('Vine snake', false, 'B2', 9, 2, 4, 3),
    Puffcap: unit('Puffcap', false, match.thicket || match.foes === 'Tangle' ? 'F4' : 'F3', 6, 1, 3, 2),
    'Beetle 1': unit('Beetle 1', false, match.foes === 'Beetle' ? 'C2' : 'F2', 5, 1, 4, 1),
    'Beetle 2': unit('Beetle 2', false, match.thicket ? 'G2' : 'F3', 5, 1, 4, 1),
  }
  return [...teams[match.team], ...encounters[match.foes]].map(name => roster[name])
}

export function visible(units: Unit[], cell: Hex, field = openField) {
  if (!layout.fog && !field.vines.length) return true
  return units.some(u => u.hero && u.hp > 0 && (!layout.fog || distance(u.at, cell) <= u.sight) && clearLine(u.at, cell, field))
}

function inRange(from: Hex, to: Hex, range: number, field: Field) {
  return distance(from, to) <= range && clearLine(from, to, field)
}

// The boar closes to tusk range, charging along an open straight line.
// The deer keeps its distance and sends insects after the weakest hero.
export function enemyPlans(units: Unit[], field = openField): Plans {
  const orders: Plans = {}
  const heroes = units.filter(u => u.hero && u.hp > 0)
  if (!heroes.length) return orders
  for (const foe of units.filter(u => !u.hero && u.hp > 0)) {
    const free = (cell: Hex) => !cell.cover && !field.vines.includes(cell) && !units.some(u => u.hp && u.at === cell) &&
      !Object.values(orders).some(a => a?.kind === 'Move' && (a.to === cell || a.via === cell))
    const steps = arena.filter(cell => distance(cell, foe.at) === 1 && free(cell))
    const nearest = (cell: Hex) => Math.min(...heroes.map(u => distance(cell, u.at)))
    if (foe.name === 'Deer' && nearest(foe.at) === 1) {
      const escape = steps.find(cell => nearest(cell) > 1 && heroes.some(u => inRange(cell, u.at, foe.range, field)))
      if (escape) {
        orders[foe.name] = { kind: 'Move', to: escape }
        continue
      }
    }
    const victim = heroes.filter(u => inRange(foe.at, u.at, foe.range, field)).sort((a, b) => a.hp - b.hp)[0]
    if (victim) {
      orders[foe.name] = { kind: 'Shoot', to: victim.at }
      continue
    }
    if (foe.name === 'Boar' || foe.name === 'Moss boar') {
      for (const via of steps) {
        const to = arena.find(cell => cell.q === 2 * via.q - foe.at.q && cell.r === 2 * via.r - foe.at.r)
        if (to && free(to) && nearest(to) === nearest(foe.at) - 2) {
          orders[foe.name] = { kind: 'Move', to, via }
          break
        }
      }
      if (orders[foe.name]) continue
    }
    const queue = steps.map(cell => ({ cell, first: cell }))
    const visited = new Set([foe.at, ...queue.map(step => step.cell)])
    for (const { cell, first } of queue) {
      if (heroes.some(u => inRange(cell, u.at, foe.range, field))) {
        orders[foe.name] = { kind: 'Move', to: first }
        break
      }
      for (const next of arena) {
        if (visited.has(next) || next.cover || field.vines.includes(next) || distance(cell, next) !== 1) continue
        if (units.some(u => u.hp > 0 && u.at === next)) continue
        visited.add(next)
        queue.push({ cell: next, first })
      }
    }
  }
  return orders
}

export function resolve(units: Unit[], orders: Plans, field = openField, movementOnly = false) {
  const cuts = new Set<Hex>()
  const next = units.map(unit => ({ ...unit }))
  const alive = next.filter(u => u.hp > 0)
  const log: string[] = []
  const dodges: { hero: string; damage: number }[] = []
  const end = new Map<Unit, Hex>()
  for (const u of alive) {
    const action = orders[u.name]
    if (action) u.facing = action.to
    end.set(u, action?.kind === 'Move' ? action.to : u.at)
  }

  // Apply support before movement and damage, independent of squad order.
  for (const u of alive) {
    const action = orders[u.name]
    if (!action) continue

    if (action.kind === 'Cut') {
      if (distance(u.at, action.to) === 1 && field.vines.includes(action.to)) {
        cuts.add(action.to)
        log.push(u.name + ' cuts the vine at ' + action.to.id + '.')
      } else log.push(u.name + ' cannot cut at ' + action.to.id + '.')
    }
    if (action.kind === 'Mark') {
      if (!inRange(u.at, action.to, u.range, field)) {
        log.push(`Hunter cannot mark ${action.to.id} from ${u.at.id}.`)
        continue
      }
      const foe = alive.find(v => !v.hero && v.at === action.to)
      if (foe) {
        foe.marked = true
        log.push(`Hunter marks ${foe.name} (+2 per hit).`)
      }
    }
    if (action.kind === 'Salve' && u.supplies?.Salve) {
      const ally = alive.find(v => v.hero && v.at === action.to)
      if (ally) {
        u.supplies = { ...u.supplies, Salve: u.supplies.Salve - 1 }
        const amount = Math.min(4, ally.maxHp - ally.hp)
        ally.hp += amount
        log.push(`Brewer heals ${ally.name} for ${amount} HP.`)
      }
    }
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
          log.push(`${a.name} and ${b.name} clash at ${end.get(a)!.id}.`)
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
    if (to !== u.at && (u.hero || visible(units, u.at, field) || visible(units, to, field))) {
      log.push(`${u.name} ${orders[u.name]?.via ? "rushes" : "moves"} ${u.at.id} → ${to.id}.`)
    }
    if (!movementOnly && u.at !== to && field.spores.includes(to)) {
      u.hp = Math.max(0, u.hp - 2)
      log.push(u.name + ' lands in spores at ' + to.id + ' and loses 2 HP.')
    }
    u.at = to
  }

  // The snapshot includes everyone alive at turn start, even on lethal trades.
  for (const u of alive) {
    const action = orders[u.name]
    if (action?.kind !== 'Shoot' && action?.kind !== 'Bomb') continue
    const bomb = action.kind === 'Bomb'
    if (bomb) {
      if (!u.supplies?.Bomb) continue
      u.supplies = { ...u.supplies, Bomb: u.supplies.Bomb - 1 }
    }
    const hits = alive.filter(v => v.hero !== u.hero && distance(v.at, action.to) <= (bomb ? 1 : 0))
    let attack = u.name
    if (bomb) attack = "Brewer's bomb"
    if (u.name === 'Vine snake') attack = 'Vine lash'
    if (action.shot) attack = `${u.name}'s ${action.shot.toLowerCase()} shot`
    if (!inRange(u.at, action.to, u.range, field)) {
      const reason = distance(u.at, action.to) > u.range ? 'out of range' : 'behind cover'
      log.push(`${attack} misses ${action.to.id} (${reason}).`)
      continue
    }
    // Resolve swarm strength after movement, using the same living snapshot for both beetles.
    const swarm = u.name.startsWith('Beetle') && alive.some(v =>
        v.name.startsWith('Beetle') && distance(v.at, u.at) === 1)
    if (!hits.length) {
      const dodged = units.find(v => v.hp && v.hero !== u.hero && v.at === action.to)
      if (dodged?.hero) dodges.push({ hero: dodged.name, damage: u.power + (swarm ? 2 : 0) })
      log.push(dodged ? `${dodged.name} dodges ${attack} at ${action.to.id}.` : `${attack} misses at ${action.to.id}.`)
      continue
    }
    for (const hit of hits) {
      const armor = hit.name === 'Moss boar' ? 1 : 0
      const base = bomb ? 4 : action.damage ?? u.power
      const damage = Math.max(0, base + (hit.marked ? 2 : 0) + (swarm ? 2 : 0) - armor)
      hit.hp = Math.max(0, hit.hp - damage)
      const reason = armor ? ' (armor −1)' : swarm ? ' (swarm +2)' : ''
      log.push(`${attack} at ${action.to.id} hits ${hit.name} for ${damage}${reason}.`)
    }
  }
  const burst = alive.find(u => u.name === 'Puffcap' && !u.hp)
  if (burst) {
    const nearby = alive.filter(u => u.hero && u.hp && distance(u.at, burst.at) === 1)
    if (!nearby.length) log.push('Puffcap bursts beyond reach of the squad.')
    for (const hero of nearby) {
      hero.hp = Math.max(0, hero.hp - 3)
      log.push(`Puffcap spores hit ${hero.name} for 3.`)
    }
  }
  for (const u of alive) if (!u.hp) log.push(`${u.name} falls.`)
  const heroes = alive.some(u => u.hero && u.hp > 0)
  const foes = alive.some(u => !u.hero && u.hp > 0)
  const outcome = heroes ? (foes ? null : 'Victory') : (foes ? 'Defeat' : 'Draw')
  const after = cuts.size ? { ...field, vines: field.vines.filter(v => !cuts.has(v)) } : field
  return { units: next, log, outcome, dodges, field: after }
}
