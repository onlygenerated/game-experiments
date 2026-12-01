/**
 * How a foe looks, read off what it can do.
 *
 * Foes are drawn as abstract creatures whose shape is their stat block: you
 * should be able to guess what something does before you fight it, in any
 * premise, whatever it is called. The grammar:
 *
 *   mass      ← max HP          bigger body
 *   spikes    ← melee damage    more and longer spines
 *   armour    ← defence         fewer sides, plated rim: round = soft, blocky = hard
 *   pace      ← speed           swift = sleek teardrop with streaks,
 *                               sluggish = a melting dome that drips
 *   erratic   ← erratic moves   flickering wings, hovers, jitters
 *   ranged    ← shoots back     a single big lens eye and orbiting shards
 *   magic     ← casts           a glowing ring with orbiting motes
 *   element   ← ember/frost     flame aura or ice crystals
 *
 * Traits are pure data computed from stats and from which rules are live, so
 * an ability only shows once a rule switches it on (goblins grow a lens eye
 * when Volley makes them shoot). New abilities: add a field to FoeStats, a
 * trait here, and draw it in sprites.ts.
 */
import type { Element } from '../../engine/types.ts';

/** What the art needs to know about a foe. Everything optional is an ability. */
export interface FoeStats {
  maxHp: number;
  atk: number;
  def: number;
  /** Actions per turn (2 = twice, 0.5 = every other turn). */
  speed: number;
  erratic?: boolean;
  /** Attacks from a distance right now. */
  ranged?: boolean;
  /** Casts spells (no foe does yet). */
  magic?: boolean;
  element?: Element | null;
}

export type Pace = 'sluggish' | 'steady' | 'swift';

export interface FoeTraits {
  /** 0..1 body size. */
  mass: number;
  /** Number of spines around the body; 0 = none. */
  spikes: number;
  /** Spine length as a fraction of body radius. */
  spikeLen: number;
  /** 0 = soft and round, 1 = heavy plate. */
  armour: number;
  /** Polygon sides for the body; 0 = round. */
  sides: number;
  pace: Pace;
  erratic: boolean;
  ranged: boolean;
  magic: boolean;
  element: Element | null;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export function foeTraits(s: FoeStats): FoeTraits {
  const armour = clamp01(s.def / 3);
  return {
    mass: clamp01((s.maxHp - 3) / 22),
    spikes: s.atk <= 0 ? 0 : Math.min(12, 2 + Math.round(s.atk * 1.6)),
    spikeLen: Math.min(0.75, 0.16 + s.atk * 0.11),
    armour,
    sides: s.def <= 0 ? 0 : Math.max(4, 8 - 2 * Math.round(s.def)),
    pace: s.speed > 1 ? 'swift' : s.speed < 1 ? 'sluggish' : 'steady',
    erratic: !!s.erratic,
    ranged: !!s.ranged,
    magic: !!s.magic,
    element: s.element ?? null,
  };
}
