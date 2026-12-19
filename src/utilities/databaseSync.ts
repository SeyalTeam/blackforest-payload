import { MongoClient } from 'mongodb'
import type { Payload } from 'payload'

export interface SyncOptions {
  sourceDbUri: string
  targetDbUri?: string
  collections: string[]
  syncMode?: 'insert_only' | 'upsert'
  syncMedia?: boolean
}

export interface CollectionSyncStat {
  sourceCount: number // DB 2 count
  targetCountBefore: number // DB 1 count before sync
  inserted: number // Newly added or updated in DB 1
  updated?: number // Existing DB 1 records updated (upsert)
  skipped: number // Already existed in DB 1 (untouched / preserved)
  conflicts?: number // Unique-index E11000 conflicts skipped without aborting batch
  targetCountAfter: number // DB 1 count after sync
  matchedCollection?: string
  errors?: string
}

export interface SyncResult {
  success: boolean
  message: string
  details: Record<string, CollectionSyncStat>
  timestamp: string
}

const SYNC_BATCH_SIZE = 500

const BILLING_STATUS_RANK: Record<string, number> = {
  pending: 1,
  ordered: 2,
  confirmed: 3,
  prepared: 4,
  delivered: 5,
  completed: 6,
  settled: 7,
  cancelled: 8,
}

const STOCK_ITEM_STATUS_RANK: Record<string, number> = {
  ordered: 1,
  sending: 2,
  confirmed: 3,
  picked: 4,
  received: 5,
  cancelled: 6,
}

function toTimestampMs(value: unknown): number {
  if (!value) return 0
  const ms = new Date(value as string | number | Date).getTime()
  return Number.isFinite(ms) ? ms : 0
}

function isNonPendingStep(step: unknown): boolean {
  if (!step || typeof step !== 'object') return false
  const status = (step as Record<string, unknown>).status
  return typeof status === 'string' && status !== 'pending' && status.length > 0
}

function mergeVerificationGroup(
  sourceVer: Record<string, any> | undefined,
  targetVer: Record<string, any> | undefined,
): Record<string, any> | undefined {
  if (!targetVer && !sourceVer) return undefined
  if (!targetVer) return sourceVer
  if (!sourceVer) return targetVer

  const merged: Record<string, any> = { ...sourceVer }
  const steps = ['accountant', 'manager', 'watcher'] as const

  for (const step of steps) {
    const srcStep = sourceVer[step]
    const tgtStep = targetVer[step]
    if (isNonPendingStep(tgtStep) && !isNonPendingStep(srcStep)) {
      merged[step] = tgtStep
    }
  }

  const statuses = steps.map((s) => merged[s]?.status || 'pending')
  if (statuses.some((s) => s === 'rejected')) {
    merged.overallStatus = 'rejected'
  } else if (statuses.every((s) => s === 'verified' || s === 'skipped')) {
    merged.overallStatus = 'verified'
  } else if (statuses.some((s) => s === 'verified' || s === 'skipped')) {
    merged.overallStatus = 'partially_verified'
  } else if (targetVer.overallStatus && targetVer.overallStatus !== 'pending') {
    merged.overallStatus = targetVer.overallStatus
  }

  return merged
}

/**
 * Computes the merged document to write into Target DB (DB 1) during smart upsert.
 * Returns null if Target DB already holds the authoritative/up-to-date state and should not be overwritten.
 */
