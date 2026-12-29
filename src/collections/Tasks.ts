import type { CollectionConfig } from 'payload'

export const ROLE_OPTIONS = [
  { label: 'Superadmin', value: 'superadmin' },
  { label: 'Admin', value: 'admin' },
  { label: 'Manager', value: 'manager' },
  { label: 'Account', value: 'account' },
  { label: 'Delivery', value: 'delivery' },
  { label: 'Branch', value: 'branch' },
  { label: 'Company', value: 'company' },
  { label: 'Factory', value: 'factory' },
  { label: 'Kitchen', value: 'kitchen' },
  { label: 'Chef', value: 'chef' },
  { label: 'Cashier', value: 'cashier' },
  { label: 'Waiter', value: 'waiter' },
  { label: 'Supervisor', value: 'supervisor' },
  { label: 'Driver', value: 'driver' },
  { label: 'Store Keeper', value: 'store_keeper' },
  { label: 'Watcher', value: 'watcher' },
]

export const Tasks: CollectionConfig = {
  slug: 'tasks',
  admin: {
    useAsTitle: 'title',
    group: 'Work',
    defaultColumns: ['title', 'icon', 'status', 'assignedRole', 'priority', 'dueDate', 'createdAt'],
  },
  access: {
    read: () => true,
    create: ({ req: { user } }) => user?.role === 'superadmin' || user?.role === 'admin',
    update: ({ req: { user } }) => Boolean(user),
    delete: ({ req: { user } }) => user?.role === 'superadmin' || user?.role === 'admin',
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
      label: 'Task Title',
    },
    {
      name: 'icon',
      type: 'text',
      label: 'Task Icon / Emoji',
      admin: {
        description: 'Emoji or icon (e.g. 🧹, 📋, 🍲, 🎂, 🎯, ⏰) displayed next to the task on the employee mobile app. Type or choose from dashboard palette / mobile keyboard.',
      },
    },
    {
      name: 'customIcon',
      type: 'text',
      label: 'Custom Emoji or Icon Text',
      admin: {
        condition: (data) => data?.icon === 'custom',
        description: 'Enter any emoji (e.g. 🎯, 💡, ☕, 👍) to show as the task icon.',
      },
    },
    {
      name: 'yesText',
      type: 'text',
      label: 'Yes Button Label (Optional)',
      admin: {
        description: 'Custom text for Yes button (e.g. "Yes, I\'m Ready", "Yes", "Done"). Defaults to "Yes, I\'m Ready" or "Yes".',
      },
    },
    {
      name: 'column',
      type: 'relationship',
      relationTo: 'task-columns' as any,
      label: 'Column / List',
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'description',
      type: 'textarea',
      label: 'Description / Notes',
    },
    {
      name: 'status',
      type: 'select',
      defaultValue: 'todo',
      options: [
        { label: 'Backlog', value: 'backlog' },
        { label: 'To Do', value: 'todo' },
        { label: 'In Progress', value: 'in_progress' },
        { label: 'Review / At Risk', value: 'review' },
        { label: 'Done', value: 'done' },
      ],
      required: true,
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'priority',
      type: 'select',
      defaultValue: 'medium',
      options: [
        { label: 'Low', value: 'low' },
        { label: 'Medium', value: 'medium' },
        { label: 'High', value: 'high' },
        { label: 'Urgent', value: 'urgent' },
      ],
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'assignmentType',
      type: 'select',
      defaultValue: 'role',
      options: [
        { label: 'By Role (All Role Members)', value: 'role' },
        { label: 'By Individual', value: 'individual' },
        { label: 'Both (Role & Individual)', value: 'both' },
        { label: 'Unassigned', value: 'unassigned' },
      ],
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'assignedRole',
      type: 'select',
      label: 'Assigned Role',
      options: ROLE_OPTIONS,
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'chefType',
      type: 'select',
      label: 'Chef Sub-Type',
      defaultValue: 'both',
      options: [
        { label: 'All / Both Chefs (Kitchen & Stock)', value: 'both' },
        { label: 'Kitchen Chef Only', value: 'kitchen' },
        { label: 'Stock / Prep Chef Only', value: 'stock' },
      ],
      admin: {
        position: 'sidebar',
        condition: (data) => (data?.assignedRole || '').toLowerCase() === 'chef',
        description: 'Specify whether this task applies to Kitchen Chefs, Stock Chefs, or Both.',
      },
    },
    {
      name: 'assignedEmployee',
      type: 'relationship',
      relationTo: 'employees',
      label: 'Assigned Employee (Individual)',
      hasMany: false,
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'assignedUser',
      type: 'relationship',
      relationTo: 'users',
      label: 'Assigned User Account',
      hasMany: false,
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'dueDate',
      type: 'date',
      label: 'Due Date',
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'branch',
      type: 'relationship',
      relationTo: 'branches',
      label: 'Branch (Optional)',
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'order',
      type: 'number',
      label: 'Column Order',
      defaultValue: 0,
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'labels',
      type: 'array',
      label: 'Card Labels',
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'text',
              type: 'select',
              required: true,
              label: 'Label Text',
              options: [
                { label: 'Routine', value: 'Routine' },
                { label: 'Task', value: 'Task' },
                { label: 'Urgent', value: 'Urgent' },
                { label: 'Rarely', value: 'Rarely' },
                { label: 'manager', value: 'manager' },
                { label: 'waiter', value: 'waiter' },
                { label: 'chef', value: 'chef' },
                { label: 'driver', value: 'driver' },
                { label: 'supervisor', value: 'supervisor' },
                { label: 'MD', value: 'MD' },
              ],
              admin: { width: '60%' },
            },
            {
              name: 'color',
              type: 'select',
              label: 'Color',
              defaultValue: 'green',
              options: [
                { label: 'Green', value: 'green' },
                { label: 'Yellow', value: 'yellow' },
                { label: 'Orange', value: 'orange' },
                { label: 'Red', value: 'red' },
                { label: 'Purple', value: 'purple' },
                { label: 'Blue', value: 'blue' },
                { label: 'Cyan', value: 'cyan' },
                { label: 'Pink', value: 'pink' },
              ],
              admin: { width: '40%' },
            },
          ],
        },
      ],
    },
    {
      name: 'checklist',
      type: 'array',
      label: 'Checklist / Subtasks',
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'text',
              type: 'text',
              required: true,
              admin: { width: '80%' },
            },
            {
              name: 'completed',
              type: 'checkbox',
              defaultValue: false,
              admin: { width: '20%' },
            },
          ],
        },
      ],
    },
    {
      name: 'completedBy',
      type: 'relationship',
      relationTo: 'employees',
      hasMany: true,
      label: 'Completed By (Employees)',
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'frequency',
      type: 'select',
      label: 'Recurrence Frequency',
      defaultValue: 'daily',
      options: [
        { label: 'Daily', value: 'daily' },
        { label: 'Weekly', value: 'weekly' },
        { label: 'Monthly', value: 'monthly' },
        { label: 'Hourly', value: 'hourly' },
        { label: 'Randomly', value: 'random' },
      ],
      admin: {
        position: 'sidebar',
        description: 'How often this task recurs (Daily, Weekly, Monthly, Hourly, or Randomly).',
      },
    },
    {
      name: 'taskTiming',
      type: 'select',
      label: 'Punch Timing',
      defaultValue: 'after_punch_in',
      options: [
        { label: '☀️ After Punch-In (Start Work)', value: 'after_punch_in' },
        { label: '🌙 Before Punch-Out (End Work)', value: 'before_punch_out' },
      ],
      admin: {
        position: 'sidebar',
        description:
          'Choose whether employees complete this task right after Punch-In or before Punch-Out.',
      },
    },
    {
      name: 'randomIntervalValue',
      type: 'number',
      label: 'Random Interval Time Value',
      defaultValue: 2,
      admin: {
        position: 'sidebar',
        condition: (data) => data?.frequency === 'random',
        description: 'E.g. 2 for 2 hours or 90 for 90 minutes interval.',
      },
    },
    {
      name: 'randomIntervalUnit',
      type: 'select',
      label: 'Random Interval Unit',
      defaultValue: 'hours',
      options: [
        { label: 'Hours', value: 'hours' },
        { label: 'Minutes', value: 'minutes' },
      ],
      admin: {
        position: 'sidebar',
        condition: (data) => data?.frequency === 'random',
        description: 'Unit of time for random recurrence interval.',
      },
    },
    {
      name: 'isDaily',
      type: 'checkbox',
      defaultValue: true,
      label: 'Daily Recurring Task',
      admin: {
        position: 'sidebar',
        description: 'If checked, this task recurs every day on the employee tracker app.',
      },
    },
    {
      name: 'requiresPhoto',
      type: 'checkbox',
      defaultValue: false,
      label: 'Requires Photo Proof',
      admin: {
        position: 'sidebar',
        description: 'If checked, the employee must capture and upload a photo from their camera before completing this task.',
      },
    },
    {
      name: 'allowMultiplePhotos',
      type: 'checkbox',
      defaultValue: true,
      label: 'Allow Multiple Photos',
      admin: {
        position: 'sidebar',
        condition: (data) => Boolean(data?.requiresPhoto),
        description: 'Allow / require capturing multiple proof photos (e.g. multi-angle kitchen cleaning inspection).',
      },
    },
    {
      name: 'isActive',
      type: 'checkbox',
      defaultValue: true,
      label: 'Is Active',
      admin: {
        position: 'sidebar',
        description: 'Uncheck to temporarily disable this task from appearing on employee apps.',
      },
    },
  ],
  timestamps: true,
}

export default Tasks
