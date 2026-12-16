import type { CollectionConfig, ServerProps } from 'payload'
import {
  getReportDatabaseSettings,
  isCollectionRoutedToSecondDb,
  maskMongoUri,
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

  const settings = await getReportDatabaseSettings(payload)
  if (!isCollectionRoutedToSecondDb(settings, resolvedSlug)) {
    return null
  }

  const displayUri = maskMongoUri(settings.secondDbUri)
  const modeLabel = settings.allowEdit ? 'Read & Edit' : 'Read-Only'

  return (
    <div
      style={{
        margin: '0 0 14px 0',
        padding: '10px 14px',
        borderRadius: '8px',
        border: settings.allowEdit ? '1px solid #a7f3d0' : '1px solid #bfdbfe',
        backgroundColor: settings.allowEdit ? '#ecfdf5' : '#eff6ff',
        color: settings.allowEdit ? '#065f46' : '#1e40af',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '10px',
        fontSize: '13px',
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
        <strong>Second DB Active</strong>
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
        href="/admin/globals/report-database-settings"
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
