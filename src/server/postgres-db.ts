import { promises as fs } from "node:fs"
import path from "node:path"
import { Pool, type PoolClient, type PoolConfig } from "pg"
import type { AccessRequestStatus, AuditArea, AuditLog, UserRole } from "@/features/auth/types"
import { defaultCaseFolder, normalizeFolder } from "@/features/cases/lib/case-utils"
import type {
  CaseData,
  CaseFileType,
  CaseFolderData,
  CaseFolderStatus,
  CaseHistoryEntry,
  CasePerson,
  EvidenceData,
  EvidenceStatus,
  EvidenceType,
  PageData,
  PersonRole,
  TimelineEvent,
} from "@/features/cases/types/case"
import type { DbAccessRequest, DbSession, DbUser, JsonDb } from "@/server/db"
import { createPasswordRecord } from "@/server/password"

let pool: Pool | null = null
let readyPromise: Promise<void> | null = null

function optionalEnv(name: string) {
  const value = process.env[name]?.trim()
  return value || ""
}

export function hasPostgresConfig() {
  return Boolean(
    optionalEnv("DATABASE_URL") ||
      (optionalEnv("POSTGRES_HOST") &&
        optionalEnv("POSTGRES_DB") &&
        optionalEnv("POSTGRES_USER") &&
        optionalEnv("POSTGRES_PASSWORD")),
  )
}

function shouldUseSsl() {
  const sslMode = optionalEnv("PGSSLMODE").toLowerCase()
  const postgresSsl = optionalEnv("POSTGRES_SSL").toLowerCase()

  return sslMode === "require" || postgresSsl === "true" || postgresSsl === "1"
}

function getPoolConfig(): PoolConfig {
  const connectionString = optionalEnv("DATABASE_URL")
  const ssl = shouldUseSsl() ? { rejectUnauthorized: false } : undefined
  const max = Number.parseInt(optionalEnv("POSTGRES_POOL_MAX") || "5", 10)

  if (connectionString) {
    return {
      connectionString,
      max,
      ssl,
    }
  }

  return {
    host: optionalEnv("POSTGRES_HOST"),
    port: Number.parseInt(optionalEnv("POSTGRES_PORT") || "5432", 10),
    database: optionalEnv("POSTGRES_DB"),
    user: optionalEnv("POSTGRES_USER"),
    password: optionalEnv("POSTGRES_PASSWORD"),
    max,
    ssl,
  }
}

function getPool() {
  if (!hasPostgresConfig()) {
    throw new Error("PostgreSQL nao configurado. Defina DATABASE_URL ou POSTGRES_HOST/POSTGRES_DB/POSTGRES_USER/POSTGRES_PASSWORD.")
  }

  if (!pool) {
    pool = new Pool(getPoolConfig())
  }

  return pool
}

function toIsoString(value: unknown, fallback = new Date().toISOString()) {
  if (value instanceof Date) {
    return value.toISOString()
  }

  if (typeof value === "string" || typeof value === "number") {
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? fallback : date.toISOString()
  }

  return fallback
}

function toDbDate(value: string | undefined) {
  return toIsoString(value)
}

function asStringArray(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []
}

function asStringRecord(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {}
  }

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, item]) => [key, typeof item === "string" ? item : String(item ?? "")]),
  )
}

function passwordAlgorithm(value: string): "pbkdf2-sha256" {
  return value === "pbkdf2-sha256" ? value : "pbkdf2-sha256"
}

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

async function deleteRowsNotIn(client: PoolClient, table: string, column: string, ids: string[]) {
  if (ids.length === 0) {
    await client.query(`DELETE FROM ${table}`)
    return
  }

  await client.query(`DELETE FROM ${table} WHERE NOT (${column} = ANY($1::text[]))`, [ids])
}

