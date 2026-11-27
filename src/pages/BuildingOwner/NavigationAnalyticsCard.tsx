import { useEffect, useState } from 'react'
import { Alert, Empty, Spin, Statistic } from 'antd'
import { getNavigationAnalytics, type NavigationAnalytics } from '../../api/analytics'
import { GlassCard } from '../../components/ui'

function formatDuration(seconds: number | null) {
  if (seconds === null) return '—'
  return seconds >= 60 ? `${Math.floor(seconds / 60)} phút ${seconds % 60} giây` : `${seconds} giây`
}

const CHART_HEIGHT = 160
const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']

function formatDayLabel(date: string, isLast: boolean) {
  const [, month, day] = date.split('-')
  const weekday = WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()]
  return `${isLast ? 'Hôm nay' : weekday} ${day}/${month}`
}

/** The API only returns days that have events; show all 7 days so the bars keep a sensible width. */
function fillLastSevenDays(daily: { date: string; count: number }[]) {
  const counts = new Map(daily.map((day) => [day.date, day.count]))
  const now = new Date()
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const last = daily.reduce((max, day) => (day.date > max ? day.date : max), today)
  const end = new Date(`${last}T00:00:00Z`)
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(end.getTime() - (6 - index) * 86400000).toISOString().slice(0, 10)
    return { date, count: counts.get(date) ?? 0 }
  })
}

/** Hoạt động của khách trong 7 ngày qua, từ ứng dụng di động. */
export function NavigationAnalyticsCard() {
  const [data, setData] = useState<NavigationAnalytics | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    getNavigationAnalytics()
      .then((result) => !cancelled && setData(result))
      .catch((reason: Error & { status?: number }) => {
        if (cancelled) return
        setError(reason.status === 503 ? 'Hệ thống phân tích chưa được cấu hình (thiếu MongoDB).' : reason.message)
      })
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [])

  const days = fillLastSevenDays(data?.daily ?? [])
  const maxDaily = Math.max(1, ...days.map((day) => day.count))

  return (
    <GlassCard title="Hoạt động của khách (7 ngày)">
      {loading ? (
        <Spin />
      ) : error ? (
        <Alert type="warning" showIcon message={error} />
      ) : !data || data.events === 0 ? (
        <Empty description="Chưa có dữ liệu. Mở ứng dụng di động và thử chỉ đường." />
      ) : (
        <div style={{ display: 'grid', gap: 20 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 28 }}>
            <Statistic title="Lượt quét QR" value={data.qrScans} />
            <Statistic title="Chuyến chỉ đường" value={data.routes.started} />
            <Statistic title="Hoàn thành" value={data.routes.completed} suffix={data.routes.started ? `/ ${data.routes.started}` : undefined} />
            <Statistic title="Thời gian trung bình" value={formatDuration(data.routes.avgDurationSeconds)} />
            <Statistic title="Lượt sơ tán" value={data.routes.evacuations} suffix={data.safeReached ? `· ${data.safeReached} đã an toàn` : undefined} />
            <Statistic title="Yêu cầu hỗ trợ" value={data.helpRequests ?? 0} />
          </div>

          <div>
            <div style={{ fontWeight: 600 }}>Lượt thao tác của khách theo ngày</div>
            <div style={{ fontSize: 12, opacity: 0.65, marginBottom: 12 }}>
              Tổng {data.events} thao tác trong {data.days} ngày (xem bản đồ, tìm kiếm, quét QR, chỉ đường…)
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '36px 1fr', gap: 8 }}>
              <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', alignItems: 'flex-end', height: CHART_HEIGHT, fontSize: 11, opacity: 0.6 }}>
                <span>{maxDaily}</span>
                <span>{Math.round(maxDaily / 2)}</span>
                <span>0</span>
              </div>
              <div>
                <div style={{ position: 'relative', height: CHART_HEIGHT }}>
                  {[0, 50, 100].map((pos) => (
                    <div key={pos} style={{ position: 'absolute', left: 0, right: 0, bottom: `${pos}%`, borderTop: '1px dashed rgba(128,128,128,0.3)' }} />
                  ))}
                  <div style={{ position: 'absolute', inset: 0, display: 'grid', gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))`, alignItems: 'end', gap: 12 }}>
                    {days.map((day, index) => {
                      const isToday = index === days.length - 1
                      return (
                        <div key={day.date} title={`${day.date}: ${day.count} thao tác`} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
                          {day.count > 0 && <span style={{ fontSize: 12, fontWeight: 600, marginBottom: 3 }}>{day.count}</span>}
                          <div style={{ width: '100%', maxWidth: 56, height: day.count ? `${Math.max(4, (day.count / maxDaily) * 100)}%` : 3, maxHeight: day.count ? CHART_HEIGHT - 20 : 3, background: day.count ? (isToday ? '#8b5cf6' : '#6d4fd6') : 'rgba(128,128,128,0.35)', borderRadius: '6px 6px 0 0' }} />
                        </div>
                      )
                    })}
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))`, gap: 12, marginTop: 6 }}>
                  {days.map((day, index) => (
                    <div key={day.date} style={{ textAlign: 'center', fontSize: 12, opacity: index === days.length - 1 ? 1 : 0.7, fontWeight: index === days.length - 1 ? 600 : 400 }}>
                      {formatDayLabel(day.date, index === days.length - 1)}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 24 }}>
            <div>
              <div style={{ fontWeight: 600, marginBottom: 8 }}>Đích đến phổ biến</div>
              {data.topDestinations.length === 0 ? <span style={{ opacity: 0.6 }}>Chưa có</span> : data.topDestinations.map((item) => (
                <div key={item.storeId} style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>{item.name ?? 'Địa điểm đã xóa'}</span>
                  <b>{item.count}</b>
                </div>
              ))}
            </div>
            <div>
              <div style={{ fontWeight: 600, marginBottom: 8 }}>Từ khóa tìm nhiều</div>
              {data.topSearches.length === 0 ? <span style={{ opacity: 0.6 }}>Chưa có</span> : data.topSearches.map((item) => (
                <div key={item.query} style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>{item.query}</span>
                  <b>{item.count}</b>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </GlassCard>
  )
}
