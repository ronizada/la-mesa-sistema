import { pbkdf2Sync, randomBytes, timingSafeEqual } from "node:crypto"

export interface PasswordRecord {
  algorithm: "pbkdf2-sha256"
  hash: string
  salt: string
  iterations: number
}

const DEFAULT_ITERATIONS = 120_000
const KEY_LENGTH = 32
const DIGEST = "sha256"

export function createPasswordRecord(password: string, iterations = DEFAULT_ITERATIONS): PasswordRecord {
  const salt = randomBytes(16).toString("hex")
  const hash = pbkdf2Sync(password, salt, iterations, KEY_LENGTH, DIGEST).toString("hex")

  return {
    algorithm: "pbkdf2-sha256",
    hash,
    salt,
    iterations,
  }
}

export function verifyPassword(password: string, record: PasswordRecord) {
  if (record.algorithm !== "pbkdf2-sha256") {
    return false
  }

  const candidateHash = pbkdf2Sync(password, record.salt, record.iterations, KEY_LENGTH, DIGEST)
  const storedHash = Buffer.from(record.hash, "hex")

  if (candidateHash.length !== storedHash.length) {
    return false
  }

  return timingSafeEqual(candidateHash, storedHash)
}
