// Each field illustration occupies one cell of the 3 by 3 atlas.
export const terrain = {
  m: { name: 'Meadow', type: 'Grassland', art: 0,
    note: 'Soft grasses sway in the breeze. Somewhere beneath them, the ground hums.' },
  t: { name: 'Toadstools', type: 'Fungi', art: 1,
    note: 'Bright caps push through the moss. A fine dust of spores settles on your boots.' },
  b: { name: 'Mossy boulder', type: 'Rock', art: 2,
    note: 'A velvet coat of moss keeps the stone cool even in the midday sun.' },
  o: { name: 'Old oak', type: 'Woodland', art: 3,
    note: 'The roots dive deep into the clearing. Tiny birds chatter in the crown.' },
  s: { name: 'Brook', type: 'Water', art: 4,
    note: 'Clear water runs over smooth stones, carrying flecks of amber downstream.' },
  p: { name: 'Footbridge', type: 'Crossing', art: 5,
    note: 'Weathered planks span the brook. Fresh mud clings to the far end.' },
  l: { name: 'Fallen log', type: 'Deadwood', art: 6,
    note: 'Little shelves of orange fungus climb the cracked bark like steps.' },
  f: { name: 'Thicket', type: 'Woodland', art: 7,
    note: 'The trees grow close together here. The air smells of pine and damp leaves.' },
  w: { name: 'Wildflowers', type: 'Grassland', art: 8,
    note: 'White petals turn toward the light. Bees drift from bloom to bloom.' },
}

// Rows follow the landmarks in forest-edge.webp. Odd rows extend a half hex on each side.
const clearing = [
  'ffmmmwmmsmf',
  'ffoommmbbssf',
  'fowmmmmmsmt',
  'fmmmmmmmmspf',
  'mbmmmmwmppm',
  'ttmmmmmmmssf',
  'fmwmmmoobsf',
  'flllmmoosstf',
  'fffmmmwmssf',
] as const

export const width = 1448
export const height = 1086
export const spacing = 120
export const radius = spacing / Math.sqrt(3)

export const cells = clearing.flatMap((line, row) =>
  Array.from(line, (symbol, column) => ({
    id: String.fromCharCode(65 + column) + (row + 1),
    x: width / 2 + (column - (line.length - 1) / 2) * spacing,
    y: height / 2 + (row - 4) * radius * 1.5,
    field: terrain[symbol as keyof typeof terrain],
  }))
)

export type Cell = typeof cells[number]
export const origin = cells.find(cell => cell.id === 'F5')!
