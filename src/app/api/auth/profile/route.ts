import { NextResponse } from "next/server"
import { getCurrentUser } from "@/server/auth"
import { createPasswordRecord, verifyPassword } from "@/server/password"
import { appendAuditLog, toPublicUser, updateDb } from "@/server/db"

export const runtime = "nodejs"

export async function PATCH(request: Request) {
  const currentUser = await getCurrentUser()

  if (!currentUser) {
    return NextResponse.json({ error: "Sessao expirada ou ausente." }, { status: 401 })
  }

  try {
    const body = (await request.json()) as {
      displayName?: string
      currentPassword?: string
      newPassword?: string
    }
    const displayName = body.displayName?.trim()
    const currentPassword = body.currentPassword ?? ""
    const newPassword = body.newPassword ?? ""

    if (displayName !== undefined && displayName.length < 3) {
      return NextResponse.json({ error: "Informe um nome com pelo menos 3 caracteres." }, { status: 400 })
    }

    if (newPassword && newPassword.length < 6) {
      return NextResponse.json({ error: "A nova senha precisa ter pelo menos 6 caracteres." }, { status: 400 })
    }

    const result = await updateDb((db) => {
      const user = db.users.find((item) => item.id === currentUser.id && !item.disabled)

      if (!user) {
        return { error: "Usuario nao encontrado." }
      }

      const now = new Date().toISOString()
      let changed = false

      if (newPassword && (!currentPassword || !verifyPassword(currentPassword, user.password))) {
        return { error: "Senha atual invalida." }
      }

      if (displayName !== undefined && displayName !== user.displayName) {
        const previousName = user.displayName
        user.displayName = displayName
        user.updatedAt = now
        changed = true
        appendAuditLog(db, {
          actor: currentUser,
          area: "profile",
          action: "Perfil atualizado",
          targetId: user.id,
          targetLabel: user.displayName,
          detail: `${previousName} atualizou o nome de perfil para ${displayName}.`,
        })
      }

      if (newPassword) {
        user.password = createPasswordRecord(newPassword)
        user.updatedAt = now
        changed = true
        appendAuditLog(db, {
          actor: toPublicUser(user),
          area: "profile",
          action: "Senha alterada",
          targetId: user.id,
          targetLabel: user.displayName,
          detail: `${user.displayName} alterou a propria senha.`,
        })
      }

      if (!changed) {
        return { error: "Nenhuma alteracao enviada." }
      }

      return { user: toPublicUser(user) }
    })

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: 400 })
    }

    return NextResponse.json({ user: result.user })
  } catch (error) {
    console.error("Erro ao atualizar perfil.", error)
    return NextResponse.json({ error: "Nao foi possivel atualizar o perfil." }, { status: 500 })
  }
}
