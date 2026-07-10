"use client"

import { useState } from "react"
import { AlertTriangle, CheckCircle, KeyRound, LogIn, Send, ShieldCheck, User, UserPlus } from "lucide-react"

interface LoginScreenProps {
  error: string
  loading: boolean
  onLogin: (credentials: { username: string; password: string }) => Promise<void>
  onRegister: (data: { displayName: string; username: string; password: string }) => Promise<{ ok: boolean; message: string }>
}

export function LoginScreen({ error, loading, onLogin, onRegister }: LoginScreenProps) {
  const [username, setUsername] = useState("admin")
  const [password, setPassword] = useState("")
  const [isRegistering, setIsRegistering] = useState(false)
  const [registerDisplayName, setRegisterDisplayName] = useState("")
  const [registerUsername, setRegisterUsername] = useState("")
  const [registerPassword, setRegisterPassword] = useState("")
  const [registerMessage, setRegisterMessage] = useState("")
  const [registerError, setRegisterError] = useState("")
  const [registerLoading, setRegisterLoading] = useState(false)

  return (
    <main className="min-h-screen bg-background px-4 py-8">
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-6xl items-center justify-center">
        <div className="grid w-full overflow-hidden rounded-2xl border border-border bg-card shadow-2xl shadow-black/30 lg:grid-cols-[1.05fr_0.95fr]">
          <section className="relative hidden min-h-[560px] overflow-hidden bg-black lg:block">
            <img
              src="/logo-la-mesa.png"
              alt="Departamento de Policia La Mesa"
              className="absolute left-1/2 top-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 object-contain opacity-95"
            />
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(212,168,83,0.22),transparent_42%),linear-gradient(135deg,rgba(10,10,11,0.15),rgba(10,10,11,0.95))]" />
            <div className="absolute bottom-0 left-0 right-0 p-8">
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-primary">Acesso restrito</p>
              <h1 className="mt-3 max-w-md text-3xl font-black leading-tight text-foreground">
                Departamento de Policia - La Mesa
              </h1>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
                Arquivos de investigacao, relatorios e evidencias protegidos por sessao de usuario.
              </p>
            </div>
          </section>

          <section className="flex min-h-[560px] flex-col justify-center p-6 sm:p-10">
            <div className="mb-8 flex items-center gap-3 lg:hidden">
              <div className="h-12 w-12 overflow-hidden rounded-full border border-primary/35 bg-black/30">
                <img src="/logo-la-mesa.png" alt="" className="h-full w-full object-contain" />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">Departamento de Policia - La Mesa</p>
                <p className="text-xs text-muted-foreground">Arquivos de casos</p>
              </div>
            </div>

            <div className="mb-8">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                {isRegistering ? <UserPlus className="h-6 w-6" /> : <ShieldCheck className="h-6 w-6" />}
              </div>
              <h2 className="text-2xl font-bold text-foreground">
                {isRegistering ? "Solicitar acesso" : "Entrar no sistema"}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {isRegistering
                  ? "Seu cadastro ficara pendente ate a aprovacao de um administrador."
                  : "Use seu usuario para acessar o banco JSON local do prototipo."}
              </p>
            </div>

            {!isRegistering ? (
              <form
                className="space-y-4"
                onSubmit={(event) => {
                  event.preventDefault()
                  void onLogin({ username, password })
                }}
              >
                <label className="block space-y-2">
                  <span className="flex items-center gap-2 text-sm font-medium text-foreground">
                    <User className="h-4 w-4 text-primary" />
                    Usuario
                  </span>
                  <input
                    autoFocus
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none transition-all placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20"
                    autoComplete="username"
                  />
                </label>

                <label className="block space-y-2">
                  <span className="flex items-center gap-2 text-sm font-medium text-foreground">
                    <KeyRound className="h-4 w-4 text-primary" />
                    Senha
                  </span>
                  <input
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none transition-all placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20"
                    autoComplete="current-password"
                  />
                </label>

                {error && (
                  <div className="flex items-start gap-2 rounded-xl border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                    <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
                    <p>{error}</p>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <LogIn className="h-4 w-4" />
                  {loading ? "Entrando..." : "Entrar"}
                </button>
              </form>
            ) : (
              <form
                className="space-y-4"
                onSubmit={async (event) => {
                  event.preventDefault()
                  setRegisterLoading(true)
                  setRegisterError("")
                  setRegisterMessage("")

                  const result = await onRegister({
                    displayName: registerDisplayName,
                    username: registerUsername,
                    password: registerPassword,
                  })

                  if (result.ok) {
                    setRegisterMessage(result.message)
                    setRegisterDisplayName("")
                    setRegisterUsername("")
                    setRegisterPassword("")
                  } else {
                    setRegisterError(result.message)
                  }

                  setRegisterLoading(false)
                }}
              >
                <label className="block space-y-2">
                  <span className="flex items-center gap-2 text-sm font-medium text-foreground">
                    <User className="h-4 w-4 text-primary" />
                    Nome
                  </span>
                  <input
                    autoFocus
                    value={registerDisplayName}
                    onChange={(event) => setRegisterDisplayName(event.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none transition-all placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20"
                    autoComplete="name"
                  />
                </label>

                <label className="block space-y-2">
                  <span className="flex items-center gap-2 text-sm font-medium text-foreground">
                    <UserPlus className="h-4 w-4 text-primary" />
                    Usuario desejado
                  </span>
                  <input
                    value={registerUsername}
                    onChange={(event) => setRegisterUsername(event.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none transition-all placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20"
                    autoComplete="username"
                  />
                </label>

                <label className="block space-y-2">
                  <span className="flex items-center gap-2 text-sm font-medium text-foreground">
                    <KeyRound className="h-4 w-4 text-primary" />
                    Senha
                  </span>
                  <input
                    type="password"
                    value={registerPassword}
                    onChange={(event) => setRegisterPassword(event.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none transition-all placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20"
                    autoComplete="new-password"
                  />
                </label>

                {registerMessage && (
                  <div className="flex items-start gap-2 rounded-xl border border-success/35 bg-success/10 px-4 py-3 text-sm text-success">
                    <CheckCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
                    <p>{registerMessage}</p>
                  </div>
                )}

                {registerError && (
                  <div className="flex items-start gap-2 rounded-xl border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                    <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
                    <p>{registerError}</p>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={registerLoading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Send className="h-4 w-4" />
                  {registerLoading ? "Enviando..." : "Enviar solicitacao"}
                </button>
              </form>
            )}

            <button
              type="button"
              onClick={() => {
                setIsRegistering((current) => !current)
                setRegisterError("")
                setRegisterMessage("")
              }}
              className="mt-5 w-full rounded-xl border border-border bg-secondary px-4 py-3 text-sm font-medium text-foreground transition-colors hover:bg-accent"
            >
              {isRegistering ? "Voltar para login" : "Solicitar acesso"}
            </button>
          </section>
        </div>
      </div>
    </main>
  )
}
