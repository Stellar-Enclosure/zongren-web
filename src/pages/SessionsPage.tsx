import { ReloadOutlined, SearchOutlined } from '@ant-design/icons'
import {
  PageTemplate,
  useT,
  WorkspaceActionBar,
  WorkspaceTable,
  type WorkspaceTableColumn,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { App as AntdApp, Button, Card, Input, Space, Switch, Tag, Typography } from 'antd'
import { useMemo, useState } from 'react'
import {
  fetchAdminSessions,
  revokeAdminSession,
  type AdminSessionDto,
} from '../api/zongrenApi'
import { useAuth } from '../auth/AuthContext'
import { useZongrenLocale } from '../i18n/locale'

function formatUtc(iso: string | null | undefined, locale: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(locale)
}

export function SessionsPage() {
  const tCommon = useT('common')
  const t = useT('zongren.sessions')
  const { locale } = useZongrenLocale()
  const { canRevokeSession } = useAuth()
  const { message } = AntdApp.useApp()
  const queryClient = useQueryClient()

  const [emailInput, setEmailInput] = useState('')
  const [email, setEmail] = useState('')
  const [appCodeInput, setAppCodeInput] = useState('')
  const [appCode, setAppCode] = useState('')
  const [activeOnly, setActiveOnly] = useState(true)

  const sessionsQuery = useQuery({
    queryKey: ['zongren', 'sessions', locale, email, appCode, activeOnly],
    queryFn: ({ signal }) =>
      fetchAdminSessions(
        {
          email: email || undefined,
          appCode: appCode || undefined,
          activeOnly,
        },
        signal,
      ),
  })

  const revokeMutation = useMutation({
    mutationFn: (sessionId: string) => revokeAdminSession(sessionId),
    onSuccess: () => {
      void message.success(t('revokeSuccess'))
      void queryClient.invalidateQueries({ queryKey: ['zongren', 'sessions'] })
      void queryClient.invalidateQueries({ queryKey: ['zongren', 'overview'] })
      void queryClient.invalidateQueries({ queryKey: ['zongren', 'customer-detail'] })
    },
    onError: (err: unknown) => {
      void message.error(err instanceof Error ? err.message : 'Revoke session failed')
    },
  })

  const columns = useMemo<readonly WorkspaceTableColumn<AdminSessionDto>[]>(
    () => [
      {
        title: t('colSessionId'),
        dataIndex: 'sessionId',
        key: 'sessionId',
        width: 170,
        code: true,
        ellipsisTooltip: true,
      },
      {
        title: t('colEmail'),
        dataIndex: 'email',
        key: 'email',
        width: 220,
        strong: true,
      },
      {
        title: t('colAppChannel'),
        key: 'appChannel',
        width: 170,
        render: (_v, rec) => (
          <Space size={4}>
            <Tag color="geekblue">{rec.appCode}</Tag>
            <Tag color="cyan">{rec.channel}</Tag>
          </Space>
        ),
      },
      {
        title: t('colDevice'),
        key: 'device',
        width: 220,
        render: (_v, rec) => (
          <div>
            <Typography.Text code>{rec.deviceId}</Typography.Text>
            {rec.deviceName && (
              <div style={{ fontSize: 12, color: '#64748b' }}>{rec.deviceName}</div>
            )}
          </div>
        ),
      },
      {
        title: t('colPlatformIp'),
        key: 'platformIp',
        width: 170,
        render: (_v, rec) => (
          <div>
            <div>{rec.platform || '—'}</div>
            <div style={{ fontSize: 12, color: '#64748b' }}>{rec.ipAddress || '—'}</div>
          </div>
        ),
      },
      {
        title: t('colState'),
        key: 'online',
        width: 150,
        render: (_v, rec) =>
          rec.online ? (
            <Tag color="success">{t('stateOnline')}</Tag>
          ) : (
            <Tag color="default">
              {t('stateRevoked')} {rec.revokedReason ? `(${rec.revokedReason})` : ''}
            </Tag>
          ),
      },
      {
        title: t('colLastActive'),
        dataIndex: 'lastActiveAt',
        key: 'lastActiveAt',
        width: 180,
        render: (val: string) => formatUtc(val, locale),
      },
      {
        title: tCommon('actions'),
        key: 'actions',
        isAction: true,
        width: 130,
        render: (_v, rec) =>
          rec.online && canRevokeSession ? (
            <WorkspaceActionBar>
              <Button
                type="link"
                danger
                size="small"
                data-permission="zongren:session:revoke"
                data-testid={`revoke-session-${rec.sessionId}`}
                loading={revokeMutation.isPending}
                onClick={() => revokeMutation.mutate(rec.sessionId)}
              >
                {t('forceRevoke')}
              </Button>
            </WorkspaceActionBar>
          ) : null,
      },
    ],
    [canRevokeSession, locale, revokeMutation, t, tCommon],
  )

  const handleSearch = () => {
    setEmail(emailInput.trim())
    setAppCode(appCodeInput.trim())
  }

  const handleReset = () => {
    setEmailInput('')
    setEmail('')
    setAppCodeInput('')
    setAppCode('')
    setActiveOnly(true)
  }

  return (
    <PageTemplate
      title={t('title')}
      subtitle={t('subtitle')}
      extra={
        <Button
          icon={<ReloadOutlined />}
          onClick={() => void sessionsQuery.refetch()}
          loading={sessionsQuery.isFetching}
        >
          {tCommon('refresh')}
        </Button>
      }
      pageState={{
        loading: sessionsQuery.isLoading,
        error: sessionsQuery.error,
        empty: false,
        onRetry: () => void sessionsQuery.refetch(),
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <Card size="small">
          <Space wrap>
            <Input
              allowClear
              style={{ width: 220 }}
              placeholder={t('emailPlaceholder')}
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              onPressEnter={handleSearch}
            />
            <Input
              allowClear
              style={{ width: 220 }}
              placeholder={t('appCodePlaceholder')}
              value={appCodeInput}
              onChange={(e) => setAppCodeInput(e.target.value)}
              onPressEnter={handleSearch}
            />
            <Space size={6}>
              <span>{t('activeOnlyLabel')}</span>
              <Switch checked={activeOnly} onChange={setActiveOnly} />
            </Space>
            <Button type="primary" icon={<SearchOutlined />} onClick={handleSearch}>
              {tCommon('search')}
            </Button>
            <Button onClick={handleReset}>{tCommon('reset')}</Button>
          </Space>
        </Card>

        <Card size="small" styles={{ body: { padding: 0 } }}>
          <WorkspaceTable<AdminSessionDto>
            rowKey="sessionId"
            columns={columns}
            dataSource={[...(sessionsQuery.data ?? [])]}
            loading={sessionsQuery.isFetching}
            locale={{ emptyText: t('emptySessions') }}
            scrollCacheKey="zongren-sessions-table"
          />
        </Card>
      </div>
    </PageTemplate>
  )
}