async function syncUsers(client: PoolClient, users: DbUser[]) {
  await deleteRowsNotIn(
    client,
    "users",
    "id",
    users.map((user) => user.id),
  )

  for (const user of users) {
    await client.query(
      `
        INSERT INTO users (
          id, username, display_name, role, password_algorithm, password_hash, password_salt,
          password_iterations, disabled, created_at, updated_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        ON CONFLICT (id) DO UPDATE SET
          username = EXCLUDED.username,
          display_name = EXCLUDED.display_name,
          role = EXCLUDED.role,
          password_algorithm = EXCLUDED.password_algorithm,
          password_hash = EXCLUDED.password_hash,
          password_salt = EXCLUDED.password_salt,
          password_iterations = EXCLUDED.password_iterations,
          disabled = EXCLUDED.disabled,
          created_at = EXCLUDED.created_at,
          updated_at = EXCLUDED.updated_at
      `,
      [
        user.id,
        user.username,
        user.displayName,
        user.role,
        user.password.algorithm,
        user.password.hash,
        user.password.salt,
        user.password.iterations,
        Boolean(user.disabled),
        toDbDate(user.createdAt),
        toDbDate(user.updatedAt),
      ],
    )
  }
}

async function syncSessions(client: PoolClient, sessions: DbSession[]) {
  await deleteRowsNotIn(
    client,
    "sessions",
    "id",
    sessions.map((session) => session.id),
  )

  for (const session of sessions) {
    await client.query(
      `
        INSERT INTO sessions (id, token_hash, user_id, created_at, expires_at, last_seen_at)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (id) DO UPDATE SET
          token_hash = EXCLUDED.token_hash,
          user_id = EXCLUDED.user_id,
          created_at = EXCLUDED.created_at,
          expires_at = EXCLUDED.expires_at,
          last_seen_at = EXCLUDED.last_seen_at
      `,
      [
        session.id,
        session.tokenHash,
        session.userId,
        toDbDate(session.createdAt),
        toDbDate(session.expiresAt),
        toDbDate(session.lastSeenAt),
      ],
    )
  }
}

async function syncAccessRequests(client: PoolClient, accessRequests: DbAccessRequest[]) {
  await deleteRowsNotIn(
    client,
    "access_requests",
    "id",
    accessRequests.map((request) => request.id),
  )

  for (const request of accessRequests) {
    await client.query(
      `
        INSERT INTO access_requests (
          id, username, display_name, status, password_algorithm, password_hash, password_salt,
          password_iterations, requested_at, reviewed_at, reviewed_by, rejection_reason
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        ON CONFLICT (id) DO UPDATE SET
          username = EXCLUDED.username,
          display_name = EXCLUDED.display_name,
          status = EXCLUDED.status,
          password_algorithm = EXCLUDED.password_algorithm,
          password_hash = EXCLUDED.password_hash,
          password_salt = EXCLUDED.password_salt,
          password_iterations = EXCLUDED.password_iterations,
          requested_at = EXCLUDED.requested_at,
          reviewed_at = EXCLUDED.reviewed_at,
          reviewed_by = EXCLUDED.reviewed_by,
          rejection_reason = EXCLUDED.rejection_reason
      `,
      [
        request.id,
        request.username,
        request.displayName,
        request.status,
        request.password.algorithm,
        request.password.hash,
        request.password.salt,
        request.password.iterations,
        toDbDate(request.requestedAt),
        request.reviewedAt ? toDbDate(request.reviewedAt) : null,
        request.reviewedBy || null,
        request.rejectionReason || null,
      ],
    )
  }
}

async function syncAuditLogs(client: PoolClient, auditLogs: AuditLog[]) {
  await deleteRowsNotIn(
    client,
    "audit_logs",
    "id",
    auditLogs.map((log) => log.id),
  )

  for (const log of auditLogs.slice(0, 300)) {
    await client.query(
      `
        INSERT INTO audit_logs (
          id, area, action, actor_id, actor_name, actor_role, target_id, target_label, detail, created_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        ON CONFLICT (id) DO UPDATE SET
          area = EXCLUDED.area,
          action = EXCLUDED.action,
          actor_id = EXCLUDED.actor_id,
          actor_name = EXCLUDED.actor_name,
          actor_role = EXCLUDED.actor_role,
          target_id = EXCLUDED.target_id,
          target_label = EXCLUDED.target_label,
          detail = EXCLUDED.detail,
          created_at = EXCLUDED.created_at
      `,
      [
        log.id,
        log.area,
        log.action,
        log.actorId,
        log.actorName,
        log.actorRole,
        log.targetId || null,
        log.targetLabel || null,
        log.detail,
        toDbDate(log.createdAt),
      ],
    )
  }
}

