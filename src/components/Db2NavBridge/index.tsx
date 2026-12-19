'use client'

import React, { useEffect, useState } from 'react'

const DB2_PREFIX = '/db2'

function toDb2Href(href: string): string | null {
  if (!href) return null
  if (href.startsWith(DB2_PREFIX)) return null
  if (href === '/admin' || href.startsWith('/admin/') || href.startsWith('/admin?')) {
    return `${DB2_PREFIX}${href}`
  }
  return null
}

function toDb1Href(href: string): string {
  if (href.startsWith(`${DB2_PREFIX}/admin`)) {
    return href.slice(DB2_PREFIX.length) || '/admin'
  }
  return href
}

const Db2NavBridge: React.FC = () => {
  const [isDb2Tab, setIsDb2Tab] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const inDb2 =
      window.location.pathname === DB2_PREFIX || window.location.pathname.startsWith(`${DB2_PREFIX}/`)
    setIsDb2Tab(inDb2)

    const syncSidebarLinks = () => {
      // 1. Always make the "DB 2" Settings menu item open /db2/admin in a new tab
      const db2MenuLinks = document.querySelectorAll<HTMLAnchorElement>(
        "a[href*='globals/db2-dashboard']",
      )
      db2MenuLinks.forEach((link) => {
        if (link.dataset.bfDb2External === '1') return
        link.href = '/db2/admin'
        link.target = '_blank'
        link.rel = 'noopener noreferrer'
        link.dataset.bfDb2External = '1'
      })

      // 2. Inside the DB 2 tab, rewrite internal /admin links to /db2/admin so navigation stays in DB 2
      if (inDb2) {
        const adminLinks = document.querySelectorAll<HTMLAnchorElement>('a[href]')
        adminLinks.forEach((link) => {
          if (link.dataset.bfDb1Link === '1' || link.dataset.bfDb2External === '1') return
          const rawHref = link.getAttribute('href') || ''
          const rewritten = toDb2Href(rawHref)
          if (rewritten) {
            link.setAttribute('href', rewritten)
          }
        })
      }
    }

    syncSidebarLinks()

    const observer = new MutationObserver(() => {
      syncSidebarLinks()
    })
    observer.observe(document.body, { childList: true, subtree: true })

    // Patch fetch & history inside the DB 2 tab so API calls & client pushes stay scoped to DB 2
    let origFetch: typeof window.fetch | null = null
    let origPushState: typeof window.history.pushState | null = null
    let origReplaceState: typeof window.history.replaceState | null = null
    let onClickCapture: ((e: MouseEvent) => void) | null = null

    if (inDb2) {
      origFetch = window.fetch.bind(window)
      window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
        const urlStr =
          typeof input === 'string'
            ? input
            : input instanceof URL
              ? input.pathname + input.search
              : input.url
        const isApiCall =
          urlStr.startsWith('/api/') ||
          urlStr.startsWith('/db2/api/') ||
          urlStr.startsWith('/admin') ||
          urlStr.startsWith('/db2/admin')

        if (!isApiCall) {
          return origFetch!(input, init)
        }

        const headers = new Headers(
          init?.headers || (input instanceof Request ? input.headers : undefined),
        )
        if (!headers.has('x-bf-db-mode')) {
          headers.set('x-bf-db-mode', 'db2')
        }
        return origFetch!(input, { ...init, headers })
      }

      origPushState = window.history.pushState.bind(window.history)
      origReplaceState = window.history.replaceState.bind(window.history)

      window.history.pushState = (data: any, unused: string, url?: string | URL | null) => {
        if (typeof url === 'string') {
          const rewritten = toDb2Href(url)
          return origPushState!(data, unused, rewritten || url)
        }
        return origPushState!(data, unused, url)
      }

      window.history.replaceState = (data: any, unused: string, url?: string | URL | null) => {
        if (typeof url === 'string') {
          const rewritten = toDb2Href(url)
          return origReplaceState!(data, unused, rewritten || url)
        }
        return origReplaceState!(data, unused, url)
      }

      onClickCapture = (e: MouseEvent) => {
        const target = e.target as HTMLElement | null
        const anchor = target?.closest('a') as HTMLAnchorElement | null
        if (!anchor) return
        if (anchor.dataset.bfDb1Link === '1') return
        if (anchor.href && anchor.href.includes('globals/db2-dashboard')) {
          e.preventDefault()
          window.open('/db2/admin', '_blank', 'noopener,noreferrer')
          return
        }
        const rawHref = anchor.getAttribute('href') || ''
        const rewritten = toDb2Href(rawHref)
        if (rewritten) {
          anchor.setAttribute('href', rewritten)
        }
      }
      document.addEventListener('click', onClickCapture, true)
    }

    return () => {
      observer.disconnect()
      if (origFetch) window.fetch = origFetch
      if (origPushState) window.history.pushState = origPushState
      if (origReplaceState) window.history.replaceState = origReplaceState
      if (onClickCapture) document.removeEventListener('click', onClickCapture, true)
    }
  }, [])

  if (!isDb2Tab) return null

  const db1Href =
    typeof window !== 'undefined' ? toDb1Href(window.location.pathname + window.location.search) : '/admin'

  return (
    <div
      style={{
        margin: '0 0 10px 0',
        padding: '8px 10px',
        borderRadius: '8px',
        backgroundColor: '#0f766e',
        color: '#ffffff',
        fontSize: '12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '6px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
        <strong>DB 2 Dashboard Tab</strong>
        <span
          style={{
            padding: '2px 6px',
            borderRadius: '999px',
            backgroundColor: 'rgba(255,255,255,0.2)',
            fontSize: '10px',
            fontWeight: 700,
          }}
        >
          DB 2
        </span>
      </div>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', fontSize: '11px' }}>
        <a
          href={db1Href}
          target="_blank"
          rel="noopener noreferrer"
          data-bf-db1-link="1"
          style={{ color: '#ccfbf1', textDecoration: 'underline', fontWeight: 600 }}
        >
          Open DB 1 Tab ↗
        </a>
        <a
          href="/db2/admin/globals/report-database-settings"
          style={{ color: '#ffffff', textDecoration: 'underline' }}
        >
          DB Settings
        </a>
      </div>
    </div>
  )
}

export default Db2NavBridge
