import { useState } from 'react';
import { config } from './config.ts';
import { roll } from './rules/rng.ts';

/** One tappable screen. Replace it with your game. */
export function App() {
  const [last, setLast] = useState({ value: 0, state: config.seed });
  return (
    <button className="screen" onClick={() => setLast(roll(last.state, config.sides))}>
      {last.value || 'Tap'}
    </button>
  );
}
