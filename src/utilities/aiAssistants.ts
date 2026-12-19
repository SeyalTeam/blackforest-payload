import crypto from 'crypto'

export type AiAssistantName = 'Maya' | 'Sarah'

export type AiAssistantAccount = {
  name: AiAssistantName
  employeeIdCode: string
  employeeDocId: string
  userId: string
  email: string
}

const ASSISTANT_DEFS: Array<{
  name: AiAssistantName
  employeeIdCode: string
  email: string
  phoneNumber: string
}> = [
  {
    name: 'Maya',
    employeeIdCode: 'AI-MAYA-001',
    email: 'maya.ai@blackforest.local',
    phoneNumber: '9000000001',
  },
  {
    name: 'Sarah',
    employeeIdCode: 'AI-SARAH-001',
    email: 'sarah.ai@blackforest.local',
    phoneNumber: '9000000002',
  },
]

let cachedAccounts: Partial<Record<AiAssistantName, AiAssistantAccount>> | null = null
let inFlightPromise: Promise<Partial<Record<AiAssistantName, AiAssistantAccount>>> | null = null

export async function ensureAiAssistantAccounts(
  payload: any,
): Promise<Partial<Record<AiAssistantName, AiAssistantAccount>>> {
  if (cachedAccounts?.Maya && cachedAccounts?.Sarah) {
    return cachedAccounts
  }
  if (inFlightPromise) {
    return inFlightPromise
  }

  inFlightPromise = (async () => {
    const result: Partial<Record<AiAssistantName, AiAssistantAccount>> = {}

    for (const def of ASSISTANT_DEFS) {
      try {
        // 1. Find or create Employee in `employees` collection with team: 'ai'
        const existingEmp = await payload.find({
          collection: 'employees',
          where: {
            or: [
              { employeeId: { equals: def.employeeIdCode } },
              { name: { equals: def.name } },
            ],
          },
          limit: 1,
          depth: 0,
          overrideAccess: true,
        })

        let empDoc = existingEmp?.docs?.[0] || null
        if (!empDoc) {
          empDoc = await payload.create({
            collection: 'employees',
            data: {
              name: def.name,
              employeeId: def.employeeIdCode,
              phoneNumber: def.phoneNumber,
              email: def.email,
              status: 'active',
              team: 'ai',
            },
            overrideAccess: true,
          })
        } else if (empDoc.team !== 'ai' || empDoc.status !== 'active') {
          empDoc = await payload.update({
            collection: 'employees',
            id: empDoc.id,
            data: {
              team: 'ai',
              status: 'active',
            },
            overrideAccess: true,
          })
        }

        const empDocId = String(empDoc.id)

        // 2. Find or create User in `users` collection linked to the Employee with role: 'ai'
        const existingUser = await payload.find({
          collection: 'users',
          where: {
            or: [
              { email: { equals: def.email } },
              { employee: { equals: empDocId } },
            ],
          },
          limit: 1,
          depth: 0,
          overrideAccess: true,
        })

        let userDoc = existingUser?.docs?.[0] || null
        if (!userDoc) {
          userDoc = await payload.create({
            collection: 'users',
            data: {
              name: def.name,
              email: def.email,
              password: crypto.randomBytes(24).toString('hex'),
              role: 'ai',
              employee: empDocId,
              loginBlocked: true,
            },
            overrideAccess: true,
          })
        } else if (userDoc.role !== 'ai' || String(userDoc.employee || '') !== empDocId) {
          userDoc = await payload.update({
            collection: 'users',
            id: userDoc.id,
            data: {
              name: def.name,
              role: 'ai',
              employee: empDocId,
            },
            overrideAccess: true,
          })
        }

        result[def.name] = {
          name: def.name,
          employeeIdCode: def.employeeIdCode,
          employeeDocId: empDocId,
          userId: String(userDoc.id),
          email: def.email,
        }
      } catch (err) {
        console.error(`[AI Assistants] Failed to ensure ${def.name} account:`, err)
      }
    }

    if (result.Maya && result.Sarah) {
      cachedAccounts = result
    }
    return result
  })().finally(() => {
    inFlightPromise = null
  })

  return inFlightPromise
}
