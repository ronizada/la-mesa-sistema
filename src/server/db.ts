import { randomUUID } from "node:crypto"
import { promises as fs } from "node:fs"
import path from "node:path"
import type { CaseFolderData } from "@/features/cases/types/case"
import { defaultCaseFolder, normalizeFolder } from "@/features/cases/lib/case-utils"
import type { AccessRequest, AccessRequestStatus, AuditArea, AuditLog, PublicUser, UserRole } from "@/features/auth/types"
import { createPasswordRecord, type PasswordRecord } from "@/server/password"
import { hasPostgresConfig, readPostgresDb, writePostgresDb } from "@/server/postgres-db"

export interface DbUser extends PublicUser {
  password: PasswordRecord
  createdAt: string
  updatedAt: string
  disabled?: boolean
}

export interface DbSession {
  id: string
  tokenHash: string
  userId: string
  createdAt: string
  expiresAt: string
  lastSeenAt: string
}

export interface DbAccessRequest extends AccessRequest {
  password: PasswordRecord
}

export interface JsonDb {
  version: 1
  updatedAt: string
  users: DbUser[]
  accessRequests: DbAccessRequest[]
  auditLogs: AuditLog[]
  sessions: DbSession[]
  folders: CaseFolderData[]
}

const DB_PATH = path.join(process.cwd(), "data", "db.json")

let writeQueue = Promise.resolve()

function getDefaultAdminUser(): DbUser {
  const now = new Date().toISOString()
  const username = process.env.LA_MESA_ADMIN_USER || "admin"
  const password = process.env.LA_MESA_ADMIN_PASSWORD || "admin123"
  const displayName = process.env.LA_MESA_ADMIN_NAME || "Administrador"
  const role = (process.env.LA_MESA_ADMIN_ROLE as UserRole | undefined) || "admin"

  return {
    id: "user-admin",
    username,
    displayName,
    role,
    password: createPasswordRecord(password),
    createdAt: now,
    updatedAt: now,
  }
}

function createInitialDb(): JsonDb {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    users: [getDefaultAdminUser()],
    accessRequests: [],
    auditLogs: [],
    sessions: [],
    folders: [defaultCaseFolder],
  }
}

function normalizeAuditLog(rawLog: Partial<AuditLog>, index: number): AuditLog | null {
  if (!rawLog.action || !rawLog.detail || !rawLog.createdAt) {
    return null
  }

  return {
    id: rawLog.id || `audit-log-${index + 1}`,
    area: (rawLog.area as AuditArea) || "cases",
    action: rawLog.action,
    actorId: rawLog.actorId || "system",
    actorName: rawLog.actorName || "Sistema",
    actorRole: rawLog.actorRole || "sistema",
    targetId: rawLog.targetId,
    targetLabel: rawLog.targetLabel,
    detail: rawLog.detail,
    createdAt: rawLog.createdAt,
  }
}

function normalizeAccessRequest(rawRequest: Partial<DbAccessRequest>, index: number): DbAccessRequest | null {
  if (!rawRequest.username || !rawRequest.displayName || !rawRequest.password) {
    return null
  }

  return {
    id: rawRequest.id || `access-request-${index + 1}`,
    username: rawRequest.username,
    displayName: rawRequest.displayName,
    status: (rawRequest.status as AccessRequestStatus) || "pendente",
    password: rawRequest.password,
    requestedAt: rawRequest.requestedAt || new Date().toISOString(),
    reviewedAt: rawRequest.reviewedAt,
    reviewedBy: rawRequest.reviewedBy,
    rejectionReason: rawRequest.rejectionReason,
  }
}

function normalizeDb(rawDb: Partial<JsonDb> | null | undefined): JsonDb {
  const fallback = createInitialDb()
  const accessRequests = Array.isArray(rawDb?.accessRequests)
    ? rawDb.accessRequests
        .map((request, index) => normalizeAccessRequest(request, index))
        .filter((request): request is DbAccessRequest => Boolean(request))
    : []
  const auditLogs = Array.isArray(rawDb?.auditLogs)
    ? rawDb.auditLogs
        .map((auditLog, index) => normalizeAuditLog(auditLog, index))
        .filter((auditLog): auditLog is AuditLog => Boolean(auditLog))
    : []

  return {
    version: 1,
    updatedAt: rawDb?.updatedAt || fallback.updatedAt,
    users: Array.isArray(rawDb?.users) && rawDb.users.length > 0 ? rawDb.users : fallback.users,
    accessRequests,
    auditLogs,
    sessions: Array.isArray(rawDb?.sessions) ? rawDb.sessions : [],
    folders: Array.isArray(rawDb?.folders) ? rawDb.folders.map((folder) => normalizeFolder(folder)) : fallback.folders,
  }
}

async function writeJsonDb(db: JsonDb) {
  await fs.mkdir(path.dirname(DB_PATH), { recursive: true })
  const tempPath = `${DB_PATH}.tmp`
  await fs.writeFile(tempPath, `${JSON.stringify(db, null, 2)}\n`, "utf8")
  await fs.rename(tempPath, DB_PATH)
}

async function readJsonDb(): Promise<JsonDb> {
  try {
    const raw = await fs.readFile(DB_PATH, "utf8")
    const parsed = JSON.parse(raw) as Partial<JsonDb>
    const normalizedDb = normalizeDb(parsed)

    if (JSON.stringify(parsed) !== JSON.stringify(normalizedDb)) {
      await writeJsonDb(normalizedDb)
    }

    return normalizedDb
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      console.error("Nao foi possivel ler o banco JSON.", error)
    }

    const initialDb = createInitialDb()
    await writeJsonDb(initialDb)
    return initialDb
  }
}

export async function readDb(): Promise<JsonDb> {
  if (hasPostgresConfig()) {
    return readPostgresDb()
  }

  return readJsonDb()
}

async function writeDb(db: JsonDb) {
  if (hasPostgresConfig()) {
    await writePostgresDb(db)
    return
  }

  await writeJsonDb(db)
}

export async function updateDb<T>(updater: (db: JsonDb) => T | Promise<T>) {
  const run = writeQueue.then(async () => {
    const db = await readDb()
    const result = await updater(db)

    db.updatedAt = new Date().toISOString()
    await writeDb(db)
    return result
  })

  writeQueue = run.then(
    () => undefined,
    () => undefined,
  )

  return run
}

export function toPublicUser(user: DbUser): PublicUser {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    disabled: user.disabled,
  }
}

export function toPublicAccessRequest(request: DbAccessRequest): AccessRequest {
  return {
    id: request.id,
    username: request.username,
    displayName: request.displayName,
    status: request.status,
    requestedAt: request.requestedAt,
    reviewedAt: request.reviewedAt,
    reviewedBy: request.reviewedBy,
    rejectionReason: request.rejectionReason,
  }
}

export function appendAuditLog(
  db: JsonDb,
  {
    actor,
    area,
    action,
    detail,
    targetId,
    targetLabel,
  }: {
    actor?: Pick<PublicUser, "id" | "displayName" | "role"> | null
    area: AuditArea
    action: string
    detail: string
    targetId?: string
    targetLabel?: string
  },
) {
  db.auditLogs.unshift({
    id: randomUUID(),
    area,
    action,
    actorId: actor?.id || "system",
    actorName: actor?.displayName || "Sistema",
    actorRole: actor?.role || "sistema",
    targetId,
    targetLabel,
    detail,
    createdAt: new Date().toISOString(),
  })

  db.auditLogs = db.auditLogs.slice(0, 300)
}
