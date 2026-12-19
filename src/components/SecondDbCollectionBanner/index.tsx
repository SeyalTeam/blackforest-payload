import { headers as getHeaders } from 'next/headers'
import type { CollectionConfig, ServerProps } from 'payload'
import {
  getReportDatabaseSettings,
  isCollectionRoutedToSecondDb,
  isDb2TabRequest,
  maskMongoUri,
  resolveEffectiveRoutingConfig,
} from '../../utilities/reportSecondDb'

interface SecondDbCollectionBannerProps extends Partial<ServerProps> {
  collectionSlug?: string
  collectionConfig?: CollectionConfig
}

const SecondDbCollectionBanner = async ({
  collectionSlug,
  collectionConfig,
  payload,
}: SecondDbCollectionBannerProps) => {
  const resolvedSlug = collectionSlug || collectionConfig?.slug
  if (!payload || !resolvedSlug) return null

  let isDb2Tab = false
  try {
    const hdrs = await getHeaders()
    isDb2Tab = isDb2TabRequest(hdrs)
  } catch {
    isDb2Tab = false
  }

  const settings = await getReportDatabaseSettings(payload)
  if (!isCollectionRoutedToSecondDb(settings, resolvedSlug, null, isDb2Tab)) {
    return null
  }

  const cfg = resolveEffectiveRoutingConfig(settings, isDb2Tab)
  const displayUri = maskMongoUri(cfg.uri)
  const modeLabel = cfg.allowEdit ? 'Read & Edit' : 'Read-Only'
  const settingsHref = isDb2Tab
    ? '/db2/admin/globals/report-database-settings'
    : '/admin/globals/report-database-settings'

  return (
    <div
      style={{
        margin: '0 0 14px 0',
        padding: '10px 14px',
        borderRadius: '8px',
        border: cfg.allowEdit ? '1px solid #a7f3d0' : '1px solid #bfdbfe',
        backgroundColor: cfg.allowEdit ? '#ecfdf5' : '#eff6ff',
        color: cfg.allowEdit ? '#065f46' : '#1e40af',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '10px',
        fontSize: '13px',
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
        <strong>{isDb2Tab ? 'DB 2 Tab Active' : 'Second DB Active'}</strong>
        <span>•</span>
        <span>
          Collection: <code>{resolvedSlug}</code>
        </span>
        <span>•</span>
        <span>
          Mode: <strong>{modeLabel}</strong>
        </span>
        <span>•</span>
        <span>
          URL: <code style={{ wordBreak: 'break-all' }}>{displayUri}</code>
        </span>
      </div>
      <a
        href={settingsHref}
        style={{
          fontSize: '12px',
          fontWeight: 600,
          textDecoration: 'underline',
          color: 'inherit',
        }}
      >
        Report Database Settings
      </a>
    </div>
  )
}

export default SecondDbCollectionBanner
