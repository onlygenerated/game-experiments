import test from 'node:test'
import assert from 'node:assert/strict'
import { arena, clearLine, enemyPlans, hex, needsMove, resolve, squad, targets, visible } from '../src/combat.ts'

const move = id => ({ kind: 'Move', to: hex(id) })
const shoot = id => ({ kind: 'Shoot', to: hex(id) })

test('a ghost reserves the destination and releases the origin for a chain or swap', () => {
  const units = squad()
  const [hunter, brewer] = units
  const plans = { Hunter: move('D3') }
  const steps = targets(units, plans, brewer, 'Move')
  assert.ok(steps.includes(hunter.at))
  assert.ok(!steps.includes(hex('D3')))
  plans.Brewer = move('D2')
  assert.deepEqual(resolve(units, plans).units.slice(0, 2).map(u => u.at.id), ['D3', 'D2'])
  delete plans.Hunter
  assert.equal(needsMove(units, plans), hunter)
  plans.Hunter = move('E2')
  assert.equal(needsMove(units, plans), undefined)
  assert.deepEqual(resolve(units, plans).units.slice(0, 2).map(u => u.at.id), ['E2', 'D2'])
})

test('a clash stops both movers and the ally following behind', () => {
  const units = squad()
  units[2].at = hex('D4')
  const result = resolve(units, { Hunter: move('D3'), Wolf: move('D3'), Brewer: move('D2') })
  assert.deepEqual(result.units.map(u => u.at), units.map(u => u.at))
  assert.equal(result.units[0].facing, units[2].at)
  assert.equal(result.units[2].facing, units[0].at)
})

test('rocks block shots and sight in both directions and fog respects individual sight', () => {
  const units = squad()
  assert.ok(!clearLine(hex('D3'), hex('B3')))
  assert.ok(!targets(units, {}, units[0], 'Move').includes(hex('C3')))
  for (const a of arena) for (const b of arena) assert.equal(clearLine(a, b), clearLine(b, a))
  assert.ok(visible(units, hex('D6')))
  units[0].hp = 0
  assert.ok(!visible(units, hex('D6')))
})

test('an announced attack hits a stationary hero but can be dodged, without friendly fire', () => {
  const units = squad()
  units[2].at = hex('D4')
  const orders = enemyPlans(units)
  assert.deepEqual(orders.Wolf, shoot('D2'))
  assert.equal(resolve(units, orders).units[0].hp, 4)
  const dodge = resolve(units, { ...orders, Hunter: move('D3'), Brewer: shoot('D3') })
  assert.equal(dodge.units[0].hp, 6)
})

test('shots hit after movement and lethal shots are simultaneous', () => {
  const units = squad()
  const result = resolve(units, { ...enemyPlans(units), Hunter: shoot('D5') })
  assert.equal(result.units[2].hp, 3)
  const [hero, , foe] = units
  foe.at = hex('D4')
  hero.hp = foe.hp = 2
  assert.equal(resolve([hero, foe], { Hunter: shoot('D4'), Wolf: shoot('D2') }).outcome, 'Draw')
})
