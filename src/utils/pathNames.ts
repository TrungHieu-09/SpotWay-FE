import type { GraphEdge, GraphNode, NodeType } from '../types/graph.ts'
import type { Poi } from '../types/poi.ts'

/** Tên loại cho các node đặc biệt; node thường (NORMAL, JUNCTION) được gọi theo địa điểm gần nó. */
const TYPE_LABEL: Partial<Record<NodeType, string>> = {
  DOOR: 'Cửa',
  ELEVATOR: 'Thang máy',
  STAIR: 'Cầu thang bộ',
  ESCALATOR: 'Thang cuốn',
  EXIT: 'Lối ra',
  EMERGENCY_EXIT: 'Lối thoát hiểm',
}

type Size = { width: number; height: number }

/** Khoảng cách theo pixel ảnh sơ đồ (toạ độ trong store là %). */
function pixelDistance(a: { x: number; y: number }, b: { x: number; y: number }, size: Size) {
  return Math.hypot(((a.x - b.x) * size.width) / 100, ((a.y - b.y) * size.height) / 100)
}

/**
 * Tên dễ hiểu cho từng node để người quản lý nhận ra chỗ cần chặn:
 * tên do người dùng đặt > "Trước <địa điểm>" (địa điểm gắn vào chính node đó) > "Gần <địa điểm>" gần nhất.
 * Node đặc biệt giữ tên loại ("Thang máy"). Tên trùng nhau được đánh số để chọn không nhầm.
 */
export function describeNodes(nodes: readonly GraphNode[], pois: readonly Poi[], size: Size): Map<string, string> {
  const base = nodes.map((node) => {
    const own = node.name?.trim()
    if (own) return { id: node.id, label: own }
    const type = TYPE_LABEL[node.type]
    const attached = pois.find((poi) => poi.nearestNodeId === node.id)
    let near: (typeof pois)[number] | undefined = attached
    if (!near) {
      let best = Infinity
      for (const poi of pois) {
        const distance = pixelDistance(node, poi, size)
        if (distance < best) {
          best = distance
          near = poi
        }
      }
    }
    if (type) return { id: node.id, label: near ? `${type} (gần ${near.name})` : type }
    if (!near) return { id: node.id, label: 'Điểm' }
    return { id: node.id, label: attached ? `Trước ${near.name}` : `Gần ${near.name}` }
  })

  const total = new Map<string, number>()
  for (const item of base) total.set(item.label, (total.get(item.label) ?? 0) + 1)
  const seen = new Map<string, number>()
  return new Map(
    base.map((item) => {
      if (total.get(item.label) === 1 && item.label !== 'Điểm') return [item.id, item.label]
      const index = (seen.get(item.label) ?? 0) + 1
      seen.set(item.label, index)
      return [item.id, `${item.label} #${index}`]
    }),
  )
}

/** "Trước Nhà hàng 123 ↔ Thang máy · 8 m". Độ dài chỉ có khi tầng đã hiệu chuẩn. */
export function describeEdge(
  edge: GraphEdge,
  nodeById: ReadonlyMap<string, GraphNode>,
  names: ReadonlyMap<string, string>,
  size: Size,
  metersPerPixel?: number | null,
) {
  const from = nodeById.get(edge.fromNodeId)
  const to = nodeById.get(edge.toNodeId)
  const label = `${names.get(edge.fromNodeId) ?? 'Điểm'} ↔ ${names.get(edge.toNodeId) ?? 'Điểm'}`
  if (!from || !to || !metersPerPixel) return label
  return `${label} · ${Math.max(1, Math.round(pixelDistance(from, to, size) * metersPerPixel))} m`
}
