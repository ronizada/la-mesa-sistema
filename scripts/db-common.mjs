import { promises as fs } from "node:fs"
import path from "node:path"
import pg from "pg"

const { Pool } = pg

function loadEnvFile(filename) {
  return fs
    .readFile(path.join(process.cwd(), filename), "utf8")
    .then((content) => {
      for (const rawLine of content.split(/\r?\n/)) {
        const line = rawLine.trim()

        if (!line || line.startsWith("#")) {
          continue
        }

        const separatorIndex = line.indexOf("=")

        if (separatorIndex === -1) {
          continue
        }

        const key = line.slice(0, separatorIndex).trim()
        const rawValue = line.slice(separatorIndex + 1).trim()
        const value = rawValue.replace(/^["']|["']$/g, "")

        if (key && process.env[key] === undefined) {
          process.env[key] = value
        }
      }
    })
    .catch((error) => {
      if (error.code !== "ENOENT") {
        throw error
      }
    })
}

export async function loadEnvFiles() {
  await loadEnvFile(".env")
  await loadEnvFile(".env.local")
}

function optionalEnv(name) {
  return process.env[name]?.trim() || ""
}

function shouldUseSsl() {
  const sslMode = optionalEnv("PGSSLMODE").toLowerCase()
  const postgresSsl = optionalEnv("POSTGRES_SSL").toLowerCase()

  return sslMode === "require" || postgresSsl === "true" || postgresSsl === "1"
}

function getPoolConfig() {
  const connectionString = optionalEnv("DATABASE_URL")
  const ssl = shouldUseSsl() ? { rejectUnauthorized: false } : undefined
  const max = Number.parseInt(optionalEnv("POSTGRES_POOL_MAX") || "5", 10)

  if (connectionString) {
    return { connectionString, max, ssl }
  }

  const host = optionalEnv("POSTGRES_HOST")
  const database = optionalEnv("POSTGRES_DB")
  const user = optionalEnv("POSTGRES_USER")
  const password = optionalEnv("POSTGRES_PASSWORD")

  if (!host || !database || !user || !password) {
    throw new Error(
      "Configure DATABASE_URL ou POSTGRES_HOST/POSTGRES_DB/POSTGRES_USER/POSTGRES_PASSWORD antes de rodar o script.",
    )
  }

  return {
    host,
    port: Number.parseInt(optionalEnv("POSTGRES_PORT") || "5432", 10),
    database,
    user,
    password,
    max,
    ssl,
  }
}

export function createPool() {
  return new Pool(getPoolConfig())
}

export async function runMigrations(pool) {
  const client = await pool.connect()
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
        console.log(`- ${filename} ja aplicada`)
        continue
      }

      const sql = await fs.readFile(path.join(migrationsDir, filename), "utf8")

      await client.query("BEGIN")
      await client.query(sql)
      await client.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [filename])
      await client.query("COMMIT")
      console.log(`- ${filename} aplicada`)
    }
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined)
    throw error
  } finally {
    client.release()
  }
}

export async function readJsonDb() {
  const raw = await fs.readFile(path.join(process.cwd(), "data", "db.json"), "utf8")
  return JSON.parse(raw)
}
