"use client"

import { useEffect, useState } from "react"
import type { AccessRequest, AuditLog, PublicUser, UserRole } from "@/features/auth/types"
import {
  Activity,
  AlertTriangle,
  CheckCircle,
  Crown,
  Loader2,
  ShieldCheck,
  UserCheck,
  UserPlus,
  UserX,
} from "lucide-react"

interface AdminPayload {
  users: PublicUser[]
  accessRequests: AccessRequest[]
  auditLogs: AuditLog[]
}

interface AdminPanelProps {
  currentUser: PublicUser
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

export function AdminPanel({ currentUser }: AdminPanelProps) {
  const [users, setUsers] = useState<PublicUser[]>([])
  const [accessRequests, setAccessRequests] = useState<AccessRequest[]>([])
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isMutating, setIsMutating] = useState(false)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")
  const [displayName, setDisplayName] = useState("")
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [role, setRole] = useState<UserRole>("operador")

  const applyPayload = (payload: AdminPayload) => {
    setUsers(payload.users)
    setAccessRequests(payload.accessRequests)
    setAuditLogs(payload.auditLogs ?? [])
  }

  const loadAdminData = async () => {
    setIsLoading(true)
    setError("")

    try {
      const response = await fetch("/api/admin/users", { cache: "no-store" })

      if (!response.ok) {
        throw new Error(await readApiError(response, "Nao foi possivel carregar usuarios."))
      }

      applyPayload((await response.json()) as AdminPayload)
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Nao foi possivel carregar usuarios.")
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    void loadAdminData()
  }, [])

  const mutateAdminData = async (options: RequestInit, successMessage: string) => {
    setIsMutating(true)
    setError("")
    setMessage("")

    try {
      const response = await fetch("/api/admin/users", {
        ...options,
        headers: {
          "Content-Type": "application/json",
          ...(options.headers ?? {}),
        },
      })

      if (!response.ok) {
        throw new Error(await readApiError(response, "Nao foi possivel atualizar usuarios."))
      }

      applyPayload((await response.json()) as AdminPayload)
      setMessage(successMessage)
    } catch (mutationError) {
      setError(mutationError instanceof Error ? mutationError.message : "Nao foi possivel atualizar usuarios.")
    } finally {
      setIsMutating(false)
    }
  }

  const handleCreateUser = async () => {
    await mutateAdminData(
      {
        method: "POST",
        body: JSON.stringify({ displayName, username, password, role }),
      },
      "Usuario criado com sucesso.",
    )

    setDisplayName("")
    setUsername("")
    setPassword("")
    setRole("operador")
  }

  const activeAdminTotal = users.filter((user) => user.role === "admin" && !user.disabled).length

