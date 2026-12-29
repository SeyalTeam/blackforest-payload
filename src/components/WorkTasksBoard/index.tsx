'use client'

import React, { useState, useEffect, useMemo, useCallback } from 'react'
import {
  Star,
  Users,
  Globe,
  Plus,
  MoreHorizontal,
  X,
  Clock,
  AlignLeft,
  CheckSquare,
  Zap,
  Search,
  Check,
  Trash2,
  Tag,
  RefreshCw,
  Edit2,
  Columns,
  Camera,
  Smile,
} from 'lucide-react'
import './index.scss'

export type TaskLabel = {
  id?: string
  text: string
  color: 'green' | 'yellow' | 'orange' | 'red' | 'purple' | 'blue' | 'cyan' | 'pink'
}

export type ChecklistItem = {
  id?: string
  text: string
  completed: boolean
}

export type TaskColumn = {
  id: string
  title: string
  order?: number
  role?: string
  assignedEmployee?: any
  color?: string
}

export type TaskItem = {
  id: string
  title: string
  description?: string
  column?: any // string ID or TaskColumn object
  icon?: string
  customIcon?: string
  yesText?: string
  status?: 'backlog' | 'todo' | 'in_progress' | 'review' | 'done'
  priority?: 'low' | 'medium' | 'high' | 'urgent'
  assignmentType?: 'role' | 'individual' | 'both'
  assignedRole?: string
  assignedEmployee?: any
  assignedUser?: any
  dueDate?: string
  frequency?: 'daily' | 'weekly' | 'monthly' | 'hourly' | 'random'
  taskTiming?: 'after_punch_in' | 'before_punch_out'
  randomIntervalValue?: number
  randomIntervalUnit?: 'hours' | 'minutes'
  chefType?: 'kitchen' | 'stock' | 'both'
  allowMultiplePhotos?: boolean
  order?: number
  requiresPhoto?: boolean
  completedBy?: any[]
  labels?: TaskLabel[]
  checklist?: ChecklistItem[]
  createdAt?: string
  updatedAt?: string
}

export const resolveCardEmoji = (icon?: string): string => {
  if (!icon) return ''
  const trimmed = icon.trim()
  const map: Record<string, string> = {
    smile: '😊',
    brain: '🧠',
    cleaning: '🧹',
    settings: '⚙️',
    complaint: '💬',
    team: '👥',
    checklist: '📋',
    hygiene: '🧼',
    cash: '💰',
    inventory: '📦',
    time: '⏰',
    uniform: '⭐',
    food: '🍲',
    cake: '🎂',
  }
  return map[trimmed] || trimmed
}

export const EMOJI_CATEGORIES: { name: string; icon: string; emojis: string[] }[] = [
  {
    name: 'Tasks',
    icon: '📋',
    emojis: ['📋', '📝', '✅', '🎯', '⭐', '⏰', '📅', '🔔', '💡', '🚀', '💬', '👔', '👥', '📊', '📌'],
  },
  {
    name: 'Cleaning',
    icon: '🧹',
    emojis: ['🧹', '🧼', '🧽', '🧺', '🪣', '🗑️', '🧤', '🚿', '🪟', '🧴', '🔧', '🔨', '⚙️', '🦺', '🥾'],
  },
  {
    name: 'Food & Bakery',
    icon: '🍲',
    emojis: ['🍲', '🎂', '🥪', '☕', '🍕', '🍔', '🍳', '🔪', '🥖', '🥗', '🧃', '🥤', '🍽️', '🥐', '🧁'],
  },
  {
    name: 'Cash & Store',
    icon: '💰',
    emojis: ['💰', '💵', '💳', '📦', '🛒', '🚚', '🛵', '🚗', '⛽', '🏪', '📱', '🧾', '🏷️', '🔒', '🔑'],
  },
  {
    name: 'People & Mood',
    icon: '😊',
    emojis: ['😊', '🧠', '👍', '💪', '🙌', '👏', '🤝', '🏃', '👨‍🍳', '👩‍🍳', '🛎️', '🛡️', '⚠️', '🚨', '🛑'],
  },
]

export type EmployeeOption = {
  id: string
  name: string
  team?: string
  employeeId?: string
  photo?: any
}

export type UserOption = {
  id: string
  name?: string
  email?: string
  role?: string
}

const DEFAULT_ROLES = [
  { value: 'manager', label: 'Manager', emoji: '👔' },
  { value: 'chef', label: 'Chef', emoji: '👨‍🍳' },
  { value: 'kitchen', label: 'Kitchen', emoji: '🍳' },
  { value: 'waiter', label: 'Waiter', emoji: '🛎️' },
  { value: 'cashier', label: 'Cashier', emoji: '💰' },
  { value: 'supervisor', label: 'Supervisor', emoji: '📋' },
  { value: 'delivery', label: 'Delivery', emoji: '🛵' },
  { value: 'driver', label: 'Driver', emoji: '🚚' },
  { value: 'store_keeper', label: 'Store Keeper', emoji: '📦' },
  { value: 'account', label: 'Account', emoji: '📊' },
  { value: 'watcher', label: 'Watcher', emoji: '👁️' },
  { value: 'admin', label: 'Admin', emoji: '🛡️' },
]

const LABEL_PRESETS: { text: string; color: TaskLabel['color'] }[] = [
  { text: 'Routine', color: 'green' },
  { text: 'Task', color: 'blue' },
  { text: 'Urgent', color: 'red' },
  { text: 'Rarely', color: 'yellow' },
  { text: 'manager', color: 'purple' },
  { text: 'waiter', color: 'orange' },
  { text: 'chef', color: 'cyan' },
  { text: 'driver', color: 'pink' },
  { text: 'supervisor', color: 'blue' },
  { text: 'MD', color: 'purple' },
]

type WorkTasksBoardProps = {
  isStandalone?: boolean
}

