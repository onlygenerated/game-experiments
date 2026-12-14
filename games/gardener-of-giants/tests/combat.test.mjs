import test from 'node:test'
import assert from 'node:assert/strict'
import { arena, canRetreat, thicket, encounters, teams, clearLine, enemyPlans, hex, resolve, squad, visible } from '../src/combat.ts'

import { conflict, destinations, fieldAt, forecast, opponents, playRound, position, preview, used } from '../src/round.ts'

const move = id => ({ kind: 'Move', to: hex(id) })
const shoot = id => ({ kind: 'Shoot', to: hex(id) })

test('a ghost reserves the destination and releases the origin for a chain or swap', () => {
  const units = squad()
  const [hunter, brewer] = units
  const plans = { Hunter: move('D3') }
  const steps = destinations(units, { Hunter: [{ move: 'Step', to: hex('D3') }] }, brewer, 'Step')
  assert.ok(steps.includes(hunter.at))
  assert.ok(!steps.includes(hex('D3')))
  plans.Brewer = move('D2')
  assert.deepEqual(resolve(units, plans).units.slice(0, 2).map(u => u.at.id), ['D3', 'D2'])
  delete plans.Hunter
  assert.ok(conflict(units, { Brewer: [{ move: 'Step', to: hunter.at }] }))
  plans.Hunter = move('E2')
  assert.equal(conflict(units, { Brewer: [{ move: 'Step', to: hunter.at }], Hunter: [{ move: 'Step', to: brewer.at }] }), undefined)
  assert.deepEqual(resolve(units, plans).units.slice(0, 2).map(u => u.at.id), ['E2', 'D2'])
})

test('a clash stops both movers and the ally following behind', () => {
  const units = squad()
  units[2].at = hex('D4')
  const result = resolve(units, { Hunter: move('D3'), Boar: move('D3'), Brewer: move('D2') })
  assert.deepEqual(result.units.map(u => u.at), units.map(u => u.at))
  assert.equal(result.units[0].facing, units[2].at)
  assert.equal(result.units[2].facing, units[0].at)
})

test('open arena keeps every hex clear and visible beyond hero sight', () => {
  const units = squad()
  assert.ok(arena.every(cell => !cell.cover && visible(units, cell)))
  assert.ok(clearLine(hex('D3'), hex('B3')))
  units[0].at = hex('D3')
  assert.ok(destinations(units, {}, units[0], 'Step').includes(hex('C3')))
  assert.ok(destinations(units, {}, units[0], 'Dash').includes(hex('B3')))
})

test('an announced attack hits a stationary hero but can be dodged, without friendly fire', () => {
  const units = squad()
  units[2].at = hex('D3')
  units[3].hp = 0
  const orders = enemyPlans(units)
  assert.deepEqual(orders.Boar, shoot('D2'))
  assert.equal(resolve(units, orders).units[0].hp, 7)
  const dodge = resolve(units, { ...orders, Hunter: move('E1'), Brewer: shoot('E1') })
  assert.equal(dodge.units[0].hp, 10)
})

test('shots hit after movement and lethal shots are simultaneous', () => {
  const units = squad()
  const result = resolve(units, { ...enemyPlans(units), Hunter: shoot('D4') })
  assert.equal(result.units[2].hp, 10)
  const [hero, , foe] = units
  foe.at = hex('D3')
  hero.hp = foe.hp = 2
  assert.equal(resolve([hero, foe], { Hunter: shoot('D3'), Boar: shoot('D2') }).outcome, 'Draw')
})

test('each hero has an independent 60-tick budget and the clock resolves action starts', () => {
  const units = squad()
  const lane = [
    { move: 'Step', to: hex('D3') },
    { move: 'Dash', to: hex('D5') },
    { move: 'Quick', target: 'Boar' },
  ]
  assert.equal(used(lane), 60)
  assert.equal(position(units[0], lane, 14), hex('D3'))
  assert.equal(position(units[0], lane, 15), hex('D5'))
  assert.deepEqual(destinations(units, { Hunter: lane }, units[0], 'Step'), [])
  const lanes = { Hunter: lane, Brewer: [{ move: 'Step', to: hex('D2') }] }
  const frames = playRound(units, lanes, new Map())
  assert.deepEqual(frames.map(f => f.tick), [0, 15, 40])
  assert.equal(frames[0].units[1].at, hex('D2'))
  assert.equal(frames[2].units[2].hp, 10)
  assert.throws(() => playRound(units, { Hunter: [...lane, lane[2]] }, forecast(units)), /budget/)
})