export function mergeDocumentForUpsert(
  collectionSlug: string,
  sourceDoc: Record<string, any>,
  targetDoc: Record<string, any> | undefined,
): Record<string, any> | null {
  if (!targetDoc) return sourceDoc

  const srcUpdated = toTimestampMs(sourceDoc.updatedAt)
  const tgtUpdated = toTimestampMs(targetDoc.updatedAt)

  // 1. Dealer Billings (Other Products) & Raw Material Billings:
  // Never downgrade Paid -> Pending or overwrite higher paidAmount recorded in Target DB.
  if (collectionSlug === 'dealer-billings' || collectionSlug === 'raw-material-billings') {
    const merged: Record<string, any> = { ...sourceDoc }
    const srcPaidAmt = Number(sourceDoc.paidAmount || 0)
    const tgtPaidAmt = Number(targetDoc.paidAmount || 0)
    const srcPaid = sourceDoc.status === 'paid'
    const tgtPaid = targetDoc.status === 'paid'

    const targetHasMorePayment =
      (tgtPaid && !srcPaid && sourceDoc.status !== 'cancelled') ||
      (tgtPaidAmt > srcPaidAmt && sourceDoc.status !== 'cancelled')

    if (targetHasMorePayment) {
      merged.status = targetDoc.status
      merged.paidAmount = targetDoc.paidAmount
      if (Array.isArray(targetDoc.payments)) {
        merged.payments = targetDoc.payments
      }
      if (targetDoc.plannedPaymentDate && !sourceDoc.plannedPaymentDate) {
        merged.plannedPaymentDate = targetDoc.plannedPaymentDate
      }
    } else if (
      srcPaid &&
      tgtPaid &&
      srcPaidAmt === tgtPaidAmt &&
      Array.isArray(targetDoc.payments) &&
      (!Array.isArray(sourceDoc.payments) || targetDoc.payments.length > sourceDoc.payments.length)
    ) {
      merged.payments = targetDoc.payments
    }

    const mergedVer = mergeVerificationGroup(sourceDoc.verification, targetDoc.verification)
    if (mergedVer) merged.verification = mergedVer

    if (tgtUpdated > srcUpdated && !srcPaid && tgtPaid) {
      merged.updatedAt = targetDoc.updatedAt
    }

    return merged
  }

  // 2. Billings: never regress settled/cancelled -> ordered/completed when target is newer/higher.
  if (collectionSlug === 'billings') {
    const srcRank = BILLING_STATUS_RANK[String(sourceDoc.status || '')] || 0
    const tgtRank = BILLING_STATUS_RANK[String(targetDoc.status || '')] || 0

    if (tgtRank > srcRank && tgtUpdated > srcUpdated) {
      return null
    }

    const merged: Record<string, any> = { ...sourceDoc }

    if (tgtRank > srcRank && srcUpdated === tgtUpdated) {
      merged.status = targetDoc.status
      if (targetDoc.paymentMethod && !sourceDoc.paymentMethod) {
        merged.paymentMethod = targetDoc.paymentMethod
      }
    }

    if (
      targetDoc.verificationStatus &&
      targetDoc.verificationStatus !== 'pending' &&
      (!sourceDoc.verificationStatus || sourceDoc.verificationStatus === 'pending')
    ) {
      merged.verificationStatus = targetDoc.verificationStatus
    }
    if (targetDoc.transactionId && !sourceDoc.transactionId) {
      merged.transactionId = targetDoc.transactionId
    }
    const mergedVer = mergeVerificationGroup(sourceDoc.verification, targetDoc.verification)
    if (mergedVer) merged.verification = mergedVer

    return merged
  }

  // 3. Stock Orders: sync newer status/items, merge item-level progress & verification.
  if (collectionSlug === 'stock-orders') {
    if (tgtUpdated > srcUpdated) {
      const mergedVer = mergeVerificationGroup(sourceDoc.verification, targetDoc.verification)
      if (!mergedVer || JSON.stringify(mergedVer) === JSON.stringify(targetDoc.verification)) {
        return null
      }
      return { ...targetDoc, verification: mergedVer }
    }

    const merged: Record<string, any> = { ...sourceDoc }
    if (Array.isArray(sourceDoc.items) && Array.isArray(targetDoc.items)) {
      const tgtItemMap = new Map<string, Record<string, any>>()
      for (const item of targetDoc.items) {
        const key = String(item?.id || item?._id || '')
        if (key) tgtItemMap.set(key, item)
      }
      merged.items = sourceDoc.items.map((srcItem: Record<string, any>) => {
        const key = String(srcItem?.id || srcItem?._id || '')
        const tgtItem = key ? tgtItemMap.get(key) : undefined
        if (!tgtItem) return srcItem
        const sRank = STOCK_ITEM_STATUS_RANK[String(srcItem.status || '')] || 0
        const tRank = STOCK_ITEM_STATUS_RANK[String(tgtItem.status || '')] || 0
        if (tRank > sRank && tgtUpdated >= srcUpdated) {
          return { ...srcItem, status: tgtItem.status }
        }
        return srcItem
      })
    }

    const mergedVer = mergeVerificationGroup(sourceDoc.verification, targetDoc.verification)
    if (mergedVer) merged.verification = mergedVer
    return merged
  }

  // 4. General collections (expenses, closing-entries, return-order, etc.)
  if (tgtUpdated > srcUpdated) {
    return null
  }

  const merged: Record<string, any> = { ...sourceDoc }
  if (sourceDoc.verification || targetDoc.verification) {
    const mergedVer = mergeVerificationGroup(sourceDoc.verification, targetDoc.verification)
    if (mergedVer) merged.verification = mergedVer
  }
  return merged
}

