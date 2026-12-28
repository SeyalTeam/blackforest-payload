import type { CollectionConfig } from 'payload'
import { terminateActiveCallsForUser } from '../realtime/wsGateway'

const Attendance: CollectionConfig = {
  slug: 'attendance',
  admin: {
    useAsTitle: 'date',
    defaultColumns: ['user', 'employee', 'date', 'activities'],
  },
  hooks: {
    beforeValidate: [
      async ({ data, req, operation, originalDoc }: any) => {
        if (!data) return data;

        // Protect loginBranch: Immutable after creation to preserve duty assignment
        if (operation === 'update' && originalDoc?.loginBranch) {
          const origId = typeof originalDoc.loginBranch === 'string'
            ? originalDoc.loginBranch
            : (originalDoc.loginBranch as any)?.id || originalDoc.loginBranch;
          if (origId) {
            data.loginBranch = origId;
          }
        }
        
        // Auto-populate employee from user if not set
        if (!data.employee && data.user) {
          try {
            const userId = typeof data.user === 'string' ? data.user : data.user.id;
            const userRes = await req.payload.findByID({ collection: 'users', id: userId });
            if (userRes && userRes.employee) {
              data.employee = typeof userRes.employee === 'string' ? userRes.employee : userRes.employee.id;
            }
          } catch (e) {
            req.payload.logger.error({ err: e, msg: 'Error auto-populating employee from user' });
          }
        }

        // Auto-populate loginBranch from user.lastLoginBranch on create (snapshot at punch-in time)
        if (operation === 'create' && !data.loginBranch && data.user) {
          try {
            const userId = typeof data.user === 'string' ? data.user : data.user.id;
            const userRes = await req.payload.findByID({ collection: 'users', id: userId, depth: 0 });
            const lastLoginBranch = (userRes as any)?.lastLoginBranch;
            if (lastLoginBranch) {
              data.loginBranch = typeof lastLoginBranch === 'string' ? lastLoginBranch : (lastLoginBranch as any)?.id || lastLoginBranch;
            } else {
              // Fallback for chefs/kitchen staff who use kitchenBranches instead of branch
              const kitchenBranches = (userRes as any)?.kitchenBranches;
              if (Array.isArray(kitchenBranches) && kitchenBranches.length === 1) {
                data.loginBranch = typeof kitchenBranches[0] === 'string' ? kitchenBranches[0] : (kitchenBranches[0] as any)?.id || kitchenBranches[0];
              }
            }
          } catch (e) {
            req.payload.logger.error({ err: e, msg: 'Error auto-populating loginBranch from user.lastLoginBranch' });
          }
        }
        
        // Requirement: First attendance session of the day must always be a manual punch-in with a selfie.
        if (data.activities && Array.isArray(data.activities)) {
          const origSessions = Array.isArray(originalDoc?.activities)
            ? originalDoc.activities.filter((a: any) => a.type === 'session')
            : [];
          const isAddingFirstSession = operation === 'create' || origSessions.length === 0;
          if (isAddingFirstSession) {
            const incomingSessions = data.activities.filter((a: any) => a.type === 'session');
            if (incomingSessions.length > 0) {
              const firstSession = [...incomingSessions].sort(
                (a, b) => new Date(a.punchIn).getTime() - new Date(b.punchIn).getTime(),
              )[0];
              if (firstSession) {
                if (firstSession.punchInType === 'auto' && !firstSession.capturedImage) {
                  throw new Error('First attendance of the day must be a manual punch-in with a selfie.');
                }
                if (firstSession.capturedImage && firstSession.punchInType === 'auto') {
                  firstSession.punchInType = 'manual';
                }
              }
            }
          }
        }

        // Requirement: Enforce selfie before closing session (punch-out) UNLESS it's an auto punch-out
        if (data.activities && Array.isArray(data.activities)) {
          for (const activity of data.activities) {
            if (activity.type === 'session' && activity.punchOut && !activity.capturedImage && activity.punchOutType !== 'auto') {
              throw new Error('A selfie (captured image) is strictly required before punching out.');
            }
          }
        }

        // Requirement 3: Enforce Unique Daily Logs
        if (operation === 'create' && data.user && data.dateString) {
          const existing = await req.payload.find({
            collection: 'attendance',
            where: {
              and: [
                {
                  user: { equals: data.user },
                },
                {
                  dateString: { equals: data.dateString },
                },
              ],
            },
            limit: 1,
          })
          if (existing.docs.length > 0) {
            throw new Error(`An attendance record for user on ${data.dateString} already exists.`)
          }
        }

        // Calculate isLate (only on first creation or if not yet determined)
        if (
          (data.isLate === undefined && originalDoc?.isLate === undefined) &&
          data.activities &&
          Array.isArray(data.activities) &&
          data.user
        ) {
          const sessions = data.activities.filter((a: any) => a.type === 'session');
          if (sessions.length > 0) {
            const firstSession = [...sessions].sort((a, b) => new Date(a.punchIn).getTime() - new Date(b.punchIn).getTime())[0];
            if (firstSession && firstSession.punchIn) {
              try {
                let employeeId = data.employee;
                if (!employeeId) {
                  const userRes = await req.payload.findByID({ collection: 'users', id: typeof data.user === 'string' ? data.user : data.user.id });
                  if (userRes && userRes.employee) {
                    employeeId = typeof userRes.employee === 'string' ? userRes.employee : userRes.employee.id;
                  }
                } else {
                  employeeId = typeof employeeId === 'string' ? employeeId : employeeId.id;
                }
                
                if (employeeId) {
                  const employeeRes = await req.payload.findByID({ collection: 'employees', id: employeeId });
                  if (employeeRes && employeeRes.loginTime) {
                    const punchInDate = new Date(firstSession.punchIn);
                    const istTime = new Date(punchInDate.getTime() + (5.5 * 60 * 60 * 1000));
                    const hours = istTime.getUTCHours();
                    const minutes = istTime.getUTCMinutes();
                    
                    const safeLoginTime = employeeRes.loginTime.replace('_', ':');
                    const timeParts = safeLoginTime.split(':');
                    if (timeParts.length >= 2) {
                      const loginStrH = parseInt(timeParts[0], 10);
                      const loginStrM = parseInt(timeParts[1], 10);
                      
                      if (!isNaN(loginStrH) && !isNaN(loginStrM)) {
                        if (hours > loginStrH || (hours === loginStrH && minutes > loginStrM)) {
                          data.isLate = true;
                        } else {
                          data.isLate = false;
                        }
                      }
                    }
                  }
                }
              } catch(e) {
                 req.payload.logger.error({ err: e, msg: 'Error calculating isLate' });
              }
            }
          }
        }

        return data;
      },
    ],
    afterChange: [
      async ({ doc, req, operation }) => {
        try {
          if (!doc.user || !doc.dateString || !doc.activities) return;
          
          const sessionActivities = doc.activities.filter((a: any) => a.type === 'session');
          if (sessionActivities.length === 0) return;

          const records = sessionActivities.map((a: any) => ({
            punchIn: a.punchIn,
            punchOut: a.punchOut,
            photo: a.capturedImage,
          }));

          // If the latest session is closed or has punchOut, terminate any active live call immediately
          const lastSession = sessionActivities[sessionActivities.length - 1];
          const isPunchedOut = lastSession?.status === 'closed' || (lastSession?.punchOut && String(lastSession.punchOut).trim().length > 0);
          if (isPunchedOut) {
            const userId = typeof doc.user === 'string' ? doc.user : doc.user?.id;
            if (userId) {
              terminateActiveCallsForUser(String(userId), 'User punched out / off duty');
            }
          }

          // Update the User's lastLoginBranch to match the attendance branch, 
          // and for chefs/kitchen staff, sync branch & kitchenBranches (clearing stale kitchen/categories).
          if (doc.loginBranch) {
            const userId = typeof doc.user === 'string' ? doc.user : doc.user?.id;
            const branchId = typeof doc.loginBranch === 'string' ? doc.loginBranch : doc.loginBranch?.id;
            if (userId && branchId) {
              // We catch errors silently to prevent blocking attendance saves
              try {
                const targetUser = await req.payload.findByID({
                  collection: 'users',
                  id: userId,
                  depth: 0,
                  overrideAccess: true,
                }) as any;

                const updatePayload: Record<string, unknown> = { lastLoginBranch: branchId };
                const extraRoles = Array.isArray(targetUser?.additionalRoles)
                  ? targetUser.additionalRoles
                  : [];
                const isChefOrKitchen =
                  targetUser?.role === 'chef' ||
                  targetUser?.role === 'kitchen' ||
                  extraRoles.includes('chef') ||
                  extraRoles.includes('kitchen') ||
                  Boolean(targetUser?.isKitchen);

                let skipChefSync = false;
                if (isChefOrKitchen) {
                  const curBranch =
                    typeof targetUser?.branch === 'string'
                      ? targetUser.branch
                      : targetUser?.branch?.id;
                  const curKitchenBranches = Array.isArray(targetUser?.kitchenBranches)
                    ? targetUser.kitchenBranches.map((b: any) =>
                        typeof b === 'string' ? b : b?.id,
                      )
                    : [];
                  const kitchenBranchChanged =
                    curKitchenBranches.length !== 1 ||
                    curKitchenBranches[0] !== branchId;

                  if (kitchenBranchChanged) {
                    updatePayload.branch = branchId;
                    updatePayload.kitchenBranches = [branchId];
                    updatePayload.kitchen = [];
                    updatePayload.categories = [];
                  } else if (curBranch !== branchId) {
                    updatePayload.branch = branchId;
                    skipChefSync = true;
                  } else {
                    skipChefSync = true;
                  }
                }

                await req.payload.update({
                  collection: 'users',
                  id: userId,
                  data: updatePayload as any,
                  context: skipChefSync ? { skipChefCategorySync: true } : undefined,
                  overrideAccess: true,
                });
              } catch (e) {
                req.payload.logger.error({ err: e, msg: 'Failed to sync lastLoginBranch from Attendance to User' });
              }
            }
          }

          const existingPunchIn = await req.payload.find({
            collection: 'punchin',
            where: {
              and: [
                { user: { equals: typeof doc.user === 'string' ? doc.user : doc.user.id } },
                { dateString: { equals: doc.dateString } }
              ]
            },
            limit: 1
          });

          if (existingPunchIn.docs.length > 0) {
            await req.payload.update({
              collection: 'punchin',
              id: existingPunchIn.docs[0].id,
              data: { records }
            });
          } else {
            await req.payload.create({
              collection: 'punchin',
              data: {
                user: typeof doc.user === 'string' ? doc.user : doc.user.id,
                dateString: doc.dateString,
                records
              }
            });
          }
        } catch (e) {
          console.error('Error syncing Attendance to PunchIn:', e);
        }
      }
    ],
    beforeChange: [
      async ({ data, req, operation, originalDoc }) => {
        if (!data) return data;
        
        // Requirement 2: Close Previous Sessions on New "Punch In"
        if (data.activities && Array.isArray(data.activities)) {
          let lastActiveIndex = -1;
          let hasActive = false;
          for (let i = data.activities.length - 1; i >= 0; i--) {
             if (data.activities[i].status === 'active') {
                 if (lastActiveIndex === -1) {
                     lastActiveIndex = i;
                     hasActive = true;
                 } else {
                     data.activities[i].status = 'closed';
                     if (!data.activities[i].punchOut) {
                         data.activities[i].punchOut = new Date().toISOString();
                     }
                     if (data.activities[i].punchIn && data.activities[i].punchOut) {
                         const duration = Math.floor((new Date(data.activities[i].punchOut).getTime() - new Date(data.activities[i].punchIn).getTime()) / 1000);
                         data.activities[i].durationSeconds = duration > 0 ? duration : 0;
                     }
                 }
             }
          }

          // Auto-calculate breakDurationSeconds for each session activity
          // Break = gap between previous session's punchOut and this session's punchIn
          const sessionActivities = data.activities.filter((a: any) => a.type === 'session');
          for (let i = 1; i < sessionActivities.length; i++) {
            const prev = sessionActivities[i - 1];
            const curr = sessionActivities[i];
            if (prev.punchOut && curr.punchIn && !curr.breakDurationSeconds) {
              const breakSecs = Math.floor(
                (new Date(curr.punchIn).getTime() - new Date(prev.punchOut).getTime()) / 1000
              );
              curr.breakDurationSeconds = breakSecs > 0 ? breakSecs : 0;
            }
          }
          
          if (hasActive && data.user) {
            try {
              const targetUserId = typeof data.user === 'object' ? data.user.id : data.user;
              const activeDocs = await req.payload.find({
                collection: 'attendance',
                where: {
                  and: [
                    { user: { equals: targetUserId } },
                    { 'activities.status': { equals: 'active' } },
                    ...(originalDoc?.id ? [{ id: { not_equals: originalDoc.id } }] : []),
                  ],
                },
                limit: 5,
              });
              
              for (const doc of activeDocs.docs) {
                
                let needsUpdate = false;
                const updatedActivities = (doc.activities || []).map((act: any) => {
                  if (act.status === 'active') {
                    needsUpdate = true;
                    const punchOut = new Date().toISOString();
                    let durationSeconds = 0;
                    if (act.punchIn) {
                      durationSeconds = Math.floor((new Date(punchOut).getTime() - new Date(act.punchIn).getTime()) / 1000);
                    }
                    return {
                      ...act,
                      status: 'closed',
                      punchOut,
                      durationSeconds: durationSeconds > 0 ? durationSeconds : 0
                    }
                  }
                  return act;
                });
                
                if (needsUpdate) {
                  await req.payload.update({
                    collection: 'attendance',
                    id: doc.id,
                    data: { activities: updatedActivities }
                  });
                }
              }
            } catch (err) {
              console.error('Error auto-closing previous sessions:', err);
            }
          }
        }

        // Auto-calculate dayType ONLY for past completed days (after midnight).
        // Uses WorkSettings.requiredHours for the role as the full-day threshold.
        if (data.activities && Array.isArray(data.activities) && data.dateString) {
          const d = new Date()
          const utcOffset = d.getTime() + (5.5 * 60 * 60 * 1000)
          const localDate = new Date(utcOffset)
          const year = localDate.getUTCFullYear()
          const month = String(localDate.getUTCMonth() + 1).padStart(2, '0')
          const day = String(localDate.getUTCDate()).padStart(2, '0')
          const todayStr = `${year}-${month}-${day}`
          const isPastDay = data.dateString < todayStr
          if (isPastDay) {
            const sessions = data.activities.filter((a: any) => a.type === 'session')
            // Any session left open → always half day regardless of hours
            const hasOpenSession = sessions.some((a: any) => !a.punchOut || a.status === 'active')

            if (sessions.length > 0) {
              if (hasOpenSession) {
                data.dayType = 'half_day'
              } else {
                // All sessions closed — check total work hours against WorkSettings threshold
                const totalWorkSeconds = sessions.reduce((sum: number, s: any) => {
                  if (s.punchIn && s.punchOut) {
                    const diff = Math.floor(
                      (new Date(s.punchOut).getTime() - new Date(s.punchIn).getTime()) / 1000,
                    )
                    return sum + (diff > 0 ? diff : 0)
                  }
                  return sum + (s.durationSeconds || 0)
                }, 0)

                // Look up WorkSettings for this user's role
                let thresholdSeconds: number | null = null
                try {
                  const userRecord = await req.payload.findByID({
                    collection: 'users',
                    id: typeof data.user === 'string' ? data.user : data.user?.id,
                    depth: 0,
                  })
                  const userRole = (userRecord as any)?.role as string | undefined
                  if (userRole) {
                    const globalSettings = await req.payload.findGlobal({
                      slug: 'work-settings',
                    }) as any
                    
                    if (globalSettings?.roleSettings && Array.isArray(globalSettings.roleSettings)) {
                      const setting = globalSettings.roleSettings.find((s: any) => s.role === userRole)
                      if (setting?.trackHours && setting?.requiredHours) {
                        thresholdSeconds = Math.floor(setting.requiredHours * 3600)
                      }
                    }
                  }
                } catch (e) {
                  req.payload.logger.error({ err: e, msg: 'WorkSettings lookup failed for dayType' })
                }


                if (thresholdSeconds !== null) {
                  data.dayType = totalWorkSeconds >= thresholdSeconds ? 'full_day' : 'half_day'
                } else {
                  // No WorkSettings configured for this role — default: any closed session = full day
                  data.dayType = 'full_day'
                }
              }
            }
          } else {
            // Today's record: clear dayType — no judgement mid-day
            data.dayType = undefined
          }
        }


        // Calculate isLate (only on first creation or if not yet determined)
        if (
          (data.isLate === undefined && originalDoc?.isLate === undefined) &&
          data.activities &&
          Array.isArray(data.activities) &&
          data.user
        ) {
          const sessions = data.activities.filter((a: any) => a.type === 'session');
          if (sessions.length > 0) {
            const firstSession = [...sessions].sort((a, b) => new Date(a.punchIn).getTime() - new Date(b.punchIn).getTime())[0];
            if (firstSession && firstSession.punchIn) {
              try {
                let employeeId = data.employee;
                if (!employeeId) {
                  const userRes = await req.payload.findByID({ collection: 'users', id: typeof data.user === 'string' ? data.user : data.user.id });
                  if (userRes && userRes.employee) {
                    employeeId = typeof userRes.employee === 'string' ? userRes.employee : userRes.employee.id;
                  }
                } else {
                  employeeId = typeof employeeId === 'string' ? employeeId : employeeId.id;
                }
                
                if (employeeId) {
                  const employeeRes = await req.payload.findByID({ collection: 'employees', id: employeeId });
                  if (employeeRes && employeeRes.loginTime) {
                    const punchInDate = new Date(firstSession.punchIn);
                    const istTime = new Date(punchInDate.getTime() + (5.5 * 60 * 60 * 1000));
                    const hours = istTime.getUTCHours();
                    const minutes = istTime.getUTCMinutes();
                    
                    const timeParts = employeeRes.loginTime.split(':');
                    if (timeParts.length >= 2) {
                      const loginStrH = parseInt(timeParts[0], 10);
                      const loginStrM = parseInt(timeParts[1], 10);
                      
                      if (!isNaN(loginStrH) && !isNaN(loginStrM)) {
                        if (hours > loginStrH || (hours === loginStrH && minutes > loginStrM)) {
                          data.isLate = true;
                        } else {
                          data.isLate = false;
                        }
                      }
                    }
                  }
                }
              } catch(e) {
                 req.payload.logger.error({ err: e, msg: 'Error calculating isLate' });
              }
            }
          }
        }

        // Calculate workDurationMinutes if both workStartTime and workCompletedTime exist
        if (data.workStartTime && data.workCompletedTime) {
          try {
            const startMs = new Date(data.workStartTime).getTime()
            const endMs = new Date(data.workCompletedTime).getTime()
            const diffMinutes = Math.round((endMs - startMs) / (1000 * 60))
            data.workDurationMinutes = diffMinutes > 0 ? diffMinutes : 0
          } catch (_e) {}
        }

        return data;
      },
    ],

  },
  access: {
    read: ({ req: { user } }) => !!user,
    create: ({ req: { user } }) => !!user, // Any logged in user can create an entry (punch)
    update: ({ req: { user } }) => {
      if (!user) return false
      if (['superadmin', 'admin', 'account'].includes(user.role)) return true
      return {
        user: {
          equals: user.id,
        },
      } as any
    },
    delete: ({ req: { user } }) =>
      user?.role ? ['superadmin', 'admin'].includes(user.role) : false,
  },
  indexes: [
    {
      fields: ['user', 'date'],
    },
    {
      fields: ['user', 'dateString'],
    },
    {
      fields: ['employee', 'date'],
    },
    {
      fields: ['loginBranch', 'date'],
    },
  ],
  fields: [
    {
      name: 'user',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      index: true,
    },
    {
      name: 'employee',
      type: 'relationship',
      relationTo: 'employees',
      index: true,
      admin: {
        description: 'The employee matched via face recognition',
      },
    },
    {
      name: 'loginBranch',
      type: 'relationship',
      relationTo: 'branches',
      index: true,
      admin: {
        description: 'The branch the user was logged into when this attendance was created (snapshotted from user.lastLoginBranch at first punch-in). Immutable after creation.',
        readOnly: true,
      },
    },
    {
      name: 'date',
      type: 'date',
      required: true,
      index: true,
      admin: {
        description: 'The local date this log represents (normalized to midnight)',
      },
      defaultValue: () => {
        const d = new Date()
        const utcOffset = d.getTime() + (5.5 * 60 * 60 * 1000)
        const localDate = new Date(utcOffset)
        localDate.setUTCHours(0, 0, 0, 0)
        return new Date(localDate.getTime() - (5.5 * 60 * 60 * 1000))
      },
    },
    {
      name: 'dateString',
      type: 'text',
      required: true,
      index: true,
      admin: {
        description: 'YYYY-MM-DD format (timezone independent)',
      },
      defaultValue: () => {
        const d = new Date()
        const utcOffset = d.getTime() + (5.5 * 60 * 60 * 1000)
        const localDate = new Date(utcOffset)
        const year = localDate.getUTCFullYear()
        const month = String(localDate.getUTCMonth() + 1).padStart(2, '0')
        const day = String(localDate.getUTCDate()).padStart(2, '0')
        return `${year}-${month}-${day}`
      },
    },
    {
      name: 'isLate',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        description: 'Auto-calculated: true if the first punch-in is after the employee\'s configured loginTime.',
      },
    },

    {
      name: 'dayType',
      type: 'select',
      options: [
        { label: 'Full Day', value: 'full_day' },
        { label: 'Half Day', value: 'half_day' },
        { label: 'Week Off', value: 'week_off' },
        { label: 'On Leave', value: 'on_leave' },
        { label: 'Holiday', value: 'holiday' },
      ],
      admin: {
        description: 'Auto-calculated: full_day if all sessions are closed, half_day if any session has no punch-out. Can also be set manually.',
      },
    },
    {
      name: 'workStatus',
      type: 'select',
      defaultValue: 'not_started',
      options: [
        { label: 'Not Started', value: 'not_started' },
        { label: 'In Progress', value: 'in_progress' },
        { label: 'Completed', value: 'completed' },
      ],
      admin: {
        description: 'Official daily work status: whether employee started and completed their daily work tasks.',
      },
    },
    {
      name: 'workStartTime',
      type: 'date',
      timezone: true,
      admin: {
        description: 'Timestamp when employee tapped "Start My Work" in the mobile app.',
        date: {
          pickerAppearance: 'dayAndTime',
          displayFormat: 'yyyy-MM-dd HH:mm:ss',
        },
      },
    },
    {
      name: 'dutyStartPhoto',
      type: 'upload',
      relationTo: 'media',
      admin: {
        description: 'Selfie photo captured when employee started duty in the mobile app.',
      },
    },
    {
      name: 'workCompletedTime',
      type: 'date',
      timezone: true,
      admin: {
        description: 'Timestamp when employee tapped "COMPLETE MY WORK" in the mobile app.',
        date: {
          pickerAppearance: 'dayAndTime',
          displayFormat: 'yyyy-MM-dd HH:mm:ss',
        },
      },
    },
    {
      name: 'dutyCompletePhoto',
      type: 'upload',
      relationTo: 'media',
      admin: {
        description: 'Photo captured when employee completed duty in the mobile app.',
      },
    },
    {
      name: 'workDurationMinutes',
      type: 'number',
      admin: {
        description: 'Calculated duration between work start and work completion in minutes.',
      },
    },

    {
      name: 'activities',
      type: 'array',
      fields: [
        {
          name: 'type',
          type: 'select',
          options: [
            { label: 'Session', value: 'session' },
            { label: 'Break', value: 'break' },
          ],
          required: true,
        },
        {
          name: 'punchIn',
          type: 'date',
          required: true,
          timezone: true,
          admin: {
            date: {
              pickerAppearance: 'dayAndTime',
              displayFormat: 'yyyy-MM-dd HH:mm:ss',
            },
          },
        },
        {
          name: 'punchOut',
          type: 'date',
          timezone: true,
          admin: {
            date: {
              pickerAppearance: 'dayAndTime',
              displayFormat: 'yyyy-MM-dd HH:mm:ss',
            },
          },
        },
        {
          name: 'status',
          type: 'select',
          options: [
            { label: 'Active', value: 'active' },
            { label: 'Closed', value: 'closed' },
          ],
          defaultValue: 'active',
        },
        {
          name: 'durationSeconds',
          type: 'number',
          admin: {
            description: 'Work duration of this session in seconds',
          },
        },
        {
          name: 'breakDurationSeconds',
          type: 'number',
          admin: {
            description: 'Break duration before this session started (gap from previous session punchOut to this punchIn), in seconds. Auto-calculated by the server.',
          },
        },
        {
          name: 'punchOutType',
          type: 'select',
          options: [
            { label: 'Manual', value: 'manual' },
            { label: 'Auto (Geofence Exit)', value: 'auto' },
          ],
          admin: {
            description: 'How the punch-out was triggered — by the employee (manual) or automatically by GPS geofence exit (auto).',
          },
        },
        {
          name: 'punchInType',
          type: 'select',
          options: [
            { label: 'Manual', value: 'manual' },
            { label: 'Auto (Geofence Entry)', value: 'auto' },
          ],
          admin: {
            description: 'How the punch-in was triggered — by the employee (manual) or automatically by GPS geofence entry (auto).',
          },
        },

        {
          name: 'ipAddress',
          type: 'text',
        },
        {
          name: 'device',
          type: 'text',
        },
        {
          name: 'capturedImage',
          type: 'upload',
          relationTo: 'media',
          admin: {
            description: 'Selfie captured during face recognition punch',
            condition: (data, siblingData) => siblingData?.type === 'session',
          },
          validate: (value: any, { siblingData }: any) => {
            if (siblingData?.type === 'session' && siblingData?.punchOut && !value && siblingData?.punchOutType !== 'auto') {
              return 'A selfie (captured image) is required before punching out.';
            }
            return true;
          },
        },
        {
          name: 'latitude',
          type: 'number',
        },
        {
          name: 'longitude',
          type: 'number',
        },
        {
          name: 'accuracy',
          type: 'number',
          admin: {
            description: 'GPS accuracy in meters reported by device',
          },
        },
      ],
    },
    // Keep old fields for backward compatibility during transition (set to hidden/optional)
    {
      name: 'punchIn',
      type: 'date',
      admin: { hidden: true },
    },
    {
      name: 'punchOut',
      type: 'date',
      admin: { hidden: true },
    },
    {
      name: 'status',
      type: 'select',
      options: [
        { label: 'Active', value: 'active' },
        { label: 'Closed', value: 'closed' },
      ],
      admin: { hidden: true },
    },
    {
      name: 'type',
      type: 'select',
      options: [
        { label: 'Login (Punch In)', value: 'in' },
        { label: 'Logout (Punch Out)', value: 'out' },
      ],
      admin: { hidden: true },
    },
    {
      name: 'timestamp',
      type: 'date',
      admin: { hidden: true },
    },
    {
      name: 'ipAddress',
      type: 'text',
    },
    {
      name: 'device',
      type: 'text',
    },
    {
      name: 'location',
      type: 'group',
      fields: [
        {
          name: 'latitude',
          type: 'number',
        },
        {
          name: 'longitude',
          type: 'number',
        },
        {
          name: 'accuracy',
          type: 'number',
          admin: {
            description: 'GPS accuracy in meters reported by device',
          },
        },
      ],
    },
  ],
}

export default Attendance
