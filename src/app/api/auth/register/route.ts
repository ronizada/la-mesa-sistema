import { randomUUID } from "node:crypto"
import { NextResponse } from "next/server"
import { createPasswordRecord } from "@/server/password"
import { appendAuditLog, updateDb } from "@/server/db"

export const runtime = "nodejs"

function normalizeUsername(username: string) {
  return username.trim().toLowerCase()
}

function validateCredentials({
  displayName,
  username,
  password,
}: {
  displayName: string
  username: string
  password: string
}) {
  if (displayName.trim().length < 3) {
    return "Informe um nome com pelo menos 3 caracteres."
  }

  if (!/^[a-z0-9._-]{3,24}$/.test(username)) {
    return "O usuario deve ter 3 a 24 caracteres e usar apenas letras, numeros, ponto, hifen ou underline."
  }

  if (password.length < 6) {
    return "A senha precisa ter pelo menos 6 caracteres."
  }

  return ""
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { displayName?: string; username?: string; password?: string }
    const displayName = body.displayName?.trim() ?? ""
    const username = normalizeUsername(body.username ?? "")
    const password = body.password ?? ""
    const validationError = validateCredentials({ displayName, username, password })

    if (validationError) {
      return NextResponse.json({ error: validationError }, { status: 400 })
    }

    const createdRequest = await updateDb((db) => {
      const usernameAlreadyExists = db.users.some((user) => user.username.toLowerCase() === username)
      const pendingRequestAlreadyExists = db.accessRequests.some(
        (accessRequest) => accessRequest.username.toLowerCase() === username && accessRequest.status === "pendente",
      )

      if (usernameAlreadyExists) {
        return { error: "Este usuario ja existe." }
      }

      if (pendingRequestAlreadyExists) {
        return { error: "Ja existe uma solicitacao pendente para este usuario." }
      }

      const now = new Date().toISOString()
      const accessRequest = {
        id: randomUUID(),
        username,
        displayName,
        status: "pendente" as const,
        password: createPasswordRecord(password),
        requestedAt: now,
      }

      db.accessRequests.push(accessRequest)
      appendAuditLog(db, {
        actor: null,
        area: "auth",
        action: "Solicitacao de acesso",
        targetId: accessRequest.id,
        targetLabel: displayName,
        detail: `${displayName} solicitou acesso com o usuario @${username}.`,
      })
      return { accessRequest }
    })

    if ("error" in createdRequest) {
      return NextResponse.json({ error: createdRequest.error }, { status: 409 })
    }

    return NextResponse.json({
      ok: true,
      message: "Solicitacao enviada. Aguarde aprovacao de um administrador.",
    })
  } catch (error) {
    console.error("Erro ao solicitar acesso.", error)
    return NextResponse.json({ error: "Nao foi possivel solicitar acesso." }, { status: 500 })
  }
}