function collectFolderIds(folders: CaseFolderData[]) {
  const folderIds = folders.map((folder) => folder.id)
  const fileIds = folders.flatMap((folder) => folder.files.map((file) => file.id))
  const personIds = folders.flatMap((folder) => folder.files.flatMap((file) => file.people.map((person) => person.id)))
  const timelineIds = folders.flatMap((folder) => folder.files.flatMap((file) => file.timeline.map((event) => event.id)))
  const historyIds = folders.flatMap((folder) => folder.files.flatMap((file) => file.history.map((entry) => entry.id)))
  const pageIds = folders.flatMap((folder) => folder.files.flatMap((file) => file.pages.map((page) => page.id)))
  const evidenceIds = folders.flatMap((folder) =>
    folder.files.flatMap((file) => file.pages.flatMap((page) => page.evidences.map((evidence) => evidence.id))),
  )

  return { folderIds, fileIds, personIds, timelineIds, historyIds, pageIds, evidenceIds }
}

async function upsertFolders(client: PoolClient, folders: CaseFolderData[]) {
  for (const folder of folders) {
    await client.query(
      `
        INSERT INTO case_folders (id, folder_number, title, description, status, password_hash, created_at, updated_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        ON CONFLICT (id) DO UPDATE SET
          folder_number = EXCLUDED.folder_number,
          title = EXCLUDED.title,
          description = EXCLUDED.description,
          status = EXCLUDED.status,
          password_hash = EXCLUDED.password_hash,
          created_at = EXCLUDED.created_at,
          updated_at = EXCLUDED.updated_at
      `,
      [
        folder.id,
        folder.folderNumber,
        folder.title,
        folder.description,
        folder.status,
        folder.passwordHash,
        toDbDate(folder.createdAt),
        toDbDate(folder.updatedAt),
      ],
    )
  }
}

async function upsertFiles(client: PoolClient, folders: CaseFolderData[]) {
  for (const folder of folders) {
    for (const file of folder.files) {
      await client.query(
        `
          INSERT INTO case_files (
            id, folder_id, case_number, file_type, department, district, date, location, period, author,
            title, suspect, involved, description, approved_by, officers, signature, file_fields, created_at, updated_at
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16::jsonb, $17, $18::jsonb, $19, $20)
          ON CONFLICT (id) DO UPDATE SET
            folder_id = EXCLUDED.folder_id,
            case_number = EXCLUDED.case_number,
            file_type = EXCLUDED.file_type,
            department = EXCLUDED.department,
            district = EXCLUDED.district,
            date = EXCLUDED.date,
            location = EXCLUDED.location,
            period = EXCLUDED.period,
            author = EXCLUDED.author,
            title = EXCLUDED.title,
            suspect = EXCLUDED.suspect,
            involved = EXCLUDED.involved,
            description = EXCLUDED.description,
            approved_by = EXCLUDED.approved_by,
            officers = EXCLUDED.officers,
            signature = EXCLUDED.signature,
            file_fields = EXCLUDED.file_fields,
            created_at = EXCLUDED.created_at,
            updated_at = EXCLUDED.updated_at
        `,
        [
          file.id,
          folder.id,
          file.caseNumber,
          file.fileType,
          file.department,
          file.district,
          file.date,
          file.location,
          file.period,
          file.author,
          file.title,
          file.suspect,
          file.involved,
          file.description,
          file.approvedBy,
          JSON.stringify(file.officers),
          file.signature,
          JSON.stringify(file.fileFields),
          toDbDate(file.createdAt),
          toDbDate(file.updatedAt),
        ],
      )
    }
  }
}

async function upsertPeople(client: PoolClient, folders: CaseFolderData[]) {
  for (const folder of folders) {
    for (const file of folder.files) {
      for (const [position, person] of file.people.entries()) {
        await client.query(
          `
            INSERT INTO case_people (
              id, file_id, position, role, name, age, document, phone, address, notes, created_at, updated_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
            ON CONFLICT (id) DO UPDATE SET
              file_id = EXCLUDED.file_id,
              position = EXCLUDED.position,
              role = EXCLUDED.role,
              name = EXCLUDED.name,
              age = EXCLUDED.age,
              document = EXCLUDED.document,
              phone = EXCLUDED.phone,
              address = EXCLUDED.address,
              notes = EXCLUDED.notes,
              created_at = EXCLUDED.created_at,
              updated_at = EXCLUDED.updated_at
          `,
          [
            person.id,
            file.id,
            position,
            person.role,
            person.name,
            person.age,
            person.document,
            person.phone,
            person.address,
            person.notes,
            toDbDate(person.createdAt),
            toDbDate(person.updatedAt),
          ],
        )
      }
    }
  }
}

