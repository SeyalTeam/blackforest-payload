'use client'

import React, { useState } from 'react'
import { useFormFields } from '@payloadcms/ui'

interface CollectionCount {
  name: string
  count: number
}

interface DbSectionFieldsConfig {
  title: string
  badgeColor: string
  enabledPath: string
  allowEditPath: string
  uriPath: string
  selectAllReportsPath: string
  selectedReportsPath: string
  selectAllCollectionsPath: string
  selectedCollectionsPath: string
  fallbackUriPath?: string
  showOpenDb2Button?: boolean
}

function maskMongoUriForDisplay(uri: string): string {
  const trimmed = uri.trim()
  if (!trimmed) return ''
  return trimmed.replace(/^(mongodb(?:\+srv)?:\/\/[^:/?#]+:)([^@]+)(@)/i, '$1****$3')
}

const DbRoutingPanel: React.FC<{ config: DbSectionFieldsConfig }> = ({ config }) => {
  const [testing, setTesting] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [dbName, setDbName] = useState<string | null>(null)
  const [collections, setCollections] = useState<CollectionCount[] | null>(null)
  const [showFullUri, setShowFullUri] = useState(false)

  let formEnabled = false
  let formAllowEdit = false
  let formUri = ''
  let formFallbackUri = ''
  let formSelectAllReports = false
  let formSelectedReports: string[] = []
  let formSelectAllCollections = false
  let formSelectedCollections: string[] = []
  let dispatchFn: ((action: { type: 'UPDATE'; path: string; value: unknown }) => void) | null = null

  try {
    const formValues = useFormFields(([fields, dispatch]) => ({
      dispatch,
      enabled: Boolean(fields[config.enabledPath]?.value),
      allowEdit: Boolean(fields[config.allowEditPath]?.value),
      uri: (fields[config.uriPath]?.value as string) || '',
      fallbackUri: config.fallbackUriPath
        ? (fields[config.fallbackUriPath]?.value as string) || ''
        : '',
      selectAllReports: Boolean(fields[config.selectAllReportsPath]?.value),
      selectedReports: Array.isArray(fields[config.selectedReportsPath]?.value)
        ? (fields[config.selectedReportsPath]?.value as string[])
        : [],
      selectAllCollections: Boolean(fields[config.selectAllCollectionsPath]?.value),
      selectedCollections: Array.isArray(fields[config.selectedCollectionsPath]?.value)
        ? (fields[config.selectedCollectionsPath]?.value as string[])
        : [],
    }))
    formEnabled = formValues.enabled
    formAllowEdit = formValues.allowEdit
    formUri = formValues.uri
    formFallbackUri = formValues.fallbackUri
    formSelectAllReports = formValues.selectAllReports
    formSelectedReports = formValues.selectedReports
    formSelectAllCollections = formValues.selectAllCollections
    formSelectedCollections = formValues.selectedCollections
    dispatchFn = formValues.dispatch as any
  } catch {
    // Graceful fallback if rendered outside FormContext
  }

  const effectiveUri = formUri.trim() || formFallbackUri.trim()

  const updateField = (path: string, value: unknown) => {
    if (dispatchFn) {
      dispatchFn({ type: 'UPDATE', path, value })
    }
  }

  const handleToggleEditMode = () => {
    updateField(config.allowEditPath, !formAllowEdit)
  }

  const handleToggleAllReports = () => {
    const nextVal = !formSelectAllReports
    updateField(config.selectAllReportsPath, nextVal)
    if (!nextVal && formSelectedReports.includes('all')) {
      updateField(
        config.selectedReportsPath,
        formSelectedReports.filter((item) => item !== 'all'),
      )
    }
  }

  const handleToggleAllCollections = () => {
    const nextVal = !formSelectAllCollections
    updateField(config.selectAllCollectionsPath, nextVal)
    if (!nextVal && formSelectedCollections.includes('all')) {
      updateField(
        config.selectedCollectionsPath,
        formSelectedCollections.filter((item) => item !== 'all'),
      )
    }
  }

  const handleTestConnection = async () => {
    setTesting(true)
    setStatusMessage(null)
    setErrorMessage(null)
    setDbName(null)
    setCollections(null)

    try {
      const res = await fetch('/api/test-report-second-db', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ secondDbUri: effectiveUri }),
      })

      const data = await res.json()
      if (res.ok && data.success) {
        setDbName(data.dbName || 'unknown')
        setCollections(Array.isArray(data.collections) ? data.collections : [])
        setStatusMessage(
          `Connected successfully to "${data.dbName || 'unknown'}" (${formAllowEdit ? 'Read & Edit mode' : 'Read-Only mode'}).`,
        )
      } else {
        setErrorMessage(data.error || 'Failed to connect to MongoDB.')
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Network/server error while testing connection.')
    } finally {
      setTesting(false)
    }
  }

  const isAllReportsActive = formSelectAllReports || formSelectedReports.includes('all')
  const isAllCollectionsActive =
    formSelectAllCollections || formSelectedCollections.includes('all')
  const individualSelectedCollections = formSelectedCollections.filter((c) => c !== 'all')
  const displayedUri = effectiveUri
    ? showFullUri
      ? effectiveUri
      : maskMongoUriForDisplay(effectiveUri)
    : 'Not configured (enter MongoDB Connection String below)'

  return (
    <div
      style={{
        marginBottom: '16px',
        padding: '14px 16px',
        borderRadius: '8px',
        border: '1px solid var(--theme-elevation-200)',
        backgroundColor: 'var(--theme-elevation-0)',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
        }}
      >
        <div>
          <div style={{ fontWeight: 600, fontSize: '14px', marginBottom: '4px' }}>
            {config.title} ({formAllowEdit ? 'Read & Edit' : 'Read-Only'})
          </div>
          <div style={{ fontSize: '12px', color: 'var(--theme-elevation-650)' }}>
            Status: <strong>{formEnabled ? 'Active' : 'Disabled'}</strong> | Mode:{' '}
            <strong style={{ color: formAllowEdit ? '#047857' : '#b45309' }}>
              {formAllowEdit ? 'Read & Edit' : 'Read-Only'}
            </strong>{' '}
            | Reports:{' '}
            <strong>{isAllReportsActive ? 'All Reports' : formSelectedReports.length}</strong> |{' '}
            Collections:{' '}
            <strong>
              {isAllCollectionsActive ? 'All Collections' : individualSelectedCollections.length}
            </strong>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
          <button
            type="button"
            onClick={handleToggleEditMode}
            style={{
              padding: '8px 14px',
              borderRadius: '6px',
              border: formAllowEdit ? '1px solid #059669' : '1px solid #d97706',
              backgroundColor: formAllowEdit ? '#ecfdf5' : '#fffbeb',
              color: formAllowEdit ? '#065f46' : '#92400e',
              fontWeight: 600,
              fontSize: '13px',
              cursor: 'pointer',
            }}
          >
            {formAllowEdit ? 'Edit Mode: ON (Read & Edit)' : 'Enable Edit Mode (Read & Edit)'}
          </button>

          <button
            type="button"
            onClick={handleToggleAllReports}
            style={{
              padding: '8px 12px',
              borderRadius: '6px',
              border: '1px solid var(--theme-elevation-300)',
              backgroundColor: isAllReportsActive ? '#eff6ff' : 'var(--theme-elevation-0)',
              color: isAllReportsActive ? '#1d4ed8' : 'var(--theme-text)',
              fontWeight: 500,
              fontSize: '12px',
              cursor: 'pointer',
            }}
          >
            {isAllReportsActive ? 'All Reports: ON' : 'Select All Reports'}
          </button>

          <button
            type="button"
            onClick={handleToggleAllCollections}
            style={{
              padding: '8px 12px',
              borderRadius: '6px',
              border: '1px solid var(--theme-elevation-300)',
              backgroundColor: isAllCollectionsActive ? '#eff6ff' : 'var(--theme-elevation-0)',
              color: isAllCollectionsActive ? '#1d4ed8' : 'var(--theme-text)',
              fontWeight: 500,
              fontSize: '12px',
              cursor: 'pointer',
            }}
          >
            {isAllCollectionsActive ? 'All Collections: ON' : 'Select All Collections'}
          </button>

          <button
            type="button"
            onClick={handleTestConnection}
            disabled={testing}
            style={{
              padding: '8px 14px',
              borderRadius: '6px',
              border: 'none',
              backgroundColor: testing ? '#6b7280' : config.badgeColor,
              color: '#ffffff',
              fontWeight: 500,
              fontSize: '13px',
              cursor: testing ? 'not-allowed' : 'pointer',
            }}
          >
            {testing ? 'Testing Connection...' : 'Test Connection'}
          </button>

          {config.showOpenDb2Button && (
            <a
              href="/db2/admin"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                padding: '8px 14px',
                borderRadius: '6px',
                border: '1px solid #0f766e',
                backgroundColor: '#0f766e',
                color: '#ffffff',
                fontWeight: 600,
                fontSize: '13px',
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              Open DB 2 Dashboard ↗
            </a>
          )}
        </div>
      </div>

      {(isAllCollectionsActive || individualSelectedCollections.length > 0) && (
        <div
          style={{
            marginTop: '14px',
            padding: '12px',
            borderRadius: '6px',
            border: '1px solid var(--theme-elevation-200)',
            backgroundColor: 'var(--theme-elevation-50)',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '8px',
              gap: '8px',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ fontSize: '12px', fontWeight: 600 }}>
              Selected Collection URL Mapping
            </div>
            {effectiveUri && (
              <button
                type="button"
                onClick={() => setShowFullUri((prev) => !prev)}
                style={{
                  padding: '3px 8px',
                  fontSize: '11px',
                  borderRadius: '4px',
                  border: '1px solid var(--theme-elevation-300)',
                  backgroundColor: 'var(--theme-elevation-0)',
                  cursor: 'pointer',
                }}
              >
                {showFullUri ? 'Mask Password' : 'Show Full URL'}
              </button>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {isAllCollectionsActive && (
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '8px 10px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--theme-elevation-0)',
                  border: '1px solid var(--theme-elevation-200)',
                  fontSize: '12px',
                }}
              >
                <div>
                  <strong>All Collections (*)</strong>{' '}
                  <span style={{ color: 'var(--theme-elevation-650)' }}>
                    ({formAllowEdit ? 'Read & Edit' : 'Read-Only'})
                  </span>
                </div>
                <code
                  style={{
                    fontSize: '11px',
                    wordBreak: 'break-all',
                    color: effectiveUri ? '#1d4ed8' : '#b45309',
                  }}
                >
                  {displayedUri}
                </code>
              </div>
            )}

            {individualSelectedCollections.map((slug) => (
              <div
                key={slug}
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '8px 10px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--theme-elevation-0)',
                  border: '1px solid var(--theme-elevation-200)',
                  fontSize: '12px',
                }}
              >
                <div>
                  <a
                    href={
                      config.showOpenDb2Button
                        ? `/db2/admin/collections/${slug}`
                        : `/admin/collections/${slug}`
                    }
                    target={config.showOpenDb2Button ? '_blank' : undefined}
                    rel={config.showOpenDb2Button ? 'noopener noreferrer' : undefined}
                    style={{ fontWeight: 600, textDecoration: 'underline' }}
                  >
                    {slug}
                  </a>{' '}
                  <span style={{ color: 'var(--theme-elevation-650)' }}>
                    ({formAllowEdit ? 'Read & Edit' : 'Read-Only'})
                  </span>
                </div>
                <code
                  style={{
                    fontSize: '11px',
                    wordBreak: 'break-all',
                    color: effectiveUri ? '#1d4ed8' : '#b45309',
                  }}
                >
                  {displayedUri}
                </code>
              </div>
            ))}
          </div>
        </div>
      )}

      {statusMessage && (
        <div
          style={{
            marginTop: '12px',
            padding: '10px 12px',
            borderRadius: '6px',
            backgroundColor: '#ecfdf5',
            border: '1px solid #a7f3d0',
            color: '#065f46',
            fontSize: '13px',
          }}
        >
          {statusMessage}
        </div>
      )}

      {errorMessage && (
        <div
          style={{
            marginTop: '12px',
            padding: '10px 12px',
            borderRadius: '6px',
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#991b1b',
            fontSize: '13px',
          }}
        >
          {errorMessage}
        </div>
      )}

      {collections && collections.length > 0 && (
        <div style={{ marginTop: '12px' }}>
          <div
            style={{
              fontSize: '12px',
              fontWeight: 600,
              marginBottom: '6px',
              color: 'var(--theme-elevation-700)',
            }}
          >
            Collections in {dbName}:
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
              gap: '8px',
            }}
          >
            {collections.map((col) => (
              <div
                key={col.name}
                style={{
                  padding: '6px 10px',
                  borderRadius: '6px',
                  border: '1px solid var(--theme-elevation-200)',
                  backgroundColor: 'var(--theme-elevation-50)',
                  fontSize: '12px',
                  display: 'flex',
                  justifyContent: 'space-between',
                }}
              >
                <span>{col.name}</span>
                <strong>{col.count}</strong>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export const ReportDatabaseActions: React.FC = () => (
  <DbRoutingPanel
    config={{
      title: 'Second DB Routing Controls',
      badgeColor: '#2563eb',
      enabledPath: 'enabled',
      allowEditPath: 'allowEdit',
      uriPath: 'secondDbUri',
      selectAllReportsPath: 'selectAllReports',
      selectedReportsPath: 'selectedReports',
      selectAllCollectionsPath: 'selectAllCollections',
      selectedCollectionsPath: 'selectedCollections',
    }}
  />
)

export const CurrentDbActions: React.FC = () => (
  <DbRoutingPanel
    config={{
      title: 'Current DB — MongoDB Read Mode (DB 2 Tab)',
      badgeColor: '#0f766e',
      enabledPath: 'currentDbEnabled',
      allowEditPath: 'currentDbAllowEdit',
      uriPath: 'currentDbUri',
      fallbackUriPath: 'secondDbUri',
      selectAllReportsPath: 'currentDbSelectAllReports',
      selectedReportsPath: 'currentDbSelectedReports',
      selectAllCollectionsPath: 'currentDbSelectAllCollections',
      selectedCollectionsPath: 'currentDbSelectedCollections',
      showOpenDb2Button: true,
    }}
  />
)
