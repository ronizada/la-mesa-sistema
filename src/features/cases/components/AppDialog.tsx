"use client"

import type React from "react"
import { useEffect, useState } from "react"
import type { CaseFileType, CaseFolderData } from "@/features/cases/types/case"
import { folderStatusOptions } from "@/features/cases/lib/case-utils"
import {
  AlertTriangle,
  CheckCircle,
  Eye,
  EyeOff,
  FilePlus2,
  FileText,
  FolderPen,
  FolderPlus,
  ImagePlus,
  KeyRound,
  Lock,
  NotebookPen,
  PenTool,
  Shield,
  User,
  X,
} from "lucide-react"

interface DialogShellProps {
  open: boolean
  title: string
  description?: string
  icon?: React.ReactNode
  children: React.ReactNode
  onClose: () => void
}

function DialogShell({ open, title, description, icon, children, onClose }: DialogShellProps) {
  useEffect(() => {
    if (!open) {
      return
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose()
      }
    }

    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [open, onClose])

  if (!open) {
    return null
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background/80 backdrop-blur-sm px-4 print:hidden">
      <div className="w-full max-w-2xl rounded-2xl border border-border bg-card shadow-2xl shadow-black/40 animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
          <div className="flex items-start gap-3 min-w-0">
            {icon && (
              <div className="mt-0.5 flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                {icon}
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-foreground">{title}</h2>
              {description && <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            aria-label="Fechar janela"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {children}
      </div>
    </div>
  )
}

function PasswordField({
  label,
  value,
  onChange,
  placeholder,
  autoFocus = false,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  autoFocus?: boolean
}) {
  const [isVisible, setIsVisible] = useState(false)

  return (
    <label className="block space-y-2">
      <span className="text-sm font-medium text-foreground">{label}</span>
      <div className="relative">
        <input
          autoFocus={autoFocus}
          type={isVisible ? "text" : "password"}
          value={value}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
          className="w-full rounded-xl border border-border bg-background px-4 py-3 pr-12 text-sm text-foreground outline-none transition-all placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20"
        />
        <button
          type="button"
          onClick={() => setIsVisible((current) => !current)}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          aria-label={isVisible ? "Ocultar senha" : "Mostrar senha"}
          title={isVisible ? "Ocultar senha" : "Mostrar senha"}
        >
          {isVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </label>
  )
}

interface NewFolderDialogProps {
  open: boolean
  onCancel: () => void
  onConfirm: (data: { title: string; password: string }) => void
}

export function NewFolderDialog({ open, onCancel, onConfirm }: NewFolderDialogProps) {
  const [title, setTitle] = useState("Nova Pasta de Caso")
  const [password, setPassword] = useState("")
  const [passwordConfirmation, setPasswordConfirmation] = useState("")
  const [error, setError] = useState("")

  useEffect(() => {
    if (open) {
      setTitle("Nova Pasta de Caso")
      setPassword("")
      setPasswordConfirmation("")
      setError("")
    }
  }, [open])

  const passwordWasFilled = password.trim().length > 0 || passwordConfirmation.trim().length > 0

  return (
    <DialogShell
      open={open}
      title="Nova pasta de caso"
      description="Crie uma pasta principal para agrupar os arquivos de uma investigacao. A senha e opcional."
      icon={<FolderPlus className="h-5 w-5" />}
      onClose={onCancel}
    >
      <form
        className="space-y-5 px-5 py-5"
        onSubmit={(event) => {
          event.preventDefault()

          if (passwordWasFilled && password !== passwordConfirmation) {
            setError("As senhas nao conferem. Digite a mesma senha nos dois campos.")
            return
          }

          if (passwordWasFilled && password.trim().length < 4) {
            setError("A senha precisa ter pelo menos 4 caracteres.")
            return
          }

          onConfirm({ title: title.trim(), password: passwordWasFilled ? password : "" })
        }}
      >
        <label className="block space-y-2">
          <span className="text-sm font-medium text-foreground">Nome da pasta</span>
          <input
            autoFocus
            value={title}
            placeholder="Ex: Caso do Assassino Will"
            onChange={(event) => setTitle(event.target.value)}
            className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none transition-all placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </label>

        <div className="rounded-xl border border-border bg-background/60 p-4 space-y-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">Protecao por senha</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Preencha os campos abaixo apenas se quiser exigir senha para abrir esta pasta.
              </p>
            </div>
          </div>

          <PasswordField
            label="Senha da pasta"
            value={password}
            onChange={(value) => {
              setPassword(value)
              setError("")
            }}
            placeholder="Opcional"
          />

          <PasswordField
            label="Confirmar senha"
            value={passwordConfirmation}
            onChange={(value) => {
              setPasswordConfirmation(value)
              setError("")
            }}
            placeholder="Repita a senha"
          />

          {error && (
            <p className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </p>
          )}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Criar pasta
          </button>
        </div>
      </form>
    </DialogShell>
  )
}

interface FolderPasswordDialogProps {
  open: boolean
  folderTitle: string
  onCancel: () => void
  onConfirm: (password: string) => boolean
}

export function FolderPasswordDialog({ open, folderTitle, onCancel, onConfirm }: FolderPasswordDialogProps) {
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")

  useEffect(() => {
    if (open) {
      setPassword("")
      setError("")
    }
  }, [open])

  return (
    <DialogShell
      open={open}
      title="Pasta protegida"
      description={`Digite a senha para abrir ${folderTitle || "esta pasta"}.`}
      icon={<Lock className="h-5 w-5" />}
      onClose={onCancel}
    >
      <form
        className="space-y-5 px-5 py-5"
        onSubmit={(event) => {
          event.preventDefault()
          const wasAccepted = onConfirm(password)

          if (!wasAccepted) {
            setError("Senha incorreta. Verifique e tente novamente.")
          }
        }}
      >
        <PasswordField
          label="Senha"
          value={password}
          onChange={(value) => {
            setPassword(value)
            setError("")
          }}
          autoFocus
        />

        {error && (
          <p className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {error}
          </p>
        )}

        <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Abrir pasta
          </button>
        </div>
      </form>
    </DialogShell>
  )
}


interface ProtectedFolderDeleteDialogProps {
  open: boolean
  folderTitle: string
  onCancel: () => void
  onConfirm: (password: string) => boolean
}

export function ProtectedFolderDeleteDialog({
  open,
  folderTitle,
  onCancel,
  onConfirm,
}: ProtectedFolderDeleteDialogProps) {
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")

  useEffect(() => {
    if (open) {
      setPassword("")
      setError("")
    }
  }, [open])

  return (
    <DialogShell
      open={open}
      title="Excluir pasta protegida"
      description={`Digite a senha da pasta ${folderTitle || "selecionada"} para confirmar a exclusao definitiva.`}
      icon={<AlertTriangle className="h-5 w-5 text-destructive" />}
      onClose={onCancel}
    >
      <form
        className="space-y-5 px-5 py-5"
        onSubmit={(event) => {
          event.preventDefault()
          const wasAccepted = onConfirm(password)

          if (!wasAccepted) {
            setError("Senha incorreta. A pasta nao foi excluida.")
          }
        }}
      >
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs leading-relaxed text-destructive">
          Esta acao remove a pasta e todos os arquivos dentro dela. Para pastas protegidas, a mesma senha criada na pasta e obrigatoria para excluir.
        </div>

        <PasswordField
          label="Senha da pasta"
          value={password}
          onChange={(value) => {
            setPassword(value)
            setError("")
          }}
          autoFocus
        />

        {error && (
          <p className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {error}
          </p>
        )}

        <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="rounded-lg bg-destructive px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-destructive/90"
          >
            Excluir pasta
          </button>
        </div>
      </form>
    </DialogShell>
  )
}

interface NewFileDialogProps {
  open: boolean
  onCancel: () => void
  onConfirm: (data: { title: string; fileType: CaseFileType }) => void
}

const newFileTemplates: Array<{
  fileType: CaseFileType
  title: string
  defaultTitle: string
  description: string
  detail: string
  icon: React.ReactNode
}> = [
  {
    fileType: "relatorio_investigativo",
    title: "Relatorio",
    defaultTitle: "Relatorio Investigativo",
    description: "Documento principal para narrar fatos, metodos e conclusoes preliminares.",
    detail: "Campos de investigacao e numeracao RIN.",
    icon: <FileText className="h-5 w-5" />,
  },
  {
    fileType: "depoimento",
    title: "Depoimento",
    defaultTitle: "Depoimento",
    description: "Registro formal de fala de vitima, testemunha, suspeito ou oficial.",
    detail: "Exige nome do depoente.",
    icon: <PenTool className="h-5 w-5" />,
  },
  {
    fileType: "laudo",
    title: "Laudo",
    defaultTitle: "Laudo Pericial",
    description: "Analise tecnica feita por perito, com metodo e resultado.",
    detail: "Exige perito responsavel.",
    icon: <NotebookPen className="h-5 w-5" />,
  },
  {
    fileType: "registro_evidencia",
    title: "Evidencia",
    defaultTitle: "Registro de Evidencia",
    description: "Catalogo de item, imagem, link ou documento anexado ao caso.",
    detail: "Exige pelo menos uma evidencia.",
    icon: <ImagePlus className="h-5 w-5" />,
  },
  {
    fileType: "mandado",
    title: "Mandado / Ordem",
    defaultTitle: "Mandado / Ordem",
    description: "Solicitacao, autorizacao ou ordem operacional vinculada a investigacao.",
    detail: "Campos de autoridade, alvo e justificativa.",
    icon: <Shield className="h-5 w-5" />,
  },
  {
    fileType: "ficha_suspeito",
    title: "Ficha de Suspeito",
    defaultTitle: "Ficha de Suspeito",
    description: "Ficha objetiva para registrar dados de pessoa investigada.",
    detail: "Campos de nome, alcunha, risco e observacoes.",
    icon: <User className="h-5 w-5" />,
  },
  {
    fileType: "relatorio_final",
    title: "Relatorio Final",
    defaultTitle: "Relatorio Final",
    description: "Documento de encerramento usado para concluir ou arquivar uma pasta.",
    detail: "Exige aprovacao, assinatura e conclusao.",
    icon: <CheckCircle className="h-5 w-5" />,
  },
  {
    fileType: "outro",
    title: "Outro",
    defaultTitle: "Outro Documento",
    description: "Documento generico para materiais que nao entram nos modelos principais.",
    detail: "Campos flexiveis de classificacao.",
    icon: <FilePlus2 className="h-5 w-5" />,
  },
]



export function NewFileDialog({ open, onCancel, onConfirm }: NewFileDialogProps) {
  const [title, setTitle] = useState("Relatorio Investigativo")
  const [fileType, setFileType] = useState<CaseFileType>("relatorio_investigativo")

  useEffect(() => {
    if (open) {
      setTitle("Relatorio Investigativo")
      setFileType("relatorio_investigativo")
    }
  }, [open])

  const selectedTemplate =
    newFileTemplates.find((template) => template.fileType === fileType) ?? newFileTemplates[0]

  const handleSelectTemplate = (template: (typeof newFileTemplates)[number]) => {
    const previousTemplate =
      newFileTemplates.find((currentTemplate) => currentTemplate.fileType === fileType) ?? newFileTemplates[0]

    setFileType(template.fileType)

    if (!title.trim() || title === previousTemplate.defaultTitle) {
      setTitle(template.defaultTitle)
    }
  }

  return (
    <DialogShell
      open={open}
      title="Novo arquivo"
      description="Escolha um modelo. Cada modelo muda a numeracao, os campos e as validacoes do arquivo."
      icon={<FilePlus2 className="h-5 w-5" />}
      onClose={onCancel}
    >
      <form
        className="space-y-5 px-5 py-5"
        onSubmit={(event) => {
          event.preventDefault()
          onConfirm({ title: title.trim(), fileType })
        }}
      >
        <label className="block space-y-2">
          <span className="text-sm font-medium text-foreground">Nome do arquivo</span>
          <input
            autoFocus
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none transition-all placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </label>

        <section className="space-y-3">
          <div>
            <p className="text-sm font-medium text-foreground">Modelo do documento</p>
            <p className="text-xs text-muted-foreground">
              O modelo escolhido define os campos que aparecem depois na tela de edicao.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {newFileTemplates.map((template) => {
              const isSelected = fileType === template.fileType

              return (
                <button
                  key={template.fileType}
                  type="button"
                  onClick={() => handleSelectTemplate(template)}
                  className={`min-h-[112px] rounded-xl border p-3 text-left transition-all ${
                    isSelected
                      ? "border-primary bg-primary/10 shadow-sm shadow-primary/10"
                      : "border-border bg-background hover:border-primary/45 hover:bg-secondary/70"
                  }`}
                >
                  <span className="flex items-start gap-3">
                    <span
                      className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl ${
                        isSelected ? "bg-primary text-primary-foreground" : "bg-secondary text-primary"
                      }`}
                    >
                      {template.icon}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-foreground">{template.title}</span>
                      <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                        {template.description}
                      </span>
                    </span>
                  </span>
                </button>
              )
            })}
          </div>

          <div className="rounded-xl border border-primary/25 bg-primary/10 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
            <span className="font-semibold text-primary">{selectedTemplate.title}:</span> {selectedTemplate.detail}
          </div>
        </section>

        <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Criar arquivo
          </button>
        </div>
      </form>
    </DialogShell>
  )
}

interface FolderEditDialogProps {
  open: boolean
  folder: CaseFolderData | null
  statusOptions?: typeof folderStatusOptions
  onCancel: () => void
  onConfirm: (data: Partial<Pick<CaseFolderData, "title" | "description" | "status">>) => void
}

export function FolderEditDialog({ open, folder, statusOptions = folderStatusOptions, onCancel, onConfirm }: FolderEditDialogProps) {
  const [title, setTitle] = useState(folder?.title ?? "")
  const [description, setDescription] = useState(folder?.description ?? "")
  const [status, setStatus] = useState<CaseFolderData["status"]>(folder?.status ?? "aberto")

  useEffect(() => {
    if (open && folder) {
      setTitle(folder.title)
      setDescription(folder.description)
      setStatus(folder.status)
    }
  }, [folder, open])

  return (
    <DialogShell
      open={open && !!folder}
      title="Editar pasta"
      description="Altere o nome, a descricao e o status da pasta de caso."
      icon={<FolderPen className="h-5 w-5" />}
      onClose={onCancel}
    >
      <form
        className="space-y-5 px-5 py-5"
        onSubmit={(event) => {
          event.preventDefault()
          onConfirm({ title: title.trim() || folder?.title, description, status })
        }}
      >
        <label className="block space-y-2">
          <span className="text-sm font-medium text-foreground">Nome da pasta</span>
          <input
            autoFocus
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none transition-all placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </label>

        <label className="block space-y-2">
          <span className="text-sm font-medium text-foreground">Descricao</span>
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={4}
            className="w-full resize-none rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none transition-all placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </label>

        <label className="block space-y-2">
          <span className="text-sm font-medium text-foreground">Status</span>
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value as CaseFolderData["status"])}
            className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/20"
          >
            {statusOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Salvar pasta
          </button>
        </div>
      </form>
    </DialogShell>
  )
}

interface ConfirmDialogProps {
  open: boolean
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  destructive?: boolean
  onCancel: () => void
  onConfirm: () => void
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  destructive = false,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <DialogShell
      open={open}
      title={title}
      description={description}
      icon={<AlertTriangle className={`h-5 w-5 ${destructive ? "text-destructive" : ""}`} />}
      onClose={onCancel}
    >
      <div className="flex flex-col-reverse gap-2 px-5 py-5 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className={`rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors ${
            destructive
              ? "bg-destructive text-white hover:bg-destructive/90"
              : "bg-primary text-primary-foreground hover:bg-primary/90"
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    </DialogShell>
  )
}
