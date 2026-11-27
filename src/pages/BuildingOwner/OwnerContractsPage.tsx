import { useCallback, useEffect, useState } from 'react'
import { App as AntApp } from 'antd'
import { Link } from 'react-router-dom'
import { getOwnerContract, getOwnerContracts, submitContractRenewalRequest } from '../../api/contracts'
import { getTenantOverview } from '../../api/tenant'
import { useBuildingStore } from '../../store/useBuildingStore'
import { useContractAlertStore } from '../../store/useContractAlertStore'
import { ContractScanViewer } from '../../components/contracts/ContractScanViewer'
import type { RenewalUnit, ServiceContract } from '../../types/contract'
import {
  EXPIRING_SOON_DAYS,
  formatContractValue,
  formatDateVN,
  formatRenewalAmount,
  getContractLifecycle,
} from '../../types/contract'
import type { TenantOverview } from '../../types/auth'
import '../Admin/AdminPages.css'
import '../Admin/ContractsPage.css'
import { ModalPortal } from '../../components/ui/ModalPortal'

export function OwnerContractsPage() {
  const { message } = AntApp.useApp()
  const buildings = useBuildingStore((s) => s.buildings)
  const loadBuildings = useBuildingStore((s) => s.loadBuildings)

  const refreshContractAlert = useContractAlertStore((s) => s.load)
  const [contracts, setContracts] = useState<ServiceContract[]>([])
  const [selectedId, setSelectedId] = useState<string>('')
  const [overview, setOverview] = useState<TenantOverview | null>(null)
  const [loading, setLoading] = useState(true)

  const [loadError, setLoadError] = useState<string | null>(null)

  // Renewal request dialog
  const [renewOpen, setRenewOpen] = useState(false)
  const [renewAmount, setRenewAmount] = useState(12)
  const [renewUnit, setRenewUnit] = useState<RenewalUnit>('month')
  const [renewNote, setRenewNote] = useState('')
  const [sendingRenew, setSendingRenew] = useState(false)

  // Contract History Modal
  const [historyModalOpen, setHistoryModalOpen] = useState(false)

  const reload = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const [cntList, ov] = await Promise.all([
        getOwnerContracts(),
        getTenantOverview().catch(() => null),
        loadBuildings().catch(() => undefined),
      ])
      setContracts(cntList)
      setOverview(ov)
      if (cntList.length > 0 && !selectedId) {
        setSelectedId(cntList[0].id)
      }
    } catch (err) {
      setLoadError((err as Error).message || 'Không tải được hợp đồng.')
    } finally {
      setLoading(false)
    }
  }, [loadBuildings, selectedId])

  useEffect(() => {
    void reload()
  }, [reload])

  const selectedContract =
    contracts.find((c) => c.id === selectedId) ?? contracts[0] ?? null
  const lifecycle = selectedContract ? getContractLifecycle(selectedContract) : null

  const usedBuildings = buildings.length || overview?.usage.buildings || 0
  const usedFloors = overview?.usage.floors ?? 0

  async function handleSendRenewal() {
    if (!selectedContract) return
    setSendingRenew(true)
    try {
      await submitContractRenewalRequest(selectedContract.id, renewAmount, renewUnit, renewNote.trim())
      message.success('Đã gửi yêu cầu gia hạn tới Quản trị viên.')
      setRenewOpen(false)
      setRenewNote('')
      setRenewAmount(12)
      setRenewUnit('month')
      await reload()
      void refreshContractAlert()
    } catch (err) {
      message.error((err as Error).message || 'Không gửi được yêu cầu. Vui lòng thử lại.')
    } finally {
      setSendingRenew(false)
    }
  }

  if (loading && !selectedContract) {
    return (
      <div className="adm-page">
        <div
          className="adm-glass-card"
          style={{ padding: 56, textAlign: 'center', color: '#958ea0' }}
        >
          Đang tải hồ sơ hợp đồng dịch vụ...
        </div>
      </div>
    )
  }

  if (loadError && !selectedContract) {
    return (
      <div className="adm-page">
        <div className="adm-glass-card" style={{ padding: 56, textAlign: 'center', color: '#f87171' }}>
          <p style={{ marginTop: 0 }}>Không tải được hợp đồng: {loadError}</p>
          <button type="button" className="adm-btn" onClick={() => void reload()}>
            Thử lại
          </button>
        </div>
      </div>
    )
  }

  if (!selectedContract || !lifecycle) {
    return (
      <div className="adm-page">
        <div
          className="adm-glass-card"
          style={{ padding: 56, textAlign: 'center', color: '#958ea0' }}
        >
          Hiện chưa có hợp đồng dịch vụ nào được ký kết cho tài khoản Chủ tòa nhà của bạn.
        </div>
      </div>
    )
  }

  const usedDays = Math.max(
    1,
    Math.min(lifecycle.totalDays, lifecycle.totalDays - Math.max(0, lifecycle.daysRemaining)),
  )
  const isWarning = lifecycle.status === 'expiring' || lifecycle.status === 'expired'
  const payLabel =
    selectedContract.paymentStatus === 'paid'
      ? 'Đã thanh toán'
      : selectedContract.paymentStatus === 'pending'
        ? 'Chờ thanh toán'
        : 'Thỏa thuận riêng'

  return (
    <div className="adm-page">
      {/* ── 1. TOP ALERT / NOTIFICATION BANNER (Read-only status & Admin contact) ── */}
      <section
        className={`ocp-alert-banner ${!isWarning ? 'ocp-alert-banner--healthy' : ''}`}
      >
        <div className="ocp-alert-banner__bar" />

        <div className="ocp-alert-banner__left">
          <div className="ocp-alert-banner__icon">
            <span className="material-symbols-outlined" style={{ fontSize: 26 }}>
              {isWarning ? 'warning' : 'verified_user'}
            </span>
          </div>

          <div>
            <div className="ocp-alert-banner__title-row">
              <span className="ocp-alert-banner__title">
                {lifecycle.status === 'terminated'
                  ? 'Hợp đồng đã kết thúc sớm'
                  : lifecycle.daysRemaining < 0
                  ? 'Hợp đồng đã hết hạn'
                  : lifecycle.daysRemaining <= EXPIRING_SOON_DAYS
                    ? 'Hợp đồng sắp hết hạn!'
                    : 'Hợp đồng đã ký kết với Quản trị viên (Admin)'}
              </span>
              <span className="ocp-alert-banner__tag">
                {lifecycle.status === 'terminated' || lifecycle.daysRemaining < 0 ? 'Đã khóa dịch vụ' : lifecycle.daysRemaining <= EXPIRING_SOON_DAYS ? 'Cảnh báo kỳ hạn' : 'Đang hiệu lực'}
              </span>
            </div>

            <p className="ocp-alert-banner__desc">
              {lifecycle.status === 'terminated' ? (
                <>
                  Hợp đồng đã được Quản trị viên kết thúc sớm từ ngày{' '}
                  <strong style={{ color: '#f87171' }}>{formatDateVN(selectedContract.terminatedAt ?? '')}</strong>.
                  {selectedContract.terminationReason ? <> Lý do: {selectedContract.terminationReason}.</> : null} Dịch vụ đã bị khóa với bạn và nhân sự trong tòa nhà. Hãy liên hệ Quản trị viên hoặc gửi yêu cầu.
                </>
              ) : lifecycle.daysRemaining < 0 ? (
                <>
                  Hợp đồng đã kết thúc ngày <strong style={{ color: '#f87171' }}>{lifecycle.formattedEndDate}</strong>. Dịch vụ
                  đã bị khóa với bạn và nhân sự trong tòa nhà cho tới khi Quản trị viên gia hạn. Hãy gửi yêu cầu gia hạn.
                </>
              ) : (
                <>
                  Hợp đồng dịch vụ Spatial OS đã ký giữa quý khách và Quản trị viên hiện còn{' '}
                  <strong style={{ color: isWarning ? '#fbbf24' : '#67e8f9' }}>{lifecycle.daysRemaining} ngày hiệu lực</strong>{' '}
                  (kết thúc ngày {lifecycle.formattedEndDate}). Đây là bản scan do Quản trị viên tải lên; nếu cần gia hạn hoặc
                  điều chỉnh điều khoản, hãy gửi yêu cầu gia hạn.
                </>
              )}
            </p>
          </div>
        </div>

        <div className="ocp-alert-banner__actions">
          {selectedContract.renewalRequested ? (
            <span style={{ color: '#fbbf24', fontSize: 13, fontWeight: 600 }}>
              Đã gửi yêu cầu gia hạn{selectedContract.renewalAmount && selectedContract.renewalUnit ? ` thêm ${formatRenewalAmount(selectedContract.renewalAmount, selectedContract.renewalUnit)}` : ''}, đang chờ Quản trị viên xử lý
            </span>
          ) : (
            <button type="button" className="adm-btn" onClick={() => setRenewOpen(true)}>
              <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                autorenew
              </span>
              <span>Gửi yêu cầu gia hạn</span>
            </button>
          )}
        </div>
      </section>

      {/* ── 2. CONTRACT OVERVIEW HEADER CARD ── */}
      <section className="ocp-overview-card">
        {/* Top Row */}
        <div className="ocp-overview-top">
          <div>
            <div className="ocp-code-row">
              <span className="ocp-code-highlight">
                #{selectedContract.contractCode}
              </span>
              {selectedContract.workspaceDomain && (
                <>
                  <span style={{ color: '#494454' }}>•</span>
                  <span className="ocp-mesh-tag">
                    <span className="material-symbols-outlined" style={{ fontSize: 16, color: '#22d3ee' }}>
                      verified_user
                    </span>
                    <span>
                      Không gian định danh: <strong>{selectedContract.workspaceDomain}</strong>
                    </span>
                  </span>
                </>
              )}
            </div>

            <h1 className="ocp-contract-title">
              Hợp đồng Cung cấp Dịch vụ Định vị Không gian &amp; Bản đồ 3D
            </h1>

            <div className="ocp-beneficiary-row">
              <span
                className="material-symbols-outlined"
                style={{ fontSize: 18, color: '#22d3ee' }}
              >
                corporate_fare
              </span>
              <span>
                Bên thụ hưởng:{' '}
                <strong style={{ color: '#ffffff' }}>
                  {selectedContract.customerName}
                </strong>
              </span>
              {selectedContract.representative && (
                <>
                  <span style={{ color: '#958ea0' }}>·</span>
                  <span>Đại diện: {selectedContract.representative}</span>
                </>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span className={`cnt-status-pill cnt-status-pill--${lifecycle.status}`}>
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background: 'currentColor',
                }}
              />
              {lifecycle.statusLabel}
            </span>

          </div>
        </div>

        {/* Middle Row: Timeline Progress */}
        <div className="ocp-timeline-box">
          <div className="ocp-timeline-header">
            <div className="ocp-timeline-dates">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                  calendar_today
                </span>
                <span>
                  Khởi động:{' '}
                  <strong style={{ color: '#ffffff' }}>
                    {lifecycle.formattedStartDate}
                  </strong>
                </span>
              </span>
              <span style={{ color: '#958ea0' }}>→</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                  event_busy
                </span>
                <span>
                  Hết hạn:{' '}
                  <strong style={{ color: '#fbbf24' }}>
                    {lifecycle.formattedEndDate}
                  </strong>
                </span>
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span
                style={{
                  fontSize: 10.5,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                  color: '#958ea0',
                }}
              >
                Tiến trình chu kỳ
              </span>
              <span className="cnt-status-pill cnt-status-pill--expiring">
                {lifecycle.daysRemaining >= 0
                  ? `Còn ${lifecycle.daysRemaining} ngày`
                  : 'Đã đáo hạn'}
              </span>
            </div>
          </div>

          <div className="ocp-timeline-bar-track">
            <div
              className="ocp-timeline-bar-fill"
              style={{ width: `${lifecycle.elapsedPercent}%` }}
            />
          </div>

          <div className="ocp-timeline-footer">
            <span>
              Đã sử dụng{' '}
              <strong style={{ color: '#ffffff' }}>
                {usedDays} / {lifecycle.totalDays} ngày
              </strong>{' '}
              ({lifecycle.elapsedPercent}% thời hạn cam kết)
            </span>
            <span style={{ color: '#22d3ee', fontWeight: 600, fontSize: 12 }}>
              ✓{' '}
              {selectedContract.paymentStatus === 'paid'
                ? 'Đã thanh toán 100% chi phí kỳ hiện tại'
                : 'Đang chờ đối soát thanh toán'}
            </span>
          </div>
        </div>

        {/* Bottom Info Grid: 4 Compact Data Pills */}
        <div className="ocp-pills-grid">
          <div className="ocp-data-pill">
            <div
              className="ocp-data-pill__icon"
              style={{ background: 'rgba(34,211,238, 0.14)', color: '#22d3ee' }}
            >
              <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
                payments
              </span>
            </div>
            <div>
              <div className="ocp-data-pill__label">Giá trị hợp đồng</div>
              <div className="ocp-data-pill__value">
                {formatContractValue(selectedContract)}{' '}

              </div>
            </div>
          </div>

          {(selectedContract.maxBuildings > 0 || selectedContract.maxFloors > 0) && (
            <div className="ocp-data-pill">
              <div
                className="ocp-data-pill__icon"
                style={{ background: 'rgba(139,92,246, 0.16)', color: '#c4b5fd' }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
                  domain
                </span>
              </div>
              <div>
                <div className="ocp-data-pill__label">Hạn mức Tòa nhà &amp; Sàn 3D</div>
                <div className="ocp-data-pill__value">
                  {usedBuildings}/{selectedContract.maxBuildings} tòa · {usedFloors}/
                  {selectedContract.maxFloors} tầng
                </div>
              </div>
            </div>
          )}

          <div className="ocp-data-pill">
            <div
              className="ocp-data-pill__icon"
              style={{ background: 'rgba(34,211,238, 0.15)', color: '#22d3ee' }}
            >
              <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
                handshake
              </span>
            </div>
            <div>
              <div className="ocp-data-pill__label">Thanh toán</div>
              <div className="ocp-data-pill__value">{payLabel}</div>
            </div>
          </div>

          <div className="ocp-data-pill">
            <div
              className="ocp-data-pill__icon"
              style={{ background: 'rgba(139,92,246, 0.16)', color: '#a78bfa' }}
            >
              <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
                verified
              </span>
            </div>
            <div>
              <div className="ocp-data-pill__label">Bản scan</div>
              <div className="ocp-data-pill__value" style={{ color: selectedContract.hasScan ? '#67e8f9' : '#f87171' }}>
                {selectedContract.hasScan ? `${selectedContract.pageCount} tệp` : 'Chưa có'}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 3. LARGE DOCUMENT VIEWER ("Bản scan hợp đồng") ── */}
      <section>
        <ContractScanViewer contract={selectedContract} loadDetail={getOwnerContract} large />
      </section>

      {/* ── 4. BOTTOM INFO CARDS (Thời hạn & Pháp lý + Ghi chú từ Quản trị viên) ── */}
      <section className="ocp-bottom-grid">
        {/* Left Column: Thời hạn & Pháp lý */}
        <div className="ocp-info-card">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="ocp-info-card__header">
              <div className="ocp-info-card__title-row">
                <div
                  className="ocp-data-pill__icon"
                  style={{
                    width: 34,
                    height: 34,
                    background: 'rgba(34,211,238, 0.14)',
                    color: '#22d3ee',
                  }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                    gavel
                  </span>
                </div>
                <h2 className="ocp-info-card__title">Thời hạn &amp; Pháp lý</h2>
              </div>
            </div>

            <div className="ocp-legal-cells">
              <div className="ocp-legal-cell">
                <span className="cnt-info-label">Ngày bắt đầu</span>
                <span className="cnt-info-value">
                  {lifecycle.formattedStartDate}
                </span>
              </div>
              <div className="ocp-legal-cell">
                <span className="cnt-info-label">Thời hạn hợp đồng</span>
                <span className="cnt-info-value" style={{ color: '#22d3ee' }}>
                  {lifecycle.durationMonths} tháng
                </span>
              </div>
              <div className="ocp-legal-cell">
                <span className="cnt-info-label">Ngày kết thúc</span>
                <span className="cnt-info-value" style={{ color: '#fbbf24' }}>
                  {lifecycle.formattedEndDate}
                </span>
              </div>
              <div className="ocp-legal-cell">
                <span className="cnt-info-label">Tình trạng thanh toán</span>
                <span className="cnt-info-value">{payLabel}</span>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 4 }}>
            <span className="cnt-info-label">
              Tòa nhà của tôi ({usedBuildings}
              {selectedContract.maxBuildings > 0 ? ` / ${selectedContract.maxBuildings}` : ''} tòa nhà)
            </span>
            <div className="ocp-building-chips">
              {buildings.length > 0 ? (
                buildings.map((b) => (
                  <Link
                    key={b.id}
                    to={`/owner/buildings/${b.id}`}
                    className="ocp-building-chip"
                  >
                    <span
                      className="material-symbols-outlined"
                      style={{ fontSize: 16, color: '#22d3ee' }}
                    >
                      apartment
                    </span>
                    <span>
                      {b.name} ({b.floorCount} tầng)
                    </span>
                  </Link>
                ))
              ) : (
                <Link to="/owner/buildings" className="ocp-building-chip">
                  <span
                    className="material-symbols-outlined"
                    style={{ fontSize: 16, color: '#22d3ee' }}
                  >
                    apartment
                  </span>
                  <span>Xem danh sách tòa nhà của tôi</span>
                </Link>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Ghi chú từ quản trị viên SpotWay */}
        <div className="ocp-info-card">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="ocp-info-card__header">
              <div className="ocp-info-card__title-row">
                <div
                  className="ocp-data-pill__icon"
                  style={{
                    width: 34,
                    height: 34,
                    background: 'rgba(34,211,238, 0.15)',
                    color: '#22d3ee',
                  }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                    verified
                  </span>
                </div>
                <h2 className="ocp-info-card__title">
                  Ghi chú từ quản trị viên SpotWay
                </h2>
              </div>
              <span style={{ fontSize: 11, color: '#958ea0', fontWeight: 600 }}>
                Do Quản trị viên nhập
              </span>
            </div>

            <div
              style={{
                padding: 16,
                borderRadius: 14,
                background: 'rgba(18, 18, 34, 0.72)',
                border: '1px solid rgba(255, 255, 255, 0.05)',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                <span
                  className="material-symbols-outlined"
                  style={{ fontSize: 20, color: '#22d3ee', marginTop: 2 }}
                >
                  info
                </span>
                <p
                  style={{
                    margin: 0,
                    fontSize: 13.5,
                    lineHeight: 1.6,
                    color: '#cbc3d7',
                  }}
                >
                  {selectedContract.notes || 'Quản trị viên chưa để ghi chú cho hợp đồng này.'}
                </p>
              </div>

            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
              paddingTop: 6,
            }}
          >
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 12,
                color: '#958ea0',
              }}
            >
              <span
                className="material-symbols-outlined"
                style={{ fontSize: 16, color: '#fbbf24' }}
              >
                schedule
              </span>
              <span>
                Hợp đồng được Admin lưu trữ và đồng bộ trực tiếp vào hồ sơ Chủ tòa nhà.
              </span>
            </span>

            {contracts.length > 1 && (
              <button
                type="button"
                className="adm-btn adm-btn--sm"
                style={{
                  background: 'rgba(34,211,238, 0.12)',
                  borderColor: 'rgba(34,211,238, 0.3)',
                  color: '#22d3ee',
                }}
                onClick={() => setHistoryModalOpen(true)}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                  history_edu
                </span>
                <span>Xem các hợp đồng đã ký ({contracts.length})</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* ── Dialog: yêu cầu gia hạn gửi Quản trị viên ── */}
      {renewOpen && (
        <ModalPortal><div
          className="adm-modal-overlay"
          onClick={() => !sendingRenew && setRenewOpen(false)}
          role="presentation"
        >
          <div className="adm-modal-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="adm-modal-card__topline" />
            <div className="adm-modal-card__head">
              <div className="adm-modal-card__head-left">
                <div className="adm-modal-card__badge">
                  <span className="material-symbols-outlined" style={{ fontSize: 22 }}>
                    autorenew
                  </span>
                </div>
                <div>
                  <h2 className="adm-modal-card__title">Yêu cầu gia hạn</h2>
                  <p className="adm-modal-card__subtitle">
                    Hợp đồng #{selectedContract.contractCode} · hết hạn {lifecycle.formattedEndDate}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="adm-modal-card__close"
                onClick={() => setRenewOpen(false)}
                disabled={sendingRenew}
                aria-label="Đóng"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                  close
                </span>
              </button>
            </div>

            <form
              className="adm-modal-form"
              onSubmit={(e) => {
                e.preventDefault()
                void handleSendRenewal()
              }}
            >
              <div className="adm-field">
                <label className="adm-field__label" htmlFor="renew-months">
                  <span>
                    Muốn gia hạn thêm bao lâu? <span className="adm-field__req">*</span>
                  </span>
                </label>
                <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                  {(['day', 'month'] as const).map((unit) => (
                    <button
                      key={unit}
                      type="button"
                      className={`adm-btn adm-btn--sm ${renewUnit === unit ? 'adm-btn--primary' : ''}`}
                      onClick={() => {
                        setRenewUnit(unit)
                        setRenewAmount(unit === 'day' ? 30 : 12)
                      }}
                    >
                      {unit === 'day' ? 'Theo ngày' : 'Theo tháng'}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  {(renewUnit === 'day' ? [30, 60, 90, 180] : [3, 6, 12, 24]).map((amount) => (
                    <button
                      key={amount}
                      type="button"
                      className={`adm-btn adm-btn--sm ${renewAmount === amount ? 'adm-btn--primary' : ''}`}
                      onClick={() => setRenewAmount(amount)}
                    >
                      {amount} {renewUnit === 'day' ? 'ngày' : 'tháng'}
                    </button>
                  ))}
                  <input
                    id="renew-months"
                    type="number"
                    min={1}
                    max={renewUnit === 'day' ? 3650 : 60}
                    className="adm-input"
                    style={{ width: 96, paddingLeft: 12 }}
                    value={renewAmount}
                    onChange={(e) =>
                      setRenewAmount(Math.min(renewUnit === 'day' ? 3650 : 60, Math.max(1, Math.floor(Number(e.target.value)) || 1)))
                    }
                  />
                  <span style={{ color: '#958ea0', fontSize: 13 }}>{renewUnit === 'day' ? 'ngày' : 'tháng'}</span>
                </div>
                <span className="adm-field__hint">
                  Đây chỉ là đề nghị. Thời gian gia hạn chính thức do Quản trị viên xác nhận sau khi hai bên trao đổi.
                </span>
              </div>
              <div className="adm-field">
                <label className="adm-field__label" htmlFor="renew-note">
                  <span>Ghi chú thêm (không bắt buộc)</span>
                </label>
                <textarea
                  id="renew-note"
                  className="adm-input"
                  rows={4}
                  maxLength={500}
                  placeholder="Ví dụ: cần tăng thêm hạn mức tòa nhà."
                  value={renewNote}
                  onChange={(e) => setRenewNote(e.target.value)}
                  style={{ resize: 'vertical', padding: 12, height: 'auto' }}
                />
              </div>
              <div className="adm-modal-footer">
                <button type="button" className="adm-btn" onClick={() => setRenewOpen(false)} disabled={sendingRenew}>
                  Hủy
                </button>
                <button type="submit" className="adm-btn adm-btn--primary" disabled={sendingRenew}>
                  {sendingRenew ? 'Đang gửi...' : 'Gửi yêu cầu'}
                </button>
              </div>
            </form>
          </div>
        </div></ModalPortal>
      )}

      {/* ── Dialog: chọn một trong các hợp đồng đã ký ── */}
      {historyModalOpen && (
        <ModalPortal><div className="adm-modal-overlay" onClick={() => setHistoryModalOpen(false)} role="presentation">
          <div className="adm-modal-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="adm-modal-card__topline" />
            <div className="adm-modal-card__head">
              <div className="adm-modal-card__head-left">
                <div className="adm-modal-card__badge">
                  <span className="material-symbols-outlined" style={{ fontSize: 22 }}>
                    history_edu
                  </span>
                </div>
                <div>
                  <h2 className="adm-modal-card__title">Hợp đồng của tôi</h2>
                  <p className="adm-modal-card__subtitle">Chọn một hợp đồng để xem bản scan</p>
                </div>
              </div>
              <button
                type="button"
                className="adm-modal-card__close"
                onClick={() => setHistoryModalOpen(false)}
                aria-label="Đóng"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                  close
                </span>
              </button>
            </div>

            <div className="adm-modal-form">
              {contracts.map((c) => {
                const lf = getContractLifecycle(c)
                return (
                  <div
                    key={c.id}
                    className="ocp-legal-cell"
                    style={{
                      cursor: 'pointer',
                      borderColor: c.id === selectedContract.id ? 'rgba(34,211,238, 0.5)' : undefined,
                    }}
                    onClick={() => {
                      setSelectedId(c.id)
                      setHistoryModalOpen(false)
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                      <strong style={{ color: '#22d3ee', fontSize: 14 }}>
                        #{c.contractCode}
                        {c.annualValue > 0 ? ` — ${formatContractValue(c)}` : ''}
                      </strong>
                      <span className={`cnt-status-pill cnt-status-pill--${lf.status}`}>{lf.statusLabel}</span>
                    </div>
                    <span style={{ fontSize: 12, color: '#958ea0' }}>
                      Thời hạn: {lf.formattedStartDate} – {lf.formattedEndDate}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        </div></ModalPortal>
      )}
    </div>
  )
}

export default OwnerContractsPage
