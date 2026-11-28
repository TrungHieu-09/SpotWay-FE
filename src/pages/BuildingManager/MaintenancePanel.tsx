import { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert, App as AntApp, Button, Card, Empty, List, Popconfirm, Space, Spin, Tag, Typography } from 'antd'
import { StopOutlined, UnlockOutlined } from '@ant-design/icons'
import { useFloorStore } from '../../store/useFloorStore'
import { usePermissions } from '../../auth/usePermissions'
import { useGraphStore } from '../../store/useGraphStore'
import { usePoiStore } from '../../store/usePoiStore'
import { useLoadFloorData } from '../../hooks/useLoadFloorData'
import type { GraphEdge, GraphNode } from '../../types/graph'
import type { Poi } from '../../types/poi'
import { describeEdge, describeNodes } from '../../utils/pathNames'
import { MaintenanceMap } from '../../components/canvas/MaintenanceMap'
import {
  blockMaintenance,
  getMaintenanceReport,
  unblockMaintenance,
  type MaintenanceReport,
} from '../../api/maintenance'
import { AppSelect as Select } from '../../components/ui/AppSelect'
import { FireAlarmCard } from './FireAlarmCard'

const { Text, Title } = Typography

const NO_NODES: GraphNode[] = []
const NO_EDGES: GraphEdge[] = []
const NO_POIS: Poi[] = []

const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id])

