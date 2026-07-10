import { randomUUID } from "node:crypto"
import { NextResponse } from "next/server"
import type { UserRole } from "@/features/auth/types"
import { getCurrentUser } from "@/server/auth"
import { createPasswordRecord } from "@/server/password"
import { appendAuditLog, readDb, toPublicAccessRequest, toPublicUser, updateDb, type JsonDb } from "@/server/db"

export const runtime = "nodejs"

function normalizeUsername(username: string) {
  return username.trim().toLowerCase()
}

function validateUserInput({
  displayName,
  username,
  password,
}: {
  displayName: string
  username: string
  password?: string
}) {
  if (displayName.trim().length < 3) {
    return "Informe um nome com pelo menos 3 caracteres."
  }

  if (!/^[a-z0-9._-]{3,24}$/.test(username)) {
    return "O usuario deve ter 3 a 24 caracteres e usar apenas letras, numeros, ponto, hifen ou underline."
  }

  if (password !== undefined && password.length < 6) {
    return "A senha precisa ter pelo menos 6 caracteres."
  }

  return ""
}

function isValidRole(role: string): role is UserRole {
  return role === "admin" || role === "operador"
}

function activeAdminCount(db: JsonDb) {
  return db.users.filter((user) => user.role === "admin" && !user.disabled).length
}

function getAdminPayload(db: JsonDb) {
  return {
    users: db.users.map((user) => toPublicUser(user)),
    accessRequests: db.accessRequests
      .filter((request) => request.status === "pendente")
      .map((request) => toPublicAccessRequest(request)),
    auditLogs: db.auditLogs.slice(0, 30),
  }
}

async function requireAdmin() {
  const user = await getCurrentUser()

  if (!user) {
    return { error: NextResponse.json({ error: "Sessao expirada ou ausente." }, { status: 401 }) }
  }

  if (user.role !== "admin") {
    return { error: NextResponse.json({ error: "Acesso restrito a administradores." }, { status: 403 }) }
  }

  return { user }
}

export async function GET() {
  const admin = await requireAdmin()

  if ("error" in admin) {
    return admin.error
  }

  const db = await readDb()
  return NextResponse.json(getAdminPayload(db))
}

