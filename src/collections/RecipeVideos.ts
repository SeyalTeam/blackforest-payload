import type { CollectionAfterReadHook, CollectionConfig } from 'payload'

const RECIPE_VIDEO_STORAGE_PREFIX = 'blackforest/uploads/recipe-videos'

const addPublicURL: CollectionAfterReadHook = ({ doc }) => {
  const publicURL = process.env.NEXT_PUBLIC_S3_PUBLIC_URL || process.env.S3_PUBLIC_URL

  if (!publicURL || !doc?.filename) {
    return doc
  }

  const cleanURL = publicURL.endsWith('/') ? publicURL.slice(0, -1) : publicURL
  const cleanPrefix = RECIPE_VIDEO_STORAGE_PREFIX.replace(/^\/+|\/+$/g, '')
  const cleanFilename = doc.filename.replace(/^\/+/, '')
  const key = cleanFilename.startsWith(`${cleanPrefix}/`)
    ? cleanFilename
    : `${cleanPrefix}/${cleanFilename}`

  doc.url = `${cleanURL}/${key}`.replace(/([^:]\/)\/+/g, '$1')
  return doc
}

export const RecipeVideos: CollectionConfig = {
  slug: 'recipe-videos',
  admin: {
    group: 'Inventory',
    useAsTitle: 'filename',
    defaultColumns: ['filename', 'title', 'durationLabel', 'createdAt'],
  },
  access: {
    read: () => true,
    create: ({ req: { user } }) => Boolean(user),
    update: ({ req: { user } }) => Boolean(user),
    delete: ({ req: { user } }) =>
      user?.role === 'superadmin' || user?.role === 'admin',
  },
  hooks: {
    afterRead: [addPublicURL],
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      required: false,
    },
    {
      name: 'durationLabel',
      type: 'text',
      required: false,
    },
  ],
  upload: {
    staticDir: 'uploads',
    mimeTypes: ['video/*', 'image/*'],
  },
  timestamps: true,
}

export default RecipeVideos
