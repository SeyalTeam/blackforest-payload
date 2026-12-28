'use client'

import React, { useEffect, useMemo, useState } from 'react'
import { useAllFormFields } from '@payloadcms/ui'
import './index.scss'

type OptionItem = {
  id: string
  name: string
  branchIds?: string[]
}

type ParsedRow = {
  index: number
  chefId: string
  chefName: string
  assignmentType: string
  status: string
  branchIds: string[]
  kitchenIds: string[]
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

const extractName = (val: unknown): string => {
  if (!val || typeof val !== 'object') return ''
  const obj = val as Record<string, unknown>
  if (typeof obj.name === 'string' && obj.name.trim()) return obj.name.trim()
  if (typeof obj.username === 'string' && obj.username.trim()) return obj.username.trim()
  if (typeof obj.label === 'string' && obj.label.trim()) return obj.label.trim()
  return ''
}

export const ChefAssignmentsFilter: React.FC = () => {
  const [fields] = useAllFormFields()

  const [nameQuery, setNameQuery] = useState('')
  const [selectedBranch, setSelectedBranch] = useState('')
  const [selectedKitchen, setSelectedKitchen] = useState('')
  const [selectedType, setSelectedType] = useState('')
  const [selectedStatus, setSelectedStatus] = useState('')

  const [branches, setBranches] = useState<OptionItem[]>([])
  const [kitchens, setKitchens] = useState<OptionItem[]>([])
  const [chefNameMap, setChefNameMap] = useState<Record<string, string>>({})

  useEffect(() => {
    let active = true

    Promise.all([
      fetch('/api/branches?limit=1000&depth=0')
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch('/api/kitchens?limit=1000&depth=0')
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch('/api/users?where[role][equals]=chef&limit=1000&depth=0')
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ]).then(([bData, kData, uData]) => {
      if (!active) return

      if (Array.isArray(bData?.docs)) {
        const bList: OptionItem[] = bData.docs
          .map((d: any) => ({
            id: extractId(d.id ?? d._id),
            name: String(d.name || d.title || '').trim(),
          }))
          .filter((b: OptionItem) => b.id && b.name)
          .sort((a: OptionItem, b: OptionItem) => a.name.localeCompare(b.name))
        setBranches(bList)
      }

      if (Array.isArray(kData?.docs)) {
        const kList: OptionItem[] = kData.docs
          .map((d: any) => ({
            id: extractId(d.id ?? d._id),
            name: String(d.name || d.title || '').trim(),
            branchIds: extractIds(d.branches ?? d.branch),
          }))
          .filter((k: OptionItem) => k.id && k.name)
          .sort((a: OptionItem, b: OptionItem) => a.name.localeCompare(b.name))
        setKitchens(kList)
      }

      if (Array.isArray(uData?.docs)) {
        const map: Record<string, string> = {}
        for (const u of uData.docs) {
          const id = extractId(u.id ?? u._id)
          const name = String(u.name || u.username || u.email || '').trim()
          if (id && name) map[id] = name
        }
        setChefNameMap(map)
      }
    })

    return () => {
      active = false
    }
  }, [])

  const rows: ParsedRow[] = useMemo(() => {
    const rowIndices = new Set<number>()
    const keyRegex = /^chefAssignments\.(\d+)\./

    for (const key of Object.keys(fields || {})) {
      const match = key.match(keyRegex)
      if (match) {
        rowIndices.add(Number(match[1]))
      }
    }

    return Array.from(rowIndices)
      .sort((a, b) => a - b)
      .map((index) => {
        const chefVal = fields[`chefAssignments.${index}.chef`]?.value
        const chefNameVal = fields[`chefAssignments.${index}.chefName`]?.value
        const typeVal = fields[`chefAssignments.${index}.assignmentType`]?.value
        const statusVal = fields[`chefAssignments.${index}.status`]?.value
        const branchVal = fields[`chefAssignments.${index}.branch`]?.value
        const kitchenBranchesVal = fields[`chefAssignments.${index}.kitchenBranches`]?.value
        const kitchenVal = fields[`chefAssignments.${index}.kitchen`]?.value

        const chefId = extractId(chefVal)
        const chefName =
          (typeof chefNameVal === 'string' && chefNameVal.trim()) ||
          extractName(chefVal) ||
          (chefId ? chefNameMap[chefId] || '' : '')

        const branchIds = Array.from(
          new Set([...extractIds(branchVal), ...extractIds(kitchenBranchesVal)]),
        )

        return {
          index,
          chefId,
          chefName,
          assignmentType: typeof typeVal === 'string' ? typeVal : 'both',
          status: typeof statusVal === 'string' ? statusVal : 'active',
          branchIds,
          kitchenIds: extractIds(kitchenVal),
        }
      })
  }, [fields, chefNameMap])

  const filteredKitchenOptions = useMemo(() => {
    if (!selectedBranch) return kitchens
    return kitchens.filter(
      (k) => !k.branchIds || k.branchIds.length === 0 || k.branchIds.includes(selectedBranch),
    )
  }, [kitchens, selectedBranch])

  useEffect(() => {
    if (
      selectedKitchen &&
      selectedBranch &&
      !filteredKitchenOptions.some((k) => k.id === selectedKitchen)
    ) {
      setSelectedKitchen('')
    }
  }, [selectedBranch, selectedKitchen, filteredKitchenOptions])

  const matchingSet = useMemo(() => {
    const q = nameQuery.trim().toLowerCase()
    const set = new Set<number>()

    for (const row of rows) {
      if (q && !row.chefName.toLowerCase().includes(q)) continue
      if (selectedBranch && !row.branchIds.includes(selectedBranch)) continue
      if (selectedKitchen && !row.kitchenIds.includes(selectedKitchen)) continue
      if (selectedType && row.assignmentType !== selectedType) continue
      if (selectedStatus && row.status !== selectedStatus) continue
      set.add(row.index)
    }

    return set
  }, [rows, nameQuery, selectedBranch, selectedKitchen, selectedType, selectedStatus])

  const hasActiveFilters = Boolean(
    nameQuery.trim() || selectedBranch || selectedKitchen || selectedType || selectedStatus,
  )

  useEffect(() => {
    const applyVisibility = () => {
      const container = document.getElementById('field-chefAssignments')
      if (!container) return

      for (const row of rows) {
        const el =
          document.getElementById(`chefAssignments-row-${row.index}`) ||
          (container.querySelectorAll('.array-field__row')[row.index] as HTMLElement | undefined)
        if (!el) continue
        el.style.display = matchingSet.has(row.index) ? '' : 'none'
      }
    }

    applyVisibility()

    const container = document.getElementById('field-chefAssignments')
    if (!container) return

    const observer = new MutationObserver(() => applyVisibility())
    observer.observe(container, { childList: true, subtree: true })

    return () => observer.disconnect()
  }, [rows, matchingSet])

  const clearFilters = () => {
    setNameQuery('')
    setSelectedBranch('')
    setSelectedKitchen('')
    setSelectedType('')
    setSelectedStatus('')
  }

  return (
    <div className="chef-settings-filter-card">
      <div className="chef-settings-filter-header">
        <div className="chef-settings-filter-title">
          <span>Filter Chef Assignments</span>
          <span className="chef-settings-filter-count">
            Showing {matchingSet.size} of {rows.length} chefs
          </span>
        </div>
        <button
          type="button"
          className="chef-settings-filter-clear"
          onClick={clearFilters}
          disabled={!hasActiveFilters}
        >
          Clear Filters
        </button>
      </div>

      <div className="chef-settings-filter-grid">
        <div className="chef-settings-filter-field">
          <label htmlFor="chef-filter-name">Chef Name</label>
          <input
            id="chef-filter-name"
            type="text"
            placeholder="Search by chef name..."
            value={nameQuery}
            onChange={(e) => setNameQuery(e.target.value)}
          />
        </div>

        <div className="chef-settings-filter-field">
          <label htmlFor="chef-filter-branch">Branch</label>
          <select
            id="chef-filter-branch"
            value={selectedBranch}
            onChange={(e) => setSelectedBranch(e.target.value)}
          >
            <option value="">All Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>

        <div className="chef-settings-filter-field">
          <label htmlFor="chef-filter-kitchen">Kitchen</label>
          <select
            id="chef-filter-kitchen"
            value={selectedKitchen}
            onChange={(e) => setSelectedKitchen(e.target.value)}
          >
            <option value="">All Kitchens</option>
            {filteredKitchenOptions.map((k) => (
              <option key={k.id} value={k.id}>
                {k.name}
              </option>
            ))}
          </select>
        </div>

        <div className="chef-settings-filter-field">
          <label htmlFor="chef-filter-type">Assign For</label>
          <select
            id="chef-filter-type"
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
          >
            <option value="">All Types</option>
            <option value="kitchen">Kitchen Only</option>
            <option value="stock">Stock Order Only</option>
            <option value="both">Kitchen &amp; Stock (Both)</option>
          </select>
        </div>

        <div className="chef-settings-filter-field">
          <label htmlFor="chef-filter-status">Status</label>
          <select
            id="chef-filter-status"
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
      </div>

      {rows.length > 0 && matchingSet.size === 0 && (
        <div className="chef-settings-empty-notice">
          No chefs match the selected filters. Click &ldquo;Clear Filters&rdquo; to view all chefs.
        </div>
      )}
    </div>
  )
}