function summarizeBulkWriteError(err: any): {
  inserted: number
  modified: number
  conflicts: number
  nonDuplicateErrors: string[]
  conflictSamples: string[]
} {
  const result = err?.result || {}
  const inserted =
    Number(result.insertedCount || 0) + Number(result.upsertedCount || 0)
  const modified = Number(result.modifiedCount || 0)
  const writeErrors: any[] = Array.isArray(err?.writeErrors) ? err.writeErrors : []

  let conflicts = 0
  const conflictSamples: string[] = []
  const nonDuplicateErrors: string[] = []

  for (const we of writeErrors) {
    const code = we?.code ?? we?.err?.code
    const msg = String(we?.errmsg || we?.err?.errmsg || we?.message || '')
    if (code === 11000 || msg.includes('E11000')) {
      conflicts++
      if (conflictSamples.length < 3) {
        const keyMatch = msg.match(/dup key:\s*(\{[^}]+\})/)
        conflictSamples.push(keyMatch ? keyMatch[1] : msg.slice(0, 120))
      }
    } else if (msg && nonDuplicateErrors.length < 3) {
      nonDuplicateErrors.push(msg.slice(0, 160))
    }
  }

  return { inserted, modified, conflicts, nonDuplicateErrors, conflictSamples }
}

export function resolveCollectionName(availableNames: string[], slug: string): string {
  if (availableNames.includes(slug)) return slug

  const lowerSlug = slug.toLowerCase()
  let match = availableNames.find((n) => n.toLowerCase() === lowerSlug)
  if (match) return match

  const normSlug = lowerSlug.replace(/[-_]/g, '')
  match = availableNames.find((n) => n.toLowerCase().replace(/[-_]/g, '') === normSlug)
  if (match) return match

  // Plural checks (e.g. attendance -> attendances, company -> companies)
  const pluralForms = [
    normSlug + 's',
    normSlug + 'es',
    normSlug.replace(/y$/, 'ies'),
    lowerSlug + 's',
    lowerSlug + 'es',
  ]
  match = availableNames.find(
    (n) =>
      pluralForms.includes(n.toLowerCase().replace(/[-_]/g, '')) ||
      pluralForms.includes(n.toLowerCase()),
  )
  if (match) return match

  // Singular checks (e.g. raw-materials -> raw-material, categories -> category)
  const singularForms = [
    normSlug.replace(/s$/, ''),
    normSlug.replace(/es$/, ''),
    normSlug.replace(/ies$/, 'y'),
  ]
  match = availableNames.find(
    (n) =>
      singularForms.includes(n.toLowerCase().replace(/[-_]/g, '')) ||
      singularForms.includes(n.toLowerCase()),
  )
  if (match) return match

  return slug
}

