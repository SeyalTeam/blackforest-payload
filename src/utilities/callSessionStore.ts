export type HttpCallStatus =
  | 'ringing'
  | 'accepted'
  | 'rejected'
  | 'busy'
  | 'offline'
  | 'ended'

export type HttpCallSession = {
  callId: string
  threadId: string
  callerId: string
  callerName?: string
  callerRole: string
  calleeId: string
  callType: 'audio' | 'video'
  status: HttpCallStatus
  offer?: any
  answer?: any
  callerIce: any[]
  calleeIce: any[]
  reason?: string
  createdAt: string
  updatedAt: string
}

const GLOBAL_CALL_SESSIONS_KEY = '__blackforestHttpCallSessions'

export const getHttpCallSessions = (): Map<string, HttpCallSession> => {
  const g = globalThis as Record<string, any>
  if (!(g[GLOBAL_CALL_SESSIONS_KEY] instanceof Map)) {
    g[GLOBAL_CALL_SESSIONS_KEY] = new Map<string, HttpCallSession>()
  }
  return g[GLOBAL_CALL_SESSIONS_KEY] as Map<string, HttpCallSession>
}

export const syncWsSignalToHttpCallStore = (signal: {
  callId?: string
  signalType?: string
  senderId?: string
  senderName?: string
  senderRole?: string
  targetUserId?: string
  sdp?: any
  candidate?: any
  reason?: string
}): void => {
  const callId = typeof signal.callId === 'string' ? signal.callId.trim() : ''
  const signalType = typeof signal.signalType === 'string' ? signal.signalType.trim() : ''
  if (!callId || !signalType) return

  const sessions = getHttpCallSessions()
  const now = new Date().toISOString()
  let session = sessions.get(callId)

  if (signalType === 'offer' && !session) {
    session = {
      callId,
      threadId: '',
      callerId: String(signal.senderId || ''),
      callerName: signal.senderName,
      callerRole: String(signal.senderRole || 'staff'),
      calleeId: String(signal.targetUserId || 'admin'),
      callType: 'audio',
      status: 'ringing',
      offer: signal.sdp || null,
      callerIce: [],
      calleeIce: [],
      createdAt: now,
      updatedAt: now,
    }
    sessions.set(callId, session)
    return
  }

  if (!session) return

  if (signalType === 'ringing') {
    if (session.status !== 'accepted') {
      session.status = 'ringing'
    }
    session.updatedAt = now
  } else if (signalType === 'answer') {
    session.status = 'accepted'
    if (signal.sdp) session.answer = signal.sdp
    session.updatedAt = now
  } else if (signalType === 'ice_candidate' && signal.candidate) {
    if (String(signal.senderId || '') === session.callerId) {
      session.callerIce.push(signal.candidate)
    } else {
      session.calleeIce.push(signal.candidate)
    }
    session.updatedAt = now
  } else if (signalType === 'reject' || signalType === 'declined') {
    session.status = 'rejected'
    session.reason = signal.reason
    session.updatedAt = now
  } else if (signalType === 'busy') {
    session.status = 'busy'
    session.reason = signal.reason || 'User is busy on another call.'
    session.updatedAt = now
  } else if (signalType === 'user_offline') {
    session.status = 'offline'
    session.reason = signal.reason || 'User mobile app is offline.'
    session.updatedAt = now
  } else if (signalType === 'call_ended' || signalType === 'end') {
    session.status = 'ended'
    session.reason = signal.reason
    session.updatedAt = now
  }
}
