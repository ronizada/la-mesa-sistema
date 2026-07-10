import { createPool, loadEnvFiles, runMigrations } from "./db-common.mjs"

await loadEnvFiles()

const pool = createPool()

try {
  await runMigrations(pool)
  console.log("Migracoes concluidas.")
} finally {
  await pool.end()
}
