import { PlusOutlined, ReloadOutlined } from '@ant-design/icons'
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
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  Tag,
  Typography,
} from 'antd'
import { useCallback, useMemo, useState } from 'react'
import {
  createAdminClientApp,
  fetchAdminClientApps,
  updateAdminClientApp,
  type ClientAppDto,
  type SaveClientAppPayload,
} from '../api/zongrenApi'
import { useZongrenLocale } from '../i18n/locale'

export function ClientAppsPage() {
  const tCommon = useT('common')
  const t = useT('zongren.clients')
  const { locale, isEn } = useZongrenLocale()
  const { message } = AntdApp.useApp()
  const queryClient = useQueryClient()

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

  const columns = useMemo<readonly WorkspaceTableColumn<ClientAppDto>[]>(
    () => [
      {
        title: t('colAppCode'),
        dataIndex: 'appCode',
        key: 'appCode',
        width: 140,
        render: (val: string) => <Tag color="geekblue">{val}</Tag>,
      },
      {
        title: t('colClientId'),
        dataIndex: 'clientId',
        key: 'clientId',
        width: 200,
        code: true,
      },
      {
        title: t('colAppName'),
        key: 'appName',
        width: 240,
        render: (_v, rec) => (
          <div>
            <Typography.Text strong>{isEn ? rec.appNameEn : rec.appNameZh}</Typography.Text>
            <div style={{ fontSize: 12, color: '#64748b' }}>
              {isEn ? rec.appNameZh : rec.appNameEn}
            </div>
          </div>
        ),
      },
      {
        title: t('colRedirectUris'),
        dataIndex: 'redirectUris',
        key: 'redirectUris',
        width: 280,
        mono: true,
        ellipsisTooltip: true,
      },
      {
        title: t('colChannels'),
        dataIndex: 'allowedChannels',
        key: 'allowedChannels',
        width: 170,
        render: (val: string) => (
          <Space size={4} wrap>
            {val
              .split(',')
              .filter(Boolean)
              .map((ch) => (
                <Tag key={ch}>{ch.trim()}</Tag>
              ))}
          </Space>
        ),
      },
      {
        title: t('colMaxDevices'),
        dataIndex: 'defaultMaxDevices',
        key: 'defaultMaxDevices',
        width: 130,
      },
      {
        title: t('colTokenTtl'),
        key: 'tokenTtl',
        width: 160,
        render: (_v, rec) => `${rec.accessTtlSec}s / ${Math.round(rec.refreshTtlSec / 86400)}d`,
      },
      {
        title: t('colStatus'),
        dataIndex: 'status',
        key: 'status',
        width: 110,
        render: (val: string) =>
          val === 'ACTIVE' ? (
            <Tag color="success">{tCommon('statusActive')}</Tag>
          ) : (
            <Tag>{tCommon('statusInactive')}</Tag>
          ),
      },
      {
        title: tCommon('actions'),
        key: 'actions',
        isAction: true,
        width: 100,
        render: (_v, rec) => (
          <WorkspaceActionBar>
            <Button
              type="link"
              size="small"
              data-testid={`edit-client-app-${rec.id}`}
              onClick={() => openEditModal(rec)}
            >
              {t('editBtn')}
            </Button>
          </WorkspaceActionBar>
        ),
      },
    ],
    [isEn, openEditModal, t, tCommon],
  )

  const handleSubmit = async () => {
    const values = await form.validateFields()
    saveMutation.mutate(values)
  }

  return (
    <PageTemplate
      title={t('title')}
      subtitle={t('subtitle')}
      extra={
        <Space>
          <Button
            icon={<ReloadOutlined />}
            onClick={() => void appsQuery.refetch()}
            loading={appsQuery.isFetching}
          >
            {tCommon('refresh')}
          </Button>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            data-testid="create-client-app-btn"
            onClick={openCreateModal}
          >
            {t('createApp')}
          </Button>
        </Space>
      }
      pageState={{
        loading: appsQuery.isLoading,
        error: appsQuery.error,
        empty: false,
        onRetry: () => void appsQuery.refetch(),
      }}
    >
      <Card size="small" styles={{ body: { padding: 0 } }}>
        <WorkspaceTable<ClientAppDto>
          rowKey="id"
          columns={columns}
          dataSource={[...(appsQuery.data ?? [])]}
          loading={appsQuery.isFetching}
          locale={{ emptyText: t('emptyClients') }}
          scrollCacheKey="zongren-client-apps-table"
        />
      </Card>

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
            <Select
              options={[
                { label: tCommon('statusActive'), value: 'ACTIVE' },
                { label: tCommon('statusInactive'), value: 'DISABLED' },
              ]}
            />
          </Form.Item>
          <Form.Item name="clientType" hidden>
            <Input />
          </Form.Item>
        </Form>
      </Modal>
    </PageTemplate>
  )
}
