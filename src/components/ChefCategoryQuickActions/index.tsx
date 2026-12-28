'use client'

import React, { useEffect, useMemo, useState } from 'react'
import { useField, useFormFields } from '@payloadcms/ui'

type CategoryOption = {
  id: string
  name: string
}

const extractId = (val: unknown): string => {
  if (!val) return ''
  if (typeof val === 'string') return val.trim()
  if (typeof val === 'number' && Number.isFinite(val)) return String(val)
  if (typeof val === 'object' && val !== null) {
    const obj = val as Record<string, unknown>
    if (obj.id !== undefined && obj.id !== null) return extractId(obj.id)
    if (obj._id !== undefined && obj._id !== null) return extractId(obj._id)
    if (obj.value !== undefined && obj.value !== null) return extractId(obj.value)
  }
  return ''
}

const extractIds = (val: unknown): string[] => {
  if (!val) return []
  const list = Array.isArray(val) ? val : [val]
  return Array.from(new Set(list.map(extractId).filter(Boolean)))
}

export const ChefCategoryQuickActions: React.FC<{ path?: string }> = ({ path: propPath }) => {
  const field = useField({ path: propPath })
  const effectivePath = propPath || field.path || ''
  const rowPrefix = useMemo(() => {
    const parts = effectivePath.split('.')
    if (parts.length >= 2) {
      return parts.slice(0, -1).join('.')
    }
    return ''
  }, [effectivePath])

  const kitchenPath = rowPrefix ? `${rowPrefix}.kitchen` : ''
  const categoriesPath = rowPrefix ? `${rowPrefix}.kitchenCategories` : ''

  const { kitchenValue, categoriesValue, dispatch } = useFormFields(([fields, dispatchFields]) => ({
    kitchenValue: kitchenPath ? fields[kitchenPath]?.value : undefined,
    categoriesValue: categoriesPath ? fields[categoriesPath]?.value : undefined,
    dispatch: dispatchFields,
  }))

  const kitchenIds = useMemo(() => extractIds(kitchenValue), [kitchenValue])
  const selectedCategoryIds = useMemo(() => extractIds(categoriesValue), [categoriesValue])

  const [availableCategories, setAvailableCategories] = useState<CategoryOption[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [showCheckboxes, setShowCheckboxes] = useState(true)

  const kitchenKey = kitchenIds.join(',')

  useEffect(() => {
    if (kitchenIds.length === 0) {
      setAvailableCategories([])
      return
    }

    let active = true
    setIsLoading(true)

    const kQuery = kitchenIds
      .map((id, idx) => `where[id][in][${idx}]=${encodeURIComponent(id)}`)
      .join('&')

    fetch(`/api/kitchens?${kQuery}&depth=1&limit=100`)
      .then((res) => (res.ok ? res.json() : null))
      .then(async (data) => {
        if (!active) return
        const catMap = new Map<string, string>()
        const missingNameIds: string[] = []

        for (const k of data?.docs || []) {
          const cats = Array.isArray(k?.categories) ? k.categories : []
          for (const c of cats) {
            const id = extractId(c)
            if (!id) continue
            const name =
              typeof c === 'object' && c !== null
                ? String((c as any).name || (c as any).title || '').trim()
                : ''
            if (name) {
              catMap.set(id, name)
            } else if (!catMap.has(id)) {
              catMap.set(id, '')
              missingNameIds.push(id)
            }
          }
        }

        if (missingNameIds.length > 0) {
          const cQuery = missingNameIds
            .map((id, idx) => `where[id][in][${idx}]=${encodeURIComponent(id)}`)
            .join('&')
          try {
            const cRes = await fetch(`/api/categories?${cQuery}&depth=0&limit=200`)
            if (cRes.ok) {
              const cData = await cRes.json()
              for (const doc of cData?.docs || []) {
                const id = extractId(doc?.id ?? doc?._id)
                const name = String(doc?.name || doc?.title || '').trim()
                if (id && name) catMap.set(id, name)
              }
            }
          } catch (_) {}
        }

        if (!active) return
        const list: CategoryOption[] = Array.from(catMap.entries())
          .map(([id, name]) => ({ id, name: name || id }))
          .sort((a, b) => a.name.localeCompare(b.name))
        setAvailableCategories(list)
      })
      .catch(() => {
        if (active) setAvailableCategories([])
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [kitchenKey])

  const allAvailableIds = useMemo(
    () => availableCategories.map((c) => c.id),
    [availableCategories],
  )
  const selectedSet = useMemo(() => new Set(selectedCategoryIds), [selectedCategoryIds])
  const isAllSelected =
    allAvailableIds.length > 0 && allAvailableIds.every((id) => selectedSet.has(id))

  const updateCategories = (nextIds: string[]) => {
    if (!categoriesPath) return
    dispatch({
      type: 'UPDATE',
      path: categoriesPath,
      value: nextIds,
    })
  }

  const handleToggleAll = () => {
    if (isAllSelected) {
      updateCategories([])
    } else {
      updateCategories(allAvailableIds)
    }
  }

  const handleToggleOne = (catId: string) => {
    if (selectedSet.has(catId)) {
      updateCategories(selectedCategoryIds.filter((id) => id !== catId))
    } else {
      updateCategories([...selectedCategoryIds, catId])
    }
  }

  if (kitchenIds.length === 0) {
    return (
      <div
        style={{
          fontSize: '12px',
          color: 'var(--theme-elevation-600, #64748b)',
          marginBottom: '8px',
        }}
      >
        Select a Kitchen first to view and bulk-select its categories.
      </div>
    )
  }

  return (
    <div
      style={{
        border: '1px solid var(--theme-elevation-150, #e2e8f0)',
        borderRadius: '8px',
        padding: '10px 12px',
        marginBottom: '10px',
        background: 'var(--theme-elevation-50, #f8fafc)',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px',
        }}
      >
        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '12px',
            fontWeight: 600,
            cursor: allAvailableIds.length === 0 ? 'default' : 'pointer',
            color: 'var(--theme-text, #0f172a)',
          }}
        >
          <input
            type="checkbox"
            checked={isAllSelected}
            disabled={isLoading || allAvailableIds.length === 0}
            onChange={handleToggleAll}
            style={{ width: '15px', height: '15px', cursor: 'pointer' }}
          />
          <span>
            Select All Kitchen Categories ({selectedCategoryIds.length}/{allAvailableIds.length})
          </span>
        </label>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            onClick={() => setShowCheckboxes((v) => !v)}
            style={{
              appearance: 'none',
              border: '1px solid var(--theme-elevation-200, #cbd5e1)',
              background: 'var(--theme-bg, #ffffff)',
              color: 'var(--theme-text, #334155)',
              borderRadius: '6px',
              padding: '3px 9px',
              fontSize: '11px',
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            {showCheckboxes ? 'Hide Checkboxes' : 'Show Checkboxes'}
          </button>
          <button
            type="button"
            onClick={() => updateCategories([])}
            disabled={selectedCategoryIds.length === 0}
            style={{
              appearance: 'none',
              border: '1px solid var(--theme-elevation-200, #cbd5e1)',
              background: 'transparent',
              color: 'var(--theme-text, #475569)',
              borderRadius: '6px',
              padding: '3px 9px',
              fontSize: '11px',
              fontWeight: 500,
              cursor: selectedCategoryIds.length === 0 ? 'not-allowed' : 'pointer',
              opacity: selectedCategoryIds.length === 0 ? 0.45 : 1,
            }}
          >
            Clear
          </button>
        </div>
      </div>

      {showCheckboxes && (
        <div
          style={{
            marginTop: '10px',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))',
            gap: '6px 10px',
            maxHeight: '180px',
            overflowY: 'auto',
            paddingTop: '8px',
            borderTop: '1px solid var(--theme-elevation-150, #e2e8f0)',
          }}
        >
          {isLoading ? (
            <span style={{ fontSize: '12px', color: 'var(--theme-elevation-600, #64748b)' }}>
              Loading kitchen categories...
            </span>
          ) : availableCategories.length === 0 ? (
            <span style={{ fontSize: '12px', color: 'var(--theme-elevation-600, #64748b)' }}>
              No categories found in selected kitchen(s).
            </span>
          ) : (
            availableCategories.map((cat) => {
              const checked = selectedSet.has(cat.id)
              return (
                <label
                  key={cat.id}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '12px',
                    cursor: 'pointer',
                    color: 'var(--theme-text, #1e293b)',
                    padding: '3px 6px',
                    borderRadius: '5px',
                    background: checked
                      ? 'var(--theme-elevation-150, #e2e8f0)'
                      : 'transparent',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => handleToggleOne(cat.id)}
                    style={{ width: '14px', height: '14px', cursor: 'pointer' }}
                  />
                  <span
                    style={{
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                    title={cat.name}
                  >
                    {cat.name}
                  </span>
                </label>
              )
            })
          )}
        </div>
      )}
    </div>
  )
}
