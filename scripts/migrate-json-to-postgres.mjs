import { createPool, loadEnvFiles, readJsonDb, runMigrations } from "./db-common.mjs"

function dateValue(value) {
  const date = new Date(value || Date.now())
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString()
}

function stringValue(value, fallback = "") {
  return typeof value === "string" ? value : fallback
}

function numberValue(value, fallback = 0) {
  return Number.isFinite(value) ? value : fallback
}

function arrayValue(value) {
  return Array.isArray(value) ? value : []
}

function objectValue(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {}
}

async function insertMetadata(client, db) {
  await client.query(
    `
      INSERT INTO app_metadata (key, value, updated_at)
      VALUES ('updatedAt', $1, now())
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()
    `,
    [dateValue(db.updatedAt)],
  )
}

async function insertUsers(client, users) {
  for (const user of users) {
    await client.query(
      `
        INSERT INTO users (
          id, username, display_name, role, password_algorithm, password_hash, password_salt,
          password_iterations, disabled, created_at, updated_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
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
        dateValue(user.createdAt),
        dateValue(user.updatedAt),
      ],
    )
  }
}

async function insertSessions(client, sessions, users) {
  const userIds = new Set(users.map((user) => user.id))

  for (const session of sessions.filter((item) => userIds.has(item.userId))) {
    await client.query(
      `
        INSERT INTO sessions (id, token_hash, user_id, created_at, expires_at, last_seen_at)
        VALUES ($1, $2, $3, $4, $5, $6)
      `,
      [session.id, session.tokenHash, session.userId, dateValue(session.createdAt), dateValue(session.expiresAt), dateValue(session.lastSeenAt)],
    )
  }
}

async function insertAccessRequests(client, accessRequests) {
  for (const request of accessRequests) {
    await client.query(
      `
        INSERT INTO access_requests (
          id, username, display_name, status, password_algorithm, password_hash, password_salt,
          password_iterations, requested_at, reviewed_at, reviewed_by, rejection_reason
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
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
        dateValue(request.requestedAt),
        request.reviewedAt ? dateValue(request.reviewedAt) : null,
        request.reviewedBy || null,
        request.rejectionReason || null,
      ],
    )
  }
}

