import { PlusOutlined } from '@ant-design/icons'
import {
  DEFAULT_WORKSPACE_PAGE_SIZE,
  DEFAULT_WORKSPACE_PAGE_SIZE_OPTIONS,
  useT,
  WorkspaceEllipsisText,
  WorkspaceList,
  WorkspaceOverflowTags,
  WorkspaceTable,
  type WorkspaceTableColumn,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  App as AntdApp,
  Button,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  Tag,
} from 'antd'
import { useCallback, useMemo, useState } from 'react'
import {
  createAdminClientApp,
  fetchAdminClientApps,
  updateAdminClientApp,
  type ClientAppDto,
  type SaveClientAppPayload,
} from '../api/zongrenApi'
import { useAuth } from '../auth/AuthContext'
import { useZongrenLocale } from '../i18n/locale'

const CHANNEL_OPTIONS = [
  { label: 'desktop', value: 'desktop' },
  { label: 'web', value: 'web' },
  { label: 'mobile', value: 'mobile' },
] as const

function formatUtcTimestamp(iso: string | null | undefined, locale: string): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString(locale)
}

export function ClientAppsPage() {
  const tCommon = useT('common')
  const t = useT('zongren.clients')
  const { locale, isEn } = useZongrenLocale()
  const { canWriteClientApp } = useAuth()
  const { message } = AntdApp.useApp()
  const queryClient = useQueryClient()

  const [keywordInput, setKeywordInput] = useState('')
  const [keyword, setKeyword] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [channelFilter, setChannelFilter] = useState('')
  const [pageNo, setPageNo] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_WORKSPACE_PAGE_SIZE)

  const [modalOpen, setModalOpen] = useState(false)
  const [editingApp, setEditingApp] = useState<ClientAppDto | null>(null)
  const [form] = Form.useForm<SaveClientAppPayload>()

  const appsQuery = useQuery({
    queryKey: ['zongren', 'client-apps', locale],
    queryFn: ({ signal }) => fetchAdminClientApps(signal),
  })

  const saveMutation = useMutation({
    mutationFn: (payload: SaveClientAppPayload) =>
      editingApp ? updateAdminClientApp(editingApp.id, payload) : createAdminClientApp(payload),
    onSuccess: () => {
      void message.success(t('saveSuccess'))
      setModalOpen(false)
      setEditingApp(null)
      void queryClient.invalidateQueries({ queryKey: ['zongren', 'client-apps'] })
      void queryClient.invalidateQueries({ queryKey: ['zongren', 'overview'] })
    },
    onError: (err: unknown) => {
      void message.error(err instanceof Error ? err.message : 'Save client app failed')
    },
  })

  const openCreateModal = () => {
    setEditingApp(null)
    form.setFieldsValue({
      appCode: '',
      clientId: '',
      appNameZh: '',
      appNameEn: '',
      clientType: 'PUBLIC_PKCE',
      redirectUris: 'http://127.0.0.1,http://localhost',
      allowedChannels: 'desktop,web,mobile',
      defaultMaxDevices: 2,
      accessTtlSec: 1800,
      refreshTtlSec: 2592000,
      status: 'ACTIVE',
    })
    setModalOpen(true)
  }

  const openEditModal = useCallback(
    (app: ClientAppDto) => {
      setEditingApp(app)
      form.setFieldsValue({
        appCode: app.appCode,
        clientId: app.clientId,
        appNameZh: app.appNameZh,
        appNameEn: app.appNameEn,
        clientType: app.clientType,
        redirectUris: app.redirectUris,
        allowedChannels: app.allowedChannels,
        defaultMaxDevices: app.defaultMaxDevices,
        accessTtlSec: app.accessTtlSec,
        refreshTtlSec: app.refreshTtlSec,
        status: app.status,
      })
      setModalOpen(true)
    },
    [form],
  )

  const statusFilterOptions = useMemo(
    () => [
      { label: tCommon('statusActive'), value: 'ACTIVE' },
      { label: tCommon('statusInactive'), value: 'DISABLED' },
    ],
    [tCommon],
  )

  const filteredApps = useMemo(() => {
    const needle = keyword.trim().toLowerCase()
    return (appsQuery.data ?? []).filter((app) => {
      if (statusFilter && app.status !== statusFilter) return false
      if (channelFilter) {
        const channels = app.allowedChannels
          .split(',')
          .map((c) => c.trim().toLowerCase())
          .filter(Boolean)
        if (!channels.includes(channelFilter)) return false
      }
      if (needle) {
        const hay = `${app.appCode} ${app.clientId} ${app.appNameZh} ${app.appNameEn}`.toLowerCase()
        if (!hay.includes(needle)) return false
      }
      return true
    })
  }, [appsQuery.data, channelFilter, keyword, statusFilter])

  const activeCount = useMemo(
    () => filteredApps.filter((app) => app.status === 'ACTIVE').length,
    [filteredApps],
  )

  const pagedApps = useMemo(() => {
    const start = (pageNo - 1) * pageSize
    return filteredApps.slice(start, start + pageSize)
  }, [filteredApps, pageNo, pageSize])

  const columns = useMemo<readonly WorkspaceTableColumn<ClientAppDto>[]>(
    () => [
      {
        title: t('colAppCode'),
        dataIndex: 'appCode',
        key: 'appCode',
        fieldType: 'text',
        width: 135,
        render: (val: string) => (
          <Tag color="geekblue" style={{ margin: 0 }}>
            {val}
          </Tag>
        ),
      },
      {
        title: t('colClientId'),
        dataIndex: 'clientId',
        key: 'clientId',
        fieldType: 'text',
        width: 195,
        code: true,
      },
      {
        title: t('colAppName'),
        key: 'appName',
        fieldType: 'text',
        width: 220,
        filterValue: (rec) => `${rec.appNameZh} ${rec.appNameEn}`,
        sortValue: (rec) => (isEn ? rec.appNameEn : rec.appNameZh),
        render: (_v, rec) => (
          <WorkspaceEllipsisText value={isEn ? rec.appNameEn : rec.appNameZh} strong />
        ),
      },
      {
        title: t('colClientType'),
        dataIndex: 'clientType',
        key: 'clientType',
        fieldType: 'enum',
        width: 130,
        render: (val: string) => <Tag style={{ margin: 0 }}>{val}</Tag>,
      },
      {
        title: t('colRedirectUris'),
        dataIndex: 'redirectUris',
        key: 'redirectUris',
        fieldType: 'text',
        width: 260,
        mono: true,
        ellipsisTooltip: true,
      },
      {
        title: t('colChannels'),
        dataIndex: 'allowedChannels',
        key: 'allowedChannels',
        fieldType: 'text',
        width: 180,
        render: (val: string) => (
          <WorkspaceOverflowTags
            maxVisible={3}
            items={val
              .split(',')
              .map((ch) => ch.trim())
              .filter(Boolean)
              .map((ch) => ({ key: ch, label: ch, color: 'cyan' }))}
          />
        ),
      },
      {
        title: t('colMaxDevices'),
        dataIndex: 'defaultMaxDevices',
        key: 'defaultMaxDevices',
        fieldType: 'number',
        align: 'right',
        width: 105,
      },
      {
        title: t('colTokenTtl'),
        key: 'tokenTtl',
        fieldType: 'number',
        sortValue: (rec) => rec.accessTtlSec,
        filterValue: (rec) => rec.accessTtlSec,
        width: 145,
        render: (_v, rec) => (
          <WorkspaceEllipsisText
            value={`${rec.accessTtlSec}s / ${Math.round(rec.refreshTtlSec / 86400)}d`}
            mono
          />
        ),
      },
      {
        title: t('colStatus'),
        dataIndex: 'status',
        key: 'status',
        fieldType: 'enum',
        filterOptions: statusFilterOptions,
        width: 100,
        render: (val: string) =>
          val === 'ACTIVE' ? (
            <Tag color="success" style={{ margin: 0 }}>
              {tCommon('statusActive')}
            </Tag>
          ) : (
            <Tag style={{ margin: 0 }}>{tCommon('statusInactive')}</Tag>
          ),
      },
      {
        title: t('colUpdatedAt'),
        dataIndex: 'updatedAt',
        key: 'updatedAt',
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
        width: 90,
        render: (_v, rec) =>
          canWriteClientApp ? (
            <Button
              type="link"
              size="small"
              data-permission="zongren:client:write"
              data-testid={`edit-client-app-${rec.id}`}
              onClick={() => openEditModal(rec)}
            >
              {t('editBtn')}
            </Button>
          ) : null,
      },
    ],
    [canWriteClientApp, isEn, locale, openEditModal, statusFilterOptions, t, tCommon],
  )

  const handleSearch = () => {
    setKeyword(keywordInput.trim())
    setPageNo(1)
  }

  const handleReset = () => {
    setKeywordInput('')
    setKeyword('')
    setStatusFilter('')
    setChannelFilter('')
    setPageNo(1)
  }

  const handleSubmit = async () => {
    const values = await form.validateFields()
    saveMutation.mutate(values)
  }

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
              key: 'channel',
              label: t('channelFilter'),
              control: (
                <Select
                  allowClear
                  style={{ width: '100%' }}
                  placeholder={isEn ? 'Select' : '请选择'}
                  aria-label={t('channelFilter')}
                  value={channelFilter || undefined}
                  onChange={(val) => {
                    setChannelFilter(val ?? '')
                    setPageNo(1)
                  }}
                  options={[...CHANNEL_OPTIONS]}
                />
              ),
            },
          ],
          loading: appsQuery.isFetching,
          searchLabel: tCommon('search'),
          resetLabel: tCommon('reset'),
          onSearch: handleSearch,
          onReset: handleReset,
        }}
        onRefresh={() => appsQuery.refetch()}
        refreshLabel={tCommon('refresh')}
        actions={
          canWriteClientApp ? (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              data-permission="zongren:client:write"
              data-testid="create-client-app-btn"
              onClick={openCreateModal}
            >
              {t('createApp')}
            </Button>
          ) : null
        }
        footer={
          <span>
            {tCommon('totalPrefix')}{' '}
            <strong>{filteredApps.length.toLocaleString(locale)}</strong> {tCommon('itemsUnit')} ·{' '}
            {t('summaryActive')}{' '}
            <strong style={{ color: '#16a34a' }}>{activeCount.toLocaleString(locale)}</strong>
          </span>
        }
        pageState={{
          loading: appsQuery.isLoading,
          error: appsQuery.error ?? null,
          empty: false,
          onRetry: () => void appsQuery.refetch(),
        }}
        pagination={{
          mode: 'page',
          current: pageNo,
          pageSize,
          total: filteredApps.length,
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
          <WorkspaceTable<ClientAppDto>
            rowKey="id"
            columns={columns}
            dataSource={pagedApps}
            loading={appsQuery.isFetching}
            locale={{ emptyText: t('emptyClients') }}
            scrollCacheKey="zongren-client-apps-table"
          />
        }
      />

      <Modal
        open={modalOpen}
        title={editingApp ? t('editApp') : t('createApp')}
        onCancel={() => setModalOpen(false)}
        onOk={() => void handleSubmit()}
        confirmLoading={saveMutation.isPending}
        okText={tCommon('save')}
        cancelText={tCommon('cancel')}
        destroyOnHidden
      >
        <Form form={form} layout="vertical">
          <Form.Item name="appCode" label={t('fieldAppCode')} rules={[{ required: true }]}>
            <Input placeholder="smart-reader" />
          </Form.Item>
          <Form.Item name="clientId" label={t('fieldClientId')} rules={[{ required: true }]}>
            <Input placeholder="smart-reader-desktop" />
          </Form.Item>
          <Form.Item name="appNameZh" label={t('fieldNameZh')} rules={[{ required: true }]}>
            <Input placeholder="Smart Reader 智能学术阅读器" />
          </Form.Item>
          <Form.Item name="appNameEn" label={t('fieldNameEn')} rules={[{ required: true }]}>
            <Input placeholder="Smart Reader AI PDF Research Reader" />
          </Form.Item>
          <Form.Item name="redirectUris" label={t('fieldRedirectUris')} rules={[{ required: true }]}>
            <Input.TextArea
              rows={2}
              placeholder="http://127.0.0.1,http://localhost,smartreader://auth/callback"
            />
          </Form.Item>
          <Form.Item name="allowedChannels" label={t('fieldChannels')}>
            <Input placeholder="desktop,web,mobile" />
          </Form.Item>
          <Space size={16}>
            <Form.Item name="defaultMaxDevices" label={t('fieldMaxDevices')}>
              <InputNumber min={1} max={50} />
            </Form.Item>
            <Form.Item name="accessTtlSec" label={t('fieldAccessTtl')}>
              <InputNumber min={60} max={86400} />
            </Form.Item>
            <Form.Item name="refreshTtlSec" label={t('fieldRefreshTtl')}>
              <InputNumber min={300} max={7776000} />
            </Form.Item>
          </Space>
          <Form.Item name="status" label={t('fieldStatus')}>
            <Select options={statusFilterOptions} />
          </Form.Item>
          <Form.Item name="clientType" hidden>
            <Input />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
