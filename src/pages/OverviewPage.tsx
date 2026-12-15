import {
  AppstoreOutlined,
  CheckCircleOutlined,
  LaptopOutlined,
  ReadOutlined,
  ReloadOutlined,
  RiseOutlined,
  TeamOutlined,
} from '@ant-design/icons'
import { PageTemplate, useT } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useQuery } from '@tanstack/react-query'
import { Button, Card, Col, Descriptions, Row, Statistic, Tag, Typography } from 'antd'
import { fetchAdminOverview } from '../api/zongrenApi'
import { useZongrenLocale } from '../i18n/locale'

export function OverviewPage() {
  const tCommon = useT('common')
  const t = useT('zongren.overview')
  const { locale } = useZongrenLocale()

  const query = useQuery({
    queryKey: ['zongren', 'overview', locale],
    queryFn: ({ signal }) => fetchAdminOverview(signal),
  })

  const data = query.data

  return (
    <PageTemplate
      title={t('title')}
      subtitle={t('subtitle')}
      extra={
        <Button
          icon={<ReloadOutlined />}
          onClick={() => void query.refetch()}
          loading={query.isFetching}
        >
          {tCommon('refresh')}
        </Button>
      }
      pageState={{
        loading: query.isLoading,
        error: query.error,
        empty: false,
        onRetry: () => void query.refetch(),
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Row gutter={[16, 16]}>
          <Col xs={24} sm={12} lg={8} xl={4}>
            <Card size="small">
              <Statistic
                title={t('totalCustomers')}
                value={data?.totalCustomers ?? 0}
                prefix={<TeamOutlined style={{ color: '#1677ff' }} />}
              />
            </Card>
          </Col>
          <Col xs={24} sm={12} lg={8} xl={4}>
            <Card size="small">
              <Statistic
                title={t('activeCustomers')}
                value={data?.activeCustomers ?? 0}
                prefix={<CheckCircleOutlined style={{ color: '#52c41a' }} />}
              />
            </Card>
          </Col>
          <Col xs={24} sm={12} lg={8} xl={4}>
            <Card size="small">
              <Statistic
                title={t('eduScholars')}
                value={data?.eduVerifiedCustomers ?? 0}
                prefix={<ReadOutlined style={{ color: '#722ed1' }} />}
              />
            </Card>
          </Col>
          <Col xs={24} sm={12} lg={8} xl={4}>
            <Card size="small">
              <Statistic
                title={t('todayNew')}
                value={data?.todayNewCustomers ?? 0}
                prefix={<RiseOutlined style={{ color: '#13c2c2' }} />}
              />
            </Card>
          </Col>
          <Col xs={24} sm={12} lg={8} xl={4}>
            <Card size="small">
              <Statistic
                title={t('onlineDevices')}
                value={data?.onlineDeviceSessions ?? 0}
                prefix={<LaptopOutlined style={{ color: '#fa8c16' }} />}
              />
            </Card>
          </Col>
          <Col xs={24} sm={12} lg={8} xl={4}>
            <Card size="small">
              <Statistic
                title={t('activeApps')}
                value={data?.activeClientApps ?? 0}
                prefix={<AppstoreOutlined style={{ color: '#2f54eb' }} />}
              />
            </Card>
          </Col>
        </Row>

        <Card title={t('quickRefTitle')} size="small">
          <Descriptions column={{ xs: 1, md: 2 }} size="small" bordered>
            <Descriptions.Item label={t('cEndIssuer')}>
              <Typography.Text code>
                {data?.issuer || 'https://zongren.stellar.internal'}
              </Typography.Text>
            </Descriptions.Item>
            <Descriptions.Item label={t('jwksEndpoint')}>
              <Typography.Text code>
                {data?.jwksUri || '/zongren/.well-known/jwks.json'}
              </Typography.Text>
            </Descriptions.Item>
            <Descriptions.Item label={t('defaultClientId')}>
              <Tag color="geekblue">{data?.defaultClientId || 'smart-reader-desktop'}</Tag>
            </Descriptions.Item>
            <Descriptions.Item label={t('tokenAudience')}>
              <Tag color="purple">stellar-toc</Tag>
              <Tag color="cyan">sub_type=CUSTOMER</Tag>
            </Descriptions.Item>
            <Descriptions.Item label={t('redisSessionModel')}>
              <Typography.Text code>{'stellar:zr:sess:{tid}:{cid} -> {ch}:{did}'}</Typography.Text>
            </Descriptions.Item>
            <Descriptions.Item label={t('authCapabilities')}>
              {t('authCapabilitiesVal')}
            </Descriptions.Item>
          </Descriptions>
        </Card>
      </div>
    </PageTemplate>
  )
}