async function upsertTimeline(client: PoolClient, folders: CaseFolderData[]) {
  for (const folder of folders) {
    for (const file of folder.files) {
      for (const [position, event] of file.timeline.entries()) {
        await client.query(
          `
            INSERT INTO timeline_events (id, file_id, position, time, title, location, description, created_at, updated_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            ON CONFLICT (id) DO UPDATE SET
              file_id = EXCLUDED.file_id,
              position = EXCLUDED.position,
              time = EXCLUDED.time,
              title = EXCLUDED.title,
              location = EXCLUDED.location,
              description = EXCLUDED.description,
              created_at = EXCLUDED.created_at,
              updated_at = EXCLUDED.updated_at
          `,
          [event.id, file.id, position, event.time, event.title, event.location, event.description, toDbDate(event.createdAt), toDbDate(event.updatedAt)],
        )
      }
    }
  }
}

async function upsertHistory(client: PoolClient, folders: CaseFolderData[]) {
  for (const folder of folders) {
    for (const file of folder.files) {
      for (const [position, entry] of file.history.entries()) {
        await client.query(
          `
            INSERT INTO case_history_entries (id, file_id, position, date, author, action, detail)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            ON CONFLICT (id) DO UPDATE SET
              file_id = EXCLUDED.file_id,
              position = EXCLUDED.position,
              date = EXCLUDED.date,
              author = EXCLUDED.author,
              action = EXCLUDED.action,
              detail = EXCLUDED.detail
          `,
          [entry.id, file.id, position, toDbDate(entry.date), entry.author, entry.action, entry.detail],
        )
      }
    }
  }
}

async function upsertPages(client: PoolClient, folders: CaseFolderData[]) {
  for (const folder of folders) {
    for (const file of folder.files) {
      for (const [position, page] of file.pages.entries()) {
        await client.query(
          `
            INSERT INTO case_pages (id, file_id, position)
            VALUES ($1, $2, $3)
            ON CONFLICT (id) DO UPDATE SET
              file_id = EXCLUDED.file_id,
              position = EXCLUDED.position
          `,
          [page.id, file.id, position],
        )
      }
    }
  }
}

async function upsertEvidences(client: PoolClient, folders: CaseFolderData[]) {
  for (const folder of folders) {
    for (const file of folder.files) {
      for (const page of file.pages) {
        for (const [position, evidence] of page.evidences.entries()) {
          await client.query(
            `
              INSERT INTO evidences (
                id, page_id, position, code, type, status, content, label, description, collection_location,
                collected_at, collected_by, storage_location, chain_of_custody, created_at, updated_at
              )
              VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
              ON CONFLICT (id) DO UPDATE SET
                page_id = EXCLUDED.page_id,
                position = EXCLUDED.position,
                code = EXCLUDED.code,
                type = EXCLUDED.type,
                status = EXCLUDED.status,
                content = EXCLUDED.content,
                label = EXCLUDED.label,
                description = EXCLUDED.description,
                collection_location = EXCLUDED.collection_location,
                collected_at = EXCLUDED.collected_at,
                collected_by = EXCLUDED.collected_by,
                storage_location = EXCLUDED.storage_location,
                chain_of_custody = EXCLUDED.chain_of_custody,
                created_at = EXCLUDED.created_at,
                updated_at = EXCLUDED.updated_at
            `,
            [
              evidence.id,
              page.id,
              position,
              evidence.code,
              evidence.type,
              evidence.status,
              evidence.content,
              evidence.label,
              evidence.description,
              evidence.collectionLocation,
              evidence.collectedAt,
              evidence.collectedBy,
              evidence.storageLocation,
              evidence.chainOfCustody,
              toDbDate(evidence.createdAt),
              toDbDate(evidence.updatedAt),
            ],
          )
        }
      }
    }
  }
}

