import {
  DEFAULT_WORKSPACE_PAGE_SIZE,
  DEFAULT_WORKSPACE_PAGE_SIZE_OPTIONS,
  useT,
  WorkspaceEllipsisText,
  WorkspaceList,
  WorkspaceTable,
  type WorkspaceTableColumn,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { App as AntdApp, Button, Input, Select, Tag } from 'antd'
import { useMemo, useState } from 'react'
import {
  fetchAdminSessions,
  revokeAdminSession,
  type AdminSessionDto,
} from '../api/zongrenApi'
import { useAuth } from '../auth/AuthContext'
import { useZongrenLocale } from '../i18n/locale'

const CHANNEL_OPTIONS = [
  { label: 'desktop', value: 'desktop' },
  { label: 'web', value: 'web' },
  { label: 'mobile', value: 'mobile' },
] as const

function formatUtc(iso: string | null | undefined, locale: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(locale)
}

export function SessionsPage() {
  const tCommon = useT('common')
  const t = useT('zongren.sessions')
  const { locale, isEn } = useZongrenLocale()
  const { canRevokeSession } = useAuth()
  const { message } = AntdApp.useApp()
  const queryClient = useQueryClient()

  const [emailInput, setEmailInput] = useState('')
  const [email, setEmail] = useState('')
  const [appCodeInput, setAppCodeInput] = useState('')
  const [appCode, setAppCode] = useState('')
  const [activeOnly, setActiveOnly] = useState(true)
  const [channelFilter, setChannelFilter] = useState('')
  const [pageNo, setPageNo] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_WORKSPACE_PAGE_SIZE)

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

  const stateFilterOptions = useMemo(
    () => [
      { label: t('stateOnline'), value: 'ONLINE' },
      { label: t('stateRevoked'), value: 'REVOKED' },
    ],
    [t],
  )

  const filteredSessions = useMemo(() => {
    return (sessionsQuery.data ?? []).filter((rec) => {
      if (channelFilter && rec.channel.toLowerCase() !== channelFilter) return false
      return true
    })
  }, [channelFilter, sessionsQuery.data])

  const onlineCount = useMemo(
    () => filteredSessions.filter((rec) => rec.online).length,
    [filteredSessions],
  )

  const pagedSessions = useMemo(() => {
    const start = (pageNo - 1) * pageSize
    return filteredSessions.slice(start, start + pageSize)
  }, [filteredSessions, pageNo, pageSize])

  const columns = useMemo<readonly WorkspaceTableColumn<AdminSessionDto>[]>(
    () => [
      {
        title: t('colSessionId'),
        dataIndex: 'sessionId',
        key: 'sessionId',
        fieldType: 'text',
        width: 165,
        code: true,
        ellipsisTooltip: true,
      },
      {
        title: t('colEmail'),
        dataIndex: 'email',
        key: 'email',
        fieldType: 'text',
        width: 215,
        strong: true,
      },
      {
        title: t('colAppCode'),
        dataIndex: 'appCode',
        key: 'appCode',
        fieldType: 'text',
        width: 130,
        render: (val: string) => (
          <Tag color="geekblue" style={{ margin: 0 }}>
            {val}
          </Tag>
        ),
      },
      {
        title: t('colChannel'),
        dataIndex: 'channel',
        key: 'channel',
        fieldType: 'enum',
        filterOptions: [...CHANNEL_OPTIONS],
        width: 100,
        render: (val: string) => (
          <Tag color="cyan" style={{ margin: 0 }}>
            {val}
          </Tag>
        ),
      },
      {
        title: t('colDeviceId'),
        dataIndex: 'deviceId',
        key: 'deviceId',
        fieldType: 'text',
        width: 165,
        code: true,
      },
      {
        title: t('colDeviceName'),
        dataIndex: 'deviceName',
        key: 'deviceName',
        fieldType: 'text',
        width: 165,
      },
      {
        title: t('colPlatform'),
        dataIndex: 'platform',
        key: 'platform',
        fieldType: 'text',
        width: 120,
      },
      {
        title: t('colIp'),
        dataIndex: 'ipAddress',
        key: 'ipAddress',
        fieldType: 'text',
        width: 130,
        mono: true,
      },
      {
        title: t('colState'),
        key: 'online',
        fieldType: 'enum',
        filterOptions: stateFilterOptions,
        filterValue: (rec) => (rec.online ? 'ONLINE' : 'REVOKED'),
        sortValue: (rec) => (rec.online ? 1 : 0),
        width: 150,
        render: (_v, rec) =>
          rec.online ? (
            <Tag color="success" style={{ margin: 0 }}>
              {t('stateOnline')}
            </Tag>
          ) : (
            <Tag color="default" style={{ margin: 0 }}>
              {rec.revokedReason ? `${t('stateRevoked')} (${rec.revokedReason})` : t('stateRevoked')}
            </Tag>
          ),
      },
      {
        title: t('colLastActive'),
        dataIndex: 'lastActiveAt',
        key: 'lastActiveAt',
        fieldType: 'datetime',
        width: 175,
        render: (val: string) => <WorkspaceEllipsisText value={formatUtc(val, locale)} mono />,
      },
      {
        title: t('colLoginAt'),
        dataIndex: 'loginAt',
        key: 'loginAt',
        fieldType: 'datetime',
        width: 175,
        render: (val: string) => <WorkspaceEllipsisText value={formatUtc(val, locale)} mono />,
      },
      {
        title: tCommon('actions'),
        key: 'actions',
        isAction: true,
        width: 115,
        render: (_v, rec) =>
          rec.online && canRevokeSession ? (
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
          ) : null,
      },
    ],
    [canRevokeSession, locale, revokeMutation, stateFilterOptions, t, tCommon],
  )

  const handleSearch = () => {
    setEmail(emailInput.trim())
    setAppCode(appCodeInput.trim())
    setPageNo(1)
  }

  const handleReset = () => {
    setEmailInput('')
    setEmail('')
    setAppCodeInput('')
    setAppCode('')
    setActiveOnly(true)
    setChannelFilter('')
    setPageNo(1)
  }

  return (
    <div className="zr-list-page">
      <WorkspaceList
        ariaLabel={t('title')}
        preserveTableOnEmpty
        search={{
          fields: [
            {
              key: 'email',
              label: t('emailPlaceholder'),
              control: (
                <Input
                  allowClear
                  style={{ width: '100%' }}
                  placeholder={isEn ? 'Enter' : '请输入'}
                  aria-label={t('emailPlaceholder')}
                  value={emailInput}
                  onChange={(e) => {
                    const v = e.target.value
                    setEmailInput(v)
                    if (!v) {
                      setEmail('')
                      setPageNo(1)
                    }
                  }}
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
            {
              key: 'state',
              label: t('stateFilter'),
              control: (
                <Select
                  style={{ width: '100%' }}
                  aria-label={t('stateFilter')}
                  value={activeOnly ? 'ONLINE' : 'ALL'}
                  onChange={(val) => {
                    setActiveOnly(val === 'ONLINE')
                    setPageNo(1)
                  }}
                  options={[
                    { label: t('activeOnlyOption'), value: 'ONLINE' },
                    { label: t('allSessionsOption'), value: 'ALL' },
                  ]}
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
          loading: sessionsQuery.isFetching,
          searchLabel: tCommon('search'),
          resetLabel: tCommon('reset'),
          onSearch: handleSearch,
          onReset: handleReset,
        }}
        onRefresh={() => sessionsQuery.refetch()}
        refreshLabel={tCommon('refresh')}
        footer={
          <span>
            {tCommon('totalPrefix')}{' '}
            <strong>{filteredSessions.length.toLocaleString(locale)}</strong> {tCommon('itemsUnit')} ·{' '}
            {t('summaryOnline')}{' '}
            <strong style={{ color: '#16a34a' }}>{onlineCount.toLocaleString(locale)}</strong>
          </span>
        }
        pageState={{
          loading: sessionsQuery.isLoading,
          error: sessionsQuery.error ?? null,
          empty: false,
          onRetry: () => void sessionsQuery.refetch(),
        }}
        pagination={{
          mode: 'page',
          current: pageNo,
          pageSize,
          total: filteredSessions.length,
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
          <WorkspaceTable<AdminSessionDto>
            rowKey="sessionId"
            columns={columns}
            dataSource={pagedSessions}
            loading={sessionsQuery.isFetching}
            locale={{ emptyText: t('emptySessions') }}
            scrollCacheKey="zongren-sessions-table"
          />
        }
      />
    </div>
  )
}