test('a dash stops one short of a clash and cannot pass through a unit', () => {
  const units = squad()
  units[2].at = hex('D5')
  const frames = playRound(units, { Hunter: [{ move: 'Dash', to: hex('D4') }] },
    new Map([[0, { Boar: move('D4') }]]))
  assert.equal(frames[0].units[0].at, hex('D3'))
  assert.equal(frames[0].units[2].at, hex('D5'))
  units[0].at = hex('D3')
  units[1].at = hex('C3')
  assert.ok(!destinations(units, {}, units[0], 'Dash').includes(hex('B3')))
})

test('shots lock at their own start and defeated units lose later actions', () => {
  const units = squad()
  units[2].at = hex('D4')
  units[2].hp = 5
  const lane = [{ move: 'Aimed', target: 'Boar' }, { move: 'Quick', target: 'Boar' }]
  const frames = playRound(units, { Hunter: lane }, new Map([[20, { Boar: shoot('D2') }]]))
  assert.equal(frames[0].units[2].hp, 0)
  assert.equal(frames[1].units[0].hp, 10)
  assert.equal(frames[2].units[3].hp, 10)
})

test('Mark boosts allied Bomb damage, including an attack starting on the same tick', () => {
  const baseline = squad()
  baseline[2].at = hex('D4')
  baseline[3].at = hex('D5')
  baseline[1].at = hex('E3')
  const plainFrames = playRound(baseline, { Brewer: [{ move: 'Bomb', to: hex('D4') }] }, new Map())
  const plainBoarHp = plainFrames.at(-1).units[2].hp

  const marked = squad()
  marked[2].at = hex('D4')
  marked[3].at = hex('D5')
  marked[1].at = hex('E3')
  const markedFrames = playRound(marked, {
    Hunter: [{ move: 'Mark', target: 'Boar' }],
    Brewer: [{ move: 'Bomb', to: hex('D4') }],
  }, new Map())
  assert.equal(plainBoarHp, 8)
  assert.equal(markedFrames.at(-1).units[2].hp, 6)
  assert.equal(markedFrames.at(-1).units[3].hp, 6)
})

test('Salve heals up to max HP and does not revive a defeated hero', () => {
  const hurt = squad()
  hurt[0].hp = 8
  const healed = playRound(hurt, { Brewer: [{ move: 'Salve', target: 'Hunter' }] }, new Map())
  assert.equal(healed.at(-1).units[0].hp, 10)

  const defeated = squad()
  defeated[0].hp = 0
  const notRevived = playRound(defeated, { Brewer: [{ move: 'Salve', target: 'Hunter' }] }, new Map())
  assert.equal(notRevived.at(-1).units[0].hp, 0)
})

test('the boar rushes on a clear line and the deer flees melee before firing', () => {
  const units = squad()
  const charge = enemyPlans(units).Boar
  assert.equal(charge.via, hex('D5'))
  assert.equal(charge.to, hex('D4'))
  const solo = squad({ team: 'Hunter', foes: 'Deer' })
  solo[1].at = hex('D3')
  assert.equal(enemyPlans(solo).Deer.kind, 'Move')
  solo[1].at = hex('D5')
  assert.deepEqual(enemyPlans(solo).Deer, shoot('D2'))
})

test('supplies last across rounds, marks expire, and a new fight restocks', () => {
  const units = squad()
  const bomb = { move: 'Bomb', to: hex('D4') }
  const frames = playRound(units, {
    Hunter: [{ move: 'Mark', target: 'Boar' }],
    Brewer: [bomb, bomb],
  }, forecast(units))
  const last = frames.at(-1).units
  assert.equal(last[1].supplies.Bomb, 0)
  assert.equal(units[1].supplies.Bomb, 2)
  assert.equal(squad()[1].supplies.Bomb, 2)
  assert.throws(() => playRound(last, { Brewer: [bomb] }, forecast(last)), /supplies/)
  assert.equal(playRound(last, {}, forecast(last))[0].units[2].marked, false)
})

test('every arena matchup starts with visible opponents and distinct positions', () => {
  for (const team of Object.keys(teams)) {
    for (const foes of Object.keys(encounters)) {
      const units = squad({ team, foes })
      assert.equal(new Set(units.map(u => u.at)).size, units.length)
      assert.equal(units.filter(u => u.hero).length, teams[team].length)
      assert.equal(units.filter(u => !u.hero).length, encounters[foes].length)
      assert.ok(units.every(u => visible(units, u.at)))
    }
  }
})