async function syncFolders(client: PoolClient, folders: CaseFolderData[]) {
  const { folderIds, fileIds, personIds, timelineIds, historyIds, pageIds, evidenceIds } = collectFolderIds(folders)

  await deleteRowsNotIn(client, "case_folders", "id", folderIds)
  await upsertFolders(client, folders)

  await deleteRowsNotIn(client, "case_files", "id", fileIds)
  await upsertFiles(client, folders)

  await deleteRowsNotIn(client, "case_people", "id", personIds)
  await deleteRowsNotIn(client, "timeline_events", "id", timelineIds)
  await deleteRowsNotIn(client, "case_history_entries", "id", historyIds)
  await deleteRowsNotIn(client, "case_pages", "id", pageIds)

  await upsertPeople(client, folders)
  await upsertTimeline(client, folders)
  await upsertHistory(client, folders)
  await upsertPages(client, folders)

  await deleteRowsNotIn(client, "evidences", "id", evidenceIds)
  await upsertEvidences(client, folders)
}

async function persistPostgresDb(client: PoolClient, db: JsonDb) {
  await client.query(
    `
      INSERT INTO app_metadata (key, value, updated_at)
      VALUES ('updatedAt', $1, now())
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()
    `,
    [db.updatedAt],
  )

  await syncUsers(client, db.users)
  await syncSessions(client, db.sessions)
  await syncAccessRequests(client, db.accessRequests)
  await syncAuditLogs(client, db.auditLogs)
  await syncFolders(client, db.folders)
}

export async function writePostgresDb(db: JsonDb) {
  await ensurePostgresReady()

  const client = await getPool().connect()

  try {
    await client.query("BEGIN")
    await persistPostgresDb(client, db)
    await client.query("COMMIT")
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined)
    throw error
  } finally {
    client.release()
  }
}

async function ensureSeedData() {
  const client = await getPool().connect()

  try {
    const usersCountResult = await client.query<{ count: string }>("SELECT count(*)::text AS count FROM users")
    const foldersCountResult = await client.query<{ count: string }>("SELECT count(*)::text AS count FROM case_folders")
    const usersCount = Number.parseInt(usersCountResult.rows[0]?.count ?? "0", 10)
    const foldersCount = Number.parseInt(foldersCountResult.rows[0]?.count ?? "0", 10)

    if (usersCount > 0) {
      return
    }

    const initialDb = createInitialDb()
    await client.query("BEGIN")

    await syncUsers(client, initialDb.users)

    if (foldersCount === 0) {
      await syncFolders(client, initialDb.folders)
    }

    await client.query(
      `
        INSERT INTO app_metadata (key, value, updated_at)
        VALUES ('updatedAt', $1, now())
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()
      `,
      [initialDb.updatedAt],
    )
    await client.query("COMMIT")
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined)
    throw error
  } finally {
    client.release()
  }
}

