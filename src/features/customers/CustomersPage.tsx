import {
  DEFAULT_WORKSPACE_PAGE_SIZE,
  DEFAULT_WORKSPACE_PAGE_SIZE_OPTIONS,
  usePlatformLocale,
  useT,
  useTianquanSession,
  WorkspaceEllipsisText,
  WorkspaceList,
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
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd'
import { useMemo, useState } from 'react'
import { ZONGREN_ACTION_CODES } from '../../permissions/codes'
import { revokeZongrenSession } from '../sessions/api'
import { formatUtcTimestamp } from '../shared/format'
import {
  fetchZongrenCustomerDetail,
  fetchZongrenCustomers,
  updateZongrenCustomerStatus,
  type CustomerDeviceDto,
  type CustomerIdentityDto,
  type CustomerProfileDto,
} from './api'

export function CustomersPage() {
  const tCommon = useT('common')
  const t = useT('zongren.customers')
  const { locale, isEn } = usePlatformLocale()
  const { allowsAction } = useTianquanSession()
  const canManageCustomerStatus = allowsAction(ZONGREN_ACTION_CODES.customerStatus)
  const canRevokeSession = allowsAction(ZONGREN_ACTION_CODES.sessionRevoke)
  const { message } = AntdApp.useApp()
  const queryClient = useQueryClient()

  const [keywordInput, setKeywordInput] = useState('')
  const [keyword, setKeyword] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [eduFilter, setEduFilter] = useState<string>('')
  const [appCodeInput, setAppCodeInput] = useState('')
  const [appCode, setAppCode] = useState('')
  const [pageNo, setPageNo] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_WORKSPACE_PAGE_SIZE)
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(null)

  const eduBool = eduFilter === 'EDU' ? true : eduFilter === 'STANDARD' ? false : undefined

  const listQuery = useQuery({
    queryKey: [
      'zongren',
      'customers',
      locale,
      keyword,
      statusFilter,
      eduFilter,
      appCode,
      pageNo,
      pageSize,
    ],
    queryFn: ({ signal }) =>
      fetchZongrenCustomers(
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
    queryFn: ({ signal }) => fetchZongrenCustomerDetail(selectedCustomerId!, signal),
    enabled: selectedCustomerId !== null,
  })

  const statusMutation = useMutation({
    mutationFn: ({
      id,
      nextStatus,
    }: {
      readonly id: number
      readonly nextStatus: 'ACTIVE' | 'SUSPENDED'
    }) => updateZongrenCustomerStatus(id, nextStatus),
    onSuccess: (_res, vars) => {
      void message.success(
        vars.nextStatus === 'SUSPENDED' ? t('freezeSuccess') : t('unfreezeSuccess'),
      )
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
    mutationFn: (sessionId: string) => revokeZongrenSession(sessionId),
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

  const statusFilterOptions = useMemo(
    () => [
      { label: tCommon('statusActive'), value: 'ACTIVE' },
      { label: tCommon('statusSuspended'), value: 'SUSPENDED' },
    ],
    [tCommon],
  )

  const eduFilterOptions = useMemo(
    () => [
      { label: t('eduOnly'), value: 'EDU' },
      { label: t('nonEduOnly'), value: 'STANDARD' },
    ],
    [t],
  )

  const columns = useMemo<readonly WorkspaceTableColumn<CustomerProfileDto>[]>(
    () => [
      {
        title: t('colCustomerNo'),
        dataIndex: 'customerNo',
        key: 'customerNo',
        fieldType: 'text',
        width: 150,
        code: true,
      },
      {
        title: t('colEmail'),
        dataIndex: 'email',
        key: 'email',
        fieldType: 'text',
        width: 220,
        strong: true,
        render: (val?: string | null) => val || '—',
      },
      {
        title: t('colPhone'),
        dataIndex: 'phoneE164',
        key: 'phoneE164',
        fieldType: 'text',
        width: 155,
        code: true,
        render: (val?: string | null) => val || '—',
      },
      {
        title: t('colNickname'),
        dataIndex: 'nickname',
        key: 'nickname',
        fieldType: 'text',
        width: 140,
      },
      {
        title: t('colEdu'),
        key: 'eduVerified',
        fieldType: 'enum',
        filterOptions: eduFilterOptions,
        filterValue: (record) => (record.eduVerified ? 'EDU' : 'STANDARD'),
        sortValue: (record) => (record.eduVerified ? 1 : 0),
        width: 190,
        render: (_val, record) =>
          record.eduVerified ? (
            <Tag color="purple" style={{ margin: 0 }}>
              {record.eduDomain ? `${t('eduBadge')} · ${record.eduDomain}` : t('eduBadge')}
            </Tag>
          ) : (
            <Tag style={{ margin: 0 }}>{t('standardBadge')}</Tag>
          ),
      },
      {
        title: t('colRegisterApp'),
        dataIndex: 'registerAppCode',
        key: 'registerAppCode',
        fieldType: 'text',
        width: 135,
        render: (val: string) => (
          <Tag color="geekblue" style={{ margin: 0 }}>
            {val}
          </Tag>
        ),
      },
      {
        title: t('colRegisterSource'),
        dataIndex: 'registerSource',
        key: 'registerSource',
        fieldType: 'enum',
        width: 135,
        render: (val: string) => <Tag style={{ margin: 0 }}>{val}</Tag>,
      },
      {
        title: t('colStatus'),
        dataIndex: 'status',
        key: 'status',
        fieldType: 'enum',
        filterOptions: statusFilterOptions,
        width: 105,
        render: (val: string) =>
          val === 'ACTIVE' ? (
            <Tag color="success" style={{ margin: 0 }}>
              {tCommon('statusActive')}
            </Tag>
          ) : (
            <Tag color="error" style={{ margin: 0 }}>
              {tCommon('statusSuspended')}
            </Tag>
          ),
      },
      {
        title: t('colLastLoginAt'),
        dataIndex: 'lastLoginAt',
        key: 'lastLoginAt',
        fieldType: 'datetime',
        width: 175,
        render: (val?: string | null) => (
          <WorkspaceEllipsisText value={formatUtcTimestamp(val, locale)} mono />
        ),
      },
      {
        title: t('colCreatedAt'),
        dataIndex: 'createdAt',
        key: 'createdAt',
        fieldType: 'datetime',
        width: 175,
        render: (val: string) => (
          <WorkspaceEllipsisText value={formatUtcTimestamp(val, locale)} mono />
        ),
      },
      {
        title: tCommon('actions'),
        key: 'actions',
        isAction: true,
        width: 140,
        render: (_val, record) => {
          const isSuspended = record.status === 'SUSPENDED'
          return (
            <>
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
            </>
          )
        },
      },
    ],
    [
      canManageCustomerStatus,
      eduFilterOptions,
      locale,
      statusFilterOptions,
      statusMutation,
      t,
      tCommon,
    ],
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
    setEduFilter('')
    setAppCodeInput('')
    setAppCode('')
    setPageNo(1)
  }

  const records = listQuery.data?.records ?? []
  const total = listQuery.data?.total ?? 0
  const detail = detailQuery.data

  return (
    <div className="zr-list-page">
      <WorkspaceList
        ariaLabel={t('title')}
        preserveTableOnEmpty
        search={{
          fields: [
            {
              key: 'keyword',
              label: t('keywordLabel'),
              control: (
                <Input
                  allowClear
                  style={{ width: '100%' }}
                  placeholder={t('keywordPlaceholder')}
                  aria-label={t('keywordLabel')}
                  value={keywordInput}
                  onChange={(e) => {
                    const v = e.target.value
                    setKeywordInput(v)
                    if (!v) {
                      setKeyword('')
                      setPageNo(1)
                    }
                  }}
                />
              ),
            },
            {
              key: 'status',
              label: t('statusFilter'),
              control: (
                <Select
                  allowClear
                  style={{ width: '100%' }}
                  placeholder={isEn ? 'Select' : '请选择'}
                  aria-label={t('statusFilter')}
                  value={statusFilter || undefined}
                  onChange={(val) => {
                    setStatusFilter(val ?? '')
                    setPageNo(1)
                  }}
                  options={statusFilterOptions}
                />
              ),
            },
            {
              key: 'edu',
              label: t('eduFilter'),
              control: (
                <Select
                  allowClear
                  style={{ width: '100%' }}
                  placeholder={isEn ? 'Select' : '请选择'}
                  aria-label={t('eduFilter')}
                  value={eduFilter || undefined}
                  onChange={(val) => {
                    setEduFilter(val ?? '')
                    setPageNo(1)
                  }}
                  options={eduFilterOptions}
                />
              ),
            },
            {
              key: 'appCode',
              label: t('appCodePlaceholder'),
              control: (
                <Input
                  allowClear
                  style={{ width: '100%' }}
                  placeholder={isEn ? 'Enter' : '请输入'}
                  aria-label={t('appCodePlaceholder')}
                  value={appCodeInput}
                  onChange={(e) => {
                    const v = e.target.value
                    setAppCodeInput(v)
                    if (!v) {
                      setAppCode('')
                      setPageNo(1)
                    }
                  }}
                />
              ),
            },
          ],
          loading: listQuery.isFetching,
          searchLabel: tCommon('search'),
          resetLabel: tCommon('reset'),
          onSearch: handleSearch,
          onReset: handleReset,
        }}
        onRefresh={() => listQuery.refetch()}
        refreshLabel={tCommon('refresh')}
        pageState={{
          loading: listQuery.isLoading,
          error: listQuery.error ?? null,
          empty: false,
          onRetry: () => void listQuery.refetch(),
        }}
        pagination={{
          mode: 'page',
          current: pageNo,
          pageSize,
          total,
          showSizeChanger: true,
          pageSizeOptions: DEFAULT_WORKSPACE_PAGE_SIZE_OPTIONS,
          onChange: (nextPage, nextSize) => {
            if (nextSize !== pageSize) {
              setPageSize(nextSize)
              setPageNo(1)
            } else {
              setPageNo(nextPage)
            }
          },
        }}
        table={
          <WorkspaceTable<CustomerProfileDto>
            rowKey="id"
            columns={columns}
            dataSource={[...records]}
            loading={listQuery.isFetching}
            locale={{ emptyText: t('emptyCustomers') }}
            scrollCacheKey="zongren-customers-table"
          />
        }
      />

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
                <Descriptions.Item label={t('colEmail')}>
                  {detail.customer.email || '—'}
                </Descriptions.Item>
                <Descriptions.Item label={t('colPhone')}>
                  {detail.customer.phoneE164 ? (
                    <Typography.Text code>{detail.customer.phoneE164}</Typography.Text>
                  ) : (
                    '—'
                  )}
                </Descriptions.Item>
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
                <Descriptions.Item label={t('authMethod')}>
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
                      <Tag color={v === 'EDU_EMAIL' ? 'purple' : v === 'MOBILE' ? 'green' : 'blue'}>
                        {v}
                      </Tag>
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
                    title: t('channelDevice'),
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
                      d.online ? (
                        <Tag color="success">{tCommon('statusActive')}</Tag>
                      ) : (
                        <Tag>{tCommon('statusInactive')}</Tag>
                      ),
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
    </div>
  )
}
