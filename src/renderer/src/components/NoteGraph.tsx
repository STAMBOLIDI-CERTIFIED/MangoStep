import { useEffect, useMemo, useRef, useState } from 'react'
import { Maximize2, Minus, Plus } from 'lucide-react'
import type { Note } from '@shared/types'
import { buildNoteGraph, type NoteGraphNode } from '@/lib/noteGraph'
import { Button } from '@/components/ui/button'

interface SimNode extends NoteGraphNode {
  x: number
  y: number
  vx: number
  vy: number
}

const palette = ['#f97316', '#14b8a6', '#8b5cf6', '#3b82f6', '#ec4899', '#eab308', '#22c55e', '#ef4444']
const tasksKey = '\u0000tasks'

const clusterKey = (node: NoteGraphNode): string => (node.isTask ? tasksKey : node.folder)
const folderLabel = (key: string): string => (key === tasksKey ? 'Задачи' : key || 'Корень')

const hashText = (value: string): number => {
  let hash = 0
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0
  }
  return hash
}

const colorFor = (key: string): string => {
  if (key === tasksKey) return '#f97316'
  if (!key) return '#94a3b8'
  return palette[hashText(key) % palette.length]
}

const nodeRadius = (node: NoteGraphNode, active: boolean): number =>
  (node.degree === 0 ? 5.5 : 5.5 + Math.min(7.5, node.degree * 1.5)) + (active ? 2 : 0)

const shortTitle = (value: string): string =>
  value.length > 24 ? `${value.slice(0, 23)}…` : value

const plural = (value: number, forms: [string, string, string]): string => {
  const mod100 = value % 100
  const mod10 = value % 10
  if (mod100 >= 11 && mod100 <= 14) return forms[2]
  if (mod10 === 1) return forms[0]
  if (mod10 >= 2 && mod10 <= 4) return forms[1]
  return forms[2]
}

