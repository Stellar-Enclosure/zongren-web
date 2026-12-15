import { ReloadOutlined, SearchOutlined } from '@ant-design/icons'
import {
  PageTemplate,
  useT,
  WorkspaceActionBar,
  WorkspaceTable,
  type WorkspaceTableColumn,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  App as AntdApp,
  Button,
  Card,
  Descriptions,
  Drawer,
  Input,
  Pagination,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd'
import { useMemo, useState } from 'react'
import {
  fetchAdminCustomerDetail,
  fetchAdminCustomers,
  revokeAdminSession,
  updateAdminCustomerStatus,
  type CustomerDeviceDto,
  type CustomerIdentityDto,
  type CustomerProfileDto,
} from '../api/zongrenApi'
import { useAuth } from '../auth/AuthContext'
import { useZongrenLocale } from '../i18n/locale'

function formatUtcTimestamp(iso: string | null | undefined, locale: string): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString(locale)
}

export function CustomersPage() {
  const tCommon = useT('common')
  const t = useT('zongren.customers')
  const { locale } = useZongrenLocale()
  const { canManageCustomerStatus, canRevokeSession } = useAuth()
  const { message } = AntdApp.useApp()
  const queryClient = useQueryClient()

  const [keywordInput, setKeywordInput] = useState('')
  const [keyword, setKeyword] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [eduFilter, setEduFilter] = useState<string>('ALL')
  const [appCodeInput, setAppCodeInput] = useState('')
  const [appCode, setAppCode] = useState('')
  const [pageNo, setPageNo] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(null)

  const eduBool = eduFilter === 'EDU' ? true : eduFilter === 'STANDARD' ? false : undefined

  const listQuery = useQuery({
    queryKey: ['zongren', 'customers', locale, keyword, statusFilter, eduFilter, appCode, pageNo, pageSize],
    queryFn: ({ signal }) =>
      fetchAdminCustomers(
        {
          keyword,
          status: statusFilter || undefined,
          eduVerified: eduBool,
          appCode: appCode || undefined,
          pageNo,
          pageSize,
        },
        signal,
      ),
  })

  const detailQuery = useQuery({
    queryKey: ['zongren', 'customer-detail', locale, selectedCustomerId],
    queryFn: ({ signal }) => fetchAdminCustomerDetail(selectedCustomerId!, signal),
    enabled: selectedCustomerId !== null,
  })

  const statusMutation = useMutation({
    mutationFn: ({ id, nextStatus }: { readonly id: number; readonly nextStatus: 'ACTIVE' | 'SUSPENDED' }) =>
      updateAdminCustomerStatus(id, nextStatus),
    onSuccess: (_res, vars) => {
      void message.success(vars.nextStatus === 'SUSPENDED' ? t('freezeSuccess') : t('unfreezeSuccess'))
      void queryClient.invalidateQueries({ queryKey: ['zongren', 'customers'] })
      void queryClient.invalidateQueries({ queryKey: ['zongren', 'customer-detail'] })
      void queryClient.invalidateQueries({ queryKey: ['zongren', 'overview'] })
      void queryClient.invalidateQueries({ queryKey: ['zongren', 'sessions'] })
    },
    onError: (err: unknown) => {
      void message.error(err instanceof Error ? err.message : 'Status update failed')
    },
  })

  const kickDeviceMutation = useMutation({
    mutationFn: (sessionId: string) => revokeAdminSession(sessionId),
    onSuccess: () => {
      void message.success(t('deviceKicked'))
      void queryClient.invalidateQueries({ queryKey: ['zongren', 'customer-detail'] })
      void queryClient.invalidateQueries({ queryKey: ['zongren', 'sessions'] })
      void queryClient.invalidateQueries({ queryKey: ['zongren', 'overview'] })
    },
    onError: (err: unknown) => {
      void message.error(err instanceof Error ? err.message : 'Revoke failed')
    },
  })

  const columns = useMemo<readonly WorkspaceTableColumn<CustomerProfileDto>[]>(
    () => [
      {
        title: t('colCustomerNo'),
        dataIndex: 'customerNo',
        key: 'customerNo',
        width: 150,
        code: true,
      },
      {
        title: t('colEmail'),
        dataIndex: 'email',
        key: 'email',
        width: 240,
        strong: true,
      },
      {
        title: t('colNickname'),
        dataIndex: 'nickname',
        key: 'nickname',
        width: 150,
      },
      {
        title: t('colEdu'),
        key: 'eduVerified',
        width: 170,
        render: (_val, record) =>
          record.eduVerified ? (
            <Tag color="purple">
              {t('eduBadge')} {record.eduDomain ? `(${record.eduDomain})` : ''}
            </Tag>
          ) : (
            <Tag>{t('standardBadge')}</Tag>
          ),
      },
      {
        title: t('colRegisterApp'),
        dataIndex: 'registerAppCode',
        key: 'registerAppCode',
        width: 140,
        render: (val: string) => <Tag color="geekblue">{val}</Tag>,
      },
      {
        title: t('colStatus'),
        dataIndex: 'status',
        key: 'status',
        width: 120,
        render: (val: string) =>
          val === 'ACTIVE' ? (
            <Tag color="success">{tCommon('statusActive')}</Tag>
          ) : (
            <Tag color="error">{tCommon('statusSuspended')}</Tag>
          ),
      },
      {
        title: t('colCreatedAt'),
        dataIndex: 'createdAt',
        key: 'createdAt',
        width: 180,
        render: (val: string) => formatUtcTimestamp(val, locale),
      },
      {
        title: tCommon('actions'),
        key: 'actions',
        isAction: true,
        width: 200,
        render: (_val, record) => {
          const isSuspended = record.status === 'SUSPENDED'
          return (
            <WorkspaceActionBar>
              <Button
                type="link"
                size="small"
                data-testid={`customer-detail-${record.id}`}
                onClick={() => setSelectedCustomerId(record.id)}
              >
                {t('viewDetail')}
              </Button>
              {canManageCustomerStatus && (
                <Button
                  type="link"
                  size="small"
                  danger={!isSuspended}
                  data-permission="zongren:customer:status"
                  data-testid={`customer-toggle-status-${record.id}`}
                  loading={statusMutation.isPending}
                  onClick={() =>
                    statusMutation.mutate({
                      id: record.id,
                      nextStatus: isSuspended ? 'ACTIVE' : 'SUSPENDED',
                    })
                  }
                >
                  {isSuspended ? t('unfreezeAccount') : t('freezeAccount')}
                </Button>
              )}
            </WorkspaceActionBar>
          )
        },
      },
    ],
    [canManageCustomerStatus, locale, statusMutation, t, tCommon],
  )

  const handleSearch = () => {
    setPageNo(1)
    setKeyword(keywordInput.trim())
    setAppCode(appCodeInput.trim())
  }

  const handleReset = () => {
    setKeywordInput('')
    setKeyword('')
    setStatusFilter('')
    setEduFilter('ALL')
    setAppCodeInput('')
    setAppCode('')
    setPageNo(1)
  }

  const records = listQuery.data?.records ?? []
  const total = listQuery.data?.total ?? 0
  const detail = detailQuery.data

  return (
    <PageTemplate
      title={t('title')}
      subtitle={t('subtitle')}
      extra={
        <Button
          icon={<ReloadOutlined />}
          onClick={() => void listQuery.refetch()}
          loading={listQuery.isFetching}
        >
          {tCommon('refresh')}
        </Button>
      }
      pageState={{
        loading: listQuery.isLoading,
        error: listQuery.error,
        empty: false,
        onRetry: () => void listQuery.refetch(),
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <Card size="small">
          <Space wrap>
            <Input
              allowClear
              style={{ width: 240 }}
              placeholder={t('keywordPlaceholder')}
              value={keywordInput}
              onChange={(e) => setKeywordInput(e.target.value)}
              onPressEnter={handleSearch}
            />
            <Select
              style={{ width: 140 }}
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val)
                setPageNo(1)
              }}
              options={[
                { label: `${t('statusFilter')}: ${tCommon('all')}`, value: '' },
                { label: tCommon('statusActive'), value: 'ACTIVE' },
                { label: tCommon('statusSuspended'), value: 'SUSPENDED' },
              ]}
            />
            <Select
              style={{ width: 170 }}
              value={eduFilter}
              onChange={(val) => {
                setEduFilter(val)
                setPageNo(1)
              }}
              options={[
                { label: `${t('eduFilter')}: ${tCommon('all')}`, value: 'ALL' },
                { label: t('eduOnly'), value: 'EDU' },
                { label: t('nonEduOnly'), value: 'STANDARD' },
              ]}
            />
            <Input
              allowClear
              style={{ width: 210 }}
              placeholder={t('appCodePlaceholder')}
              value={appCodeInput}
              onChange={(e) => setAppCodeInput(e.target.value)}
              onPressEnter={handleSearch}
            />
            <Button type="primary" icon={<SearchOutlined />} onClick={handleSearch}>
              {tCommon('search')}
            </Button>
            <Button onClick={handleReset}>{tCommon('reset')}</Button>
          </Space>
        </Card>

        <Card size="small" styles={{ body: { padding: 0 } }}>
          <WorkspaceTable<CustomerProfileDto>
            rowKey="id"
            columns={columns}
            dataSource={[...records]}
            loading={listQuery.isFetching}
            locale={{ emptyText: t('emptyCustomers') }}
            scrollCacheKey="zongren-customers-table"
          />
          {total > 0 && (
            <div style={{ display: 'flex', justifyContent: 'flex-end', padding: 12 }}>
              <Pagination
                size="small"
                current={pageNo}
                pageSize={pageSize}
                total={total}
                showSizeChanger
                onChange={(nextPage, nextSize) => {
                  setPageNo(nextPage)
                  setPageSize(nextSize)
                }}
              />
            </div>
          )}
        </Card>
      </div>

      <Drawer
        open={selectedCustomerId !== null}
        onClose={() => setSelectedCustomerId(null)}
        title={t('drawerTitle')}
        size="large"
        extra={
          detail &&
          canManageCustomerStatus && (
            <Button
              danger={detail.customer.status === 'ACTIVE'}
              data-permission="zongren:customer:status"
              loading={statusMutation.isPending}
              onClick={() =>
                statusMutation.mutate({
                  id: detail.customer.id,
                  nextStatus: detail.customer.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
                })
              }
            >
              {detail.customer.status === 'ACTIVE' ? t('freezeAccount') : t('unfreezeAccount')}
            </Button>
          )
        }
      >
        {detail && (
          <Space orientation="vertical" size={16} style={{ width: '100%' }}>
            <Card size="small" title={t('sectionProfile')}>
              <Descriptions column={2} size="small">
                <Descriptions.Item label={t('colCustomerNo')}>
                  <Typography.Text code>{detail.customer.customerNo}</Typography.Text>
                </Descriptions.Item>
                <Descriptions.Item label={t('colStatus')}>
                  {detail.customer.status === 'ACTIVE' ? (
                    <Tag color="success">{tCommon('statusActive')}</Tag>
                  ) : (
                    <Tag color="error">{tCommon('statusSuspended')}</Tag>
                  )}
                </Descriptions.Item>
                <Descriptions.Item label={t('colEmail')}>{detail.customer.email}</Descriptions.Item>
                <Descriptions.Item label={t('colNickname')}>
                  {detail.customer.nickname}
                </Descriptions.Item>
                <Descriptions.Item label={t('colEdu')}>
                  {detail.customer.eduVerified ? (
                    <Tag color="purple">
                      {t('eduBadge')} ({detail.customer.eduDomain})
                    </Tag>
                  ) : (
                    <Tag>{t('standardBadge')}</Tag>
                  )}
                </Descriptions.Item>
                <Descriptions.Item label="Auth">
                  {detail.customer.passwordConfigured
                    ? t('passwordConfigured')
                    : t('passwordlessOnly')}
                </Descriptions.Item>
                <Descriptions.Item label={t('lastLoginAt')}>
                  {formatUtcTimestamp(detail.customer.lastLoginAt, locale)}
                </Descriptions.Item>
                <Descriptions.Item label={t('colCreatedAt')}>
                  {formatUtcTimestamp(detail.customer.createdAt, locale)}
                </Descriptions.Item>
              </Descriptions>
            </Card>

            <Card size="small" title={t('sectionIdentities')}>
              <Table<CustomerIdentityDto>
                rowKey="id"
                size="small"
                pagination={false}
                dataSource={[...detail.identities]}
                columns={[
                  {
                    title: t('identityType'),
                    dataIndex: 'identityType',
                    render: (v: string) => (
                      <Tag color={v === 'EDU_EMAIL' ? 'purple' : 'blue'}>{v}</Tag>
                    ),
                  },
                  { title: t('identifier'), dataIndex: 'identifier' },
                  {
                    title: t('verifiedAt'),
                    dataIndex: 'verifiedAt',
                    render: (v: string) => formatUtcTimestamp(v, locale),
                  },
                ]}
              />
            </Card>

            <Card size="small" title={t('sectionDevices')}>
              <Table<CustomerDeviceDto>
                rowKey="sessionId"
                size="small"
                pagination={false}
                dataSource={[...detail.devices]}
                columns={[
                  {
                    title: 'Channel / Device',
                    key: 'device',
                    render: (_v, d) => (
                      <Space size={4}>
                        <Tag color="cyan">{d.channel}</Tag>
                        <Typography.Text code>{d.deviceId}</Typography.Text>
                        <span>{d.deviceName}</span>
                      </Space>
                    ),
                  },
                  {
                    title: t('colStatus'),
                    key: 'online',
                    render: (_v, d) =>
                      d.online ? <Tag color="success">Online</Tag> : <Tag>Offline</Tag>,
                  },
                  {
                    title: tCommon('actions'),
                    key: 'kick',
                    render: (_v, d) =>
                      d.online && canRevokeSession ? (
                        <Button
                          size="small"
                          danger
                          type="link"
                          data-permission="zongren:session:revoke"
                          loading={kickDeviceMutation.isPending}
                          onClick={() => kickDeviceMutation.mutate(d.sessionId)}
                        >
                          {t('kickDevice')}
                        </Button>
                      ) : null,
                  },
                ]}
              />
            </Card>
          </Space>
        )}
      </Drawer>
    </PageTemplate>
  )
}
