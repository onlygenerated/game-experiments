/** The log says "you" when the player plays, the character's name when the AI does (copy/voice.ts). */
import { describe, expect, it } from 'vitest';
import { BASE_TEXT, type MessageKey } from '../copy/base.ts';
import { lexiconOf, placeholders } from '../copy/lexicon.ts';
import { OLD_STONE } from '../copy/old-stone.ts';
import { BOSS_MESSAGES, FLAG_MESSAGES, POTION_MESSAGES, QUEST_MESSAGES } from '../copy/world-text.ts';
import { conjugate, SUBJECT_VERBS, thirdPerson } from '../copy/voice.ts';
import { Game } from '../engine/game.ts';
import { newWorld } from '../engine/world.ts';

const lex = lexiconOf('old-stone');
const vars = (t: string) => Object.fromEntries(placeholders(t).map((p) => [p, 'x']));
// Every line the classic game can log (menus, Look and the HUD are not the log).
const notLog = /^(look|hud|help|screen|preview|note|rule|fact|levelup\.blurb|sight|sneak|turns|shop\.price|item|list|ability|stat|cause|attack\.note)/;
const logLines = [
  ...(Object.keys(BASE_TEXT) as MessageKey[]).filter((k) => !notLog.test(k)).map((k) => lex.t(k, vars(BASE_TEXT[k] + (OLD_STONE.text[k] ?? '')))),
  ...[BOSS_MESSAGES, FLAG_MESSAGES, POTION_MESSAGES, QUEST_MESSAGES].flatMap((m) => Object.values(m)),
];

describe('voice: the AI’s lines name the character', () => {
  it('conjugates', () => {
    expect([conjugate('hit'), conjugate('miss'), conjugate('carry'), conjugate('go'), conjugate('are'), conjugate('were')]).toEqual(['hits', 'misses', 'carries', 'goes', 'is', 'was']);
  });

  it('retells lines about the character', () => {
    expect(thirdPerson('You hit the rat for 3.', 'Sable')).toBe('Sable hits the rat for 3.');
    expect(thirdPerson('The rat hits you for 2.', 'Sable')).toBe('The rat hits Sable for 2.');
    expect(thirdPerson('Your pack is full; you leave the dagger.', 'Sable')).toBe('Sable’s pack is full; Sable leaves the dagger.');
    expect(thirdPerson('You’re hurt! You stop.', 'Sable')).toBe('Sable is hurt! Sable stops.');
    expect(thirdPerson('This floor has changed since you were last here.', 'Sable')).toBe('This floor has changed since Sable was last here.');
    expect(thirdPerson('You can’t afford that.', 'Sable')).toBe('Sable can’t afford that.');
    expect(thirdPerson('You drink the potion and recover 5 HP.', 'Sable')).toBe('Sable drinks the potion and recovers 5 HP.');
    expect(thirdPerson('The rat bites and you hit back.', 'Sable')).toBe('The rat bites and Sable hits back.');
  });

  it('every log line leaves no "you" behind, and every "You …" verb is known', () => {
    const left: string[] = [];
    const unknown: string[] = [];
    for (const line of logLines) {
      if (/\byou(r)?\b/i.test(thirdPerson(line, 'Sable'))) left.push(line);
      for (const m of line.matchAll(/(?:^|[.!;:]\s+)You\s+([A-Za-z’']+)/g)) if (!SUBJECT_VERBS.has(m[1].replace(/'/g, '’').toLowerCase())) unknown.push(line);
    }
    expect(left).toEqual([]);
    expect(unknown).toEqual([]);
  });

  it('the engine logs in the voice of whoever is acting', () => {
    const game = Game.start(newWorld(7), false);
    game.aiPlaying = false;
    game.log('You pick up 3 gold.');
    game.aiPlaying = true;
    game.log('You pick up 3 gold.');
    const name = game.run.player.name;
    expect(game.run.log.slice(-2).map((l) => l.text)).toEqual(['You pick up 3 gold.', `${name} picks up 3 gold.`]);
  });
});
