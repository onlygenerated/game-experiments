import { useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Crosshair, Hexagon, Map, Swords, Minus, Plus, Sprout, Trees } from 'lucide-react'
import { cells, height, origin, radius, spacing, width, type Cell } from './board'
import Fight from './Fight'
import './theme.css'

const half = spacing / 2
const hex = `0,${-radius} ${half},${-radius/2} ${half},${radius/2}
  0,${radius} ${-half},${radius/2} ${-half},${-radius/2}`

function center(view: HTMLDivElement, cell: Cell) {
  const scale = view.scrollWidth / width
  view.scrollTo(cell.x * scale - view.clientWidth / 2, cell.y * scale - view.clientHeight / 2)
}

function MapBoard() {
  const [selected, select] = useState(origin)
  const [zoom, setZoom] = useState(1)
  const viewport = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number, y: number, left: number, top: number } | null>(null)
  const moved = useRef(false)

  const currentSelection = useRef(selected)
  useLayoutEffect(() => {
    currentSelection.current = selected
  }, [selected])

  useLayoutEffect(() => {
    const view = viewport.current!
    const observer = new ResizeObserver(() => center(view, currentSelection.current))
    observer.observe(view)
    return () => observer.disconnect()
  }, [zoom])

  const { field } = selected
  return (
    <main>
      <section aria-label="Forest Edge map">
        <div className="viewport" ref={viewport}
          onPointerDown={event => {
            moved.current = false
            if (event.pointerType !== 'mouse' || event.button !== 0) return
            const view = event.currentTarget
            drag.current = { x: event.clientX, y: event.clientY, left: view.scrollLeft, top: view.scrollTop }
          }}
          onPointerMove={event => {
            const start = drag.current
            if (!start || !event.buttons) return
            const dx = event.clientX - start.x
            const dy = event.clientY - start.y
            if (!moved.current && Math.hypot(dx, dy) < 5) return
            moved.current = true
            event.currentTarget.setPointerCapture(event.pointerId)
            event.currentTarget.scrollTo(start.left - dx, start.top - dy)
          }}
          onPointerUp={() => { drag.current = null }}
          onPointerCancel={() => { drag.current = null }}
        >
          <svg className="board" viewBox={`0 0 ${width} ${height}`}
            style={{ width: `calc(max(100cqw, 133.34cqh, 720px) * ${zoom})` }}>
            {cells.map(cell =>
              <polygon key={cell.id} points={hex} transform={`translate(${cell.x} ${cell.y})`}
                role="button" aria-label={`${cell.id} ${cell.field.name}`}
                aria-pressed={selected === cell} tabIndex={0}
                onClick={() => { if (!moved.current) select(cell) }}
                onKeyDown={event => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    select(cell)
                  }
                }} />
            )}
            <g className="marker" transform={`translate(${selected.x} ${selected.y})`}>
              <polygon points={hex} />
              <polygon points={hex} transform="scale(.92)" />
              <circle r="10" />
            </g>
          </svg>
        </div>
        <div className="zoom">
          <button aria-label="Zoom out" disabled={zoom === 1} onClick={() => setZoom(zoom - .25)}><Minus /></button>
          <button aria-label="Zoom in" disabled={zoom === 2} onClick={() => setZoom(zoom + .25)}><Plus /></button>
        </div>
      </section>
      <aside>
        <div className="details" aria-live="polite">
          <div className="label">Selected hex</div>
          <div className="picture" style={{
            backgroundPosition: `${field.art % 3 * 50}% ${Math.floor(field.art / 3) * 50}%`,
          }} />
          <h2>{field.name}</h2>
          <p>{field.note}</p>
          <dl>
            <dt><Hexagon /> Hex</dt><dd>{selected.id}</dd>
            <dt><Trees /> Terrain</dt><dd>{field.type}</dd>
          </dl>
        </div>
        <button className="center" onClick={() => center(viewport.current!, selected)}>
          <Crosshair /> <span>Center on hex</span>
        </button>
        <small>Tap a hex to inspect it. Drag to pan.</small>
      </aside>
    </main>
  )
}

function App() {
  const [showMap, setShowMap] = useState(false)
  return <>
    <header>
      <Sprout size={30} />
      <h1>Gardener of Giants</h1>
      <button onClick={() => setShowMap(!showMap)}>
        {showMap ? <><Swords /> Fight</> : <><Map /> Map</>}
      </button>
    </header>
    <div className="mode" hidden={showMap}><Fight paused={showMap} /></div>
    {showMap && <MapBoard />}
  </>
}

createRoot(document.getElementById('root')!).render(<App />)
