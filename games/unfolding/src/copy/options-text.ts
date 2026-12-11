/**
 * Every word on the Options screen. src/ui/options.ts owns the option keys,
 * their allowed values and their order; the labels and help live here so the
 * Copy stream can reword without touching src/ui (copy report, 2026-12-09).
 */

export const OPTIONS_SCREEN = {
  eyebrow: 'Saved in this browser',
  title: 'Options',
  done: 'Done',
  groups: {
    Gameplay: 'Gameplay',
    Controls: 'Controls',
    Display: 'Display',
    Testing: 'For testing',
  },
  restart: {
    title: 'Restart Galaxy',
    button: 'Restart Galaxy',
    sure: 'Forget every world, hero and unlock?',
    note: 'Forgets every world, every hero and everything unlocked, then gives you the four starter heroes again.',
  },
} as const;

const onOff = { true: 'On', false: 'Off' };

/** Per option: its label, one line of help, and a label for each value. */
export const OPTION_TEXT = {
  autoPickup: {
    label: 'Auto pickup',
    help: 'What happens when you step onto items. Otherwise tap Pick up.',
    choices: { all: 'Everything', gold: 'Gold only', none: 'Off' },
  },
  confirmShrine: {
    label: 'Old-style worlds: warn before leaving a shrine behind',
    help: 'A shrine is lost once you take the stairs.',
    choices: onOff,
  },
  travelSpeed: {
    label: 'Walk speed',
    help: 'How fast you walk to a tapped spot.',
    choices: { slow: 'Slow', normal: 'Normal', fast: 'Fast' },
  },
  holdDelay: {
    label: 'Hold to inspect after',
    help: 'How long to press a spot before it’s described.',
    choices: { short: '0.25 s', normal: '0.4 s', long: '0.6 s' },
  },
  hoverInspect: {
    label: 'Describe tiles on hover',
    help: 'With a mouse, show what’s under the pointer without entering Look mode.',
    choices: onOff,
  },
  dpad: {
    label: 'Direction pad',
    help: 'Arrow buttons for moving one step at a time. You can always tap the map to walk. “Off, no bar” also hides the button bar on tablets; phones always keep it.',
    choices: { auto: 'Off', always: 'On', never: 'Off, no bar' },
  },
  vibrate: {
    label: 'Vibrate on a long press',
    help: 'Only on devices and browsers that allow it.',
    choices: onOff,
  },
  tileSize: {
    label: 'Map tile size',
    help: 'Larger tiles are easier to tap. Smaller ones show more of the floor.',
    choices: { small: 'Small', normal: 'Normal', large: 'Large' },
  },
  reduceMotion: {
    label: 'Reduce motion',
    help: 'Turns off hit flashes and panel animations.',
    choices: onOff,
  },
  plainLabels: {
    label: 'Plain labels',
    help: 'Every world speaks its own language. This calls things what they do instead: HP, common monster, healing item.',
    choices: onOff,
  },
  testing: {
    label: 'Testing mode',
    help: 'For trying combinations of rules quickly. Every new floor starts you within 3 tiles of its shrine and its stairs down, with sample items within 10 tiles and one of every monster and hazard within 30. Applies from the next new floor.',
    choices: onOff,
  },
  forceFlags: {
    label: 'Twists on new worlds',
    help: 'Give every world you create from now on these twists, to try them out. Hunted: from floor 2, a hunter (red ring) comes down the stairs after you. Locked stairs: each floor has a key (gold) to find before the stairs (padlocked) open.',
    choices: { none: 'As rolled', hunted: 'Hunted', locked: 'Locked stairs', both: 'Both' },
  },
  showScales: {
    label: 'Show hidden scales',
    help: "A world's scales and twists are hidden; its story only hints at them. This shows the real numbers under the story, to check the hints.",
    choices: onOff,
  },
} as const satisfies Record<string, { label: string; help: string; choices: Record<string, string> }>;
