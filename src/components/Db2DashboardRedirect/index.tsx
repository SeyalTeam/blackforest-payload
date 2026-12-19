'use client'

import React, { useEffect } from 'react'
import { Gutter } from '@payloadcms/ui'

const Db2DashboardRedirect: React.FC = () => {
  useEffect(() => {
    if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/db2')) {
      window.open('/db2/admin', '_blank', 'noopener,noreferrer')
    }
  }, [])

  return (
    <Gutter>
      <div
        style={{
          marginTop: '32px',
          padding: '24px',
          borderRadius: '10px',
          border: '1px solid var(--theme-elevation-200)',
          backgroundColor: 'var(--theme-elevation-50)',
          maxWidth: '640px',
        }}
      >
        <h2 style={{ margin: '0 0 8px 0', fontSize: '20px', fontWeight: 700 }}>
          DB 2 Dashboard (New Tab)
        </h2>
        <p style={{ margin: '0 0 16px 0', fontSize: '14px', color: 'var(--theme-elevation-700)' }}>
          The DB 2 Payload dashboard opens in a separate tab at <code>/db2/admin</code> using the
          connection string configured under <strong>Report Database Settings → Current DB</strong>,
          so you can monitor DB 1 and DB 2 side by side.
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
          <a
            href="/db2/admin"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              padding: '10px 18px',
              borderRadius: '6px',
              backgroundColor: '#0f766e',
              color: '#ffffff',
              fontWeight: 600,
              fontSize: '14px',
              textDecoration: 'none',
            }}
          >
            Open DB 2 Dashboard in New Tab ↗
          </a>
          <a
            href="/admin/globals/report-database-settings"
            style={{
              padding: '10px 18px',
              borderRadius: '6px',
              border: '1px solid var(--theme-elevation-300)',
              backgroundColor: 'var(--theme-elevation-0)',
              color: 'var(--theme-text)',
              fontWeight: 500,
              fontSize: '14px',
              textDecoration: 'none',
            }}
          >
            Configure Report Database Settings
          </a>
        </div>
      </div>
    </Gutter>
  )
}

export default Db2DashboardRedirect
