import { createHash, randomBytes, randomUUID } from "node:crypto"
import { cookies } from "next/headers"
import type { NextResponse } from "next/server"
import type { PublicUser } from "@/features/auth/types"
import { readDb, toPublicUser, updateDb } from "@/server/db"
import { verifyPassword } from "@/server/password"

export const SESSION_COOKIE_NAME = "la_mesa_session"

const SESSION_DURATION_MS = 1000 * 60 * 60 * 12

function hashSessionToken(token: string) {
  return createHash("sha256").update(token).digest("hex")
}

function getSessionExpiry() {
  return new Date(Date.now() + SESSION_DURATION_MS).toISOString()
}

export async function verifyLogin(username: string, password: string): Promise<PublicUser | null> {
  const db = await readDb()
  const normalizedUsername = username.trim().toLowerCase()
  const user = db.users.find((item) => item.username.toLowerCase() === normalizedUsername && !item.disabled)

  if (!user || !verifyPassword(password, user.password)) {
    return null
  }

  return toPublicUser(user)
}

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("hex")
  const now = new Date().toISOString()
  const expiresAt = getSessionExpiry()

  await updateDb((db) => {
    db.sessions = db.sessions.filter((session) => new Date(session.expiresAt).getTime() > Date.now())
    db.sessions.push({
      id: randomUUID(),
      tokenHash: hashSessionToken(token),
      userId,
      createdAt: now,
      expiresAt,
      lastSeenAt: now,
    })
  })

  return { token, expiresAt }
}

export async function deleteSession(token: string | undefined) {
  if (!token) {
    return
  }

  const tokenHash = hashSessionToken(token)

  await updateDb((db) => {
    db.sessions = db.sessions.filter((session) => session.tokenHash !== tokenHash)
  })
}

export function setSessionCookie(response: NextResponse, token: string, expiresAt: string) {
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(expiresAt),
  })
}

export function clearSessionCookie(response: NextResponse) {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  })
}

export async function getCurrentUser(): Promise<PublicUser | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value

  if (!token) {
    return null
  }

  const tokenHash = hashSessionToken(token)
  const now = Date.now()
  const db = await readDb()
  const session = db.sessions.find((item) => item.tokenHash === tokenHash)

  if (!session || new Date(session.expiresAt).getTime() <= now) {
    await deleteSession(token)
    return null
  }

  const user = db.users.find((item) => item.id === session.userId && !item.disabled)

  if (!user) {
    await deleteSession(token)
    return null
  }

  await updateDb((currentDb) => {
    currentDb.sessions = currentDb.sessions
      .filter((item) => new Date(item.expiresAt).getTime() > now)
      .map((item) =>
        item.tokenHash === tokenHash
          ? {
              ...item,
              lastSeenAt: new Date().toISOString(),
            }
          : item,
      )
  })

  return toPublicUser(user)
}