function getDatabaseInstance(client: MongoClient, uri: string) {
  try {
    const withoutProtocol = uri.replace(/^mongodb(\+srv)?:\/\//, '')
    const pathAndQuery = withoutProtocol.split('/')[1]
    if (pathAndQuery) {
      const dbName = pathAndQuery.split('?')[0]
      if (dbName && dbName.trim()) {
        return client.db(dbName.trim())
      }
    }
  } catch {}
  return client.db()
}

export async function getDatabaseCollectionCounts(
  payload: Payload,
  sourceDbUri?: string,
  targetDbUri?: string,
  customCollections?: string[],
): Promise<{
  success: boolean
  counts: Record<string, { db2Count: number; db1Count: number; matchedCollection?: string }>
  sourceDbName?: string
  targetDbName?: string
  error?: string
}> {
  const settings = await payload.findGlobal({ slug: 'database-sync-settings' as any })
  const srcUri = sourceDbUri || (settings as any)?.sourceDbUri
  const tgtUri =
    targetDbUri ||
    (settings as any)?.targetDbUri ||
    process.env.DATABASE_URI ||
    process.env.MONGODB_URI

  if (!srcUri || !tgtUri) {
    return {
      success: false,
      counts: {},
      error: 'Please enter both DB 2 and DB 1 URLs to inspect collection counts.',
    }
  }

  const collections: string[] =
    (customCollections && customCollections.length > 0 ? customCollections : null) ||
    (settings as any)?.collections || [
      'attendance',
      'raw-materials',
      'raw-material-categories',
      'products',
      'categories',
      'dealers',
      'media',
    ]

  let sourceClient: MongoClient | null = null
  let targetClient: MongoClient | null = null
  const counts: Record<string, { db2Count: number; db1Count: number; matchedCollection?: string }> = {}

  try {
    sourceClient = new MongoClient(srcUri, { connectTimeoutMS: 10000 })
    targetClient = new MongoClient(tgtUri, { connectTimeoutMS: 10000 })

    await Promise.all([sourceClient.connect(), targetClient.connect()])

    const sourceDb = getDatabaseInstance(sourceClient, srcUri)
    const targetDb = getDatabaseInstance(targetClient, tgtUri)

    const [srcList, tgtList] = await Promise.all([
      sourceDb.listCollections().toArray(),
      targetDb.listCollections().toArray(),
    ])

    const srcColls = srcList.map((c) => c.name)
    const tgtColls = tgtList.map((c) => c.name)

    for (const slug of collections) {
      const srcName = resolveCollectionName(srcColls, slug)
      const tgtName = resolveCollectionName(tgtColls, slug)

      const [db2Count, db1Count] = await Promise.all([
        sourceDb.collection(srcName).countDocuments().catch(() => 0),
        targetDb.collection(tgtName).countDocuments().catch(() => 0),
      ])

      counts[slug] = {
        db2Count,
        db1Count,
        matchedCollection: srcName !== slug ? srcName : undefined,
      }
    }

    return {
      success: true,
      counts,
      sourceDbName: sourceDb.databaseName,
      targetDbName: targetDb.databaseName,
    }
  } catch (err: any) {
    return { success: false, counts: {}, error: err?.message || String(err) }
  } finally {
    if (sourceClient) await sourceClient.close().catch(() => {})
    if (targetClient) await targetClient.close().catch(() => {})
  }
}

export async function executeDatabaseSync(
  payload: Payload,
  customOptions?: Partial<SyncOptions>,
): Promise<SyncResult> {
  const settings = await payload.findGlobal({
    slug: 'database-sync-settings' as any,
  })

  const sourceDbUri = customOptions?.sourceDbUri || (settings as any)?.sourceDbUri
  const targetDbUri =
    customOptions?.targetDbUri ||
    (settings as any)?.targetDbUri ||
    process.env.DATABASE_URI ||
    process.env.MONGODB_URI

  const collections: string[] =
    customOptions?.collections || (settings as any)?.collections || []
  const syncMode = customOptions?.syncMode || (settings as any)?.syncMode || 'upsert'
  const syncMedia =
    customOptions?.syncMedia ?? ((settings as any)?.syncMedia !== false)

  if (!sourceDbUri) {
    const errorMsg = 'Source Database URI (DB 2) is not configured in Settings.'
    await updateSyncStatus(payload, 'failed', errorMsg)
    return {
      success: false,
      message: errorMsg,
      details: {},
      timestamp: new Date().toISOString(),
    }
  }

  if (!targetDbUri) {
    const errorMsg = 'Target Database URI (DB 1) is not configured or resolved.'
    await updateSyncStatus(payload, 'failed', errorMsg)
    return {
      success: false,
      message: errorMsg,
      details: {},
      timestamp: new Date().toISOString(),
    }
  }

  if (!collections || collections.length === 0) {
    const errorMsg = 'No collections selected for synchronization.'
    await updateSyncStatus(payload, 'idle', errorMsg)
    return {
      success: true,
      message: errorMsg,
      details: {},
      timestamp: new Date().toISOString(),
    }
  }

  await updateSyncStatus(payload, 'in_progress', 'Syncing in progress...')

  let sourceClient: MongoClient | null = null
  let targetClient: MongoClient | null = null
  const details: SyncResult['details'] = {}

  try {
    sourceClient = new MongoClient(sourceDbUri, { connectTimeoutMS: 15000 })
    targetClient = new MongoClient(targetDbUri, { connectTimeoutMS: 15000 })

    await Promise.all([sourceClient.connect(), targetClient.connect()])

    const sourceDb = getDatabaseInstance(sourceClient, sourceDbUri)
    const targetDb = getDatabaseInstance(targetClient, targetDbUri)

    const [sourceCollsList, targetCollsList] = await Promise.all([
      sourceDb.listCollections().toArray(),
      targetDb.listCollections().toArray(),
    ])

    const sourceCollNames = sourceCollsList.map((c) => c.name)
    const targetCollNames = targetCollsList.map((c) => c.name)

    const collectionsToProcess = [...collections]
    if (syncMedia && !collectionsToProcess.includes('media')) {
      collectionsToProcess.push('media')
    }

    const referencedMediaIds = new Set<string>()

    for (const slug of collectionsToProcess) {
      const sourceColName = resolveCollectionName(sourceCollNames, slug)
      const targetColName = resolveCollectionName(targetCollNames, slug)

      const sourceCollection = sourceDb.collection(sourceColName)
      const targetCollection = targetDb.collection(targetColName)

      try {
        const [targetCountBefore, sourceCount] = await Promise.all([
          targetCollection.countDocuments().catch(() => 0),
          sourceCollection.countDocuments().catch(() => 0),
        ])

        let inserted = 0
        let updated = 0
        let skipped = 0
        let conflicts = 0
        const conflictSamples: string[] = []
        const fatalErrors: string[] = []

        const cursor = sourceCollection.find({}).batchSize(SYNC_BATCH_SIZE)
        let batch: Record<string, any>[] = []

        const processBatch = async (docs: Record<string, any>[]) => {
          if (docs.length === 0) return

          if (syncMedia && slug !== 'media') {
            for (const doc of docs) {
              extractMediaIds(doc, referencedMediaIds)
            }
          }

          const batchIds = docs.map((d) => d._id)

          if (syncMode === 'insert_only') {
            const existingInTarget = await targetCollection
              .find({ _id: { $in: batchIds } }, { projection: { _id: 1 } })
              .toArray()

            const existingIdSet = new Set(existingInTarget.map((d) => String(d._id)))
            const docsToInsert = docs.filter((d) => !existingIdSet.has(String(d._id)))
            skipped += docs.length - docsToInsert.length

            if (docsToInsert.length > 0) {
              try {
                const res = await targetCollection.insertMany(docsToInsert, { ordered: false })
                inserted += res.insertedCount ?? docsToInsert.length
              } catch (bulkErr: any) {
                if (bulkErr?.code === 11000 || bulkErr?.name === 'MongoBulkWriteError' || bulkErr?.writeErrors) {
                  const summary = summarizeBulkWriteError(bulkErr)
                  inserted += summary.inserted
                  conflicts += summary.conflicts
                  for (const s of summary.conflictSamples) {
                    if (conflictSamples.length < 3) conflictSamples.push(s)
                  }
                  for (const ne of summary.nonDuplicateErrors) {
                    if (fatalErrors.length < 3) fatalErrors.push(ne)
                  }
                } else {
                  throw bulkErr
                }
              }
            }
          } else {
            // Smart Upsert mode: compare existing docs so Paid/Settled/Verified state in Target DB is preserved
            const existingInTarget = await targetCollection
              .find({ _id: { $in: batchIds } })
              .toArray()
            const existingMap = new Map(existingInTarget.map((d) => [String(d._id), d]))

            const bulkOps: any[] = []
            for (const doc of docs) {
              const targetDoc = existingMap.get(String(doc._id))
              const merged = mergeDocumentForUpsert(slug, doc, targetDoc)
              if (!merged) {
                skipped++
                continue
              }

              // Skip write when existing Target DB document already has identical updatedAt & status/paidAmount
              if (targetDoc) {
                const srcUpdated = toTimestampMs(merged.updatedAt)
                const tgtUpdated = toTimestampMs(targetDoc.updatedAt)
                const sameStatus = merged.status === targetDoc.status
                const samePaid = Number(merged.paidAmount || 0) === Number(targetDoc.paidAmount || 0)
                const sameTotal = Number(merged.totalAmount || 0) === Number(targetDoc.totalAmount || 0)
                if (
                  srcUpdated > 0 &&
                  srcUpdated === tgtUpdated &&
                  sameStatus &&
                  samePaid &&
                  sameTotal &&
                  JSON.stringify(merged.verification || null) ===
                    JSON.stringify(targetDoc.verification || null)
                ) {
                  skipped++
                  continue
                }
              }

              bulkOps.push({
                updateOne: {
                  filter: { _id: doc._id },
                  update: { $set: merged },
                  upsert: true,
                },
              })
            }

            if (bulkOps.length > 0) {
              try {
                const res = await targetCollection.bulkWrite(bulkOps, { ordered: false })
                inserted += res.upsertedCount || 0
                updated += res.modifiedCount || 0
                skipped += Math.max(0, (res.matchedCount || 0) - (res.modifiedCount || 0))
              } catch (bulkErr: any) {
                if (bulkErr?.code === 11000 || bulkErr?.name === 'MongoBulkWriteError' || bulkErr?.writeErrors) {
                  const summary = summarizeBulkWriteError(bulkErr)
                  inserted += summary.inserted
                  updated += summary.modified
                  conflicts += summary.conflicts
                  for (const s of summary.conflictSamples) {
                    if (conflictSamples.length < 3) conflictSamples.push(s)
                  }
                  for (const ne of summary.nonDuplicateErrors) {
                    if (fatalErrors.length < 3) fatalErrors.push(ne)
                  }
                } else {
                  throw bulkErr
                }
              }
            }
          }
        }

        while (await cursor.hasNext()) {
          const doc = await cursor.next()
          if (doc) batch.push(doc as Record<string, any>)
          if (batch.length >= SYNC_BATCH_SIZE) {
            await processBatch(batch)
            batch = []
          }
        }
        if (batch.length > 0) {
          await processBatch(batch)
        }

        const targetCountAfter = await targetCollection
          .countDocuments()
          .catch(() => targetCountBefore + inserted)

        const notes: string[] = []
        if (conflicts > 0) {
          notes.push(
            `${conflicts} duplicate-key conflict(s) skipped${
              conflictSamples.length > 0 ? ` (${conflictSamples.join(', ')})` : ''
            }`,
          )
        }
        if (fatalErrors.length > 0) {
          notes.push(fatalErrors.join('; '))
        }

        details[slug] = {
          sourceCount,
          targetCountBefore,
          inserted: inserted + updated,
          updated,
          skipped,
          conflicts,
          targetCountAfter,
          matchedCollection: sourceColName !== slug ? sourceColName : undefined,
          ...(notes.length > 0 ? { errors: notes.join(' | ') } : {}),
        }
      } catch (colErr: any) {
        console.error(`[db-sync] Error syncing collection ${slug}:`, colErr)
        details[slug] = {
          sourceCount: 0,
          targetCountBefore: 0,
          inserted: 0,
          updated: 0,
          skipped: 0,
          conflicts: 0,
          targetCountAfter: 0,
          errors: colErr?.message || String(colErr),
        }
      }
    }

    // Process referenced media specifically if not already fully synced
    if (syncMedia && referencedMediaIds.size > 0) {
      try {
        const mediaColNameSource = resolveCollectionName(sourceCollNames, 'media')
        const mediaColNameTarget = resolveCollectionName(targetCollNames, 'media')

        const sourceMediaCol = sourceDb.collection(mediaColNameSource)
        const targetMediaCol = targetDb.collection(mediaColNameTarget)

        const mediaIdsArray = Array.from(referencedMediaIds)
        let mediaInserted = 0
        let mediaExisting = 0
        let mediaConflicts = 0

        for (let i = 0; i < mediaIdsArray.length; i += SYNC_BATCH_SIZE) {
          const chunk = mediaIdsArray.slice(i, i + SYNC_BATCH_SIZE)
          const existingMediaInTarget = await targetMediaCol
            .find({ _id: { $in: chunk as any } }, { projection: { _id: 1 } })
            .toArray()
          mediaExisting += existingMediaInTarget.length

          const existingMediaSet = new Set(existingMediaInTarget.map((m) => String(m._id)))
          const missingMediaIds = chunk.filter((id) => !existingMediaSet.has(String(id)))

          if (missingMediaIds.length > 0) {
            const mediaDocsToSync = await sourceMediaCol
              .find({ _id: { $in: missingMediaIds as any } })
              .toArray()

            if (mediaDocsToSync.length > 0) {
              try {
                const res = await targetMediaCol.insertMany(mediaDocsToSync, { ordered: false })
                mediaInserted += res.insertedCount ?? mediaDocsToSync.length
              } catch (mediaBulkErr: any) {
                if (
                  mediaBulkErr?.code === 11000 ||
                  mediaBulkErr?.name === 'MongoBulkWriteError' ||
                  mediaBulkErr?.writeErrors
                ) {
                  const summary = summarizeBulkWriteError(mediaBulkErr)
                  mediaInserted += summary.inserted
                  mediaConflicts += summary.conflicts
                } else {
                  throw mediaBulkErr
                }
              }
            }
          }
        }

        if (mediaInserted > 0 || mediaConflicts > 0) {
          details['media (images & files)'] = {
            sourceCount: mediaInserted + mediaConflicts,
            targetCountBefore: mediaExisting,
            inserted: mediaInserted,
            skipped: mediaExisting,
            conflicts: mediaConflicts,
            targetCountAfter: mediaExisting + mediaInserted,
            ...(mediaConflicts > 0
              ? { errors: `${mediaConflicts} duplicate filename conflict(s) skipped` }
              : {}),
          }
        }
      } catch (mediaErr: any) {
        console.error('[db-sync] Error syncing referenced media:', mediaErr)
      }
    }

    const summaryLines = Object.entries(details).map(
      ([k, v]) =>
        `• ${k.toUpperCase()}${v.matchedCollection ? ` (table: ${v.matchedCollection})` : ''}:\n    DB 2 (Source): ${v.sourceCount} items\n    DB 1 (Before): ${v.targetCountBefore} items\n    Newly Added / Updated in DB 1: +${v.inserted}${
          typeof v.updated === 'number' && v.updated > 0 ? ` (Updated: ${v.updated})` : ''
        }\n    Unchanged / Preserved (Skipped): ${v.skipped}${
          v.conflicts ? `\n    Duplicate-Key Conflicts Skipped: ${v.conflicts}` : ''
        }\n    DB 1 Total Now: ${v.targetCountAfter} items${
          v.errors ? `\n    Note: ${v.errors}` : ''
        }`,
    )

    const finalSummary = `=== Sync Finished: ${new Date().toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
    })} ===\nStrategy: ${
      syncMode === 'insert_only'
        ? 'Insert Only (Existing DB 1 records preserved without overwrite)'
        : 'Smart Upsert (New added + Changed updated; Paid & Verified DB 1 state preserved)'
    }\n\n${summaryLines.join('\n\n')}`

    await updateSyncStatus(payload, 'success', finalSummary)

    return {
      success: true,
      message: 'Synchronization completed successfully.',
      details,
      timestamp: new Date().toISOString(),
    }
  } catch (err: any) {
    const errorMsg = `Sync failed: ${err?.message || String(err)}`
    console.error('[db-sync] Sync execution failed:', err)
    await updateSyncStatus(payload, 'failed', errorMsg)
    return {
      success: false,
      message: errorMsg,
      details,
      timestamp: new Date().toISOString(),
    }
  } finally {
    if (sourceClient) await sourceClient.close().catch(() => {})
    if (targetClient) await targetClient.close().catch(() => {})
  }
}

function extractMediaIds(obj: any, set: Set<string>) {
  if (!obj || typeof obj !== 'object') return
  for (const [key, val] of Object.entries(obj)) {
    if (
      (key === 'image' ||
        key === 'media' ||
        key === 'photo' ||
        key === 'attachment' ||
        key === 'capturedImage') &&
      val
    ) {
      if (typeof val === 'string' && val.length === 24) {
        set.add(val)
      } else if (typeof val === 'object' && (val as any)._id) {
        set.add(String((val as any)._id))
      } else if (typeof val === 'object' && (val as any).id) {
        set.add(String((val as any).id))
      }
    } else if (typeof val === 'object') {
      extractMediaIds(val, set)
    }
  }
}

async function updateSyncStatus(
  payload: Payload,
  status: 'idle' | 'in_progress' | 'success' | 'failed',
  logText: string,
) {
  try {
    await payload.updateGlobal({
      slug: 'database-sync-settings' as any,
      data: {
        lastSyncStatus: status,
        lastSyncLog: logText,
        ...(status === 'success' || status === 'failed' ? { lastSyncAt: new Date().toISOString() } : {}),
      },
    })
  } catch (err) {
    console.error('[db-sync] Failed to update sync status in global settings:', err)
  }
}