test('the All roster includes Spotter and checks every hero path for conflicts', () => {
  const units = squad({ team: 'All', foes: 'Moss boar' })
  assert.deepEqual(units.map(u => u.name), ['Hunter', 'Brewer', 'Spotter', 'Moss boar'])
  assert.equal(units[2].range, 6)
  assert.equal(units[2].sight, 6)
  units[2].at = hex('D1')
  for (const to of ['D2', 'E2']) {
    if (to === 'E2') units[2].at = hex('E1')
    assert.ok(conflict(units, { Spotter: [{ move: 'Step', to: hex(to) }] }))
  }
})

test('Moss boar reduces each hit and Puffcap damages adjacent heroes when defeated', () => {
  const moss = squad({ team: 'Hunter', foes: 'Moss boar' })
  assert.equal(resolve(moss, { Hunter: shoot('D6') }).units[1].hp, moss[1].hp - 1)

  const puff = squad({ team: 'All', foes: 'Puffcap' })
  puff[0].at = hex('D3')
  puff[1].at = hex('E3')
  puff[3].at = hex('D4')
  puff[3].hp = 1
  const result = resolve(puff, { Hunter: shoot(puff[3].at.id) })
  assert.deepEqual(result.units.slice(0, 3).map(u => u.hp), [7, 7, 8])
})

test('Beetles are distinct and hit harder when both attack adjacent heroes', () => {
  const units = squad({ team: 'All', foes: 'Beetles' })
  const bugs = units.filter(u => !u.hero)
  assert.equal(bugs.length, 2)
  assert.notEqual(bugs[0].name, bugs[1].name)
  bugs[0].at = hex('D3')
  bugs[1].at = hex('E3')
  const result = resolve(units, enemyPlans(units))
  assert.equal(result.units.slice(0, 2).reduce((total, u) => total + 10 - u.hp, 0), 6)
  bugs[1].at = hex('A1')
  const alone = resolve(units, enemyPlans(units))
  assert.equal(10 - alone.units[0].hp, 1)
})

test('Spotter can sling at six hexes and a vine snake can lash across a gap', () => {
  const units = squad({ team: 'Spotter', foes: 'Vine snake' })
  units[0].at = hex('D1')
  units[1].at = hex('D7')
  const lane = [{ move: 'Sling', target: 'Vine snake' }, { move: 'Sling', target: 'Vine snake' }]
  const frames = playRound(units, { Spotter: lane }, new Map())
  assert.equal(frames.at(-1).units[1].hp, 1)
  units[1].at = hex('D3')
  assert.deepEqual(enemyPlans(units)['Vine snake'], shoot('D1'))
})

test('a same-tick sidestep clears D2, a late one costs 2 HP, and a retry starts untouched', () => {
  const units = squad()
  const enemies = forecast(units)
  const mark = { move: 'Mark', target: 'Boar' }
  const step = { move: 'Step', to: hex('C2') }
  const quick = { move: 'Quick', target: 'Deer' }
  const bomb = { move: 'Bomb', to: hex('D4') }
  for (const early of [false, true]) {
    const lanes = { Hunter: early ? [mark, step, quick] : [mark, quick, step], Brewer: [bomb, bomb] }
    const { threats } = preview(units, lanes, enemies)
    const first = threats[0]
    assert.equal(first.tick, 20)
    assert.equal(first.cell.id, 'D2')
    assert.equal(first.victim?.name, early ? undefined : 'Hunter')
    assert.deepEqual(first.frame.units.map(u => u.hp), [10, 10, 12, 10])
    const frames = playRound(units, lanes, enemies)
    assert.deepEqual(frames.find(f => f.tick === 20).dodges, early ? [{ hero: 'Hunter', damage: 2 }] : [])
    assert.equal(frames.at(-1).outcome, 'Victory')
    assert.equal(frames.at(-1).units[0].hp, early ? 10 : 8)
    assert.equal(units[1].supplies.Bomb, 2)
    assert.equal(units[0].at, hex('D2'))
  }
})

test('only a living Hunter reveals later attacks and a clash can stop a planned dodge', () => {
  const units = squad()
  const orders = new Map([[0, { Boar: move('D3') }], [20, { Deer: shoot('D2') }]])
  units[2].at = hex('D4')
  const lanes = { Hunter: [{ move: 'Step', to: hex('D3') }] }
  assert.equal(preview(units, lanes, orders).threats[0].victim.name, 'Hunter')
  units[0].hp = 0
  assert.equal(preview(units, {}, orders).threats.length, 0)
})

