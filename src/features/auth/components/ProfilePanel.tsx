"use client"

import type React from "react"
import { useState } from "react"
import type { PublicUser } from "@/features/auth/types"
import { AlertTriangle, BadgeCheck, CheckCircle, KeyRound, Loader2, ShieldCheck, UserRound } from "lucide-react"

interface ProfilePanelProps {
  currentUser: PublicUser
  onUserUpdate: (user: PublicUser) => void
}

async function readApiError(response: Response, fallback: string) {
  try {
    const data = (await response.json()) as { error?: string }
    return data.error || fallback
  } catch {
    return fallback
  }
}

function formatDate(date?: string) {
  if (!date) {
    return "-"
  }

  const parsedDate = new Date(date)

  if (Number.isNaN(parsedDate.getTime())) {
    return "-"
  }

  return parsedDate.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

export function ProfilePanel({ currentUser, onUserUpdate }: ProfilePanelProps) {
  const [displayName, setDisplayName] = useState(currentUser.displayName)
  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [isSavingName, setIsSavingName] = useState(false)
  const [isSavingPassword, setIsSavingPassword] = useState(false)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")

  const updateProfile = async (payload: { displayName?: string; currentPassword?: string; newPassword?: string }) => {
    const response = await fetch("/api/auth/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })

    if (!response.ok) {
      throw new Error(await readApiError(response, "Nao foi possivel atualizar o perfil."))
    }

    const data = (await response.json()) as { user: PublicUser }
    onUserUpdate(data.user)
    return data.user
  }

  const handleSaveName = async () => {
    setIsSavingName(true)
    setError("")
    setMessage("")

    try {
      await updateProfile({ displayName })
      setMessage("Perfil atualizado com sucesso.")
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Nao foi possivel atualizar o perfil.")
    } finally {
      setIsSavingName(false)
    }
  }

  const handleChangePassword = async () => {
    setError("")
    setMessage("")

    if (newPassword !== confirmPassword) {
      setError("A confirmacao da senha nao confere.")
      return
    }

    setIsSavingPassword(true)

    try {
      await updateProfile({ currentPassword, newPassword })
      setCurrentPassword("")
      setNewPassword("")
      setConfirmPassword("")
      setMessage("Senha alterada com sucesso.")
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Nao foi possivel alterar a senha.")
    } finally {
      setIsSavingPassword(false)
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-border bg-card p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 flex-shrink-0 items-center justify-center rounded-2xl bg-primary text-2xl font-black text-primary-foreground">
              {currentUser.displayName.slice(0, 1).toUpperCase()}
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">Perfil</p>
              <h2 className="mt-1 text-xl font-semibold text-foreground">{currentUser.displayName}</h2>
              <p className="mt-1 text-sm text-muted-foreground">@{currentUser.username}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <ProfileChip icon={<BadgeCheck className="h-4 w-4" />} label="Cargo" value={currentUser.role} />
            <ProfileChip icon={<ShieldCheck className="h-4 w-4" />} label="Status" value={currentUser.disabled ? "desativado" : "ativo"} />
            <ProfileChip icon={<UserRound className="h-4 w-4" />} label="Cadastro" value={formatDate(currentUser.createdAt)} />
          </div>
        </div>
      </section>

      {message && (
        <div className="flex items-start gap-2 rounded-xl border border-success/35 bg-success/10 px-4 py-3 text-sm text-success">
          <CheckCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
          <p>{message}</p>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
          <p>{error}</p>
        </div>
      )}

      <section className="grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
        <form
          className="rounded-2xl border border-border bg-card p-5"
          onSubmit={(event) => {
            event.preventDefault()
            void handleSaveName()
          }}
        >
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <UserRound className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-semibold text-foreground">Identificacao</h3>
              <p className="text-sm text-muted-foreground">Nome exibido no sistema e nos registros.</p>
            </div>
          </div>

          <label className="block space-y-2">
            <span className="text-sm font-medium text-foreground">Nome completo</span>
            <input
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </label>

          <button
            type="submit"
            disabled={isSavingName}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
          >
            {isSavingName && <Loader2 className="h-4 w-4 animate-spin" />}
            Salvar perfil
          </button>
        </form>

        <form
          className="rounded-2xl border border-border bg-card p-5"
          onSubmit={(event) => {
            event.preventDefault()
            void handleChangePassword()
          }}
        >
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-semibold text-foreground">Seguranca</h3>
              <p className="text-sm text-muted-foreground">Troque a senha usando a senha atual.</p>
            </div>
          </div>

          <div className="grid gap-3">
            <input
              type="password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              placeholder="Senha atual"
              className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none transition-all placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
            <input
              type="password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              placeholder="Nova senha"
              className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none transition-all placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
            <input
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="Confirmar nova senha"
              className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none transition-all placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <button
            type="submit"
            disabled={isSavingPassword}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
          >
            {isSavingPassword && <Loader2 className="h-4 w-4 animate-spin" />}
            Alterar senha
          </button>
        </form>
      </section>
    </div>
  )
}

function ProfileChip({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-background px-3 py-2">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        {icon}
        {label}
      </p>
      <p className="mt-1 text-sm font-semibold capitalize text-foreground">{value}</p>
    </div>
  )
}