/** Bảo trì = chặn edge/node để định tuyến tránh; BE không có "vùng" chữ nhật. */
export function MaintenancePanel({ readOnly = false }: { readOnly?: boolean }) {
  const floor = useFloorStore((state) => state.selectedFloor)
  const nodes: GraphNode[] = useGraphStore((state) => (floor ? state.nodesByFloor[floor.id] : undefined)) ?? NO_NODES
  const edges: GraphEdge[] = useGraphStore((state) => (floor ? state.edgesByFloor[floor.id] : undefined)) ?? NO_EDGES
  const loadFloorGraph = useGraphStore((state) => state.loadFloorGraph)
  const pois: Poi[] = usePoiStore((state) => (floor ? state.poisByFloor[floor.id] : undefined)) ?? NO_POIS
  useLoadFloorData(floor ? [floor] : [], { pois: true })
  const [highlightEdgeId, setHighlightEdgeId] = useState<string | null>(null)
  const [report, setReport] = useState<MaintenanceReport | null>(null)
  const [pickedNodeIds, setPickedNodeIds] = useState<string[]>([])
  const [pickedEdgeIds, setPickedEdgeIds] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const { message } = AntApp.useApp()
  const permissions = usePermissions()
  const canEdit = Boolean(floor && !readOnly && permissions.canEditFloor(floor))
  const floorId = floor?.id

  const mapWidth = floor?.mapWidth ?? 1
  const mapHeight = floor?.mapHeight ?? 1
  const metersPerPixel = floor?.metersPerPixel
  const nodeById = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes])
  // Tên theo địa điểm gần đó thay cho mã node, để biết đang chặn chỗ nào.
  const names = useMemo(() => describeNodes(nodes, pois, { width: mapWidth, height: mapHeight }), [nodes, pois, mapWidth, mapHeight])
  const nodeName = useCallback((id: string) => names.get(id) ?? id.slice(0, 6), [names])
  const edgeName = useCallback(
    (edge: Pick<GraphEdge, 'id' | 'fromNodeId' | 'toNodeId'>) => describeEdge(edge as GraphEdge, nodeById, names, { width: mapWidth, height: mapHeight }, metersPerPixel),
    [nodeById, names, mapWidth, mapHeight, metersPerPixel],
  )
  const nodeOptions = useMemo(() => nodes.map((node) => ({ value: node.id, label: nodeName(node.id) })), [nodes, nodeName])
  const edgeOptions = useMemo(() => edges.map((edge) => ({ value: edge.id, label: edgeName(edge) })), [edges, edgeName])
  const pickedNodes = useMemo(() => new Set(pickedNodeIds), [pickedNodeIds])
  const pickedEdges = useMemo(() => new Set(pickedEdgeIds), [pickedEdgeIds])

  useEffect(() => {
    setReport(null); setPickedNodeIds([]); setPickedEdgeIds([])
    if (!floorId) return
    let cancelled = false
    setLoading(true)
    getMaintenanceReport(floorId)
      .then((nextReport) => {
        if (cancelled) return
        setReport(nextReport)
      })
      .catch((error: Error) => { if (!cancelled) message.error(error.message) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [floorId, message])

  if (!floor) return <Empty description="Chọn tầng để quản lý bảo trì" />
  const currentFloorId = floor.id

  async function apply(action: 'block' | 'unblock', selection: { nodeIds?: string[]; edgeIds?: string[] }) {
    setLoading(true)
    try {
      const next = await (action === 'block' ? blockMaintenance : unblockMaintenance)(currentFloorId, selection)
      setReport(next)
      await loadFloorGraph(currentFloorId, { width: floor!.mapWidth, height: floor!.mapHeight })
      setPickedNodeIds([]); setPickedEdgeIds([])
      message.success(action === 'block' ? `Đã chặn ${next.changedEdges ?? 0} lối đi.` : `Đã mở lại ${next.changedEdges ?? 0} lối đi.`)
    } catch (error) {
      message.error((error as Error).message)
    } finally {
      setLoading(false)
    }
  }

  const hasPick = pickedNodeIds.length > 0 || pickedEdgeIds.length > 0
  const selection = { nodeIds: pickedNodeIds, edgeIds: pickedEdgeIds }

  return (
    <Card className="tool-card" title={<Title level={3} style={{ margin: 0 }}>Bảo trì lối đi</Title>}>
      <FireAlarmCard buildingId={floor.buildingId} nodes={nodes} nodeName={nodeName} canEdit={canEdit} />
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 12 }}
        message="Bấm vào một đoạn đường để chặn riêng đoạn đó, hoặc bấm vào một điểm tròn để chặn mọi lối quanh điểm đó. Khách sẽ được chỉ đường tránh."
      />
      <Space wrap size={12} style={{ marginBottom: 8 }}>
        <Tag color="cyan">Đang mở</Tag>
        <Tag color="orange">Đang chọn</Tag>
        <Tag color="error">Đang chặn (nét đứt)</Tag>
      </Space>
      <MaintenanceMap
        imageUrl={floor.mapImageUrl}
        mapWidth={floor.mapWidth}
        mapHeight={floor.mapHeight}
        nodes={nodes}
        edges={edges}
        pois={pois}
        pickedNodeIds={pickedNodes}
        pickedEdgeIds={pickedEdges}
        highlightEdgeId={highlightEdgeId}
        edgeLabel={edgeName}
        nodeLabel={nodeName}
        onToggleNode={(id) => setPickedNodeIds((current) => toggle(current, id))}
        onToggleEdge={(id) => setPickedEdgeIds((current) => toggle(current, id))}
        disabled={!canEdit}
      />
      <Space wrap style={{ margin: '12px 0', width: '100%' }}>
        <Select mode="multiple" style={{ minWidth: 260 }} placeholder="Tìm điểm theo tên" options={nodeOptions} value={pickedNodeIds} onChange={setPickedNodeIds} disabled={!canEdit} optionFilterProp="label" />
        <Select mode="multiple" style={{ minWidth: 320 }} placeholder="Tìm đoạn đường theo tên" options={edgeOptions} value={pickedEdgeIds} onChange={setPickedEdgeIds} disabled={!canEdit} optionFilterProp="label" />
        <Popconfirm title="Chặn các lối đi đã chọn?" okText="Chặn" cancelText="Hủy" onConfirm={() => void apply('block', selection)} disabled={!canEdit || !hasPick}>
          <Button danger icon={<StopOutlined />} disabled={!canEdit || !hasPick}>Chặn</Button>
        </Popconfirm>
        <Button icon={<UnlockOutlined />} disabled={!canEdit || !hasPick} onClick={() => void apply('unblock', selection)}>Mở lại</Button>
        <Button type="text" disabled={!hasPick} onClick={() => { setPickedNodeIds([]); setPickedEdgeIds([]) }}>Bỏ chọn</Button>
      </Space>
      <Spin spinning={loading}>
        <Text strong>Đang bị chặn ({report?.blockedEdges.length ?? 0} đoạn đường · {report?.blockedNodeIds.length ?? 0} điểm)</Text>
        <List
          size="small"
          dataSource={report?.blockedEdges ?? []}
          locale={{ emptyText: 'Không có lối đi nào đang bảo trì' }}
          renderItem={(edge) => (
            <List.Item
              onMouseEnter={() => setHighlightEdgeId(edge.id)}
              onMouseLeave={() => setHighlightEdgeId(null)}
              actions={[<Button key="open" size="small" icon={<UnlockOutlined />} disabled={!canEdit} onClick={() => void apply('unblock', { edgeIds: [edge.id] })}>Mở lại</Button>]}
            >
              <Space>
                <Tag color="error">Chặn</Tag>
                <Text>{edgeName(edge)}</Text>
              </Space>
            </List.Item>
          )}
        />
        {report && report.blockedNodeIds.length > 0 && (
          <Text type="secondary">Điểm không đi qua được: {report.blockedNodeIds.map(nodeName).join(', ')}</Text>
        )}
      </Spin>
    </Card>
  )
}