  if (currentUser.role !== "admin") {
    return (
      <div className="rounded-2xl border border-border bg-card p-8 text-center">
        <ShieldCheck className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
        <p className="font-semibold text-foreground">Acesso administrativo restrito</p>
        <p className="mt-1 text-sm text-muted-foreground">Somente administradores podem gerenciar usuarios.</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-border bg-card p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">Administracao</p>
            <h2 className="mt-1 text-xl font-semibold text-foreground">Usuarios e aprovacoes</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Aprove solicitacoes, crie operadores e defina quem tambem pode administrar o sistema.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadAdminData()}
            className="rounded-xl border border-border bg-secondary px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Atualizar
          </button>
        </div>
      </section>

      {isLoading && (
        <div className="flex items-center gap-3 rounded-xl border border-border bg-card px-5 py-4 text-sm text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
          Carregando usuarios...
        </div>
      )}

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

      {!isLoading && (
        <>
          <section className="rounded-2xl border border-border bg-card">
            <div className="border-b border-border px-5 py-4">
              <h3 className="font-semibold text-foreground">Solicitacoes pendentes</h3>
              <p className="mt-1 text-sm text-muted-foreground">Novos cadastros precisam de aprovacao de um admin.</p>
            </div>
            <div className="divide-y divide-border">
              {accessRequests.map((accessRequest) => (
                <div key={accessRequest.id} className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground">{accessRequest.displayName}</p>
                    <p className="text-sm text-muted-foreground">
                      @{accessRequest.username} / solicitado em {formatDate(accessRequest.requestedAt)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={isMutating}
                      onClick={() =>
                        void mutateAdminData(
                          {
                            method: "PATCH",
                            body: JSON.stringify({ action: "approve", requestId: accessRequest.id, role: "operador" }),
                          },
                          "Solicitacao aprovada como operador.",
                        )
                      }
                      className="rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
                    >
                      Aprovar operador
                    </button>
                    <button
                      type="button"
                      disabled={isMutating}
                      onClick={() =>
                        void mutateAdminData(
                          {
                            method: "PATCH",
                            body: JSON.stringify({ action: "approve", requestId: accessRequest.id, role: "admin" }),
                          },
                          "Solicitacao aprovada como admin.",
                        )
                      }
                      className="rounded-xl border border-primary/35 bg-primary/10 px-3 py-2 text-sm font-semibold text-primary transition-colors hover:bg-primary/15 disabled:opacity-60"
                    >
                      Aprovar admin
                    </button>
                    <button
                      type="button"
                      disabled={isMutating}
                      onClick={() =>
                        void mutateAdminData(
                          {
                            method: "PATCH",
                            body: JSON.stringify({ action: "reject", requestId: accessRequest.id }),
                          },
                          "Solicitacao recusada.",
                        )
                      }
                      className="rounded-xl border border-destructive/35 bg-destructive/10 px-3 py-2 text-sm font-semibold text-destructive transition-colors hover:bg-destructive/15 disabled:opacity-60"
                    >
                      Recusar
                    </button>
                  </div>
                </div>
              ))}
              {accessRequests.length === 0 && (
                <p className="px-5 py-6 text-sm text-muted-foreground">Nenhuma solicitacao pendente.</p>
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-card p-5">
            <div className="mb-4">
              <h3 className="font-semibold text-foreground">Criar usuario direto</h3>
              <p className="mt-1 text-sm text-muted-foreground">Administradores podem criar operadores ou outros administradores.</p>
            </div>
            <form
              className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_0.8fr_0.8fr_170px_auto]"
              onSubmit={(event) => {
                event.preventDefault()
                void handleCreateUser()
              }}
            >
              <input
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                placeholder="Nome"
                className="rounded-xl border border-border bg-background px-4 py-2.5 text-sm text-foreground outline-none transition-all placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
              <input
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder="Usuario"
                className="rounded-xl border border-border bg-background px-4 py-2.5 text-sm text-foreground outline-none transition-all placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Senha"
                className="rounded-xl border border-border bg-background px-4 py-2.5 text-sm text-foreground outline-none transition-all placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
              <select
                value={role}
                onChange={(event) => setRole(event.target.value as UserRole)}
                className="rounded-xl border border-border bg-background px-4 py-2.5 text-sm text-foreground outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/20"
              >
                <option value="operador">Operador</option>
                <option value="admin">Admin</option>
              </select>
              <button
                type="submit"
                disabled={isMutating}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
              >
                <UserPlus className="h-4 w-4" />
                Criar
              </button>
            </form>
          </section>

          <section className="rounded-2xl border border-border bg-card">
            <div className="border-b border-border px-5 py-4">
              <h3 className="font-semibold text-foreground">Usuarios cadastrados</h3>
              <p className="mt-1 text-sm text-muted-foreground">Gerencie cargo e status de acesso.</p>
            </div>
            <div className="divide-y divide-border">
              {users.map((user) => {
                const wouldRemoveLastActiveAdmin = user.role === "admin" && !user.disabled && activeAdminTotal <= 1

                return (
                  <div key={user.id} className="flex flex-col gap-3 px-5 py-4 xl:flex-row xl:items-center xl:justify-between">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className={`flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl font-black ${
                        user.disabled ? "bg-secondary text-muted-foreground" : "bg-primary/10 text-primary"
                      }`}>
                        {user.displayName.slice(0, 1).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-foreground">{user.displayName}</p>
                        <p className="text-sm text-muted-foreground">
                          @{user.username} / {user.role} / {user.disabled ? "desativado" : "ativo"}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={isMutating || user.disabled || user.role === "admin"}
                        onClick={() =>
                          void mutateAdminData(
                            {
                              method: "PATCH",
                              body: JSON.stringify({ action: "set_role", userId: user.id, role: "admin" }),
                            },
                            "Usuario promovido a admin.",
                          )
                        }
                        className="inline-flex items-center gap-2 rounded-xl border border-primary/35 bg-primary/10 px-3 py-2 text-sm font-semibold text-primary transition-colors hover:bg-primary/15 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Crown className="h-4 w-4" />
                        Tornar admin
                      </button>
                      <button
                        type="button"
                        disabled={isMutating || user.disabled || user.role === "operador" || wouldRemoveLastActiveAdmin}
                        onClick={() =>
                          void mutateAdminData(
                            {
                              method: "PATCH",
                              body: JSON.stringify({ action: "set_role", userId: user.id, role: "operador" }),
                            },
                            "Usuario alterado para operador.",
                          )
                        }
                        className="inline-flex items-center gap-2 rounded-xl border border-border bg-secondary px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <UserCheck className="h-4 w-4" />
                        Tornar operador
                      </button>
                      <button
                        type="button"
                        disabled={isMutating || user.id === currentUser.id || (!user.disabled && wouldRemoveLastActiveAdmin)}
                        onClick={() =>
                          void mutateAdminData(
                            {
                              method: "PATCH",
                              body: JSON.stringify({ action: "set_disabled", userId: user.id, disabled: !user.disabled }),
                            },
                            user.disabled ? "Usuario reativado." : "Usuario desativado.",
                          )
                        }
                        className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                          user.disabled
                            ? "border-primary/35 bg-primary/10 text-primary hover:bg-primary/15"
                            : "border-destructive/35 bg-destructive/10 text-destructive hover:bg-destructive/15"
                        }`}
                      >
                        <UserX className="h-4 w-4" />
                        {user.disabled ? "Reativar" : "Desativar"}
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-card">
            <div className="border-b border-border px-5 py-4">
              <div className="flex items-center gap-2">
                <Activity className="h-5 w-5 text-primary" />
                <h3 className="font-semibold text-foreground">Auditoria recente</h3>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">Registro das acoes administrativas e operacionais.</p>
            </div>
            <div className="divide-y divide-border">
              {auditLogs.map((auditLog) => (
                <div key={auditLog.id} className="grid gap-2 px-5 py-4 lg:grid-cols-[1fr_auto] lg:items-center">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-foreground">{auditLog.action}</p>
                      <span className="rounded-full border border-border bg-secondary px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                        {auditLog.area}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">{auditLog.detail}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {auditLog.actorName} / {auditLog.actorRole}
                    </p>
                  </div>
                  <p className="text-xs text-muted-foreground">{formatDate(auditLog.createdAt)}</p>
                </div>
              ))}
              {auditLogs.length === 0 && (
                <p className="px-5 py-6 text-sm text-muted-foreground">Nenhum evento de auditoria registrado.</p>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  )
}