test('the split approach leaves the snake outside the D4 blast', () => {
  const units = squad({ team: 'Both', foes: 'Tangle' })
  const bomb = { move: 'Bomb', to: hex('D4') }
  const result = playRound(units, { Brewer: [bomb, bomb] }, forecast(units)).at(-1)
  assert.equal(result.units[2].hp, units[2].hp)
  assert.equal(result.units[3].hp, 0)
})

test('root landings extend the lane, ghost reservation and actual schedule by ten ticks', () => {
  const units = squad()
  const first = { move: 'Step', to: hex('C2') }
  const second = { move: 'Step', to: hex('B2') }
  assert.equal(used([first], thicket), 25)
  assert.equal(used([{ move: 'Dash', to: hex('B4') }], thicket), 35)
  assert.equal(used([first]), 15)
  const lane = [first, second]
  assert.equal(position(units[0], lane, 24, thicket), first.to)
  assert.equal(position(units[0], lane, 25, thicket), second.to)
  const frames = playRound(units, { Hunter: lane }, new Map(), thicket)
  assert.deepEqual(frames.map(f => f.tick), [0, 25])
  assert.equal(frames[1].units[0].at, second.to)
  const aimed = { move: 'Aimed', target: 'Deer' }
  assert.ok(!destinations(units, { Hunter: [aimed] }, units[0], 'Step', thicket).includes(first.to))
  assert.throws(() => playRound(units, { Hunter: [first, aimed] }, new Map(), thicket), /budget/)
})

test('only landing on spores hurts, once per entry, including lethal moves', () => {
  const units = squad()
  const lanes = { Hunter: [{ move: 'Step', to: hex('E1') }] }
  const enemies = new Map([[0, { Deer: move('C4') }], [20, {}]])
  const frames = playRound(units, lanes, enemies, thicket)
  for (const f of frames) assert.deepEqual(f.units.map(u => u.hp), [8, 10, 12, 8])
  assert.equal(preview(units, lanes, enemies, thicket).frames[0].units[0].hp, 10)
  assert.equal(units[0].hp, 10)
  const lone = squad({ team: 'Hunter', foes: 'Boar' })
  lone[0].hp = 2
  assert.equal(playRound(lone, lanes, new Map(), thicket)[0].outcome, 'Defeat')
})

test('vines block sight, movement and attacks until a valid adjacent cut resolves', () => {
  const units = squad({ team: 'Hunter', foes: 'Boar' })
  const [hunter, boar] = units
  const vine = hex('D3')
  assert.equal(visible(units, boar.at, thicket), false)
  assert.deepEqual(opponents(units, hunter, [], thicket), [])
  assert.ok(!destinations(units, {}, hunter, 'Dash', thicket).includes(hex('D4')))
  assert.ok(!destinations(units, {}, hunter, 'Step', thicket).includes(vine))
  assert.equal(resolve(units, { Hunter: shoot('D5') }, thicket).units[1].hp, boar.hp)
  const cut = { move: 'Cut', to: vine }
  const lanes = { Hunter: [cut, { move: 'Quick', target: 'Boar' }] }
  assert.ok(fieldAt(thicket, lanes, 0).vines.includes(vine))
  assert.ok(!fieldAt(thicket, lanes, 20).vines.includes(vine))
  assert.ok(destinations(units, { Hunter: [cut] }, hunter, 'Step', thicket).includes(vine))
  const [first, last] = playRound(units, lanes, new Map(), thicket)
  assert.ok(first.beforeField.vines.includes(vine))
  assert.equal(visible(units, boar.at, first.field), true)
  assert.equal(last.units[1].hp, boar.hp - hunter.power)
  assert.equal(last.tick, 20)
  assert.equal(thicket.vines.length, 2)
  assert.equal(resolve(units, { Hunter: { kind: 'Cut', to: hex('F3') } }, thicket).field, thicket)
})

test('retreat requires a living hero on the rim', () => {
  const units = squad()
  units[2].at = hex('D7')
  assert.equal(canRetreat(units), false)
  units[1].at = hex('E1')
  assert.equal(canRetreat(units), true)
  units[1].hp = 0
  assert.equal(canRetreat(units), false)
})

test('all thicket matchups start clear of vines and resolve without stacking', () => {
  for (const team of Object.keys(teams)) for (const foes of Object.keys(encounters)) {
    const units = squad({ team, foes, thicket: true })
    const frames = playRound(units, {}, forecast(units, thicket), thicket)
    for (const state of [units, ...frames.map(f => f.units)]) {
      const occupied = state.filter(u => u.hp).map(u => u.at)
      assert.equal(new Set(occupied).size, occupied.length)
      assert.ok(occupied.every(cell => !thicket.vines.includes(cell)))
    }
  }
})
