export type UserRole = "admin" | "operador"

export type AccessRequestStatus = "pendente" | "aprovado" | "recusado"

export type AuditArea = "auth" | "cases" | "users" | "profile" | "backup"

export interface PublicUser {
  id: string
  username: string
  displayName: string
  role: UserRole
  createdAt?: string
  updatedAt?: string
  disabled?: boolean
}

export interface AccessRequest {
  id: string
  username: string
  displayName: string
  status: AccessRequestStatus
  requestedAt: string
  reviewedAt?: string
  reviewedBy?: string
  rejectionReason?: string
}

export interface AuditLog {
  id: string
  area: AuditArea
  action: string
  actorId: string
  actorName: string
  actorRole: UserRole | "sistema"
  targetId?: string
  targetLabel?: string
  detail: string
  createdAt: string
}
