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
      'Configure Second DB routing for reports/collections and Current DB (MongoDB Read/Edit Mode) for the separate DB 2 dashboard tab.',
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
      type: 'collapsible',
      label: 'Second DB Routing Controls',
      admin: {
        initCollapsed: false,
        className: 'bf-db-box bf-db-box--second',
        description:
          'Routes selected reports and collections in the main dashboard to the Second DB.',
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
    },
    {
      type: 'collapsible',
      label: 'Current DB (MongoDB Read Mode — DB 2 Tab)',
      admin: {
        initCollapsed: false,
        className: 'bf-db-box bf-db-box--current',
        description:
          'Configure another MongoDB connection string for the DB 2 menu item (opens in a new tab at /db2/admin so you can view & edit both DB 1 and DB 2 simultaneously).',
      },
      fields: [
        {
          type: 'ui',
          name: 'currentDbActions',
          admin: {
            components: {
              Field: '/components/ReportDatabaseActions/index.tsx#CurrentDbActions',
            },
          },
        },
        {
          type: 'row',
          fields: [
            {
              name: 'currentDbEnabled',
              type: 'checkbox',
              label: 'Enable DB 2 Dashboard (MongoDB Read Mode)',
              defaultValue: true,
              admin: {
                width: '50%',
                description:
                  'When enabled, opening the DB 2 menu item shows the Payload dashboard connected to the MongoDB URL below in a new tab.',
              },
            },
            {
              name: 'currentDbAllowEdit',
              type: 'checkbox',
              label: 'Allow Read & Edit in DB 2 Tab (Edit Mode)',
              defaultValue: false,
              admin: {
                width: '50%',
                description:
                  'Unchecked = Read-Only in DB 2 tab. Checked = Allows Read & Edit (create, update, delete) inside the DB 2 tab.',
              },
            },
          ],
        },
        {
          name: 'currentDbUri',
          type: 'text',
          label: 'DB 2 MongoDB Connection String (MongoDB Read/Edit Mode)',
          required: false,
          admin: {
            placeholder: 'mongodb+srv://user:pass@cluster.mongodb.net/another_db',
            description:
              'MongoDB connection string opened when you click DB 2 in Settings (falls back to Second DB URI above if left blank).',
          },
        },
        {
          type: 'row',
          fields: [
            {
              name: 'currentDbSelectAllReports',
              type: 'checkbox',
              label: 'Select All Reports (DB 2 Tab)',
              defaultValue: true,
              admin: {
                width: '100%',
                description:
                  'When checked, every report inside the DB 2 tab reads from the DB 2 MongoDB connection string.',
              },
            },
          ],
        },
        {
          name: 'currentDbSelectedReports',
          type: 'select',
          hasMany: true,
          label: 'Select Reports to Show Data in DB 2 Tab',
          required: false,
          options: REPORT_SELECT_OPTIONS,
          admin: {
            description:
              'Choose "All Reports (Select All)" or specific reports for the DB 2 tab.',
          },
        },
        {
          type: 'row',
          fields: [
            {
              name: 'currentDbSelectAllCollections',
              type: 'checkbox',
              label: 'Select All Collections (DB 2 Tab)',
              defaultValue: true,
              admin: {
                width: '100%',
                description:
                  'When checked, all collections inside the DB 2 tab load from the DB 2 MongoDB connection string.',
              },
            },
          ],
        },
        {
          name: 'currentDbSelectedCollections',
          type: 'select',
          hasMany: true,
          label: 'Select Collections (Individual or All) in DB 2 Tab',
          required: false,
          options: [{ label: 'All Collections (Select All)', value: 'all' }],
          admin: {
            description:
              'Choose "All Collections (Select All)" or individual collections to show in the DB 2 tab.',
          },
        },
      ],
    },
  ],
}

/**
 * Dynamically populates all registered Payload collections into ReportDatabaseSettings
 * so individual or all collections can be selected in both Second DB and Current DB boxes.
 */
export function syncReportDatabaseCollectionOptions(
  collections: { slug: string; labels?: { singular?: string; plural?: string } }[],
): void {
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

  const nextOptions = [{ label: 'All Collections (Select All)', value: 'all' }, ...sortedOptions]

  const findSelectField = (fields: any[], targetName: string): any => {
    for (const f of fields || []) {
      if (f && 'name' in f && f.name === targetName) return f
      if (f && Array.isArray(f.fields)) {
        const nested = findSelectField(f.fields, targetName)
        if (nested) return nested
      }
    }
    return undefined
  }

  for (const fieldName of ['selectedCollections', 'currentDbSelectedCollections']) {
    const field = findSelectField(ReportDatabaseSettings.fields as any[], fieldName)
    if (field) {
      field.options = nextOptions
    }
  }
}