export const NoteGraph = ({
  notes,
  selectedId,
  onSelect,
  onOpen,
}: {
  notes: Note[]
  selectedId: string | null
  onSelect: (id: string | null) => void
  onOpen: (id: string) => void
}): React.JSX.Element => {
  const graph = useMemo(() => buildNoteGraph(notes), [notes])
  const containerRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const [size, setSize] = useState({ width: 900, height: 600 })
  const [nodes, setNodes] = useState<SimNode[]>([])
  const [hoverId, setHoverId] = useState<string | null>(null)
  const [dragId, setDragId] = useState<string | null>(null)
  const [scale, setScale] = useState(1)
  const nodesRef = useRef<SimNode[]>([])
  const sizeRef = useRef(size)
  const scaleRef = useRef(scale)
  const dragRef = useRef<{ id: string; dx: number; dy: number } | null>(null)
  const dragDistanceRef = useRef(0)

  sizeRef.current = size
  scaleRef.current = scale

  useEffect(() => {
    const element = containerRef.current
    if (!element) return
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect
      if (!rect) return
      setSize({ width: Math.max(320, rect.width), height: Math.max(280, rect.height) })
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const width = sizeRef.current.width
    const height = sizeRef.current.height
    const previous = new Map(nodesRef.current.map((node) => [node.id, node]))
    const keys = [...new Set(graph.nodes.map(clusterKey))]
    const keyIndex = new Map(keys.map((key, index) => [key, index]))
    const center = { x: width / 2, y: height / 2 }
    const folderRadius = keys.length <= 1 ? 0 : Math.min(width, height) * 0.3

    const next = graph.nodes.map((node) => {
      const existing = previous.get(node.id)
      if (existing) return { ...node, x: existing.x, y: existing.y, vx: existing.vx, vy: existing.vy }
      const index = keyIndex.get(clusterKey(node)) ?? 0
      const angle = (index / Math.max(1, keys.length)) * Math.PI * 2 - Math.PI / 2
      const spread = 32
      return {
        ...node,
        x: center.x + Math.cos(angle) * folderRadius + (Math.random() - 0.5) * spread,
        y: center.y + Math.sin(angle) * folderRadius + (Math.random() - 0.5) * spread,
        vx: 0,
        vy: 0,
      }
    })

    nodesRef.current = next
    setNodes(next)
  }, [graph, size.width, size.height])

  useEffect(() => {
    if (nodesRef.current.length === 0) return
    let raf = 0
    let idleFrames = 0
    let running = true

    const kick = (): void => {
      if (running) return
      running = true
      idleFrames = 0
      raf = requestAnimationFrame(step)
    }

    const step = (): void => {
      if (!running) return
      const width = sizeRef.current.width
      const height = sizeRef.current.height
      const center = { x: width / 2, y: height / 2 }
      const list = nodesRef.current
      const indexById = new Map(list.map((node, index) => [node.id, index]))
      const keys = [...new Set(graph.nodes.map(clusterKey))]
      const keyIndex = new Map(keys.map((key, keyIndex) => [key, keyIndex]))
      const folderRadius = keys.length <= 1 ? 0 : Math.min(width, height) * 0.3

      for (let index = 0; index < list.length; index += 1) {
        const node = list[index]
        if (dragRef.current?.id === node.id) {
          node.vx = 0
          node.vy = 0
          continue
        }
        const folder = keyIndex.get(clusterKey(node)) ?? 0
        const angle = (folder / Math.max(1, keys.length)) * Math.PI * 2 - Math.PI / 2
        const targetX = center.x + Math.cos(angle) * folderRadius
        const targetY = center.y + Math.sin(angle) * folderRadius
        node.vx += (targetX - node.x) * 0.0015 + (center.x - node.x) * 0.00018
        node.vy += (targetY - node.y) * 0.0015 + (center.y - node.y) * 0.00018

        for (let otherIndex = index + 1; otherIndex < list.length; otherIndex += 1) {
          const other = list[otherIndex]
          const dx = other.x - node.x
          const dy = other.y - node.y
          const distanceSquared = Math.max(25, dx * dx + dy * dy)
          if (distanceSquared > 260 * 260) continue
          const distance = Math.sqrt(distanceSquared)
          const force = 1400 / distanceSquared
          const fx = (dx / distance) * force
          const fy = (dy / distance) * force
          node.vx -= fx
          node.vy -= fy
          other.vx += fx
          other.vy += fy
        }
      }

      for (const edge of graph.edges) {
        const sourceIndex = indexById.get(edge.source)
        const targetIndex = indexById.get(edge.target)
        if (sourceIndex === undefined || targetIndex === undefined) continue
        const source = list[sourceIndex]
        const target = list[targetIndex]
        const dx = target.x - source.x
        const dy = target.y - source.y
        const distance = Math.sqrt(dx * dx + dy * dy) + 0.01
        const force = (distance - 118) * 0.0011
        source.vx += (dx / distance) * force
        source.vy += (dy / distance) * force
        target.vx -= (dx / distance) * force
        target.vy -= (dy / distance) * force
      }

      const padding = 42
      let maxSpeed = 0
      for (const node of list) {
        if (dragRef.current?.id === node.id) continue
        node.vx *= 0.88
        node.vy *= 0.88
        node.x += Math.max(-5, Math.min(5, node.vx))
        node.y += Math.max(-5, Math.min(5, node.vy))
        node.x = Math.max(padding, Math.min(width - padding, node.x))
        node.y = Math.max(padding, Math.min(height - padding, node.y))
        maxSpeed = Math.max(maxSpeed, Math.abs(node.vx), Math.abs(node.vy))
      }

      setNodes(list.map((node) => ({ ...node })))

      if (maxSpeed < 0.02 && !dragRef.current) {
        idleFrames += 1
        if (idleFrames >= 30) {
          running = false
          return
        }
      } else {
        idleFrames = 0
      }

      raf = requestAnimationFrame(step)
    }

    raf = requestAnimationFrame(step)
    const onSettle = (): void => kick()
    window.addEventListener('mangostep-graph-settle', onSettle)
    return () => {
      running = false
      window.removeEventListener('mangostep-graph-settle', onSettle)
      cancelAnimationFrame(raf)
    }
  }, [graph, size.width, size.height])

  useEffect(() => {
    if (!dragId) return
    const toGraph = (clientX: number, clientY: number): { x: number; y: number } => {
      const rect = svgRef.current?.getBoundingClientRect()
      if (!rect) return { x: 0, y: 0 }
      const current = sizeRef.current
      const x = ((clientX - rect.left) * current.width) / rect.width
      const y = ((clientY - rect.top) * current.height) / rect.height
      return {
        x: (x - current.width / 2) / scaleRef.current + current.width / 2,
        y: (y - current.height / 2) / scaleRef.current + current.height / 2,
      }
    }
    const move = (event: PointerEvent): void => {
      const drag = dragRef.current
      if (!drag) return
      const point = toGraph(event.clientX, event.clientY)
      const node = nodesRef.current.find((item) => item.id === drag.id)
      if (!node) return
      dragDistanceRef.current += 1
      node.x = point.x + drag.dx
      node.y = point.y + drag.dy
      node.vx = 0
      node.vy = 0
      setNodes(nodesRef.current.map((item) => ({ ...item })))
    }
    const up = (): void => {
      dragRef.current = null
      setDragId(null)
      window.dispatchEvent(new CustomEvent('mangostep-graph-settle'))
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
  }, [dragId])

  const nodeById = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes])
  const highlightId = hoverId ?? selectedId
  const neighbors = useMemo(() => {
    if (!highlightId) return new Set<string>()
    const result = new Set<string>()
    for (const edge of graph.edges) {
      if (edge.source === highlightId) result.add(edge.target)
      if (edge.target === highlightId) result.add(edge.source)
    }
    return result
  }, [highlightId, graph.edges])
  const selectedNode = selectedId ? nodeById.get(selectedId) ?? null : null
  const folderKeys = [...new Set(graph.nodes.map(clusterKey))]
  const selectedColor = selectedNode ? colorFor(clusterKey(selectedNode)) : palette[0]

  const beginDrag = (event: React.PointerEvent<SVGGElement>, node: SimNode): void => {
    event.stopPropagation()
    event.preventDefault()
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect) return
    const x = ((event.clientX - rect.left) * size.width) / rect.width
    const y = ((event.clientY - rect.top) * size.height) / rect.height
    const graphX = (x - size.width / 2) / scale + size.width / 2
    const graphY = (y - size.height / 2) / scale + size.height / 2
    dragRef.current = { id: node.id, dx: node.x - graphX, dy: node.y - graphY }
    dragDistanceRef.current = 0
    setDragId(node.id)
  }

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden rounded-lg border border-border/70 bg-card shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
    >
      <svg
        ref={svgRef}
        viewBox={`0 0 ${size.width} ${size.height}`}
        className="h-full w-full touch-none select-none"
        onPointerLeave={() => setHoverId(null)}
      >
        <defs>
          <radialGradient id="noteGraphGlow" cx="50%" cy="45%" r="68%">
            <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity="0.07" />
            <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity="0" />
          </radialGradient>
          <pattern id="noteGraphDots" width="22" height="22" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="0.8" fill="hsl(var(--border))" opacity="0.55" />
          </pattern>
          {graph.edges.map((edge, index) => {
            const source = nodeById.get(edge.source)
            const target = nodeById.get(edge.target)
            if (!source || !target) return null
            return (
              <linearGradient
                key={`gradient-${index}`}
                id={`noteGraphEdge-${index}`}
                gradientUnits="userSpaceOnUse"
                x1={source.x}
                y1={source.y}
                x2={target.x}
                y2={target.y}
              >
                <stop offset="0%" stopColor={colorFor(clusterKey(source))} stopOpacity="0.8" />
                <stop offset="100%" stopColor={colorFor(clusterKey(target))} stopOpacity="0.8" />
              </linearGradient>
            )
          })}
        </defs>

        <rect width={size.width} height={size.height} fill="url(#noteGraphGlow)" />
        <rect width={size.width} height={size.height} fill="url(#noteGraphDots)" />
        <circle
          cx={size.width / 2}
          cy={size.height / 2}
          r={Math.min(size.width, size.height) * 0.2}
          fill="none"
          stroke="hsl(var(--border))"
          strokeOpacity="0.45"
          strokeDasharray="2 10"
        />
        <circle
          cx={size.width / 2}
          cy={size.height / 2}
          r={Math.min(size.width, size.height) * 0.36}
          fill="none"
          stroke="hsl(var(--border))"
          strokeOpacity="0.3"
          strokeDasharray="2 12"
        />

        <g
          transform={`translate(${size.width / 2} ${size.height / 2}) scale(${scale}) translate(${-size.width / 2} ${-size.height / 2})`}
        >
          {graph.edges.map((edge, index) => {
            const source = nodeById.get(edge.source)
            const target = nodeById.get(edge.target)
            if (!source || !target) return null
            const active = Boolean(
              highlightId && (edge.source === highlightId || edge.target === highlightId),
            )
            const dim = Boolean(hoverId && !active)
            const mx = (source.x + target.x) / 2 + (target.y - source.y) * 0.1
            const my = (source.y + target.y) / 2 - (target.x - source.x) * 0.1
            return (
              <path
                key={`edge-${index}`}
                d={`M ${source.x} ${source.y} Q ${mx} ${my} ${target.x} ${target.y}`}
                fill="none"
                stroke={`url(#noteGraphEdge-${index})`}
                strokeWidth={active ? 1.8 : 1}
                strokeOpacity={active ? 0.95 : dim ? 0.06 : 0.32}
                className={active ? 'graph-edge-active' : undefined}
              />
            )
          })}

          {nodes.map((node) => {
            const key = clusterKey(node)
            const color = colorFor(key)
            const active = highlightId === node.id
            const neighbor = neighbors.has(node.id)
            const dim = Boolean(hoverId && !active && !neighbor)
            const radius = nodeRadius(node, active)
            const showLabel = active || neighbor || nodes.length <= 26 || node.degree >= 2
            return (
              <g
                key={node.id}
                transform={`translate(${node.x} ${node.y})`}
                opacity={dim ? 0.28 : 1}
                className="cursor-grab active:cursor-grabbing"
                onPointerDown={(event) => beginDrag(event, node)}
                onPointerEnter={() => setHoverId(node.id)}
                onPointerLeave={() => setHoverId(null)}
                onClick={() => {
                  if (dragDistanceRef.current > 4) return
                  onSelect(node.id)
                }}
                onDoubleClick={() => onOpen(node.id)}
              >
                {active && (
                  <circle
                    className="graph-halo"
                    r={radius + 6}
                    fill="none"
                    stroke={color}
                    strokeWidth={1.2}
                  />
                )}
                <circle r={radius + 4} fill={color} opacity={active ? 0.2 : 0.09} />
                <circle
                  r={radius}
                  fill={color}
                  stroke="hsl(var(--card))"
                  strokeWidth={1.5}
                />
                {node.isTask && <circle r={1.8} fill="hsl(var(--card))" opacity="0.9" />}
                {showLabel && (
                  <text
                    y={radius + 13}
                    textAnchor="middle"
                    fontSize={10}
                    fontWeight={active ? 600 : 500}
                    fill="hsl(var(--foreground))"
                    stroke="hsl(var(--card))"
                    strokeWidth={3}
                    strokeLinejoin="round"
                    paintOrder="stroke"
                    opacity={active ? 1 : 0.72}
                  >
                    {shortTitle(node.title)}
                  </text>
                )}
              </g>
            )
          })}
        </g>
      </svg>

      <div className="pointer-events-none absolute left-3 top-3 flex max-w-[calc(100%-9rem)] flex-wrap gap-1.5">
        {folderKeys.map((key) => (
          <span
            key={key}
            className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-card/80 px-2 py-0.5 text-[10px] text-muted-foreground backdrop-blur"
          >
            <span className="size-1.5 rounded-full" style={{ backgroundColor: colorFor(key) }} />
            {folderLabel(key)}
          </span>
        ))}
      </div>

      <div className="absolute right-3 top-3 flex items-center gap-0.5 rounded-lg border border-border/70 bg-card/85 p-0.5 shadow-sm backdrop-blur">
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Уменьшить граф"
          onClick={() => setScale((value) => Math.max(0.55, value / 1.18))}
        >
          <Minus />
        </Button>
        <span className="min-w-9 text-center text-[10px] tabular text-muted-foreground">
          {Math.round(scale * 100)}%
        </span>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Увеличить граф"
          onClick={() => setScale((value) => Math.min(2.2, value * 1.18))}
        >
          <Plus />
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Сбросить масштаб"
          onClick={() => setScale(1)}
        >
          <Maximize2 />
        </Button>
      </div>

      <div className="pointer-events-none absolute bottom-3 right-3 text-[10px] text-muted-foreground">
        {nodes.length} {plural(nodes.length, ['заметка', 'заметки', 'заметок'])} ·{' '}
        {graph.edges.length} {plural(graph.edges.length, ['связь', 'связи', 'связей'])}
        {graph.unresolved > 0 ? ` · ${graph.unresolved} не найдено` : ''}
      </div>

      {graph.edges.length === 0 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-12 text-center text-[11px] text-muted-foreground">
          Свяжите заметки ссылками <span className="font-mono text-foreground">[[Название]]</span>
        </div>
      )}

      {selectedNode && (
        <div className="absolute bottom-3 left-3 w-[250px] rounded-lg border border-border/70 bg-card/90 p-3 shadow-lg backdrop-blur">
          <div className="flex items-start gap-2">
            <span
              className="mt-1 size-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: selectedColor }}
            />
            <div className="min-w-0">
              <div className="truncate text-[12px] font-medium">{selectedNode.title}</div>
              <div className="mt-0.5 text-[10px] text-muted-foreground">
                {folderLabel(clusterKey(selectedNode))} · {selectedNode.degree}{' '}
                {plural(selectedNode.degree, ['связь', 'связи', 'связей'])}
              </div>
            </div>
          </div>
          <div className="mt-2 flex items-center gap-1.5">
            <Button size="sm" onClick={() => onOpen(selectedNode.id)}>
              Открыть
            </Button>
            <Button size="sm" variant="ghost" onClick={() => onSelect(null)}>
              Снять
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
