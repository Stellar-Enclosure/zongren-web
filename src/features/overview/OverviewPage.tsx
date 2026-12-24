import { Area, Bar, Column, Pie } from '@ant-design/charts'
import {
  CheckCircleOutlined,
  FireOutlined,
  LaptopOutlined,
  ReadOutlined,
  ReloadOutlined,
  RiseOutlined,
  TeamOutlined,
} from '@ant-design/icons'
import {
  DashboardLoading,
  usePlatformLocale,
  useT,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useQuery } from '@tanstack/react-query'
import {
  Alert,
  Button,
  Card,
  Col,
  Empty,
  Progress,
  Row,
  Segmented,
  Statistic,
  Table,
  Tag,
  Typography,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useMemo, useState } from 'react'
import { formatPercent, formatShortDate } from '../shared/format'
import { fetchZongrenOverview, type MetricCountItemDto } from './api'

type StructureDimension = 'edu' | 'status' | 'auth'
type TerminalDimension = 'channel' | 'platform'
type RangeDays = 7 | 14 | 30

export function OverviewPage() {
  const tCommon = useT('common')
  const t = useT('zongren.overview')
  const { locale, isEn } = usePlatformLocale()

  const [days, setDays] = useState<RangeDays>(14)
  const [structureDim, setStructureDim] = useState<StructureDimension>('edu')
  const [terminalDim, setTerminalDim] = useState<TerminalDimension>('channel')

  const query = useQuery({
    queryKey: ['zongren', 'overview', locale, days],
    queryFn: ({ signal }) => fetchZongrenOverview(days, signal),
  })

  const data = query.data
  const totalCustomers = data?.totalCustomers ?? 0
  const activeCustomers = data?.activeCustomers ?? 0
  const suspendedCustomers = data?.suspendedCustomers ?? 0
  const eduVerified = data?.eduVerifiedCustomers ?? 0
  const passwordConfigured = data?.passwordConfiguredCustomers ?? 0
  const active7d = data?.active7dCustomers ?? 0
  const todayNew = data?.todayNewCustomers ?? 0
  const onlineSessions = data?.onlineDeviceSessions ?? 0
  const activeApps = data?.activeClientApps ?? 0

  const windowNewTotal = useMemo(
    () => (data?.dailyTrends ?? []).reduce((sum, pt) => sum + pt.newCustomers, 0),
    [data?.dailyTrends],
  )

  const trendData = useMemo(() => {
    const items: Array<{ readonly date: string; readonly value: number; readonly series: string }> =
      []
    for (const pt of data?.dailyTrends ?? []) {
      const label = formatShortDate(pt.date)
      items.push({ date: label, value: pt.newCustomers, series: t('seriesNewCustomers') })
      items.push({ date: label, value: pt.newEduCustomers, series: t('seriesNewEdu') })
      items.push({ date: label, value: pt.activeUsers, series: t('seriesActiveUsers') })
    }
    return items
  }, [data?.dailyTrends, t])

  const structureData = useMemo(() => {
    if (structureDim === 'edu') {
      const standard = Math.max(0, totalCustomers - eduVerified)
      return [
        { category: t('segEduVerified'), value: eduVerified },
        { category: t('segStandardUser'), value: standard },
      ].filter((item) => item.value > 0)
    }
    if (structureDim === 'status') {
      return [
        { category: t('segActive'), value: activeCustomers },
        { category: t('segSuspended'), value: suspendedCustomers },
      ].filter((item) => item.value > 0)
    }
    const otpOnly = Math.max(0, totalCustomers - passwordConfigured)
    return [
      { category: t('segPasswordSet'), value: passwordConfigured },
      { category: t('segOtpOnly'), value: otpOnly },
    ].filter((item) => item.value > 0)
  }, [
    structureDim,
    totalCustomers,
    eduVerified,
    activeCustomers,
    suspendedCustomers,
    passwordConfigured,
    t,
  ])

  const appComparisonData = useMemo(() => {
    const rows: Array<{ readonly app: string; readonly metric: string; readonly value: number }> =
      []
    for (const item of data?.appBreakdown ?? []) {
      const appLabel = (isEn ? item.appNameEn : item.appNameZh) || item.appCode
      rows.push({ app: appLabel, metric: t('metricTotalCustomers'), value: item.totalCustomers })
      rows.push({ app: appLabel, metric: t('metricEduCustomers'), value: item.eduCustomers })
      rows.push({ app: appLabel, metric: t('metricOnlineSessions'), value: item.onlineSessions })
    }
    return rows
  }, [data?.appBreakdown, isEn, t])

  const terminalData = useMemo(() => {
    const mapChannelLabel = (code: string): string => {
      if (code === 'desktop') return t('channelDesktop')
      if (code === 'web') return t('channelWeb')
      if (code === 'mobile') return t('channelMobile')
      return code
    }
    const source =
      terminalDim === 'channel'
        ? (data?.channelBreakdown ?? []).map((item) => ({
            label: mapChannelLabel(item.code),
            count: item.count,
          }))
        : (data?.platformBreakdown ?? []).map((item) => ({
            label: item.code,
            count: item.count,
          }))
    return source.filter((item) => item.count > 0)
  }, [data?.channelBreakdown, data?.platformBreakdown, terminalDim, t])

  const registerSourceRows = useMemo(
    () => [...(data?.registerSourceBreakdown ?? [])],
    [data?.registerSourceBreakdown],
  )
  const registerSourceTotal = useMemo(
    () => registerSourceRows.reduce((sum, item) => sum + item.count, 0),
    [registerSourceRows],
  )

  const eduDomainRows = useMemo(
    () => [...(data?.topEduDomains ?? [])],
    [data?.topEduDomains],
  )

  const formatSourceLabel = (code: string): string => {
    if (code === 'EMAIL_OTP') return t('sourceEmailOtp')
    if (code === 'MOBILE_OTP') return t('sourceMobileOtp')
    if (code === 'EMAIL_PASSWORD') return t('sourceEmailPassword')
    if (code === 'OAUTH2_PKCE') return t('sourceOauthPkce')
    return code
  }

  const sourceColumns: ColumnsType<MetricCountItemDto> = [
    {
      title: t('colSource'),
      dataIndex: 'code',
      key: 'code',
      render: (code: string) => <Tag color="geekblue">{formatSourceLabel(code)}</Tag>,
    },
    {
      title: t('colCount'),
      dataIndex: 'count',
      key: 'count',
      width: 96,
      align: 'right',
      render: (val: number) => (
        <Typography.Text strong>{val.toLocaleString(locale)}</Typography.Text>
      ),
    },
    {
      title: t('colShare'),
      key: 'share',
      width: 180,
      render: (_v, row) => {
        const pct =
          registerSourceTotal > 0 ? Math.round((row.count * 100) / registerSourceTotal) : 0
        return <Progress percent={pct} size="small" strokeColor="#1677ff" />
      },
    },
  ]

  const domainColumns: ColumnsType<MetricCountItemDto> = [
    {
      title: '#',
      key: 'rank',
      width: 48,
      align: 'center',
      render: (_v, _row, index) => (
        <Typography.Text type="secondary">{index + 1}</Typography.Text>
      ),
    },
    {
      title: t('colDomain'),
      dataIndex: 'code',
      key: 'code',
      render: (code: string) => <Typography.Text code>{code}</Typography.Text>,
    },
    {
      title: t('colCount'),
      dataIndex: 'count',
      key: 'count',
      width: 90,
      align: 'right',
      render: (val: number) => (
        <Typography.Text strong>{val.toLocaleString(locale)}</Typography.Text>
      ),
    },
    {
      title: t('colShare'),
      key: 'share',
      width: 160,
      render: (_v, row) => {
        const pct = eduVerified > 0 ? Math.round((row.count * 100) / eduVerified) : 0
        return <Progress percent={pct} size="small" strokeColor="#722ed1" />
      },
    },
  ]

  return (
    <section
      aria-label={t('title')}
      data-testid="zongren-overview-report"
      className="zr-report-page"
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <Segmented<RangeDays>
          value={days}
          onChange={(val) => setDays(val)}
          options={[
            { label: t('range7d'), value: 7 },
            { label: t('range14d'), value: 14 },
            { label: t('range30d'), value: 30 },
          ]}
        />
        <Button
          icon={<ReloadOutlined />}
          onClick={() => void query.refetch()}
          loading={query.isFetching}
        >
          {tCommon('refresh')}
        </Button>
      </div>

      {query.error && (
        <Alert
          type="error"
          showIcon
          title={tCommon('loadFailed')}
          description={query.error instanceof Error ? query.error.message : String(query.error)}
          action={
            <Button size="small" onClick={() => void query.refetch()}>
              {tCommon('retry')}
            </Button>
          }
        />
      )}

      <DashboardLoading
        loading={query.isLoading && !query.data}
        refreshing={query.isFetching && Boolean(query.data)}
        kpiCount={6}
        chartColumns={[16, 8]}
        tableColumns={[12, 12]}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Row gutter={[12, 12]}>
            <Col xs={24} sm={12} lg={8} xl={4}>
              <Card size="small">
                <Statistic
                  title={t('totalCustomers')}
                  value={totalCustomers}
                  prefix={<TeamOutlined style={{ color: '#1677ff' }} />}
                />
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {t('activeRate')} {formatPercent(activeCustomers, totalCustomers)}
                </Typography.Text>
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={8} xl={4}>
              <Card size="small">
                <Statistic
                  title={t('activeCustomers')}
                  value={activeCustomers}
                  prefix={<CheckCircleOutlined style={{ color: '#52c41a' }} />}
                />
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {t('suspendedCount')} {suspendedCustomers.toLocaleString(locale)}
                </Typography.Text>
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={8} xl={4}>
              <Card size="small">
                <Statistic
                  title={t('eduScholars')}
                  value={eduVerified}
                  prefix={<ReadOutlined style={{ color: '#722ed1' }} />}
                />
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {t('shareRate')} {formatPercent(eduVerified, totalCustomers)}
                </Typography.Text>
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={8} xl={4}>
              <Card size="small">
                <Statistic
                  title={t('active7d')}
                  value={active7d}
                  prefix={<FireOutlined style={{ color: '#fa541c' }} />}
                />
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {t('activeRate')} {formatPercent(active7d, totalCustomers)}
                </Typography.Text>
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={8} xl={4}>
              <Card size="small">
                <Statistic
                  title={t('todayNew')}
                  value={todayNew}
                  prefix={<RiseOutlined style={{ color: '#13c2c2' }} />}
                />
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {t('windowNew')} +{windowNewTotal.toLocaleString(locale)}
                </Typography.Text>
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={8} xl={4}>
              <Card size="small">
                <Statistic
                  title={t('onlineDevices')}
                  value={onlineSessions}
                  prefix={<LaptopOutlined style={{ color: '#fa8c16' }} />}
                />
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {t('activeAppsLabel')} {activeApps.toLocaleString(locale)}
                </Typography.Text>
              </Card>
            </Col>
          </Row>

          <Row gutter={[12, 12]}>
            <Col xs={24} lg={16}>
              <Card size="small" title={t('trendTitle')}>
                {trendData.length > 0 ? (
                  <Area
                    data={trendData}
                    xField="date"
                    yField="value"
                    colorField="series"
                    shapeField="smooth"
                    height={260}
                    autoFit
                    style={{ fillOpacity: 0.14 }}
                    line={{ style: { lineWidth: 2 } }}
                    scale={{ color: { range: ['#1677ff', '#722ed1', '#13c2c2'] } }}
                    axis={{
                      y: { title: false, tickFilter: (val: number) => Number.isInteger(val) },
                      x: { title: false },
                    }}
                    legend={{ color: { position: 'top' } }}
                  />
                ) : (
                  <div
                    style={{
                      height: 260,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={tCommon('noData')} />
                  </div>
                )}
              </Card>
            </Col>

            <Col xs={24} lg={8}>
              <Card
                size="small"
                title={t('structureTitle')}
                extra={
                  <Segmented<StructureDimension>
                    size="small"
                    value={structureDim}
                    onChange={(val) => setStructureDim(val)}
                    options={[
                      { label: t('dimEdu'), value: 'edu' },
                      { label: t('dimStatus'), value: 'status' },
                      { label: t('dimAuth'), value: 'auth' },
                    ]}
                  />
                }
              >
                {structureData.length > 0 ? (
                  <Pie
                    data={structureData}
                    angleField="value"
                    colorField="category"
                    innerRadius={0.62}
                    radius={0.86}
                    height={260}
                    autoFit
                    scale={{
                      color: {
                        range:
                          structureDim === 'status'
                            ? ['#52c41a', '#ff4d4f']
                            : structureDim === 'edu'
                              ? ['#722ed1', '#1677ff']
                              : ['#13c2c2', '#fa8c16'],
                      },
                    }}
                    label={{
                      text: 'value',
                      style: { fontWeight: 600 },
                    }}
                    legend={{
                      color: {
                        position: 'bottom',
                        layout: { justifyContent: 'center' },
                      },
                    }}
                  />
                ) : (
                  <div
                    style={{
                      height: 260,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={tCommon('noData')} />
                  </div>
                )}
              </Card>
            </Col>
          </Row>

          <Row gutter={[12, 12]}>
            <Col xs={24} lg={12}>
              <Card size="small" title={t('appComparisonTitle')}>
                {appComparisonData.length > 0 ? (
                  <Column
                    data={appComparisonData}
                    xField="app"
                    yField="value"
                    colorField="metric"
                    group
                    height={240}
                    autoFit
                    style={{ maxWidth: 28, radiusTopLeft: 4, radiusTopRight: 4 }}
                    scale={{ color: { range: ['#1677ff', '#722ed1', '#fa8c16'] } }}
                    axis={{
                      y: { title: false, tickFilter: (val: number) => Number.isInteger(val) },
                      x: { title: false },
                    }}
                    legend={{ color: { position: 'top' } }}
                  />
                ) : (
                  <div
                    style={{
                      height: 240,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={tCommon('noData')} />
                  </div>
                )}
              </Card>
            </Col>

            <Col xs={24} lg={12}>
              <Card
                size="small"
                title={t('terminalTitle')}
                extra={
                  <Segmented<TerminalDimension>
                    size="small"
                    value={terminalDim}
                    onChange={(val) => setTerminalDim(val)}
                    options={[
                      { label: t('dimChannel'), value: 'channel' },
                      { label: t('dimPlatform'), value: 'platform' },
                    ]}
                  />
                }
              >
                {terminalData.length > 0 ? (
                  <Bar
                    data={terminalData}
                    xField="label"
                    yField="count"
                    colorField="label"
                    height={240}
                    autoFit
                    legend={false}
                    style={{ maxWidth: 24, radiusTopLeft: 4, radiusTopRight: 4 }}
                    scale={{
                      color: { range: ['#1677ff', '#13c2c2', '#722ed1', '#fa8c16', '#52c41a'] },
                    }}
                    axis={{
                      y: { title: false, tickFilter: (val: number) => Number.isInteger(val) },
                      x: { title: false },
                    }}
                  />
                ) : (
                  <div
                    style={{
                      height: 240,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={tCommon('noData')} />
                  </div>
                )}
              </Card>
            </Col>
          </Row>

          <Row gutter={[12, 12]}>
            <Col xs={24} lg={12}>
              <Card size="small" title={t('registerSourceTitle')}>
                <Table<MetricCountItemDto>
                  rowKey="code"
                  size="small"
                  pagination={false}
                  columns={sourceColumns}
                  dataSource={registerSourceRows}
                  locale={{ emptyText: tCommon('noData') }}
                />
              </Card>
            </Col>

            <Col xs={24} lg={12}>
              <Card size="small" title={t('topEduDomainsTitle')}>
                <Table<MetricCountItemDto>
                  rowKey="code"
                  size="small"
                  pagination={false}
                  columns={domainColumns}
                  dataSource={eduDomainRows}
                  locale={{ emptyText: tCommon('noData') }}
                />
              </Card>
            </Col>
          </Row>
        </div>
      </DashboardLoading>
    </section>
  )
}
