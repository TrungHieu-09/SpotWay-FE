import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { GraphEdge, GraphNode, NodeType } from '../types/graph.ts'
import type { Poi } from '../types/poi.ts'
import { describeEdge, describeNodes } from './pathNames.ts'

const size = { width: 1000, height: 1000 }
const node = (id: string, x: number, y: number, type: NodeType = 'NORMAL', name: string | null = null): GraphNode => ({ id, floorId: 'f', x, y, type, name, accessible: true, hazard: 'NONE' })
const poi = (name: string, x: number, y: number, nearestNodeId: string | null = null): Poi => ({ id: name, floorId: 'f', x, y, name, category: 'custom', icon: null, nearestNodeId })

describe('describeNodes', () => {
  it('ưu tiên tên người dùng đặt, rồi địa điểm gắn vào node, rồi địa điểm gần nhất', () => {
    const names = describeNodes(
      [node('a', 10, 10, 'NORMAL', 'Sảnh chính'), node('b', 20, 10), node('c', 80, 80)],
      [poi('Nhà hàng 123', 20, 5, 'b'), poi('Zara', 85, 85)],
      size,
    )
    assert.deepEqual([names.get('a'), names.get('b'), names.get('c')], ['Sảnh chính', 'Trước Nhà hàng 123', 'Gần Zara'])
  })

  it('node đặc biệt giữ tên loại, kèm địa điểm gần đó', () => {
    const names = describeNodes([node('e', 50, 50, 'ELEVATOR')], [poi('WC', 52, 50)], size)
    assert.equal(names.get('e'), 'Thang máy (gần WC)')
  })

  it('đánh số khi tên trùng để chọn không nhầm', () => {
    const names = describeNodes([node('a', 10, 10), node('b', 11, 10)], [poi('Zara', 10, 12)], size)
    assert.deepEqual([...names.values()], ['Gần Zara #1', 'Gần Zara #2'])
  })

  it('tầng chưa có POI vẫn phân biệt được các node', () => {
    const names = describeNodes([node('a', 10, 10), node('b', 20, 10)], [], size)
    assert.deepEqual([...names.values()], ['Điểm #1', 'Điểm #2'])
  })
})

describe('describeEdge', () => {
  const nodes = [node('a', 10, 10, 'NORMAL', 'A'), node('b', 20, 10, 'NORMAL', 'B')]
  const byId = new Map(nodes.map((item) => [item.id, item]))
  const names = describeNodes(nodes, [], size)
  const edge: GraphEdge = { id: 'x', floorId: 'f', fromNodeId: 'a', toNodeId: 'b', accessible: true, status: 'ACTIVE', hazard: 'NONE' }

  it('ghép hai đầu và độ dài theo mét khi tầng đã hiệu chuẩn', () => {
    assert.equal(describeEdge(edge, byId, names, size, 0.1), 'A ↔ B · 10 m')
  })

  it('bỏ độ dài khi chưa hiệu chuẩn', () => {
    assert.equal(describeEdge(edge, byId, names, size, null), 'A ↔ B')
  })
})
