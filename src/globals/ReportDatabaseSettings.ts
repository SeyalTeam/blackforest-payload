import type { GlobalConfig } from 'payload'
import {
  invalidateReportDatabaseSettingsCache,
  REPORT_SELECT_OPTIONS,
} from '../utilities/reportSecondDb'

export const ReportDatabaseSettings: GlobalConfig = {
  slug: 'report-database-settings',
  label: 'Report Database Settings',
  admin: {
    group: 'Settings',
    description:
      'Second DB routing for reports, Message Chat, and collections: enter a Second DB MongoDB connection string, choose individual or all reports/collections, and toggle Read-Only vs Read & Edit mode.',
  },
  access: {
    read: () => true,
    update: ({ req }) => req.user?.role === 'superadmin' || !req.user?.role,
  },
  hooks: {
    afterChange: [
      ({ doc }) => {
        invalidateReportDatabaseSettingsCache()
        return doc
      },
    ],
  },
  fields: [
    {
      type: 'ui',
      name: 'reportDbActions',
      admin: {
        components: {
          Field: '/components/ReportDatabaseActions/index.tsx#ReportDatabaseActions',
        },
      },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'enabled',
          type: 'checkbox',
          label: 'Enable Second DB Routing',
          defaultValue: false,
          admin: {
            width: '50%',
            description:
              'When enabled, selected reports and collections load data from the Second DB. Unselected items continue using the primary DB.',
          },
        },
        {
          name: 'allowEdit',
          type: 'checkbox',
          label: 'Allow Read & Edit (Edit Mode)',
          defaultValue: false,
          admin: {
            width: '50%',
            description:
              'Unchecked = Read-Only (edits blocked). Checked = Allows Read & Edit (create, update, delete) on the Second DB for selected reports and collections.',
          },
        },
      ],
    },
    {
      name: 'secondDbUri',
      type: 'text',
      label: 'Second DB MongoDB Connection String',
      required: false,
      admin: {
        placeholder: 'mongodb+srv://user:pass@cluster.mongodb.net/second_db',
        description:
          'MongoDB URI of the second database used for selected reports and collections.',
      },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'selectAllReports',
          type: 'checkbox',
          label: 'Select All Reports (Includes Message Chat & All Reports)',
          defaultValue: false,
          admin: {
            width: '100%',
            description:
              'When checked, every report (including All Report, GST, Chef, Message Chat, Bill Summary, etc.) routes to the Second DB.',
          },
        },
      ],
    },
    {
      name: 'selectedReports',
      type: 'select',
      hasMany: true,
      label: 'Select Reports to Show Data From Second DB',
      required: false,
      options: REPORT_SELECT_OPTIONS,
      admin: {
        description:
          'Choose "All Reports (Select All)" or specific reports (including Message Chat, GST Report, Chef Report, All Report, etc.).',
      },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'selectAllCollections',
          type: 'checkbox',
          label: 'Select All Collections',
          defaultValue: false,
          admin: {
            width: '100%',
            description:
              'When checked, all collections route to the Second DB (read-only unless Allow Read & Edit is enabled).',
          },
        },
      ],
    },
    {
      name: 'selectedCollections',
      type: 'select',
      hasMany: true,
      label: 'Select Collections (Individual or All)',
      required: false,
      options: [{ label: 'All Collections (Select All)', value: 'all' }],
      admin: {
        description:
          'Choose "All Collections (Select All)" or individual collections. Selected collections route to and display the Second DB URL.',
      },
    },
  ],
}

/**
 * Dynamically populates all registered Payload collections into ReportDatabaseSettings
 * so individual or all collections can be selected without manual option sync.
 */
export function syncReportDatabaseCollectionOptions(
  collections: { slug: string; labels?: { singular?: string; plural?: string } }[],
): void {
  const collectionsField = ReportDatabaseSettings.fields?.find(
    (f) => 'name' in f && f.name === 'selectedCollections',
  ) as { options?: Array<{ label: string; value: string }> } | undefined

  if (!collectionsField) return

  const toLabel = (slug: string) =>
    slug
      .split('-')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ')

  const map = new Map<string, string>()
  for (const col of collections) {
    if (!col?.slug || col.slug === 'idempotency-keys') continue
    const label =
      (typeof col.labels?.plural === 'string' && col.labels.plural) ||
      (typeof col.labels?.singular === 'string' && col.labels.singular) ||
      toLabel(col.slug)
    map.set(col.slug, `${label} (${col.slug})`)
  }

  const sortedOptions = Array.from(map.entries())
    .map(([value, label]) => ({ label, value }))
    .sort((a, b) => a.label.localeCompare(b.label))

  collectionsField.options = [
    { label: 'All Collections (Select All)', value: 'all' },
    ...sortedOptions,
  ]
}