export async function POST(request: Request) {
  const admin = await requireAdmin()

  if ("error" in admin) {
    return admin.error
  }

  try {
    const body = (await request.json()) as {
      displayName?: string
      username?: string
      password?: string
      role?: UserRole
    }
    const displayName = body.displayName?.trim() ?? ""
    const username = normalizeUsername(body.username ?? "")
    const password = body.password ?? ""
    const role = body.role && isValidRole(body.role) ? body.role : "operador"
    const validationError = validateUserInput({ displayName, username, password })

    if (validationError) {
      return NextResponse.json({ error: validationError }, { status: 400 })
    }

    const result = await updateDb((db) => {
      const usernameAlreadyExists = db.users.some((user) => user.username.toLowerCase() === username)
      const pendingRequestAlreadyExists = db.accessRequests.some(
        (accessRequest) => accessRequest.username.toLowerCase() === username && accessRequest.status === "pendente",
      )

      if (usernameAlreadyExists || pendingRequestAlreadyExists) {
        return { error: "Este usuario ja existe ou possui solicitacao pendente." }
      }

      const now = new Date().toISOString()
      const createdUser = {
        id: randomUUID(),
        username,
        displayName,
        role,
        password: createPasswordRecord(password),
        createdAt: now,
        updatedAt: now,
      }

      db.users.push(createdUser)
      appendAuditLog(db, {
        actor: admin.user,
        area: "users",
        action: "Usuario criado",
        targetId: createdUser.id,
        targetLabel: displayName,
        detail: `${admin.user.displayName} criou o usuario ${displayName} como ${role}.`,
      })

      return { payload: getAdminPayload(db) }
    })

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: 409 })
    }

    return NextResponse.json(result.payload)
  } catch (error) {
    console.error("Erro ao criar usuario.", error)
    return NextResponse.json({ error: "Nao foi possivel criar o usuario." }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  const admin = await requireAdmin()

  if ("error" in admin) {
    return admin.error
  }

  try {
    const body = (await request.json()) as {
      action?: "approve" | "reject" | "set_role" | "set_disabled"
      requestId?: string
      userId?: string
      role?: UserRole
      disabled?: boolean
      reason?: string
    }

    const result = await updateDb((db) => {
      const now = new Date().toISOString()

      if (body.action === "approve") {
        const requestToApprove = db.accessRequests.find(
          (accessRequest) => accessRequest.id === body.requestId && accessRequest.status === "pendente",
        )
        const role = body.role && isValidRole(body.role) ? body.role : "operador"

        if (!requestToApprove) {
          return { error: "Solicitacao nao encontrada." }
        }

        if (db.users.some((user) => user.username.toLowerCase() === requestToApprove.username.toLowerCase())) {
          return { error: "Ja existe um usuario com este login." }
        }

        const createdUser = {
          id: randomUUID(),
          username: requestToApprove.username,
          displayName: requestToApprove.displayName,
          role,
          password: requestToApprove.password,
          createdAt: now,
          updatedAt: now,
        }

        db.users.push(createdUser)

        requestToApprove.status = "aprovado"
        requestToApprove.reviewedAt = now
        requestToApprove.reviewedBy = admin.user.id
        appendAuditLog(db, {
          actor: admin.user,
          area: "users",
          action: "Cadastro aprovado",
          targetId: createdUser.id,
          targetLabel: createdUser.displayName,
          detail: `${admin.user.displayName} aprovou ${createdUser.displayName} como ${role}.`,
        })

        return { payload: getAdminPayload(db) }
      }

      if (body.action === "reject") {
        const requestToReject = db.accessRequests.find(
          (accessRequest) => accessRequest.id === body.requestId && accessRequest.status === "pendente",
        )

        if (!requestToReject) {
          return { error: "Solicitacao nao encontrada." }
        }

        requestToReject.status = "recusado"
        requestToReject.reviewedAt = now
        requestToReject.reviewedBy = admin.user.id
        requestToReject.rejectionReason = body.reason?.trim() || "Recusado pelo administrador."
        appendAuditLog(db, {
          actor: admin.user,
          area: "users",
          action: "Cadastro recusado",
          targetId: requestToReject.id,
          targetLabel: requestToReject.displayName,
          detail: `${admin.user.displayName} recusou a solicitacao de ${requestToReject.displayName}.`,
        })

        return { payload: getAdminPayload(db) }
      }

      if (body.action === "set_role") {
        const targetUser = db.users.find((user) => user.id === body.userId)
        const role = body.role && isValidRole(body.role) ? body.role : null

        if (!targetUser || !role) {
          return { error: "Usuario ou cargo invalido." }
        }

        if (targetUser.role === "admin" && role !== "admin" && activeAdminCount(db) <= 1) {
          return { error: "Nao e possivel remover o ultimo administrador ativo." }
        }

        const previousRole = targetUser.role
        targetUser.role = role
        targetUser.updatedAt = now
        appendAuditLog(db, {
          actor: admin.user,
          area: "users",
          action: "Cargo alterado",
          targetId: targetUser.id,
          targetLabel: targetUser.displayName,
          detail: `${admin.user.displayName} alterou ${targetUser.displayName} de ${previousRole} para ${role}.`,
        })

        return { payload: getAdminPayload(db) }
      }

      if (body.action === "set_disabled") {
        const targetUser = db.users.find((user) => user.id === body.userId)

        if (!targetUser || typeof body.disabled !== "boolean") {
          return { error: "Usuario ou status invalido." }
        }

        if (targetUser.id === admin.user.id && body.disabled) {
          return { error: "Voce nao pode desativar a propria conta." }
        }

        if (targetUser.role === "admin" && body.disabled && activeAdminCount(db) <= 1) {
          return { error: "Nao e possivel desativar o ultimo administrador ativo." }
        }

        targetUser.disabled = body.disabled
        targetUser.updatedAt = now

        if (body.disabled) {
          db.sessions = db.sessions.filter((session) => session.userId !== targetUser.id)
        }

        appendAuditLog(db, {
          actor: admin.user,
          area: "users",
          action: body.disabled ? "Usuario desativado" : "Usuario reativado",
          targetId: targetUser.id,
          targetLabel: targetUser.displayName,
          detail: `${admin.user.displayName} ${body.disabled ? "desativou" : "reativou"} ${targetUser.displayName}.`,
        })

        return { payload: getAdminPayload(db) }
      }

      return { error: "Acao administrativa invalida." }
    })

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: 400 })
    }

    return NextResponse.json(result.payload)
  } catch (error) {
    console.error("Erro ao atualizar usuarios.", error)
    return NextResponse.json({ error: "Nao foi possivel atualizar usuarios." }, { status: 500 })
  }
}