export async function runPostgresMigrations() {
  const client = await getPool().connect()
  const migrationsDir = path.join(process.cwd(), "db", "migrations")

  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `)

    const filenames = (await fs.readdir(migrationsDir)).filter((filename) => filename.endsWith(".sql")).sort()

    for (const filename of filenames) {
      const existingMigration = await client.query("SELECT 1 FROM schema_migrations WHERE filename = $1", [filename])

      if ((existingMigration.rowCount ?? 0) > 0) {
        continue
      }

      const sql = await fs.readFile(path.join(migrationsDir, filename), "utf8")

      await client.query("BEGIN")
      await client.query(sql)
      await client.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [filename])
      await client.query("COMMIT")
    }
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined)
    throw error
  } finally {
    client.release()
  }
}

async function ensurePostgresReady() {
  if (!readyPromise) {
    readyPromise = runPostgresMigrations()
      .then(() => ensureSeedData())
      .catch((error) => {
        readyPromise = null
        throw error
      })
  }

  return readyPromise
}

interface UserRow {
  id: string
  username: string
  display_name: string
  role: UserRole
  password_algorithm: string
  password_hash: string
  password_salt: string
  password_iterations: number
  disabled: boolean
  created_at: Date | string
  updated_at: Date | string
}

interface SessionRow {
  id: string
  token_hash: string
  user_id: string
  created_at: Date | string
  expires_at: Date | string
  last_seen_at: Date | string
}

interface AccessRequestRow {
  id: string
  username: string
  display_name: string
  status: AccessRequestStatus
  password_algorithm: string
  password_hash: string
  password_salt: string
  password_iterations: number
  requested_at: Date | string
  reviewed_at: Date | string | null
  reviewed_by: string | null
  rejection_reason: string | null
}

interface AuditLogRow {
  id: string
  area: AuditArea
  action: string
  actor_id: string
  actor_name: string
  actor_role: UserRole | "sistema"
  target_id: string | null
  target_label: string | null
  detail: string
  created_at: Date | string
}

interface FolderRow {
  id: string
  folder_number: string
  title: string
  description: string
  status: CaseFolderStatus
  password_hash: string
  created_at: Date | string
  updated_at: Date | string
}

interface FileRow {
  id: string
  folder_id: string
  case_number: string
  file_type: CaseFileType
  department: string
  district: string
  date: string
  location: string
  period: string
  author: string
  title: string
  suspect: string
  involved: string
  description: string
  approved_by: string
  officers: unknown
  signature: string
  file_fields: unknown
  created_at: Date | string
  updated_at: Date | string
}

interface PersonRow {
  id: string
  file_id: string
  role: PersonRole
  name: string
  age: string
  document: string
  phone: string
  address: string
  notes: string
  created_at: Date | string
  updated_at: Date | string
}

interface TimelineRow {
  id: string
  file_id: string
  time: string
  title: string
  location: string
  description: string
  created_at: Date | string
  updated_at: Date | string
}

interface HistoryRow {
  id: string
  file_id: string
  date: Date | string
  author: string
  action: string
  detail: string
}

interface PageRow {
  id: string
  file_id: string
}

interface EvidenceRow {
  id: string
  page_id: string
  code: string
  type: EvidenceType
  status: EvidenceStatus
  content: string
  label: string
  description: string
  collection_location: string
  collected_at: string
  collected_by: string
  storage_location: string
  chain_of_custody: string
  created_at: Date | string
  updated_at: Date | string
}

function mapUser(row: UserRow): DbUser {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role,
    password: {
      algorithm: passwordAlgorithm(row.password_algorithm),
      hash: row.password_hash,
      salt: row.password_salt,
      iterations: row.password_iterations,
    },
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
    disabled: row.disabled,
  }
}

function mapSession(row: SessionRow): DbSession {
  return {
    id: row.id,
    tokenHash: row.token_hash,
    userId: row.user_id,
    createdAt: toIsoString(row.created_at),
    expiresAt: toIsoString(row.expires_at),
    lastSeenAt: toIsoString(row.last_seen_at),
  }
}

function mapAccessRequest(row: AccessRequestRow): DbAccessRequest {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    status: row.status,
    password: {
      algorithm: passwordAlgorithm(row.password_algorithm),
      hash: row.password_hash,
      salt: row.password_salt,
      iterations: row.password_iterations,
    },
    requestedAt: toIsoString(row.requested_at),
    reviewedAt: row.reviewed_at ? toIsoString(row.reviewed_at) : undefined,
    reviewedBy: row.reviewed_by || undefined,
    rejectionReason: row.rejection_reason || undefined,
  }
}

function mapAuditLog(row: AuditLogRow): AuditLog {
  return {
    id: row.id,
    area: row.area,
    action: row.action,
    actorId: row.actor_id,
    actorName: row.actor_name,
    actorRole: row.actor_role,
    targetId: row.target_id || undefined,
    targetLabel: row.target_label || undefined,
    detail: row.detail,
    createdAt: toIsoString(row.created_at),
  }
}

function mapFolder(row: FolderRow): CaseFolderData {
  return {
    id: row.id,
    folderNumber: row.folder_number,
    title: row.title,
    description: row.description,
    status: row.status,
    passwordHash: row.password_hash,
    files: [],
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  }
}

function mapFile(row: FileRow): CaseData {
  return {
    id: row.id,
    caseNumber: row.case_number,
    fileType: row.file_type,
    department: row.department,
    district: row.district,
    date: row.date,
    location: row.location,
    period: row.period,
    author: row.author,
    title: row.title,
    suspect: row.suspect,
    involved: row.involved,
    description: row.description,
    approvedBy: row.approved_by,
    officers: asStringArray(row.officers),
    signature: row.signature,
    fileFields: asStringRecord(row.file_fields),
    people: [],
    timeline: [],
    history: [],
    pages: [],
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  }
}

function mapPerson(row: PersonRow): CasePerson {
  return {
    id: row.id,
    role: row.role,
    name: row.name,
    age: row.age,
    document: row.document,
    phone: row.phone,
    address: row.address,
    notes: row.notes,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  }
}

function mapTimeline(row: TimelineRow): TimelineEvent {
  return {
    id: row.id,
    time: row.time,
    title: row.title,
    location: row.location,
    description: row.description,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  }
}

function mapHistory(row: HistoryRow): CaseHistoryEntry {
  return {
    id: row.id,
    date: toIsoString(row.date),
    author: row.author,
    action: row.action,
    detail: row.detail,
  }
}

function mapPage(row: PageRow): PageData {
  return {
    id: row.id,
    evidences: [],
  }
}

function mapEvidence(row: EvidenceRow): EvidenceData {
  return {
    id: row.id,
    code: row.code,
    type: row.type,
    status: row.status,
    content: row.content,
    label: row.label,
    description: row.description,
    collectionLocation: row.collection_location,
    collectedAt: row.collected_at,
    collectedBy: row.collected_by,
    storageLocation: row.storage_location,
    chainOfCustody: row.chain_of_custody,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  }
}

export async function readPostgresDb(): Promise<JsonDb> {
  await ensurePostgresReady()

  const client = await getPool().connect()

  try {
    const metadataResult = await client.query<{ value: string }>("SELECT value FROM app_metadata WHERE key = 'updatedAt'")
    const usersResult = await client.query<UserRow>("SELECT * FROM users ORDER BY created_at ASC")
    const sessionsResult = await client.query<SessionRow>("SELECT * FROM sessions ORDER BY created_at ASC")
    const accessRequestsResult = await client.query<AccessRequestRow>("SELECT * FROM access_requests ORDER BY requested_at DESC")
    const auditLogsResult = await client.query<AuditLogRow>("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 300")
    const foldersResult = await client.query<FolderRow>("SELECT * FROM case_folders ORDER BY created_at ASC, folder_number ASC")
    const filesResult = await client.query<FileRow>("SELECT * FROM case_files ORDER BY created_at ASC, case_number ASC")
    const peopleResult = await client.query<PersonRow>("SELECT * FROM case_people ORDER BY position ASC, created_at ASC")
    const timelineResult = await client.query<TimelineRow>("SELECT * FROM timeline_events ORDER BY position ASC, created_at ASC")
    const historyResult = await client.query<HistoryRow>("SELECT * FROM case_history_entries ORDER BY position ASC, date DESC")
    const pagesResult = await client.query<PageRow>("SELECT * FROM case_pages ORDER BY position ASC")
    const evidencesResult = await client.query<EvidenceRow>("SELECT * FROM evidences ORDER BY position ASC, created_at ASC")

    const folders = foldersResult.rows.map((row) => normalizeFolder(mapFolder(row)))
    const folderMap = new Map(folders.map((folder) => [folder.id, folder]))
    const fileMap = new Map<string, CaseData>()
    const pageMap = new Map<string, PageData>()

    for (const row of filesResult.rows) {
      const file = mapFile(row)
      const folder = folderMap.get(row.folder_id)

      if (!folder) {
        continue
      }

      folder.files.push(file)
      fileMap.set(file.id, file)
    }

    for (const row of peopleResult.rows) {
      fileMap.get(row.file_id)?.people.push(mapPerson(row))
    }

    for (const row of timelineResult.rows) {
      fileMap.get(row.file_id)?.timeline.push(mapTimeline(row))
    }

    for (const row of historyResult.rows) {
      fileMap.get(row.file_id)?.history.push(mapHistory(row))
    }

    for (const row of pagesResult.rows) {
      const page = mapPage(row)
      const file = fileMap.get(row.file_id)

      if (!file) {
        continue
      }

      file.pages.push(page)
      pageMap.set(page.id, page)
    }

    for (const row of evidencesResult.rows) {
      pageMap.get(row.page_id)?.evidences.push(mapEvidence(row))
    }

    return {
      version: 1,
      updatedAt: metadataResult.rows[0]?.value || new Date().toISOString(),
      users: usersResult.rows.map(mapUser),
      accessRequests: accessRequestsResult.rows.map(mapAccessRequest),
      auditLogs: auditLogsResult.rows.map(mapAuditLog),
      sessions: sessionsResult.rows.map(mapSession),
      folders: folders.map((folder) => normalizeFolder(folder)),
    }
  } finally {
    client.release()
  }
}
