import { radialLayout, sceneEdges, sceneNodes } from '../core/graph.ts'
import type { Lang } from '../core/types.ts'

const SIZE = 320
/** Room for labels outside the outer ring; without it the edge nodes lose their text. */
const PAD = 46

const KIND_COLOR: Record<string, string> = {
  character: '#d99a3c',
  thread: '#8fae9a',
  fact: '#9fb0c4',
  place: '#6f7278',
  item: '#a79bb5',
}

const EDGE_STYLE: Record<string, { dash?: string; width: number; opacity: number }> = {
  involves: { width: 1.4, opacity: 0.55 },
  hints: { width: 1, opacity: 0.4, dash: '3 3' },
  opposes: { width: 1.4, opacity: 0.6, dash: '5 3' },
  owes: { width: 1, opacity: 0.4, dash: '1 3' },
  at: { width: 1, opacity: 0.3 },
  holds: { width: 1, opacity: 0.35 },
}

/**
 * The scene graph, drawn deterministically: cast in the middle ring, threads
 * around them, facts and stubs outside. No physics, so it never jitters between
 * renders and a player can learn to read it.
 */
export function GraphView({
  state,
  lang,
  highlight,
}: {
  state: import('../core/types.ts').GameState
  lang: Lang
  highlight?: string
}) {
  const nodes = radialLayout(sceneNodes(state), SIZE, lang)
  const edges = sceneEdges(state)
  const positions = new Map(nodes.map((node) => [node.id, node]))

  if (nodes.length < 2) {
    return <p className="empty">{lang === 'fa' ? 'شبکه هنوز چیزی برای نشان‌دادن ندارد.' : 'The network has nothing to draw yet.'}</p>
  }

  return (
    <svg
      className="graph"
      viewBox={`${-PAD} ${-PAD * 0.6} ${SIZE + PAD * 2} ${SIZE + PAD * 1.2}`}
      role="img"
      aria-label={lang === 'fa' ? 'شبکهٔ صحنه' : 'Scene network'}
    >
      <g className="graph__edges">
        {edges.map((edge) => {
          const from = positions.get(edge.from)
          const to = positions.get(edge.to)
          if (!from || !to) return null
          const style = EDGE_STYLE[edge.kind] ?? EDGE_STYLE.hints!
          const dim = highlight && edge.from !== highlight && edge.to !== highlight
          return (
            <line
              key={`${edge.from}-${edge.to}-${edge.kind}`}
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              stroke="#4a4d53"
              strokeWidth={style.width}
              strokeOpacity={dim ? style.opacity * 0.35 : style.opacity}
              strokeDasharray={style.dash}
            />
          )
        })}
      </g>
      <g className="graph__nodes">
        {nodes.map((node) => {
          const active = highlight === node.id
          const showLabel = node.kind === 'character' || node.kind === 'thread' || active
          return (
            <g key={node.id} transform={`translate(${node.x} ${node.y})`} data-kind={node.kind}>
              <circle
                r={node.kind === 'character' ? 7 : node.kind === 'thread' ? 5.5 : 3.5}
                fill={KIND_COLOR[node.kind] ?? '#8a8d93'}
                fillOpacity={node.kind === 'fact' ? 0.55 : 0.9}
                stroke={active ? '#e8e4dc' : 'none'}
                strokeWidth={active ? 1.2 : 0}
              >
                <title>{node.text}</title>
              </circle>
              {showLabel ? (
                <text
                  x={node.x < SIZE * 0.34 ? -9 : node.x > SIZE * 0.66 ? 9 : 0}
                  y={node.kind === 'character' ? 20 : 15}
                  textAnchor={node.x < SIZE * 0.34 ? 'end' : node.x > SIZE * 0.66 ? 'start' : 'middle'}
                  className="graph__label"
                >
                  {node.text.length > 18 ? `${node.text.slice(0, 17)}…` : node.text}
                </text>
              ) : null}
            </g>
          )
        })}
      </g>
    </svg>
  )
}
