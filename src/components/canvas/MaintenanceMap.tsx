import { useEffect, useRef, useState } from 'react'
import { Circle, Label, Layer, Line, Stage, Tag, Text } from 'react-konva'
import { useImage } from '../../hooks/useImage'
import type { GraphEdge, GraphNode } from '../../types/graph'
import type { Poi } from '../../types/poi'
import { percentToPixel } from '../../utils/canvasCoordinates'
import { MapBackgroundLayer } from './MapBackgroundLayer'

type MaintenanceMapProps = {
  imageUrl: string | null
  mapWidth: number
  mapHeight: number
  nodes: readonly GraphNode[]
  edges: readonly GraphEdge[]
  pois: readonly Poi[]
  pickedNodeIds: ReadonlySet<string>
  pickedEdgeIds: ReadonlySet<string>
  /** Edge nằm trong danh sách đang chặn mà người dùng đang trỏ vào. */
  highlightEdgeId?: string | null
  edgeLabel: (edge: GraphEdge) => string
  nodeLabel: (nodeId: string) => string
  onToggleNode: (nodeId: string) => void
  onToggleEdge: (edgeId: string) => void
  disabled?: boolean
}

const MAX_HEIGHT = 620
const COLOR = { open: '#22d3ee', blocked: '#dc2626', picked: '#f59e0b' }

function setCursor(container: HTMLDivElement | undefined, cursor: string) {
  if (container) container.style.cursor = cursor
}

/** Sơ đồ tầng để chọn chỗ bảo trì: bấm vào một đoạn đường hoặc một điểm, rê chuột để xem tên. */
export function MaintenanceMap({
  imageUrl, mapWidth, mapHeight, nodes, edges, pois, pickedNodeIds, pickedEdgeIds, highlightEdgeId,
  edgeLabel, nodeLabel, onToggleNode, onToggleEdge, disabled = false,
}: MaintenanceMapProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const [hostWidth, setHostWidth] = useState(0)
  const [hover, setHover] = useState<{ x: number; y: number; text: string; id: string } | null>(null)
  const image = useImage(imageUrl)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const measure = () => setHostWidth(host.getBoundingClientRect().width)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(host)
    return () => observer.disconnect()
  }, [])

  const scale = Math.min(hostWidth / mapWidth, MAX_HEIGHT / mapHeight, 1)
  const size = { width: Math.round(mapWidth * scale), height: Math.round(mapHeight * scale) }
  const nodeById = new Map(nodes.map((node) => [node.id, node]))
  const at = (point: { x: number; y: number }) => percentToPixel(point.x, point.y, size.width, size.height)
  // Chọn một điểm nghĩa là chặn mọi đoạn nối vào nó: tô sẵn các đoạn đó để thấy trước tác động.
  const touchesPickedNode = (edge: GraphEdge) => pickedNodeIds.has(edge.fromNodeId) || pickedNodeIds.has(edge.toNodeId)

  return (
    <div ref={hostRef} style={{ width: '100%', display: 'flex', justifyContent: 'center' }}>
      {size.width > 0 && size.height > 0 && (
        <Stage width={size.width} height={size.height} onMouseLeave={() => setHover(null)}>
          <MapBackgroundLayer image={image.image} status={image.status} size={size} />
          <Layer listening={false}>
            {pois.map((poi) => {
              const point = at(poi)
              return <Text key={poi.id} x={point.pixelX - 60} y={point.pixelY - 6} width={120} align="center" text={poi.name} fontSize={12} fontStyle="bold" fill="#334155" />
            })}
          </Layer>
          <Layer>
            {edges.map((edge) => {
              const from = nodeById.get(edge.fromNodeId)
              const to = nodeById.get(edge.toNodeId)
              if (!from || !to) return null
              const a = at(from)
              const b = at(to)
              const picked = pickedEdgeIds.has(edge.id) || touchesPickedNode(edge)
              const blocked = edge.status === 'BLOCKED'
              const active = hover?.id === edge.id || highlightEdgeId === edge.id
              return (
                <Line
                  key={edge.id}
                  points={[a.pixelX, a.pixelY, b.pixelX, b.pixelY]}
                  stroke={picked ? COLOR.picked : blocked ? COLOR.blocked : COLOR.open}
                  dash={blocked ? [10, 7] : undefined}
                  strokeWidth={active || picked ? 9 : 5}
                  hitStrokeWidth={18}
                  lineCap="round"
                  onClick={() => !disabled && onToggleEdge(edge.id)}
                  onTap={() => !disabled && onToggleEdge(edge.id)}
                  onMouseMove={(event) => {
                    const pointer = event.target.getStage()?.getPointerPosition()
                    if (pointer) setHover({ id: edge.id, x: pointer.x, y: pointer.y, text: `${edgeLabel(edge)}${blocked ? ' — đang chặn' : ''}` })
                  }}
                  onMouseEnter={(event) => setCursor(event.target.getStage()?.container(), disabled ? 'default' : 'pointer')}
                  onMouseLeave={(event) => { setCursor(event.target.getStage()?.container(), 'default'); setHover(null) }}
                />
              )
            })}
            {nodes.map((node) => {
              const point = at(node)
              const picked = pickedNodeIds.has(node.id)
              return (
                <Circle
                  key={node.id}
                  x={point.pixelX}
                  y={point.pixelY}
                  radius={picked ? 12 : 8}
                  fill={picked ? COLOR.picked : '#0f172a'}
                  stroke="#ffffff"
                  strokeWidth={2}
                  hitStrokeWidth={10}
                  onClick={() => !disabled && onToggleNode(node.id)}
                  onTap={() => !disabled && onToggleNode(node.id)}
                  onMouseEnter={(event) => {
                    setCursor(event.target.getStage()?.container(), disabled ? 'default' : 'pointer')
                    setHover({ id: node.id, x: point.pixelX, y: point.pixelY, text: nodeLabel(node.id) })
                  }}
                  onMouseLeave={(event) => { setCursor(event.target.getStage()?.container(), 'default'); setHover(null) }}
                />
              )
            })}
          </Layer>
          {hover && (
            <Layer listening={false}>
              {/* Nhãn nằm phía còn chỗ để không bị cắt ở mép sơ đồ. */}
              <Label x={Math.min(Math.max(hover.x, 130), Math.max(130, size.width - 130))} y={hover.y > 50 ? hover.y - 14 : hover.y + 40}>
                <Tag fill="#0f172a" cornerRadius={6} pointerDirection={hover.y > 50 ? 'down' : 'up'} pointerWidth={10} pointerHeight={6} />
                <Text text={hover.text} fontSize={12} padding={7} fill="#ffffff" />
              </Label>
            </Layer>
          )}
        </Stage>
      )}
    </div>
  )
}