export default function WorkTasksBoard({ isStandalone = false }: WorkTasksBoardProps) {
  const [currentUser, setCurrentUser] = useState<UserOption | null>(null)
  const [columnsData, setColumnsData] = useState<TaskColumn[]>([])
  const [tasks, setTasks] = useState<TaskItem[]>([])
  const [employees, setEmployees] = useState<EmployeeOption[]>([])
  const [users, setUsers] = useState<UserOption[]>([])
  const [loading, setLoading] = useState(true)
  const [isStarred, setIsStarred] = useState(false)

  // View switch mode: 'board' (Custom lists created by superadmin) | 'role' | 'individual'
  const [viewMode, setViewMode] = useState<'board' | 'role' | 'individual'>('board')

  // Search and filter controls
  const [searchQuery, setSearchQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')
  const [individualFilter, setIndividualFilter] = useState('all')
  const [priorityFilter, setPriorityFilter] = useState('all')
  const [timingFilter, setTimingFilter] = useState<'all' | 'after_punch_in' | 'before_punch_out'>('all')

  // Superadmin new list inline form state
  const [isAddingList, setIsAddingList] = useState(false)
  const [newColumnTitle, setNewColumnTitle] = useState('')
  const [selectedRoleForCol, setSelectedRoleForCol] = useState('')
  const [selectedEmployeeForCol, setSelectedEmployeeForCol] = useState('')
  const [selectedRoleForEmpFilter, setSelectedRoleForEmpFilter] = useState('')

  // Column options menu popover state
  const [activeColumnMenu, setActiveColumnMenu] = useState<string | null>(null)

  // Inline Card Quick Add composer state: columnId or null
  const [inlineAddingCol, setInlineAddingCol] = useState<string | null>(null)
  const [inlineTitle, setInlineTitle] = useState('')

  // Active modal card state for detail view
  const [activeModalCard, setActiveModalCard] = useState<TaskItem | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [selectedEmojiCat, setSelectedEmojiCat] = useState<string>('all')

  // New checklist item input inside modal
  const [newChecklistText, setNewChecklistText] = useState('')

  // Determine if logged-in user is Superadmin or Admin
  const isSuperAdmin = currentUser?.role === 'superadmin' || currentUser?.role === 'admin'

  // Fetch initial user, columns, tasks, employees
  const fetchData = useCallback(async () => {
    try {
      setLoading(true)
      const [meRes, colsRes, tasksRes, employeesRes, usersRes] = await Promise.all([
        fetch('/api/users/me').catch(() => null),
        fetch('/api/task-columns?limit=100&sort=order').catch(() => null),
        fetch('/api/tasks?limit=500&depth=2').catch(() => null),
        fetch('/api/employees?limit=300&depth=1').catch(() => null),
        fetch('/api/users?limit=300&depth=1').catch(() => null),
      ])

      if (meRes && meRes.ok) {
        const meJson = await meRes.json()
        if (meJson?.user) {
          setCurrentUser(meJson.user)
        }
      }

      if (colsRes && colsRes.ok) {
        const colsJson = await colsRes.json()
        setColumnsData(colsJson.docs || [])
      }

      if (employeesRes && employeesRes.ok) {
        const empJson = await employeesRes.json()
        setEmployees(empJson.docs || [])
      }

      if (usersRes && usersRes.ok) {
        const userJson = await usersRes.json()
        setUsers(userJson.docs || [])
      }

      if (tasksRes && tasksRes.ok) {
        const tasksJson = await tasksRes.json()
        // DO NOT AUTOMATICALLY SEED! Load only tasks created by superadmin
        setTasks(tasksJson.docs || [])
      }
    } catch (err) {
      console.error('Error loading task board data:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Helper to extract column ID from task
  const getTaskColumnId = (task: TaskItem): string | null => {
    if (!task.column) return null
    if (typeof task.column === 'object') return task.column.id || null
    return String(task.column)
  }

  // Filtered tasks based on search & dropdowns
  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const titleMatch = task.title?.toLowerCase().includes(q)
        const descMatch = task.description?.toLowerCase().includes(q)
        const labelMatch = task.labels?.some((l) => l.text.toLowerCase().includes(q))
        if (!titleMatch && !descMatch && !labelMatch) return false
      }
      if (roleFilter !== 'all' && task.assignedRole !== roleFilter) {
        return false
      }
      if (individualFilter !== 'all') {
        const empId =
          typeof task.assignedEmployee === 'object' ? task.assignedEmployee?.id : task.assignedEmployee
        const usrId =
          typeof task.assignedUser === 'object' ? task.assignedUser?.id : task.assignedUser
        if (empId === individualFilter || usrId === individualFilter) {
          // Explicitly assigned to this individual
        } else if (!empId && task.assignedRole && (task.assignmentType as string) !== 'unassigned') {
          // Assigned to role (for all members of this role)
          const emp = employees.find((e) => e.id === individualFilter)
          const empTeam = (emp?.team || '').toLowerCase().replace(/[\s_-]+/g, '')
          const taskRole = task.assignedRole.toLowerCase().replace(/[\s_-]+/g, '')
          if (!empTeam || empTeam !== taskRole) return false
        } else {
          return false
        }
      }
      if (priorityFilter !== 'all' && task.priority !== priorityFilter) {
        return false
      }
      if (timingFilter !== 'all') {
        const effTiming = task.taskTiming || 'after_punch_in'
        if (effTiming !== timingFilter) return false
      }
      return true
    })
  }, [tasks, searchQuery, roleFilter, individualFilter, priorityFilter, timingFilter])

  // Active roles that have been created in columns or used in tasks
  const availableRoles = useMemo(() => {
    const roleSet = new Set<string>()
    columnsData.forEach((c) => {
      if (c.role) roleSet.add(c.role)
    })
    tasks.forEach((t) => {
      if (t.assignedRole) roleSet.add(t.assignedRole)
    })
    return Array.from(roleSet).map((rKey) => {
      const found = DEFAULT_ROLES.find((r) => r.value === rKey)
      return {
        value: rKey,
        label: found?.label || rKey.charAt(0).toUpperCase() + rKey.slice(1),
        emoji: found?.emoji || '🏷️',
      }
    })
  }, [columnsData, tasks])

  // Active employees that have been created in columns or used in tasks
  const availableEmployees = useMemo(() => {
    const empIdSet = new Set<string>()
    columnsData.forEach((c) => {
      const empId =
        typeof c.assignedEmployee === 'object' ? c.assignedEmployee?.id : c.assignedEmployee
      if (empId) empIdSet.add(empId)
    })
    tasks.forEach((t) => {
      const empId =
        typeof t.assignedEmployee === 'object' ? t.assignedEmployee?.id : t.assignedEmployee
      if (empId) empIdSet.add(empId)
    })
    return employees.filter((e) => empIdSet.has(e.id))
  }, [columnsData, tasks, employees])

  // Alphabetically sorted and filtered employee list for dropdown selection
  const sortedEmployees = useMemo(() => {
    return [...employees].sort((a, b) => (a.name || '').localeCompare(b.name || ''))
  }, [employees])

  const filteredEmployeesForDropdown = useMemo(() => {
    if (!selectedRoleForEmpFilter) return sortedEmployees
    const filterRole = selectedRoleForEmpFilter.toLowerCase().replace(/[\s_-]+/g, '')
    return sortedEmployees.filter((e) => {
      const empTeam = (e.team || '').toLowerCase().replace(/[\s_-]+/g, '')
      return empTeam === filterRole
    })
  }, [sortedEmployees, selectedRoleForEmpFilter])

  // Compute Columns dynamically based on viewMode
  const columns = useMemo(() => {
    if (viewMode === 'board') {
      // Dynamic lists created by Superadmin
      const cols = columnsData.map((col) => ({
        id: col.id,
        title: col.title,
        isCustom: true,
        tasks: filteredTasks.filter((t) => getTaskColumnId(t) === col.id),
      }))

      // If there are tasks without a column, show an Uncategorized column
      const unassignedTasks = filteredTasks.filter((t) => !getTaskColumnId(t))
      if (unassignedTasks.length > 0 && cols.length > 0) {
        cols.push({
          id: 'unassigned-col',
          title: '📋 Uncategorized Tasks',
          isCustom: false,
          tasks: unassignedTasks,
        })
      }
      return cols
    }

    if (viewMode === 'role') {
      // Only show role columns that have been manually created by superadmin or have tasks
      const roleCols: {
        id: string
        title: string
        roleKey: string
        isCustom: boolean
        tasks: TaskItem[]
      }[] = []

      // 1. Manually created columns in DB that have a role set
      const roleColumnsFromDB = columnsData.filter((col) => Boolean(col.role))
      roleColumnsFromDB.forEach((col) => {
        const roleObj = DEFAULT_ROLES.find((r) => r.value === col.role)
        roleCols.push({
          id: col.id,
          roleKey: col.role || '',
          title: `${roleObj?.emoji || '🏷️'} ${col.title}`,
          isCustom: true,
          tasks: filteredTasks.filter(
            (t) => t.assignedRole === col.role || getTaskColumnId(t) === col.id,
          ),
        })
      })

      // 2. Any additional roles that have existing tasks assigned to them
      const existingRoleKeys = new Set(roleColumnsFromDB.map((c) => c.role))
      const rolesWithTasks = Array.from(
        new Set(filteredTasks.map((t) => t.assignedRole).filter(Boolean)),
      ) as string[]

      rolesWithTasks.forEach((rKey) => {
        if (!existingRoleKeys.has(rKey)) {
          const roleObj = DEFAULT_ROLES.find((r) => r.value === rKey)
          roleCols.push({
            id: `role-${rKey}`,
            roleKey: rKey,
            title: `${roleObj?.emoji || '🏷️'} ${roleObj?.label || rKey}`,
            isCustom: false,
            tasks: filteredTasks.filter((t) => t.assignedRole === rKey),
          })
        }
      })

      // 3. Unassigned tasks (if any)
      const unassignedTasks = filteredTasks.filter((t) => !t.assignedRole && !getTaskColumnId(t))
      if (unassignedTasks.length > 0 && roleCols.length > 0) {
        roleCols.push({
          id: 'unassigned-role',
          roleKey: '',
          title: '⚪ General / Unassigned Role',
          isCustom: false,
          tasks: unassignedTasks,
        })
      }

      return roleCols
    }

    if (viewMode === 'individual') {
      // Only show employee columns that have been manually created by superadmin or have tasks
      const indCols: {
        id: string
        title: string
        employeeId: string
        isCustom: boolean
        tasks: TaskItem[]
      }[] = []

      // 1. Manually created columns in DB that have an assignedEmployee
      const empColumnsFromDB = columnsData.filter((col) => Boolean(col.assignedEmployee))
      empColumnsFromDB.forEach((col) => {
        const empId =
          typeof col.assignedEmployee === 'object' ? col.assignedEmployee?.id : col.assignedEmployee
        indCols.push({
          id: col.id,
          employeeId: empId || '',
          title: `👤 ${col.title}`,
          isCustom: true,
          tasks: filteredTasks.filter((t) => {
            const tEmpId =
              typeof t.assignedEmployee === 'object' ? t.assignedEmployee?.id : t.assignedEmployee
            if (tEmpId === empId || getTaskColumnId(t) === col.id) return true
            // If task is assigned to a role (for all in that role), and this employee has that role
            if (!tEmpId && t.assignedRole && (t.assignmentType as string) !== 'unassigned') {
              const emp = employees.find((e) => e.id === empId)
              const empTeam = (emp?.team || '').toLowerCase().replace(/[\s_-]+/g, '')
              const taskRole = t.assignedRole.toLowerCase().replace(/[\s_-]+/g, '')
              if (empTeam && empTeam === taskRole) return true
            }
            return false
          }),
        })
      })

      // 2. Any additional employees that have existing tasks assigned to them
      const existingEmpIds = new Set(
        empColumnsFromDB.map((c) =>
          typeof c.assignedEmployee === 'object' ? c.assignedEmployee?.id : c.assignedEmployee,
        ),
      )

      const empsWithTasks = Array.from(
        new Set(
          filteredTasks
            .map((t) =>
              typeof t.assignedEmployee === 'object' ? t.assignedEmployee?.id : t.assignedEmployee,
            )
            .filter(Boolean),
        ),
      ) as string[]

      empsWithTasks.forEach((empId) => {
        if (!existingEmpIds.has(empId)) {
          const emp = employees.find((e) => e.id === empId)
          indCols.push({
            id: `ind-${empId}`,
            employeeId: empId,
            title: `👤 ${emp?.name || 'Staff'} (${emp?.team || 'Staff'})`,
            isCustom: false,
            tasks: filteredTasks.filter((t) => {
              const tEmpId =
                typeof t.assignedEmployee === 'object' ? t.assignedEmployee?.id : t.assignedEmployee
              return tEmpId === empId
            }),
          })
        }
      })

      // 3. Unassigned tasks (only if unassigned tasks actually exist and there are other columns)
      const unassignedInd = filteredTasks.filter(
        (t) => !t.assignedEmployee && !t.assignedUser && !getTaskColumnId(t),
      )
      if (unassignedInd.length > 0 && indCols.length > 0) {
        indCols.push({
          id: 'unassigned-ind',
          employeeId: '',
          title: '📋 Unassigned Members',
          isCustom: false,
          tasks: unassignedInd,
        })
      }

      return indCols
    }

    return []
  }, [viewMode, columnsData, filteredTasks, employees])

  // Superadmin: Add New Column List
  const handleAddColumn = async () => {
    if (!isSuperAdmin) {
      alert('Only Superadmin can create columns.')
      return
    }

    let titleToSave = ''
    let roleVal: string | undefined = undefined
    let assignedEmpVal: string | undefined = undefined

    if (viewMode === 'role') {
      const roleKey = selectedRoleForCol
      if (!roleKey) {
        alert('Please select a role from the dropdown list.')
        return
      }
      const matched = DEFAULT_ROLES.find((r) => r.value === roleKey)
      roleVal = matched ? matched.value : roleKey
      titleToSave = matched ? matched.label : roleKey
    } else if (viewMode === 'individual') {
      const empIdToUse = selectedEmployeeForCol
      if (!empIdToUse && !newColumnTitle.trim()) {
        alert('Please select an employee from the dropdown list.')
        return
      }
      const matchedEmp = employees.find(
        (e) =>
          e.id === empIdToUse ||
          e.name.toLowerCase() === newColumnTitle.trim().toLowerCase() ||
          newColumnTitle.toLowerCase().includes(e.name.toLowerCase()),
      )
      if (matchedEmp) {
        assignedEmpVal = matchedEmp.id
        titleToSave = matchedEmp.name + (matchedEmp.team ? ` (${matchedEmp.team})` : '')
      } else {
        assignedEmpVal = empIdToUse
        titleToSave = newColumnTitle.trim() || 'Employee'
      }
    } else {
      if (!newColumnTitle.trim()) return
      titleToSave = newColumnTitle.trim()
    }

    try {
      const res = await fetch('/api/task-columns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: titleToSave,
          role: roleVal,
          assignedEmployee: assignedEmpVal,
          order: columnsData.length,
        }),
      })

      if (res.ok) {
        const json = await res.json()
        setColumnsData((prev) => [...prev, json.doc])
        setNewColumnTitle('')
        setSelectedRoleForCol('')
        setSelectedEmployeeForCol('')
        setSelectedRoleForEmpFilter('')
        setIsAddingList(false)
      } else {
        const errData = await res.json().catch(() => ({}))
        alert(`Failed to create list. Error: ${JSON.stringify(errData)}`)
      }
    } catch (err) {
      console.error('Error creating column:', err)
      alert(`Network Error: ${String(err)}`)
    }
  }

  // Superadmin: Rename Column List
  const handleRenameColumn = async (colId: string) => {
    if (!isSuperAdmin) {
      alert('Only Superadmin can rename columns.')
      return
    }
    const current = columnsData.find((c) => c.id === colId)
    const newTitle = prompt('Enter new title for this list:', current?.title || '')
    if (!newTitle || !newTitle.trim() || newTitle === current?.title) return

    try {
      const res = await fetch(`/api/task-columns/${colId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: newTitle.trim() }),
      })

      if (res.ok) {
        const json = await res.json()
        setColumnsData((prev) => prev.map((c) => (c.id === colId ? json.doc : c)))
      }
    } catch (err) {
      console.error('Error renaming column:', err)
    } finally {
      setActiveColumnMenu(null)
    }
  }

  // Superadmin: Delete Column List
  const handleDeleteColumn = async (colId: string) => {
    if (!isSuperAdmin) {
      alert('Only Superadmin can delete columns.')
      return
    }
    if (!confirm('Are you sure you want to delete this list?')) return

    try {
      const res = await fetch(`/api/task-columns/${colId}`, { method: 'DELETE' })
      if (res.ok) {
        setColumnsData((prev) => prev.filter((c) => c.id !== colId))
      }
    } catch (err) {
      console.error('Error deleting column:', err)
    } finally {
      setActiveColumnMenu(null)
    }
  }

  const toggleTaskCompletion = async (task: TaskItem, employeeId: string) => {
    try {
      const currentCompletedBy = task.completedBy || []
      const alreadyCompleted = currentCompletedBy.some(
        (emp) => (typeof emp === 'string' ? emp : emp.id) === employeeId
      )

      let newCompletedBy = []
      if (alreadyCompleted) {
        newCompletedBy = currentCompletedBy.filter(
          (emp) => (typeof emp === 'string' ? emp : emp.id) !== employeeId
        ).map((emp) => typeof emp === 'string' ? emp : emp.id)
      } else {
        newCompletedBy = [
          ...currentCompletedBy.map((emp) => typeof emp === 'string' ? emp : emp.id),
          employeeId
        ]
      }

      // Update Local State Optimistically
      setTasks((prev) =>
        prev.map((t) => (t.id === task.id ? { ...t, completedBy: newCompletedBy } : t))
      )

      await fetch(`/api/tasks/${task.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ completedBy: newCompletedBy }),
      })
    } catch (err) {
      console.error('Error toggling task completion:', err)
      fetchData() // Revert on error
    }
  }

  // Superadmin: Quick Add Card
  const handleQuickAddCard = async (columnId: string) => {
    if (!inlineTitle.trim()) return
    if (!isSuperAdmin) {
      alert('Only Superadmin can create tasks.')
      return
    }

    let targetColId: string | undefined = undefined
    let assignedRoleVal: string | undefined = undefined
    let assignedEmpVal: string | undefined = undefined

    if (viewMode === 'board') {
      if (columnId !== 'unassigned-col') {
        targetColId = columnId
      }
    } else if (viewMode === 'role') {
      const targetCol = columns.find((c) => c.id === columnId) as any
      if (targetCol && targetCol.roleKey) {
        assignedRoleVal = targetCol.roleKey
      } else if (columnId !== 'unassigned-role') {
        assignedRoleVal = columnId
      }
      if (columnsData.some((c) => c.id === columnId)) {
        targetColId = columnId
      } else if (columnsData.length > 0) {
        targetColId = columnsData[0].id
      }
    } else if (viewMode === 'individual') {
      const targetCol = columns.find((c) => c.id === columnId) as any
      if (targetCol && targetCol.employeeId) {
        assignedEmpVal = targetCol.employeeId
      } else if (columnId !== 'unassigned-ind') {
        assignedEmpVal = columnId
      }

      if (assignedEmpVal) {
        const emp = employees.find((e) => e.id === assignedEmpVal)
        if (emp && emp.team) {
          const empTeamClean = emp.team.toLowerCase().replace(/[\s_-]+/g, '')
          const matchedRole = DEFAULT_ROLES.find((r) => r.value.toLowerCase().replace(/[\s_-]+/g, '') === empTeamClean)
          if (matchedRole) {
            assignedRoleVal = matchedRole.value
          }
        }
      }
      if (columnsData.some((c) => c.id === columnId)) {
        targetColId = columnId
      } else if (columnsData.length > 0) {
        targetColId = columnsData[0].id
      }
    }

    const newTaskData: Partial<TaskItem> = {
      title: inlineTitle.trim(),
      column: targetColId,
      status: 'todo',
      assignedRole: assignedRoleVal,
      assignedEmployee: assignedEmpVal,
      priority: 'medium',
      taskTiming: timingFilter === 'before_punch_out' ? 'before_punch_out' : 'after_punch_in',
    }

    try {
      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newTaskData),
      })

      if (res.ok) {
        const json = await res.json()
        setTasks((prev) => [json.doc, ...prev])
      } else {
        alert('Failed to create task. Ensure you have Superadmin privileges.')
      }
    } catch (err) {
      console.error('Error creating task:', err)
    }

    setInlineTitle('')
    setInlineAddingCol(null)
  }

  // Superadmin: Save Modal Card Edits
  const handleSaveModalCard = async () => {
    if (!activeModalCard) return
    setIsSaving(true)
    try {
      const { id, ...dataToSave } = activeModalCard

      // Normalize column reference to string ID
      if (typeof dataToSave.column === 'object' && dataToSave.column !== null) {
        dataToSave.column = dataToSave.column.id
      }
      if (typeof dataToSave.assignedEmployee === 'object' && dataToSave.assignedEmployee !== null) {
        dataToSave.assignedEmployee = dataToSave.assignedEmployee.id
      }
      if (
        dataToSave.assignedEmployee === 'all' ||
        dataToSave.assignedEmployee === 'unassigned' ||
        !dataToSave.assignedEmployee
      ) {
        dataToSave.assignedEmployee = null
      }
      if (typeof dataToSave.assignedUser === 'object' && dataToSave.assignedUser !== null) {
        dataToSave.assignedUser = dataToSave.assignedUser.id
      }
      dataToSave.icon = activeModalCard.icon || ''
      dataToSave.customIcon = activeModalCard.customIcon || ''
      dataToSave.yesText = activeModalCard.yesText || ''
      dataToSave.taskTiming = activeModalCard.taskTiming || 'after_punch_in'

      if (id.startsWith('new-')) {
        // Create new card from modal
        if (!isSuperAdmin) {
          alert('Only Superadmin can create tasks.')
          setIsSaving(false)
          return
        }
        const res = await fetch('/api/tasks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(dataToSave),
        })
        if (res.ok) {
          const json = await res.json()
          setTasks((prev) => [json.doc, ...prev])
        }
      } else {
        // Update existing card
        const res = await fetch(`/api/tasks/${id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(dataToSave),
        })

        if (res.ok) {
          const json = await res.json()
          setTasks((prev) => prev.map((t) => (t.id === id ? json.doc : t)))
        }
      }
      setActiveModalCard(null)
    } catch (err) {
      console.error('Error saving task:', err)
    } finally {
      setIsSaving(false)
    }
  }

  // Superadmin: Delete Card
  const handleDeleteCard = async (taskId: string) => {
    if (!isSuperAdmin) {
      alert('Only Superadmin can delete tasks.')
      return
    }
    if (!confirm('Are you sure you want to delete this card?')) return
    try {
      await fetch(`/api/tasks/${taskId}`, { method: 'DELETE' })
      setTasks((prev) => prev.filter((t) => t.id !== taskId))
      setActiveModalCard(null)
    } catch (err) {
      console.error('Error deleting card:', err)
    }
  }

  // Toggle checklist item in modal
  const handleToggleChecklist = (idx: number) => {
    if (!activeModalCard) return
    const list = [...(activeModalCard.checklist || [])]
    list[idx] = { ...list[idx], completed: !list[idx].completed }
    setActiveModalCard({ ...activeModalCard, checklist: list })
  }

  // Add checklist item in modal
  const handleAddChecklistItem = () => {
    if (!activeModalCard || !newChecklistText.trim()) return
    const list = [...(activeModalCard.checklist || [])]
    list.push({ text: newChecklistText.trim(), completed: false })
    setActiveModalCard({ ...activeModalCard, checklist: list })
    setNewChecklistText('')
  }

  // Delete checklist item
  const handleDeleteChecklistItem = (idx: number) => {
    if (!activeModalCard) return
    const list = (activeModalCard.checklist || []).filter((_, i) => i !== idx)
    setActiveModalCard({ ...activeModalCard, checklist: list })
  }

  // Toggle label preset
  const handleToggleLabelPreset = (preset: { text: string; color: TaskLabel['color'] }) => {
    if (!activeModalCard) return
    const current = activeModalCard.labels || []
    const exists = current.some((l) => l.text === preset.text)
    let updated: TaskLabel[]
    if (exists) {
      updated = current.filter((l) => l.text !== preset.text)
    } else {
      updated = [...current, preset]
    }
    setActiveModalCard({ ...activeModalCard, labels: updated })
  }

  // Format Due Date Display
  const formatDueDate = (dateStr?: string) => {
    if (!dateStr) return null
    const d = new Date(dateStr)
    const now = new Date()
    const isPast = d.getTime() < now.getTime()
    const isSoon = d.getTime() - now.getTime() < 86400000 * 2 && !isPast

    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    const formatted = `${monthNames[d.getMonth()]} ${d.getDate()}`

    return {
      text: formatted,
      statusClass: isPast ? 'due-overdue' : isSoon ? 'due-soon' : 'due-normal',
    }
  }

  return (
    <div className={`trello-workspace ${isStandalone ? 'trello-standalone' : ''}`}>
      {/* 1. TOP APP BAR (Dark Blue Brand Bar) */}
      <div className="trello-topbar">
        <div className="topbar-left">
          <div className="trello-brand">
            <span className="trello-icon-badge">✓</span>
            <span>Work Tasks</span>
          </div>
          <button className="topbar-btn" onClick={() => fetchData()} title="Refresh Board">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span>Sync</span>
          </button>
        </div>

        <div className="topbar-right">
          {isSuperAdmin && (
            <button
              className="topbar-btn"
              onClick={() => {
                if (activeModalCard) return
                const defaultCol = columnsData[0]?.id
                const newCard: TaskItem = {
                  id: `new-${Date.now()}`,
                  title: 'New Work Task',
                  column: defaultCol,
                  status: 'todo',
                  priority: 'medium',
                  assignmentType: 'role',
                  assignedRole: 'kitchen',
                  icon: '',
                  labels: [],
                }
                setActiveModalCard(newCard)
              }}
            >
              <Plus size={15} />
              <span>Create Task</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. BOARD HEADER (Title, Stars, Team pill, Public pill, Avatars, Butler, Menu) */}
      <div className="trello-board-header">
        <div className="board-header-left">
          <h1 className="board-title-text">Work Task Board</h1>

          <button
            className={`icon-star-btn ${isStarred ? 'starred' : ''}`}
            onClick={() => setIsStarred(!isStarred)}
            title="Star this board"
          >
            <Star size={16} fill={isStarred ? '#ffd700' : 'none'} />
          </button>

          <div className="header-divider" />

          <div className="header-pill">
            <span className="tag-badge">ENT</span>
            <span>Blackforest / Seyal Team</span>
          </div>

          <div className="header-divider" />

          <div className="header-pill">
            <Globe size={14} />
            <span>Workspace</span>
          </div>

          <div className="header-divider" />

          {/* Member Avatar Stack */}
          <div className="avatar-stack">
            {employees.slice(0, 4).map((emp, i) => (
              <div key={emp.id || i} className="avatar-circle" title={emp.name}>
                {emp.name.slice(0, 2).toUpperCase()}
              </div>
            ))}
            {employees.length > 4 && (
              <div className="avatar-circle avatar-count" title="More team members">
                +{employees.length - 4}
              </div>
            )}
          </div>
        </div>

        <div className="board-header-right">
          {currentUser && (
            <div className="header-pill" title={`Logged in as ${currentUser.role || 'user'}`}>
              <Users size={14} />
              <span>
                {currentUser.name || currentUser.email} ({currentUser.role || 'user'})
              </span>
            </div>
          )}

          <button className="header-pill" onClick={() => alert('Butler automations: All rules are active!')}>
            <Zap size={14} />
            <span>Butler</span>
          </button>

          <button
            className="header-pill"
            onClick={() =>
              alert(
                'Work Tasks Module:\n- Only Superadmin can create/edit columns and create/delete tasks.\n- View tasks by Custom Lists, by Role, or by Individual.',
              )
            }
          >
            <MoreHorizontal size={14} />
            <span>Show Menu</span>
          </button>
        </div>
      </div>

      {/* 3. VIEW MODE & FILTERS TOOLBAR */}
      <div className="trello-filter-toolbar">
        {/* View Switchers: Board Lists | By Role | By Individual */}
        <div className="view-switchers">
          <button
            className={`view-tab ${viewMode === 'board' ? 'active' : ''}`}
            onClick={() => setViewMode('board')}
          >
            <Columns size={13} />
            <span>Board Lists ({columnsData.length})</span>
          </button>
          <button
            className={`view-tab ${viewMode === 'role' ? 'active' : ''}`}
            onClick={() => setViewMode('role')}
          >
            <span>👥 By Role</span>
          </button>
          <button
            className={`view-tab ${viewMode === 'individual' ? 'active' : ''}`}
            onClick={() => setViewMode('individual')}
          >
            <span>👤 By Individual</span>
          </button>
        </div>

        {/* Filter Controls */}
        <div className="filter-controls">
          <div className="search-box">
            <Search size={14} />
            <input
              type="text"
              placeholder="Search cards..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <X size={12} style={{ cursor: 'pointer' }} onClick={() => setSearchQuery('')} />
            )}
          </div>

          <select
            className="filter-select"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
          >
            <option value="all">All Roles</option>
            {availableRoles.map((r) => (
              <option key={r.value} value={r.value}>
                {r.emoji} {r.label}
              </option>
            ))}
          </select>

          <select
            className="filter-select"
            value={individualFilter}
            onChange={(e) => setIndividualFilter(e.target.value)}
          >
            <option value="all">All Individuals</option>
            {availableEmployees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                👤 {emp.name}
              </option>
            ))}
          </select>

          <select
            className="filter-select"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
          >
            <option value="all">All Priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <select
            className="filter-select"
            value={timingFilter}
            onChange={(e) => setTimingFilter(e.target.value as any)}
          >
            <option value="all">All Punch Timings</option>
            <option value="after_punch_in">☀️ After Punch-In</option>
            <option value="before_punch_out">🌙 Before Punch-Out</option>
          </select>

          {(searchQuery || roleFilter !== 'all' || individualFilter !== 'all' || priorityFilter !== 'all' || timingFilter !== 'all') && (
            <button
              className="clear-filter-btn"
              onClick={() => {
                setSearchQuery('')
                setRoleFilter('all')
                setIndividualFilter('all')
                setPriorityFilter('all')
                setTimingFilter('all')
              }}
            >
              Clear Filters
            </button>
          )}
        </div>
      </div>

      {/* 4. MAIN KANBAN BOARD CANVAS */}
      <div className="trello-board-canvas" onClick={() => setActiveColumnMenu(null)}>
        {/* EMPTY STATE: When Superadmin has not created any columns yet */}
        {((viewMode === 'board' && columnsData.length === 0) ||
          (viewMode === 'role' && columns.length === 0) ||
          (viewMode === 'individual' && columns.length === 0)) && !isAddingList && (
          <div className="empty-board-banner">
            <div className="banner-icon">
              <Columns size={28} />
            </div>
            <h3>
              {viewMode === 'role'
                ? 'No Role Lists Created Yet'
                : viewMode === 'individual'
                ? 'No Individual Lists Created Yet'
                : 'No Lists Created Yet'}
            </h3>
            {isSuperAdmin ? (
              <>
                <p>
                  {viewMode === 'role'
                    ? "You haven't created any role lists yet. As Superadmin, click '+ Add another list' to create a role column manually."
                    : viewMode === 'individual'
                    ? "You haven't created any individual employee lists yet. As Superadmin, click '+ Add another list' to create an individual column manually."
                    : "As Superadmin, you have full control over the board. Create your first column list to get started."}
                </p>
                <button onClick={() => setIsAddingList(true)}>
                  <Plus size={16} />
                  <span>
                    {viewMode === 'role'
                      ? 'Add Role List'
                      : viewMode === 'individual'
                      ? 'Add Employee List'
                      : 'Add First List'}
                  </span>
                </button>
              </>
            ) : (
              <p>
                No task lists have been configured for this view. Please contact a Superadmin to create columns.
              </p>
            )}
          </div>
        )}

        {/* COLUMNS */}
        {columns.map((col) => {
          const isAddingCard = inlineAddingCol === col.id
          const isMenuOpen = activeColumnMenu === col.id

          return (
            <div key={col.id} className="trello-list">
              {/* Column Header */}
              <div className="list-header">
                <div className="list-title-wrap">
                  <span className="list-title" title={col.title}>
                    {col.title}
                  </span>
                  <span className="list-count-badge">{col.tasks.length}</span>
                </div>

                {/* Superadmin Menu for Custom Columns */}
                {(viewMode === 'board' || viewMode === 'role' || viewMode === 'individual') && col.isCustom && isSuperAdmin && (
                  <div
                    className="column-menu-wrapper"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      className="list-menu-btn"
                      onClick={() => setActiveColumnMenu(isMenuOpen ? null : col.id)}
                      title="List actions"
                    >
                      <MoreHorizontal size={15} />
                    </button>

                    {isMenuOpen && (
                      <div className="column-menu-popover">
                        <div className="popover-header">
                          <span>List Actions</span>
                          <button onClick={() => setActiveColumnMenu(null)}>
                            <X size={14} />
                          </button>
                        </div>
                        <button
                          className="popover-item"
                          onClick={() => handleRenameColumn(col.id)}
                        >
                          <Edit2 size={13} />
                          <span>Rename List</span>
                        </button>
                        <button
                          className="popover-item danger"
                          onClick={() => handleDeleteColumn(col.id)}
                        >
                          <Trash2 size={13} />
                          <span>Delete List</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Column Cards Container */}
              <div className="list-cards">
                {col.tasks.map((task) => {
                  const dueDateMeta = formatDueDate(task.dueDate)
                  const completedChecklistCount = (task.checklist || []).filter((c) => c.completed).length
                  const totalChecklistCount = (task.checklist || []).length

                  // Resolve assigned employee name
                  let empName = ''
                  if (task.assignedEmployee) {
                    if (typeof task.assignedEmployee === 'object') {
                      empName = task.assignedEmployee.name || ''
                    } else {
                      const found = employees.find((e) => e.id === task.assignedEmployee)
                      if (found) empName = found.name
                    }
                  }

                  // Resolve role emoji
                  const roleObj = DEFAULT_ROLES.find((r) => r.value === task.assignedRole)

                  return (
                    <div
                      key={task.id}
                      className="trello-card"
                      onClick={() => setActiveModalCard(task)}
                    >
                      {/* Label Pills */}
                      {task.labels && task.labels.length > 0 && (
                        <div className="card-labels">
                          {task.labels.map((lbl, idx) => (
                            <span key={idx} className={`card-label-pill label-${lbl.color}`}>
                              {lbl.text}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Card Title */}
                      <div className="card-title" style={{ display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
                        {viewMode === 'individual' && (col as any).employeeId && (
                          <input
                            type="checkbox"
                            checked={(task.completedBy || []).some(
                              (emp) => (typeof emp === 'string' ? emp : emp.id) === (col as any).employeeId
                            )}
                            onClick={(e) => {
                              e.stopPropagation()
                              toggleTaskCompletion(task, (col as any).employeeId)
                            }}
                            title="Mark as Done for this Employee"
                            style={{ marginTop: '2px', cursor: 'pointer', transform: 'scale(1.2)' }}
                          />
                        )}
                        {task.icon && (
                          <span style={{ fontSize: '18px', lineHeight: 1, flexShrink: 0 }}>
                            {resolveCardEmoji(task.icon)}
                          </span>
                        )}
                        <span>{task.title}</span>
                      </div>

                      {/* Badges & Avatars */}
                      <div className="card-footer-row">
                        <div className="card-badges">
                          {/* Recurrence Frequency Badge */}
                          <span
                            className="badge-item badge-recurrence"
                            title={`Recurrence: ${task.frequency || 'Daily'}`}
                            style={{
                              backgroundColor:
                                task.frequency === 'random'
                                  ? 'rgba(236, 72, 153, 0.18)'
                                  : task.frequency === 'hourly'
                                    ? 'rgba(14, 165, 233, 0.18)'
                                    : task.frequency === 'weekly'
                                      ? 'rgba(168, 85, 247, 0.18)'
                                      : task.frequency === 'monthly'
                                        ? 'rgba(249, 115, 22, 0.18)'
                                        : 'rgba(100, 116, 139, 0.2)',
                              color:
                                task.frequency === 'random'
                                  ? '#ec4899'
                                  : task.frequency === 'hourly'
                                    ? '#38bdf8'
                                    : task.frequency === 'weekly'
                                      ? '#c084fc'
                                      : task.frequency === 'monthly'
                                        ? '#fb923c'
                                        : '#94a3b8',
                              border: `1px solid ${
                                task.frequency === 'random'
                                  ? 'rgba(236, 72, 153, 0.35)'
                                  : task.frequency === 'hourly'
                                    ? 'rgba(56, 189, 248, 0.3)'
                                    : task.frequency === 'weekly'
                                      ? 'rgba(192, 132, 252, 0.3)'
                                      : task.frequency === 'monthly'
                                        ? 'rgba(251, 146, 60, 0.3)'
                                        : 'rgba(148, 163, 184, 0.25)'
                              }`,
                              fontWeight: 600,
                              fontSize: '11px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '3px',
                              padding: '2px 7px',
                              borderRadius: '4px',
                            }}
                          >
                            <Clock size={11} />
                            <span>
                              {task.frequency === 'random'
                                ? `🎲 Random (${task.randomIntervalValue || 2}${task.randomIntervalUnit === 'minutes' ? 'm' : 'h'})`
                                : task.frequency
                                  ? task.frequency.charAt(0).toUpperCase() + task.frequency.slice(1)
                                  : 'Daily'}
                            </span>
                          </span>

                          {/* Punch Timing Badge (After Punch-In vs Before Punch-Out) */}
                          <span
                            className="badge-item badge-timing"
                            title={
                              task.taskTiming === 'before_punch_out'
                                ? 'Required Before Punch-Out'
                                : 'Required After Punch-In'
                            }
                            style={{
                              backgroundColor:
                                task.taskTiming === 'before_punch_out'
                                  ? 'rgba(245, 158, 11, 0.2)'
                                  : 'rgba(16, 185, 129, 0.16)',
                              color:
                                task.taskTiming === 'before_punch_out'
                                  ? '#fbbf24'
                                  : '#34d399',
                              border: `1px solid ${
                                task.taskTiming === 'before_punch_out'
                                  ? 'rgba(245, 158, 11, 0.4)'
                                  : 'rgba(16, 185, 129, 0.35)'
                              }`,
                              fontWeight: 600,
                              fontSize: '11px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '3px',
                              padding: '2px 7px',
                              borderRadius: '4px',
                            }}
                          >
                            <span>
                              {task.taskTiming === 'before_punch_out'
                                ? '🌙 Before Punch-Out'
                                : '☀️ After Punch-In'}
                            </span>
                          </span>

                          {/* Chef Target Badge if applicable */}
                          {task.chefType && task.chefType !== 'both' && (
                            <span
                              className="badge-item badge-chef"
                              title={`Chef Target: ${task.chefType === 'kitchen' ? 'Kitchen Chef' : 'Stock Chef'}`}
                              style={{
                                backgroundColor: task.chefType === 'kitchen' ? 'rgba(16, 185, 129, 0.18)' : 'rgba(245, 158, 11, 0.18)',
                                color: task.chefType === 'kitchen' ? '#10b981' : '#f59e0b',
                                border: `1px solid ${task.chefType === 'kitchen' ? 'rgba(16, 185, 129, 0.3)' : 'rgba(245, 158, 11, 0.3)'}`,
                                fontWeight: 600,
                                fontSize: '11px',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px',
                                padding: '2px 6px',
                                borderRadius: '4px',
                              }}
                            >
                              <span>{task.chefType === 'kitchen' ? '🔪 Kitchen Chef' : '📦 Stock Chef'}</span>
                            </span>
                          )}

                          {/* Description Icon */}
                          {task.description && (
                            <span className="badge-item" title="This card has a description.">
                              <AlignLeft size={13} />
                            </span>
                          )}

                          {/* Checklist Icon */}
                          {totalChecklistCount > 0 && (
                            <span
                              className="badge-item"
                              title={`Checklist items: ${completedChecklistCount}/${totalChecklistCount}`}
                            >
                              <CheckSquare size={12} />
                              <span>
                                {completedChecklistCount}/{totalChecklistCount}
                              </span>
                            </span>
                          )}

                          {/* Photo Proof Required Icon */}
                          {task.requiresPhoto && (
                            <span
                              className="badge-item"
                              title="Photo proof is required to complete this task"
                              style={{ color: '#d97706', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                            >
                              <Camera size={12} />
                              <span style={{ fontSize: '10px', fontWeight: 600 }}>Photo</span>
                            </span>
                          )}
                        </div>

                        <div className="card-footer-right">
                          {/* Assignee Name (Show if assigned to specific individual) */}
                          {empName && (
                            <span className="individual-badge" title={empName}>
                              👤 {empName}
                            </span>
                          )}

                          {task.priority && (
                            <span className={`card-label-pill label-priority-${task.priority}`}>
                              {task.priority.charAt(0).toUpperCase() + task.priority.slice(1)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}

                {/* Inline Quick Add Composer (Superadmin Only) */}
                {isAddingCard && isSuperAdmin && (
                  <div className="inline-card-composer">
                    <textarea
                      autoFocus
                      className="composer-textarea"
                      placeholder="Enter a title for this card..."
                      value={inlineTitle}
                      onChange={(e) => setInlineTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault()
                          handleQuickAddCard(col.id)
                        } else if (e.key === 'Escape') {
                          setInlineAddingCol(null)
                        }
                      }}
                    />
                    <div className="composer-actions">
                      <button className="btn-add" onClick={() => handleQuickAddCard(col.id)}>
                        Add card
                      </button>
                      <button
                        className="btn-cancel"
                        onClick={() => {
                          setInlineAddingCol(null)
                          setInlineTitle('')
                        }}
                      >
                        <X size={18} />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Column Footer: Only Superadmin can add cards */}
              {!isAddingCard && isSuperAdmin && (
                <div className="list-footer">
                  <button
                    className="add-card-btn"
                    onClick={() => {
                      setInlineAddingCol(col.id)
                      setInlineTitle('')
                    }}
                  >
                    <Plus size={16} />
                    <span>Add a card</span>
                  </button>
                </div>
              )}
            </div>
          )
        })}

        {/* Superadmin: Add Another List button & form */}
        {(viewMode === 'board' || viewMode === 'role' || viewMode === 'individual') && isSuperAdmin && (
          <div className="add-list-container">
            {isAddingList ? (
              <div className="inline-add-list-form">
                {viewMode === 'role' ? (
                  <div className="add-list-dropdown-group">
                    <label className="add-list-field-label">Select Role List</label>
                    <select
                      autoFocus
                      className="add-list-select"
                      value={selectedRoleForCol}
                      onChange={(e) => setSelectedRoleForCol(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          handleAddColumn()
                        } else if (e.key === 'Escape') {
                          setIsAddingList(false)
                        }
                      }}
                    >
                      <option value="">-- Select a Role --</option>
                      {DEFAULT_ROLES.map((r) => {
                        const alreadyExists = columnsData.some((c) => c.role === r.value)
                        return (
                          <option key={r.value} value={r.value} disabled={alreadyExists}>
                            {r.emoji} {r.label} {alreadyExists ? '✓ (Already added)' : ''}
                          </option>
                        )
                      })}
                    </select>
                  </div>
                ) : viewMode === 'individual' ? (
                  <div className="add-list-dropdown-group">
                    <label className="add-list-field-label">Select Employee List</label>

                    {/* Step 1: Filter by Role */}
                    <label className="add-list-field-sublabel">1. Choose Role / Team</label>
                    <select
                      className="add-list-role-filter-select"
                      value={selectedRoleForEmpFilter}
                      onChange={(e) => {
                        setSelectedRoleForEmpFilter(e.target.value)
                        setSelectedEmployeeForCol('')
                      }}
                    >
                      <option value="">-- All Roles / Teams --</option>
                      {DEFAULT_ROLES.map((r) => {
                        const count = employees.filter((e) => {
                          const empTeam = (e.team || '').toLowerCase().replace(/[\s_-]+/g, '')
                          const rVal = r.value.toLowerCase().replace(/[\s_-]+/g, '')
                          return empTeam === rVal
                        }).length
                        return (
                          <option key={r.value} value={r.value}>
                            {r.emoji} {r.label} ({count})
                          </option>
                        )
                      })}
                    </select>

                    {/* Step 2: Select Employee from chosen role */}
                    <label className="add-list-field-sublabel" style={{ marginTop: '6px' }}>
                      2. Select Employee
                    </label>
                    <select
                      autoFocus
                      className="add-list-select"
                      value={selectedEmployeeForCol}
                      onChange={(e) => setSelectedEmployeeForCol(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          handleAddColumn()
                        } else if (e.key === 'Escape') {
                          setIsAddingList(false)
                        }
                      }}
                    >
                      <option value="">
                        {selectedRoleForEmpFilter
                          ? `-- Select ${DEFAULT_ROLES.find((r) => r.value === selectedRoleForEmpFilter)?.label || 'Employee'} (${filteredEmployeesForDropdown.length}) --`
                          : `-- Select an Employee (${filteredEmployeesForDropdown.length}) --`}
                      </option>
                      {filteredEmployeesForDropdown.map((emp) => {
                        const alreadyExists = columnsData.some((c) => {
                          const colEmpId =
                            typeof c.assignedEmployee === 'object'
                              ? c.assignedEmployee?.id
                              : c.assignedEmployee
                          return colEmpId === emp.id
                        })
                        return (
                          <option key={emp.id} value={emp.id} disabled={alreadyExists}>
                            👤 {emp.name} {emp.team ? `(${emp.team})` : ''} {alreadyExists ? '✓ (Already added)' : ''}
                          </option>
                        )
                      })}
                    </select>
                  </div>
                ) : (
                  <input
                    autoFocus
                    placeholder="Enter list title (e.g. To Do, In Progress)..."
                    value={newColumnTitle}
                    onChange={(e) => setNewColumnTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        handleAddColumn()
                      } else if (e.key === 'Escape') {
                        setIsAddingList(false)
                      }
                    }}
                  />
                )}
                <div className="form-actions">
                  <button
                    className="btn-primary"
                    onClick={handleAddColumn}
                    disabled={
                      viewMode === 'role'
                        ? !selectedRoleForCol
                        : viewMode === 'individual'
                        ? !selectedEmployeeForCol
                        : !newColumnTitle.trim()
                    }
                  >
                    {viewMode === 'role'
                      ? 'Add role list'
                      : viewMode === 'individual'
                      ? 'Add employee list'
                      : 'Add list'}
                  </button>
                  <button
                    className="btn-cancel"
                    onClick={() => {
                      setIsAddingList(false)
                      setNewColumnTitle('')
                      setSelectedRoleForCol('')
                      setSelectedEmployeeForCol('')
                      setSelectedRoleForEmpFilter('')
                    }}
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>
            ) : (
              <button className="add-list-btn" onClick={() => setIsAddingList(true)}>
                <Plus size={16} />
                <span>
                  {viewMode === 'role'
                    ? 'Add another role list'
                    : viewMode === 'individual'
                    ? 'Add another employee list'
                    : 'Add another list'}
                </span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* 5. INTERACTIVE TRELLO CARD DETAIL MODAL */}
      {activeModalCard && (
        <div className="trello-modal-backdrop" onClick={() => setActiveModalCard(null)}>
          <div className="trello-modal" onClick={(e) => e.stopPropagation()}>
            <button
              className="modal-close-btn"
              onClick={() => setActiveModalCard(null)}
              title="Close"
            >
              <X size={20} />
            </button>

            {/* Modal Header */}
            <div className="modal-header">
              <input
                className="modal-title-input"
                value={activeModalCard.title}
                disabled={!isSuperAdmin}
                onChange={(e) =>
                  setActiveModalCard({ ...activeModalCard, title: e.target.value })
                }
              />
              <div className="modal-subtitle">
                in list{' '}
                <span>
                  {(() => {
                    const colId = getTaskColumnId(activeModalCard)
                    const found = columnsData.find((c) => c.id === colId)
                    return found?.title || 'Uncategorized'
                  })()}
                </span>
              </div>
            </div>

            {/* Modal Body */}
            <div className="modal-body">
              {/* Left Main Content */}
              <div className="modal-main-content">
                {/* Task Icon / Emoji Picker (Mobile App Display) */}
                <div
                  className="modal-section"
                  style={{
                    marginBottom: '16px',
                    background: '#f8fafc',
                    padding: '12px 14px',
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: '8px',
                    }}
                  >
                    <span
                      className="section-label"
                      style={{
                        margin: 0,
                        fontWeight: 700,
                        fontSize: '13px',
                        color: '#1e293b',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                      }}
                    >
                      <Smile size={16} />
                      <span>Task Icon (Mobile App Display)</span>
                    </span>
                    {activeModalCard.icon && isSuperAdmin && (
                      <button
                        type="button"
                        onClick={() =>
                          setActiveModalCard({ ...activeModalCard, icon: '' })
                        }
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#ef4444',
                          fontSize: '12px',
                          fontWeight: 600,
                          cursor: 'pointer',
                          padding: '2px 6px',
                        }}
                      >
                        Clear Icon ✕
                      </button>
                    )}
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      marginBottom: '10px',
                    }}
                  >
                    {/* Large Preview Circle matching Mobile App style */}
                    <div
                      style={{
                        width: '46px',
                        height: '46px',
                        borderRadius: '50%',
                        backgroundColor: activeModalCard.icon ? '#EEF2FF' : '#F1F5F9',
                        border: activeModalCard.icon
                          ? '2px solid #6366F1'
                          : '1px dashed #94A3B8',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '26px',
                        flexShrink: 0,
                        boxShadow: activeModalCard.icon
                          ? '0 2px 4px rgba(99, 102, 241, 0.15)'
                          : 'none',
                      }}
                      title="Task Icon Preview as shown in employee app"
                    >
                      {resolveCardEmoji(activeModalCard.icon) || '📋'}
                    </div>

                    {/* Direct text/keyboard input so user can type/paste from phone keyboard */}
                    <div style={{ flex: 1 }}>
                      <input
                        type="text"
                        placeholder="Type or paste emoji from your keyboard (e.g. 🧹, 🍲, 🎂, 🎯, 💡)..."
                        value={activeModalCard.icon || ''}
                        disabled={!isSuperAdmin}
                        onChange={(e) =>
                          setActiveModalCard({
                            ...activeModalCard,
                            icon: e.target.value,
                          })
                        }
                        style={{
                          width: '100%',
                          padding: '8px 12px',
                          borderRadius: '6px',
                          border: '1px solid #cbd5e1',
                          fontSize: '14px',
                          fontWeight: 500,
                          backgroundColor: isSuperAdmin ? '#fff' : '#f8fafc',
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                  </div>

                  {/* Mobile-keyboard style Emoji Palette */}
                  {isSuperAdmin && (
                    <div
                      style={{
                        background: '#fff',
                        borderRadius: '6px',
                        border: '1px solid #e2e8f0',
                        padding: '8px',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          gap: '4px',
                          overflowX: 'auto',
                          paddingBottom: '6px',
                          borderBottom: '1px solid #f1f5f9',
                          marginBottom: '6px',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedEmojiCat('all')}
                          style={{
                            padding: '3px 8px',
                            fontSize: '11px',
                            fontWeight: selectedEmojiCat === 'all' ? 700 : 500,
                            borderRadius: '4px',
                            border: 'none',
                            background:
                              selectedEmojiCat === 'all' ? '#2563eb' : '#f1f5f9',
                            color: selectedEmojiCat === 'all' ? '#fff' : '#475569',
                            cursor: 'pointer',
                          }}
                        >
                          All
                        </button>
                        {EMOJI_CATEGORIES.map((cat) => (
                          <button
                            key={cat.name}
                            type="button"
                            onClick={() => setSelectedEmojiCat(cat.name)}
                            style={{
                              padding: '3px 8px',
                              fontSize: '11px',
                              fontWeight: selectedEmojiCat === cat.name ? 700 : 500,
                              borderRadius: '4px',
                              border: 'none',
                              background:
                                selectedEmojiCat === cat.name ? '#2563eb' : '#f1f5f9',
                              color:
                                selectedEmojiCat === cat.name ? '#fff' : '#475569',
                              cursor: 'pointer',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {cat.icon} {cat.name}
                          </button>
                        ))}
                      </div>

                      {/* Grid of Emojis like mobile emoji keyboard */}
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fill, minmax(36px, 1fr))',
                          gap: '4px',
                          maxHeight: '130px',
                          overflowY: 'auto',
                          padding: '2px',
                        }}
                      >
                        {(selectedEmojiCat === 'all'
                          ? EMOJI_CATEGORIES.flatMap((c) => c.emojis)
                          : EMOJI_CATEGORIES.find((c) => c.name === selectedEmojiCat)
                              ?.emojis || []
                        ).map((emoji, idx) => {
                          const isSelected = activeModalCard.icon === emoji
                          return (
                            <button
                              key={`${emoji}-${idx}`}
                              type="button"
                              onClick={() =>
                                setActiveModalCard({
                                  ...activeModalCard,
                                  icon: emoji,
                                })
                              }
                              style={{
                                fontSize: '20px',
                                lineHeight: '1',
                                padding: '6px 4px',
                                borderRadius: '6px',
                                border: isSelected
                                  ? '2px solid #2563eb'
                                  : '1px solid transparent',
                                backgroundColor: isSelected ? '#eff6ff' : 'transparent',
                                cursor: 'pointer',
                                transition: 'all 0.15s ease',
                              }}
                              title={emoji}
                              onMouseEnter={(e) => {
                                if (!isSelected)
                                  e.currentTarget.style.backgroundColor = '#f1f5f9'
                              }}
                              onMouseLeave={(e) => {
                                if (!isSelected)
                                  e.currentTarget.style.backgroundColor = 'transparent'
                              }}
                            >
                              {emoji}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Meta Grid (Column, Members, Role, Due Date) */}
                <div className="modal-meta-grid">
                  {/* Column List Selector */}
                  <div className="meta-group">
                    <span className="meta-title">List / Column</span>
                    <div className="meta-value-chips">
                      <select
                        style={{ padding: '4px 8px', borderRadius: '4px', border: '1px solid #ccc' }}
                        value={getTaskColumnId(activeModalCard) || ''}
                        disabled={!isSuperAdmin}
                        onChange={(e) =>
                          setActiveModalCard({
                            ...activeModalCard,
                            column: e.target.value || undefined,
                          })
                        }
                      >
                        <option value="">None / Uncategorized</option>
                        {columnsData.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Role */}
                  <div className="meta-group">
                    <span className="meta-title">Assigned Role</span>
                    <div className="meta-value-chips">
                      <select
                        style={{ padding: '4px 8px', borderRadius: '4px', border: '1px solid #ccc' }}
                        value={activeModalCard.assignedRole || ''}
                        disabled={!isSuperAdmin}
                        onChange={(e) =>
                          setActiveModalCard({
                            ...activeModalCard,
                            assignedRole: e.target.value || undefined,
                          })
                        }
                      >
                        <option value="">No Role</option>
                        {availableRoles.length > 0 ? (
                          <>
                            <optgroup label="Created / Active Roles">
                              {availableRoles.map((r) => (
                                <option key={r.value} value={r.value}>
                                  {r.emoji} {r.label}
                                </option>
                              ))}
                            </optgroup>
                            <optgroup label="Other Standard Roles">
                              {DEFAULT_ROLES.filter(
                                (r) => !availableRoles.some((ar) => ar.value === r.value),
                              ).map((r) => (
                                <option key={r.value} value={r.value}>
                                  {r.emoji} {r.label}
                                </option>
                              ))}
                            </optgroup>
                          </>
                        ) : (
                          DEFAULT_ROLES.map((r) => (
                            <option key={r.value} value={r.value}>
                              {r.emoji} {r.label}
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                  </div>

                  {/* Chef Sub-Type (Kitchen, Stock, Both) when Chef Role is selected */}
                  {(activeModalCard.assignedRole || '').toLowerCase() === 'chef' && (
                    <div className="meta-group">
                      <span className="meta-title">Chef Target</span>
                      <div className="meta-value-chips">
                        <select
                          style={{ padding: '4px 8px', borderRadius: '4px', border: '1px solid #ccc', fontWeight: 600 }}
                          value={activeModalCard.chefType || 'both'}
                          disabled={!isSuperAdmin}
                          onChange={(e) =>
                            setActiveModalCard({
                              ...activeModalCard,
                              chefType: e.target.value as any,
                            })
                          }
                        >
                          <option value="both">🍳 All / Both Chefs (Kitchen & Stock)</option>
                          <option value="kitchen">🔪 Kitchen Chef Only</option>
                          <option value="stock">📦 Stock / Prep Chef Only</option>
                        </select>
                      </div>
                    </div>
                  )}

                  {/* Individual Assignee */}
                  <div className="meta-group">
                    <span className="meta-title">Assigned Individual</span>
                    <div className="meta-value-chips">
                      {(() => {
                        const currentRoleObj = DEFAULT_ROLES.find(
                          (r) => r.value === activeModalCard.assignedRole,
                        )
                        const roleLabel = currentRoleObj?.label || activeModalCard.assignedRole

                        // Determine current select value
                        let selectedVal = ''
                        if (
                          typeof activeModalCard.assignedEmployee === 'object' &&
                          activeModalCard.assignedEmployee?.id
                        ) {
                          selectedVal = activeModalCard.assignedEmployee.id
                        } else if (
                          activeModalCard.assignedEmployee &&
                          activeModalCard.assignedEmployee !== 'unassigned' &&
                          activeModalCard.assignedEmployee !== 'all'
                        ) {
                          selectedVal = activeModalCard.assignedEmployee
                        } else if (
                          (activeModalCard.assignmentType as string) === 'unassigned' ||
                          activeModalCard.assignedEmployee === 'unassigned'
                        ) {
                          selectedVal = 'unassigned'
                        } else if (activeModalCard.assignedRole) {
                          selectedVal = 'all'
                        } else {
                          selectedVal = 'unassigned'
                        }

                        // Split employees into role-matching and others
                        const roleKeyClean = (activeModalCard.assignedRole || '')
                          .toLowerCase()
                          .replace(/[\s_-]+/g, '')
                        const roleEmployees = roleKeyClean
                          ? employees.filter(
                              (e) => (e.team || '').toLowerCase().replace(/[\s_-]+/g, '') === roleKeyClean,
                            )
                          : []
                        const otherEmployees = roleKeyClean
                          ? employees.filter(
                              (e) => (e.team || '').toLowerCase().replace(/[\s_-]+/g, '') !== roleKeyClean,
                            )
                          : employees

                        return (
                          <select
                            style={{ padding: '4px 8px', borderRadius: '4px', border: '1px solid #ccc' }}
                            value={selectedVal}
                            disabled={!isSuperAdmin}
                            onChange={(e) => {
                              const val = e.target.value
                              if (val === 'all') {
                                setActiveModalCard({
                                  ...activeModalCard,
                                  assignedEmployee: undefined,
                                  assignmentType: 'role',
                                })
                              } else if (val === 'unassigned') {
                                setActiveModalCard({
                                  ...activeModalCard,
                                  assignedEmployee: 'unassigned',
                                  assignmentType: 'unassigned' as any,
                                })
                              } else {
                                setActiveModalCard({
                                  ...activeModalCard,
                                  assignedEmployee: val,
                                  assignmentType: activeModalCard.assignedRole ? 'both' : 'individual',
                                })
                              }
                            }}
                          >
                            {activeModalCard.assignedRole ? (
                              <>
                                <option value="all">
                                  👥 All {roleLabel}s (Default - All in Role)
                                </option>
                                <option value="unassigned">⚪ Unassigned</option>
                                {roleEmployees.length > 0 && (
                                  <optgroup label={`Specific ${roleLabel}s`}>
                                    {roleEmployees.map((emp) => (
                                      <option key={emp.id} value={emp.id}>
                                        👤 {emp.name} ({roleLabel})
                                      </option>
                                    ))}
                                  </optgroup>
                                )}
                              </>
                            ) : (
                              <>
                                <option value="unassigned">Unassigned</option>
                                {employees.map((emp) => (
                                  <option key={emp.id} value={emp.id}>
                                    👤 {emp.name} ({emp.team || 'Staff'})
                                  </option>
                                ))}
                              </>
                            )}
                          </select>
                        )
                      })()}
                    </div>
                  </div>

                  {/* Priority */}
                  <div className="meta-group">
                    <span className="meta-title">Priority</span>
                    <div className="meta-value-chips">
                      <select
                        style={{ padding: '4px 8px', borderRadius: '4px', border: '1px solid #ccc' }}
                        value={activeModalCard.priority || 'medium'}
                        disabled={!isSuperAdmin}
                        onChange={(e) =>
                          setActiveModalCard({
                            ...activeModalCard,
                            priority: e.target.value as any,
                          })
                        }
                      >
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                        <option value="urgent">Urgent</option>
                      </select>
                    </div>
                  </div>

                  {/* Recurrence Frequency (Daily, Weekly, Monthly, Hourly, Random) */}
                  <div className="meta-group">
                    <span className="meta-title">Recurrence</span>
                    <div className="meta-value-chips">
                      <select
                        style={{ padding: '4px 8px', borderRadius: '4px', border: '1px solid #ccc', fontWeight: 600 }}
                        value={activeModalCard.frequency || 'daily'}
                        disabled={!isSuperAdmin}
                        onChange={(e) =>
                          setActiveModalCard({
                            ...activeModalCard,
                            frequency: e.target.value as any,
                          })
                        }
                      >
                        <option value="daily">🔁 Daily</option>
                        <option value="weekly">📅 Weekly</option>
                        <option value="monthly">🗓️ Monthly</option>
                        <option value="hourly">⏰ Hourly</option>
                        <option value="random">🎲 Randomly</option>
                      </select>
                    </div>
                  </div>

                  {/* Punch Timing (After Punch-In vs Before Punch-Out) */}
                  <div className="meta-group">
                    <span className="meta-title">Punch Timing</span>
                    <div className="meta-value-chips">
                      <select
                        style={{ padding: '4px 8px', borderRadius: '4px', border: '1px solid #ccc', fontWeight: 600 }}
                        value={activeModalCard.taskTiming || 'after_punch_in'}
                        disabled={!isSuperAdmin}
                        onChange={(e) =>
                          setActiveModalCard({
                            ...activeModalCard,
                            taskTiming: e.target.value as any,
                          })
                        }
                      >
                        <option value="after_punch_in">☀️ After Punch-In</option>
                        <option value="before_punch_out">🌙 Before Punch-Out</option>
                      </select>
                    </div>
                  </div>

                  {/* Random Interval Configuration */}
                  {activeModalCard.frequency === 'random' && (
                    <div className="meta-group" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <span className="meta-title">Random Interval</span>
                      <div className="meta-value-chips" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <input
                          type="number"
                          min={1}
                          max={1440}
                          value={activeModalCard.randomIntervalValue ?? 2}
                          disabled={!isSuperAdmin}
                          style={{ width: '70px', padding: '4px 8px', borderRadius: '4px', border: '1px solid #ccc', fontWeight: 600 }}
                          onChange={(e) =>
                            setActiveModalCard({
                              ...activeModalCard,
                              randomIntervalValue: parseInt(e.target.value, 10) || 1,
                            })
                          }
                        />
                        <select
                          style={{ padding: '4px 8px', borderRadius: '4px', border: '1px solid #ccc', fontWeight: 600 }}
                          value={activeModalCard.randomIntervalUnit || 'hours'}
                          disabled={!isSuperAdmin}
                          onChange={(e) =>
                            setActiveModalCard({
                              ...activeModalCard,
                              randomIntervalUnit: e.target.value as any,
                            })
                          }
                        >
                          <option value="hours">Hours</option>
                          <option value="minutes">Minutes</option>
                        </select>
                      </div>
                      <span style={{ fontSize: '11px', color: '#6b7280' }}>
                        Triggers randomly within each cycle window (e.g. within 2 hours, triggers at random time).
                      </span>
                    </div>
                  )}

                  {/* Photo Proof Required Toggle */}
                  <div className="meta-group">
                    <span className="meta-title">Photo Proof</span>
                    <div className="meta-value-chips" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '6px' }}>
                      <label
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          cursor: isSuperAdmin ? 'pointer' : 'default',
                          padding: '4px 8px',
                          backgroundColor: activeModalCard.requiresPhoto ? '#fef3c7' : '#f3f4f6',
                          border: activeModalCard.requiresPhoto ? '1px solid #f59e0b' : '1px solid #e5e7eb',
                          borderRadius: '4px',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(activeModalCard.requiresPhoto)}
                          disabled={!isSuperAdmin}
                          onChange={(e) =>
                            setActiveModalCard({
                              ...activeModalCard,
                              requiresPhoto: e.target.checked,
                            })
                          }
                        />
                        <span
                          style={{
                            fontSize: '12px',
                            fontWeight: 600,
                            color: activeModalCard.requiresPhoto ? '#b45309' : '#4b5563',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                        >
                          <Camera size={13} />
                          <span>Require Photo</span>
                        </span>
                      </label>

                      {activeModalCard.requiresPhoto && (
                        <label
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            cursor: isSuperAdmin ? 'pointer' : 'default',
                            fontSize: '12px',
                            color: '#374151',
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={activeModalCard.allowMultiplePhotos !== false}
                            disabled={!isSuperAdmin}
                            onChange={(e) =>
                              setActiveModalCard({
                                ...activeModalCard,
                                allowMultiplePhotos: e.target.checked,
                              })
                            }
                          />
                          <span>Allow / Require Multiple Photos</span>
                        </label>
                      )}
                    </div>
                  </div>
                </div>

                {/* Labels Selector Chips */}
                <div className="modal-section">
                  <span className="section-label">
                    <Tag size={14} />
                    <span>Labels</span>
                  </span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {LABEL_PRESETS.map((preset) => {
                      const isSelected = activeModalCard.labels?.some((l) => l.text === preset.text)
                      return (
                        <button
                          key={preset.text}
                          type="button"
                          disabled={!isSuperAdmin}
                          onClick={() => handleToggleLabelPreset(preset)}
                          style={{
                            padding: '4px 10px',
                            borderRadius: '4px',
                            border: isSelected ? '2px solid #000' : '1px solid transparent',
                            color: '#fff',
                            fontWeight: 700,
                            fontSize: '12px',
                            cursor: isSuperAdmin ? 'pointer' : 'default',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                          className={`label-${preset.color}`}
                        >
                          {isSelected && <Check size={12} />}
                          <span>{preset.text}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Description Box */}
                <div className="modal-section">
                  <span className="section-label">
                    <AlignLeft size={14} />
                    <span>Description</span>
                  </span>
                  <textarea
                    className="description-box"
                    placeholder="Add a more detailed description..."
                    value={activeModalCard.description || ''}
                    disabled={!isSuperAdmin}
                    onChange={(e) =>
                      setActiveModalCard({ ...activeModalCard, description: e.target.value })
                    }
                  />
                </div>

                {/* Employee Progress Section */}
                {(() => {
                  let targetEmps: any[] = []
                  if (activeModalCard.assignedRole && (activeModalCard.assignmentType as string) !== 'unassigned') {
                     const roleClean = activeModalCard.assignedRole.toLowerCase().replace(/[\s_-]+/g, '')
                     targetEmps = employees.filter(e => (e.team || '').toLowerCase().replace(/[\s_-]+/g, '') === roleClean)
                  } else if (activeModalCard.assignedEmployee) {
                     const empId = typeof activeModalCard.assignedEmployee === 'object' ? activeModalCard.assignedEmployee.id : activeModalCard.assignedEmployee
                     if (empId && empId !== 'all' && empId !== 'unassigned') {
                       const emp = employees.find(e => e.id === empId)
                       if (emp) targetEmps = [emp]
                     }
                  }

                  if (targetEmps.length === 0) return null;
                  
                  const completedIds = (activeModalCard.completedBy || []).map((emp) => typeof emp === 'string' ? emp : emp.id)
                  const total = targetEmps.length
                  const done = targetEmps.filter(e => completedIds.includes(e.id)).length
                  const pct = Math.round((done / total) * 100)

                  return (
                    <div className="modal-section">
                      <span className="section-label">
                        <Users size={14} />
                        <span>Employee Progress</span>
                      </span>
                      
                      <div className="checklist-progress-bar">
                        <span className="progress-pct">{pct}%</span>
                        <div className="progress-track">
                          <div
                            className={`progress-fill ${pct === 100 ? 'done' : ''}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      <div className="checklist-items">
                        {targetEmps.map(emp => {
                          const isDone = completedIds.includes(emp.id)
                          return (
                            <div key={emp.id} className="checklist-item">
                              <input
                                type="checkbox"
                                checked={isDone}
                                disabled={!isSuperAdmin}
                                onChange={(e) => {
                                  e.stopPropagation()
                                  toggleTaskCompletion(activeModalCard, emp.id)
                                  // Update the modal state instantly too
                                  setActiveModalCard(prev => {
                                    if (!prev) return prev;
                                    const currDone = (prev.completedBy || []).map((e: any) => typeof e === 'string' ? e : e.id)
                                    let nextDone = []
                                    if (currDone.includes(emp.id)) {
                                      nextDone = currDone.filter((id: string) => id !== emp.id)
                                    } else {
                                      nextDone = [...currDone, emp.id]
                                    }
                                    return { ...prev, completedBy: nextDone }
                                  })
                                }}
                              />
                              <span className={`checklist-text ${isDone ? 'checked' : ''}`}>
                                👤 {emp.name} {emp.team ? `(${emp.team})` : ''}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )
                })()}

                {/* Checklist Section */}
                <div className="modal-section">
                  <span className="section-label">
                    <CheckSquare size={14} />
                    <span>Checklist</span>
                  </span>

                  {/* Progress Bar */}
                  {activeModalCard.checklist && activeModalCard.checklist.length > 0 && (
                    <div className="checklist-progress-bar">
                      {(() => {
                        const total = activeModalCard.checklist.length
                        const done = activeModalCard.checklist.filter((c) => c.completed).length
                        const pct = Math.round((done / total) * 100)
                        return (
                          <>
                            <span className="progress-pct">{pct}%</span>
                            <div className="bar-track">
                              <div className="bar-fill" style={{ width: `${pct}%` }} />
                            </div>
                          </>
                        )
                      })()}
                    </div>
                  )}

                  {/* Items List */}
                  <div className="checklist-items">
                    {(activeModalCard.checklist || []).map((item, idx) => (
                      <div key={idx} className="checklist-row">
                        <input
                          type="checkbox"
                          checked={item.completed}
                          onChange={() => handleToggleChecklist(idx)}
                        />
                        <span className={`item-text ${item.completed ? 'completed' : ''}`}>
                          {item.text}
                        </span>
                        {isSuperAdmin && (
                          <button
                            className="item-delete-btn"
                            onClick={() => handleDeleteChecklistItem(idx)}
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Add checklist item */}
                  {isSuperAdmin && (
                    <div className="add-checklist-item-form">
                      <input
                        type="text"
                        placeholder="Add an item..."
                        value={newChecklistText}
                        onChange={(e) => setNewChecklistText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            handleAddChecklistItem()
                          }
                        }}
                      />
                      <button type="button" onClick={handleAddChecklistItem}>
                        Add
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Right Sidebar Actions */}
              <div className="modal-actions-sidebar">
                <div className="sidebar-section-title">Change List</div>
                <div className="sidebar-select-field">
                  <select
                    value={getTaskColumnId(activeModalCard) || ''}
                    disabled={!isSuperAdmin}
                    onChange={(e) =>
                      setActiveModalCard({
                        ...activeModalCard,
                        column: e.target.value || undefined,
                      })
                    }
                  >
                    <option value="">Uncategorized</option>
                    {columnsData.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </div>

                {isSuperAdmin && (
                  <>
                    <div className="sidebar-section-title">Superadmin Actions</div>
                    <div className="action-buttons-list">
                      <button
                        className="sidebar-btn btn-danger"
                        onClick={() => handleDeleteCard(activeModalCard.id)}
                      >
                        <Trash2 size={14} />
                        <span>Delete Card</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="modal-footer">
              <button
                className="btn-cancel"
                onClick={() => setActiveModalCard(null)}
                disabled={isSaving}
              >
                Cancel
              </button>
              <button
                className="btn-save"
                onClick={handleSaveModalCard}
                disabled={isSaving}
              >
                {isSaving ? 'Saving...' : 'Save Card'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