async function insertAuditLogs(client, auditLogs) {
  for (const log of auditLogs.slice(0, 300)) {
    await client.query(
      `
        INSERT INTO audit_logs (
          id, area, action, actor_id, actor_name, actor_role, target_id, target_label, detail, created_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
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
        dateValue(log.createdAt),
      ],
    )
  }
}

async function insertFolders(client, folders) {
  for (const folder of folders) {
    await client.query(
      `
        INSERT INTO case_folders (id, folder_number, title, description, status, password_hash, created_at, updated_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      `,
      [
        folder.id,
        folder.folderNumber,
        folder.title,
        stringValue(folder.description),
        folder.status,
        stringValue(folder.passwordHash),
        dateValue(folder.createdAt),
        dateValue(folder.updatedAt),
      ],
    )

    for (const file of arrayValue(folder.files)) {
      await client.query(
        `
          INSERT INTO case_files (
            id, folder_id, case_number, file_type, department, district, date, location, period, author,
            title, suspect, involved, description, approved_by, officers, signature, file_fields, created_at, updated_at
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16::jsonb, $17, $18::jsonb, $19, $20)
        `,
        [
          file.id,
          folder.id,
          file.caseNumber,
          file.fileType,
          file.department,
          file.district,
          file.date,
          stringValue(file.location),
          stringValue(file.period),
          stringValue(file.author),
          file.title,
          stringValue(file.suspect),
          stringValue(file.involved),
          stringValue(file.description),
          stringValue(file.approvedBy),
          JSON.stringify(arrayValue(file.officers)),
          stringValue(file.signature),
          JSON.stringify(objectValue(file.fileFields)),
          dateValue(file.createdAt),
          dateValue(file.updatedAt),
        ],
      )

      await insertFileChildren(client, file)
    }
  }
}

async function insertFileChildren(client, file) {
  for (const [position, person] of arrayValue(file.people).entries()) {
    await client.query(
      `
        INSERT INTO case_people (
          id, file_id, position, role, name, age, document, phone, address, notes, created_at, updated_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      `,
      [
        person.id,
        file.id,
        position,
        person.role,
        stringValue(person.name),
        stringValue(person.age),
        stringValue(person.document),
        stringValue(person.phone),
        stringValue(person.address),
        stringValue(person.notes),
        dateValue(person.createdAt),
        dateValue(person.updatedAt),
      ],
    )
  }

  for (const [position, event] of arrayValue(file.timeline).entries()) {
    await client.query(
      `
        INSERT INTO timeline_events (id, file_id, position, time, title, location, description, created_at, updated_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      `,
      [
        event.id,
        file.id,
        position,
        stringValue(event.time),
        event.title,
        stringValue(event.location),
        stringValue(event.description),
        dateValue(event.createdAt),
        dateValue(event.updatedAt),
      ],
    )
  }

  for (const [position, entry] of arrayValue(file.history).entries()) {
    await client.query(
      `
        INSERT INTO case_history_entries (id, file_id, position, date, author, action, detail)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
      `,
      [entry.id, file.id, position, dateValue(entry.date), stringValue(entry.author, "Sistema"), entry.action, entry.detail],
    )
  }

  for (const [pagePosition, page] of arrayValue(file.pages).entries()) {
    await client.query("INSERT INTO case_pages (id, file_id, position) VALUES ($1, $2, $3)", [page.id, file.id, pagePosition])

    for (const [evidencePosition, evidence] of arrayValue(page.evidences).entries()) {
      await client.query(
        `
          INSERT INTO evidences (
            id, page_id, position, code, type, status, content, label, description, collection_location,
            collected_at, collected_by, storage_location, chain_of_custody, created_at, updated_at
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
        `,
        [
          evidence.id,
          page.id,
          evidencePosition,
          evidence.code,
          evidence.type,
          evidence.status,
          stringValue(evidence.content),
          evidence.label,
          stringValue(evidence.description),
          stringValue(evidence.collectionLocation),
          stringValue(evidence.collectedAt),
          stringValue(evidence.collectedBy),
          stringValue(evidence.storageLocation),
          stringValue(evidence.chainOfCustody),
          dateValue(evidence.createdAt),
          dateValue(evidence.updatedAt),
        ],
      )
    }
  }
}

await loadEnvFiles()

const pool = createPool()

try {
  await runMigrations(pool)

  const db = await readJsonDb()
  const client = await pool.connect()

  try {
    await client.query("BEGIN")
    await client.query(
      `
        TRUNCATE
          app_metadata,
          users,
          sessions,
          access_requests,
          audit_logs,
          case_folders,
          case_files,
          case_people,
          timeline_events,
          case_history_entries,
          case_pages,
          evidences
        CASCADE
      `,
    )

    const users = arrayValue(db.users)
    const sessions = arrayValue(db.sessions)
    const accessRequests = arrayValue(db.accessRequests)
    const auditLogs = arrayValue(db.auditLogs)
    const folders = arrayValue(db.folders)

    await insertMetadata(client, db)
    await insertUsers(client, users)
    await insertSessions(client, sessions, users)
    await insertAccessRequests(client, accessRequests)
    await insertAuditLogs(client, auditLogs)
    await insertFolders(client, folders)

    await client.query("COMMIT")

    console.log("Importacao concluida.")
    console.log(`- usuarios: ${users.length}`)
    console.log(`- sessoes: ${sessions.length}`)
    console.log(`- solicitacoes: ${accessRequests.length}`)
    console.log(`- logs: ${auditLogs.length}`)
    console.log(`- pastas: ${folders.length}`)
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined)
    throw error
  } finally {
    client.release()
  }
} finally {
  await pool.end()
}
