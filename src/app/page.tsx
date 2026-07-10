"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { CaseFile } from "@/features/cases/components/CaseFile"
import { Dashboard } from "@/features/cases/components/Dashboard"
import { CaseFolderList } from "@/features/cases/components/CaseFolderList"
import { EvidenceBoard } from "@/features/cases/components/EvidenceBoard"
import { CaseForm } from "@/features/cases/components/CaseForm"
import { CaseList } from "@/features/cases/components/CaseList"
import { ConfirmDialog, FolderPasswordDialog, NewFileDialog, NewFolderDialog } from "@/features/cases/components/AppDialog"
import { LoginScreen } from "@/features/auth/components/LoginScreen"
import { AdminPanel } from "@/features/auth/components/AdminPanel"
import { ProfilePanel } from "@/features/auth/components/ProfilePanel"
import { createBackupPayload, normalizeImportedFolders } from "@/features/cases/lib/storage"
import {
  canTransitionFolderStatus,
  createCaseFile,
  createCaseFolder,
  createPasswordHash,
  getFileTypeLabel,
  getNextCaseNumber,
  getNextFolderNumber,
  getStatusLabel,
} from "@/features/cases/lib/case-utils"
import type { CaseData, CaseFileType, CaseFolderData } from "@/features/cases/types/case"
import type { PublicUser } from "@/features/auth/types"
import {
  AlertTriangle,
  BadgeCheck,
  ChevronDown,
  ChevronLeft,
  Database,
  Download,
  FilePlus2,
  FileText,
  FolderOpen,
  FolderPlus,
  LayoutDashboard,
  Loader2,
  LogOut,
  Paperclip,
  Plus,
  Printer,
  Search,
  ShieldCheck,
  Upload,
  UserRound,
  X,
} from "lucide-react"

type ActiveView = "dashboard" | "folders" | "files" | "file" | "board" | "form" | "admin" | "profile"

type LockedFolderTarget = { folderId: string; fileId?: string; view: "files" | "file" }

type CasesWriteAction =
  | "sync"
  | "create_folder"
  | "update_folder"
  | "delete_folder"
  | "create_file"
  | "update_file"
  | "delete_file"
  | "import_backup"

interface CasesWriteOperation {
  type: CasesWriteAction
  targetId?: string
  targetLabel?: string
  detail?: string
}

function getAllFiles(folders: CaseFolderData[]) {
  return folders.flatMap((folder) => folder.files)
}

async function readApiError(response: Response, fallback: string) {
  try {
    const data = (await response.json()) as { error?: string }
    return data.error || fallback
  } catch {
    return fallback
  }
}

async function fetchCaseFolders() {
  const response = await fetch("/api/cases", { cache: "no-store" })

  if (!response.ok) {
    throw new Error(await readApiError(response, "Nao foi possivel carregar o banco."))
  }

  const data = (await response.json()) as { folders?: unknown }
  return normalizeImportedFolders({ folders: data.folders })
}

async function persistCaseFolders(folders: CaseFolderData[], operation: CasesWriteOperation) {
  const response = await fetch("/api/cases", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ folders, operation }),
  })

  if (!response.ok) {
    throw new Error(await readApiError(response, "Nao foi possivel salvar no banco."))
  }
}

function validateFinalReport(folder: CaseFolderData | null) {
  if (!folder) {
    return { valid: false, message: "Pasta nao encontrada para validacao." }
  }

  const finalReport = folder.files.find((file) => file.fileType === "relatorio_final")

  if (!finalReport) {
    return {
      valid: false,
      message: "Para concluir ou arquivar uma pasta, crie primeiro um Relatorio Final dentro dela.",
    }
  }

  const missingFields: string[] = []

  if (!finalReport.title.trim()) missingFields.push("titulo")
  if (!finalReport.author.trim()) missingFields.push("autor/responsavel")
  if (!finalReport.description.trim()) missingFields.push("descricao principal")
  if (!finalReport.approvedBy.trim()) missingFields.push("aprovacao")
  if (!finalReport.signature.trim()) missingFields.push("assinatura")

  const hasFinalContent =
    Boolean(finalReport.fileFields.resultadoFinal?.trim()) ||
    Boolean(finalReport.fileFields.motivoEncerramento?.trim()) ||
    Boolean(finalReport.fileFields.recomendacao?.trim())

  if (!hasFinalContent) missingFields.push("campos do relatorio final")

  const invalidEvidence = finalReport.pages
    .flatMap((page) => page.evidences)
    .find((evidence) => !evidence.code.trim() || !evidence.label.trim() || !evidence.description.trim())

  if (invalidEvidence) missingFields.push("evidencias do relatorio final completas")

  if (missingFields.length > 0) {
    return {
      valid: false,
      message: `O Relatorio Final existe, mas ainda falta preencher: ${missingFields.join(", ")}.`,
    }
  }

  return { valid: true, message: "" }
}

export default function Home() {
  const [currentUser, setCurrentUser] = useState<PublicUser | null>(null)
  const [folders, setFolders] = useState<CaseFolderData[]>([])
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null)
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null)
  const [activeView, setActiveView] = useState<ActiveView>("dashboard")
  const [currentPage, setCurrentPage] = useState(0)
  const [isLoaded, setIsLoaded] = useState(false)
  const [isAuthChecking, setIsAuthChecking] = useState(true)
  const [isLoginLoading, setIsLoginLoading] = useState(false)
  const [loginError, setLoginError] = useState("")
  const [isSaving, setIsSaving] = useState(false)
  const [isNewFolderDialogOpen, setIsNewFolderDialogOpen] = useState(false)
  const [isNewFileDialogOpen, setIsNewFileDialogOpen] = useState(false)
  const [systemMessage, setSystemMessage] = useState("")
  const [isFormDirty, setIsFormDirty] = useState(false)
  const [pendingNavigation, setPendingNavigation] = useState<(() => void) | null>(null)
  const [pendingImport, setPendingImport] = useState<CaseFolderData[] | null>(null)
  const [unlockedFolderIds, setUnlockedFolderIds] = useState<string[]>([])
  const [lockedFolderTarget, setLockedFolderTarget] = useState<LockedFolderTarget | null>(null)
  const [evidenceSearch, setEvidenceSearch] = useState("")
  const [isCreateMenuOpen, setIsCreateMenuOpen] = useState(false)
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const pendingPersistenceOperationRef = useRef<CasesWriteOperation>({ type: "sync" })

  useEffect(() => {
    let isCancelled = false

    async function boot() {
      try {
        const response = await fetch("/api/auth/session", { cache: "no-store" })
        const data = (await response.json()) as { authenticated?: boolean; user?: PublicUser | null }

        if (!data.authenticated || !data.user) {
          if (!isCancelled) {
            setCurrentUser(null)
            setIsLoaded(false)
          }
          return
        }

        const savedFolders = await fetchCaseFolders()
        const firstUnlockedFolder = savedFolders.find((folder) => !folder.passwordHash) ?? null
        const firstFile = firstUnlockedFolder?.files[0] ?? null

        if (!isCancelled) {
          setCurrentUser(data.user)
          setFolders(savedFolders)
          setSelectedFolderId(firstUnlockedFolder?.id ?? null)
          setSelectedFileId(firstFile?.id ?? null)
          setIsLoaded(true)
        }
      } catch (error) {
        if (!isCancelled) {
          setSystemMessage(error instanceof Error ? error.message : "Nao foi possivel iniciar o sistema.")
        }
      } finally {
        if (!isCancelled) {
          setIsAuthChecking(false)
        }
      }
    }

    void boot()

    return () => {
      isCancelled = true
    }
  }, [])

  useEffect(() => {
    if (!isLoaded || !currentUser) {
      return
    }

    let isCancelled = false

    async function persist() {
      setIsSaving(true)
      const operation = pendingPersistenceOperationRef.current

      try {
        await persistCaseFolders(folders, operation)
        pendingPersistenceOperationRef.current = { type: "sync" }
      } catch (error) {
        if (!isCancelled) {
          const message = error instanceof Error ? error.message : "Nao foi possivel salvar no banco."
          setSystemMessage(message)

          if (message.toLowerCase().includes("sessao")) {
            setCurrentUser(null)
            setIsLoaded(false)
          }
        }
      } finally {
        if (!isCancelled) {
          setIsSaving(false)
        }
      }
    }

    void persist()

    return () => {
      isCancelled = true
    }
  }, [folders, isLoaded, currentUser])

  useEffect(() => {
    if (!isFormDirty) {
      return
    }

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ""
    }

    window.addEventListener("beforeunload", handleBeforeUnload)
    return () => window.removeEventListener("beforeunload", handleBeforeUnload)
  }, [isFormDirty])

  const selectedFolder = useMemo(
    () => folders.find((folder) => folder.id === selectedFolderId) || null,
    [folders, selectedFolderId],
  )

  const selectedFile = useMemo(
    () => selectedFolder?.files.find((file) => file.id === selectedFileId) || null,
    [selectedFolder, selectedFileId],
  )

  const allFiles = useMemo(() => getAllFiles(folders), [folders])

  const lockedFolder = useMemo(
    () => folders.find((folder) => folder.id === lockedFolderTarget?.folderId) || null,
    [folders, lockedFolderTarget],
  )
  const isFileWorkspaceView = activeView === "file" || activeView === "board" || activeView === "form"

  const markPersistenceOperation = (operation: CasesWriteOperation) => {
    pendingPersistenceOperationRef.current = operation
  }

  const requestNavigation = (action: () => void) => {
    if (isFormDirty) {
      setPendingNavigation(() => action)
      return
    }

    action()
  }

  const handleLogin = async (credentials: { username: string; password: string }) => {
    setIsLoginLoading(true)
    setLoginError("")

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(credentials),
      })

      if (!response.ok) {
        throw new Error(await readApiError(response, "Nao foi possivel entrar."))
      }

      const data = (await response.json()) as { user: PublicUser }
      const savedFolders = await fetchCaseFolders()
      const firstUnlockedFolder = savedFolders.find((folder) => !folder.passwordHash) ?? null
      const firstFile = firstUnlockedFolder?.files[0] ?? null

      setCurrentUser(data.user)
      setFolders(savedFolders)
      setSelectedFolderId(firstUnlockedFolder?.id ?? null)
      setSelectedFileId(firstFile?.id ?? null)
      setCurrentPage(0)
      setUnlockedFolderIds([])
      setIsFormDirty(false)
      setIsLoaded(true)
      setActiveView("dashboard")
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : "Nao foi possivel entrar.")
    } finally {
      setIsLoginLoading(false)
    }
  }

  const handleRegister = async (data: { displayName: string; username: string; password: string }) => {
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      })

      if (!response.ok) {
        return {
          ok: false,
          message: await readApiError(response, "Nao foi possivel enviar a solicitacao."),
        }
      }

      const payload = (await response.json()) as { message?: string }

      return {
        ok: true,
        message: payload.message || "Solicitacao enviada. Aguarde aprovacao de um administrador.",
      }
    } catch {
      return { ok: false, message: "Nao foi possivel enviar a solicitacao." }
    }
  }

  const performLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" })
    setCurrentUser(null)
    setFolders([])
    setSelectedFolderId(null)
    setSelectedFileId(null)
    setCurrentPage(0)
    setUnlockedFolderIds([])
    setEvidenceSearch("")
    setIsLoaded(false)
    setActiveView("dashboard")
    setIsFormDirty(false)
  }

  const handleLogout = () => {
    setIsProfileMenuOpen(false)
    requestNavigation(() => {
      void performLogout()
    })
  }

  const handleOpenAdmin = () => {
    setIsProfileMenuOpen(false)
    requestNavigation(() => setActiveView("admin"))
  }

  const handleOpenProfile = () => {
    setIsProfileMenuOpen(false)
    requestNavigation(() => setActiveView("profile"))
  }

  const handlePrint = () => {
    window.print()
  }

  const handleNewFolder = () => {
    setIsCreateMenuOpen(false)
    requestNavigation(() => setIsNewFolderDialogOpen(true))
  }

  const handleCreateFolder = ({ title, password }: { title: string; password: string }) => {
    const passwordHash = password ? createPasswordHash(password) : ""
    const newFolder = createCaseFolder(title.trim() || "Nova Pasta de Caso", getNextFolderNumber(folders), passwordHash)

    markPersistenceOperation({
      type: "create_folder",
      targetId: newFolder.id,
      targetLabel: newFolder.title,
      detail: `${currentUser?.displayName ?? "Usuario"} criou a pasta ${newFolder.folderNumber} - ${newFolder.title}.`,
    })
    setFolders((prev) => [...prev, newFolder])
    setUnlockedFolderIds((prev) => (passwordHash ? Array.from(new Set([...prev, newFolder.id])) : prev))
    setSelectedFolderId(newFolder.id)
    setSelectedFileId(null)
    setCurrentPage(0)
    setIsFormDirty(false)
    setActiveView("files")
    setIsNewFolderDialogOpen(false)
  }

  const openFolder = (folder: CaseFolderData, fileId?: string, view: "files" | "file" = "files") => {
    const targetFileId = fileId ?? folder.files[0]?.id ?? null

    setSelectedFolderId(folder.id)
    setSelectedFileId(targetFileId)
    setCurrentPage(0)
    setEvidenceSearch("")
    setIsFormDirty(false)
    setActiveView(view === "file" && targetFileId ? "file" : "files")
  }

  const requestFolderAccess = (folderId: string, fileId?: string, view: "files" | "file" = "files") => {
    requestNavigation(() => {
      const folder = folders.find((folderItem) => folderItem.id === folderId)

      if (!folder) {
        return
      }

      if (folder.passwordHash && !unlockedFolderIds.includes(folder.id)) {
        setLockedFolderTarget({ folderId: folder.id, fileId, view })
        return
      }

      openFolder(folder, fileId, view)
    })
  }

  const handleSelectFolder = (folderId: string) => {
    requestFolderAccess(folderId)
  }

  const handleDeleteFolder = (folderId: string) => {
    requestNavigation(() => {
      const folderToDelete = folders.find((folder) => folder.id === folderId)
      const remainingFolders = folders.filter((folder) => folder.id !== folderId)
      const nextFolder = remainingFolders.find((folder) => !folder.passwordHash) ?? null

      markPersistenceOperation({
        type: "delete_folder",
        targetId: folderId,
        targetLabel: folderToDelete?.title,
        detail: `${currentUser?.displayName ?? "Usuario"} excluiu a pasta ${folderToDelete?.folderNumber ?? folderId}.`,
      })
      setFolders(remainingFolders)
      setUnlockedFolderIds((prev) => prev.filter((unlockedFolderId) => unlockedFolderId !== folderId))

      if (selectedFolderId === folderId) {
        setSelectedFolderId(nextFolder?.id ?? null)
        setSelectedFileId(nextFolder?.files[0]?.id ?? null)
        setCurrentPage(0)
        setIsFormDirty(false)
        setActiveView("folders")
      }
    })
  }

  const handleUpdateFolder = (
    folderId: string,
    data: Partial<Pick<CaseFolderData, "title" | "description" | "status">>,
  ) => {
    const folderToUpdate = folders.find((folder) => folder.id === folderId) || null

    if (folderToUpdate && data.status && !canTransitionFolderStatus(folderToUpdate.status, data.status)) {
      setSystemMessage(
        `Fluxo de status invalido: ${getStatusLabel(folderToUpdate.status)} nao pode ir direto para ${getStatusLabel(data.status)}.`,
      )
      return false
    }

    if (data.status === "arquivado" || data.status === "concluido") {
      const validation = validateFinalReport(folderToUpdate)

      if (!validation.valid) {
        setSystemMessage(validation.message)
        return false
      }
    }

    const updatedAt = new Date().toISOString()

    markPersistenceOperation({
      type: "update_folder",
      targetId: folderId,
      targetLabel: folderToUpdate?.title,
      detail: `${currentUser?.displayName ?? "Usuario"} atualizou a pasta ${folderToUpdate?.folderNumber ?? folderId}.`,
    })
    setFolders((prev) =>
      prev.map((folder) =>
        folder.id === folderId
          ? {
              ...folder,
              ...data,
              updatedAt,
            }
          : folder,
      ),
    )
    setSystemMessage("")
    return true
  }

  const handleNewFile = () => {
    setIsCreateMenuOpen(false)
    requestNavigation(() => {
      if (!selectedFolder) {
        setIsNewFolderDialogOpen(true)
        return
      }

      setIsNewFileDialogOpen(true)
    })
  }

  const handleCreateFile = ({ title, fileType }: { title: string; fileType: CaseFileType }) => {
    if (!selectedFolder) {
      return
    }

    const newFile = createCaseFile(
      getNextCaseNumber(allFiles, fileType),
      title.trim() || getFileTypeLabel(fileType),
      fileType,
    )
    const updatedAt = new Date().toISOString()

    markPersistenceOperation({
      type: "create_file",
      targetId: newFile.id,
      targetLabel: newFile.title,
      detail: `${currentUser?.displayName ?? "Usuario"} criou o arquivo ${newFile.caseNumber} em ${selectedFolder.title}.`,
    })
    setFolders((prev) =>
      prev.map((folder) =>
        folder.id === selectedFolder.id
          ? {
              ...folder,
              files: [...folder.files, newFile],
              updatedAt,
            }
          : folder,
      ),
    )
    setSelectedFileId(newFile.id)
    setCurrentPage(0)
    setEvidenceSearch("")
    setIsFormDirty(false)
    setActiveView("form")
    setIsNewFileDialogOpen(false)
  }

  const handleSelectFile = (fileId: string) => {
    requestNavigation(() => {
      setSelectedFileId(fileId)
      setCurrentPage(0)
      setEvidenceSearch("")
      setIsFormDirty(false)
      setActiveView("file")
    })
  }

  const handleDeleteFile = (fileId: string) => {
    requestNavigation(() => {
      if (!selectedFolder) {
        return
      }

      const updatedFiles = selectedFolder.files.filter((file) => file.id !== fileId)
      const fileToDelete = selectedFolder.files.find((file) => file.id === fileId)
      const updatedAt = new Date().toISOString()

      markPersistenceOperation({
        type: "delete_file",
        targetId: fileId,
        targetLabel: fileToDelete?.title,
        detail: `${currentUser?.displayName ?? "Usuario"} excluiu o arquivo ${fileToDelete?.caseNumber ?? fileId}.`,
      })
      setFolders((prev) =>
        prev.map((folder) =>
          folder.id === selectedFolder.id
            ? {
                ...folder,
                files: updatedFiles,
                updatedAt,
              }
            : folder,
        ),
      )

      if (selectedFileId === fileId) {
        setSelectedFileId(updatedFiles[0]?.id ?? null)
        setCurrentPage(0)
        setEvidenceSearch("")
        setIsFormDirty(false)
        setActiveView("files")
      }
    })
  }

  const handleUpdateFile = (updatedFile: CaseData) => {
    if (!selectedFolder) {
      return
    }

    const updatedAt = new Date().toISOString()

    markPersistenceOperation({
      type: "update_file",
      targetId: updatedFile.id,
      targetLabel: updatedFile.title,
      detail: `${currentUser?.displayName ?? "Usuario"} atualizou o arquivo ${updatedFile.caseNumber}.`,
    })
    setFolders((prev) =>
      prev.map((folder) =>
        folder.id === selectedFolder.id
          ? {
              ...folder,
              files: folder.files.map((file) =>
                file.id === updatedFile.id
                  ? {
                      ...updatedFile,
                      updatedAt,
                    }
                  : file,
              ),
              updatedAt,
            }
          : folder,
      ),
    )
    setSelectedFileId(updatedFile.id)
    setIsFormDirty(false)
  }

  const goBackToFolderList = () => {
    requestNavigation(() => setActiveView("folders"))
  }

  const goBackToFileList = () => {
    requestNavigation(() => setActiveView("files"))
  }

  const handleOpenFileFromDashboard = (folderId: string, fileId: string) => {
    requestFolderAccess(folderId, fileId, "file")
  }

  const handleExportBackup = () => {
    setIsProfileMenuOpen(false)
    const backup = createBackupPayload(folders)
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")

    link.href = url
    link.download = `backup-la-mesa-${new Date().toISOString().slice(0, 10)}.json`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    setSystemMessage("Backup JSON exportado com sucesso.")
  }

  const handleImportBackupClick = () => {
    setIsProfileMenuOpen(false)

    if (currentUser?.role !== "admin") {
      setSystemMessage("Somente administradores podem importar backup.")
      return
    }

    requestNavigation(() => fileInputRef.current?.click())
  }

  const handleImportBackup = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ""

    if (!file) {
      return
    }

    try {
      const text = await file.text()
      const importedFolders = normalizeImportedFolders(JSON.parse(text))

      if (importedFolders.length === 0) {
        setSystemMessage("O arquivo selecionado nao contem pastas validas para importar.")
        return
      }

      setPendingImport(importedFolders)
    } catch (error) {
      console.error("Erro ao importar backup.", error)
      setSystemMessage("Nao foi possivel importar o backup. Verifique se o arquivo JSON esta correto.")
    }
  }

  const confirmImportBackup = () => {
    if (!pendingImport) {
      return
    }

    if (currentUser?.role !== "admin") {
      setPendingImport(null)
      setSystemMessage("Somente administradores podem importar backup.")
      return
    }

    const firstUnlockedFolder = pendingImport.find((folder) => !folder.passwordHash) ?? null
    const firstUnlockedFile = firstUnlockedFolder?.files[0] ?? null

    markPersistenceOperation({
      type: "import_backup",
      detail: `${currentUser?.displayName ?? "Usuario"} importou um backup JSON com ${pendingImport.length} pasta(s).`,
    })
    setFolders(pendingImport)
    setUnlockedFolderIds([])
    setSelectedFolderId(firstUnlockedFolder?.id ?? null)
    setSelectedFileId(firstUnlockedFile?.id ?? null)
    setCurrentPage(0)
    setIsFormDirty(false)
    setActiveView("dashboard")
    setSystemMessage("Backup importado com sucesso.")
    setPendingImport(null)
  }

  if (isAuthChecking) {
    return <AppLoading />
  }

  if (!currentUser) {
    return <LoginScreen error={loginError} loading={isLoginLoading} onLogin={handleLogin} onRegister={handleRegister} />
  }

  const isAdmin = currentUser.role === "admin"

  return (
    <main className="min-h-screen">
      <header className="sticky top-0 z-50 border-b border-border bg-background/92 backdrop-blur-xl print:hidden">
        <div className="mx-auto max-w-7xl px-4 py-4">
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className="h-12 w-12 flex-shrink-0 overflow-hidden rounded-full border border-primary/35 bg-black/30 shadow-lg">
                  <img
                    src="/logo-la-mesa.png"
                    alt="Departamento de Policia La Mesa"
                    className="h-full w-full object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <h1 className="truncate text-base font-semibold tracking-tight text-foreground sm:text-lg">
                    Departamento de Policia - La Mesa
                  </h1>
                  <p className="truncate text-xs text-muted-foreground">
                    Arquivos, relatorios e evidencias
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setIsCreateMenuOpen((current) => !current)
                      setIsProfileMenuOpen(false)
                    }}
                    className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                  >
                    <Plus size={16} />
                    <span>Criar</span>
                    <ChevronDown size={15} />
                  </button>

                  {isCreateMenuOpen && (
                    <div className="absolute right-0 top-[calc(100%+0.65rem)] z-[80] w-64 overflow-hidden rounded-2xl border border-border bg-card shadow-2xl shadow-black/35">
                      <button
                        type="button"
                        onClick={handleNewFolder}
                        className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-secondary"
                      >
                        <span className="mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                          <FolderPlus size={18} />
                        </span>
                        <span>
                          <span className="block text-sm font-semibold text-foreground">Nova pasta</span>
                          <span className="block text-xs text-muted-foreground">Abrir uma investigacao</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={handleNewFile}
                        className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-secondary"
                      >
                        <span className="mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                          <FilePlus2 size={18} />
                        </span>
                        <span>
                          <span className="block text-sm font-semibold text-foreground">Novo arquivo</span>
                          <span className="block text-xs text-muted-foreground">
                            {selectedFolder ? selectedFolder.title : "Selecionar ou criar pasta"}
                          </span>
                        </span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setIsProfileMenuOpen((current) => !current)
                      setIsCreateMenuOpen(false)
                    }}
                    className="flex items-center gap-3 rounded-xl border border-border bg-card px-2.5 py-2 text-left transition-colors hover:border-primary/50 hover:bg-secondary"
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-sm font-black text-primary">
                      {currentUser.displayName.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="hidden min-w-0 xl:block">
                      <span className="block max-w-36 truncate text-sm font-semibold text-foreground">
                        {currentUser.displayName}
                      </span>
                      <span className="block text-[11px] capitalize text-muted-foreground">
                        {currentUser.role} / {isSaving ? "salvando" : "online"}
                      </span>
                    </span>
                    <ChevronDown className="hidden h-4 w-4 text-muted-foreground sm:block" />
                  </button>

                  {isProfileMenuOpen && (
                    <div className="absolute right-0 top-[calc(100%+0.65rem)] z-[80] w-80 overflow-hidden rounded-2xl border border-border bg-card shadow-2xl shadow-black/35">
                      <div className="border-b border-border p-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-lg font-black text-primary-foreground">
                            {currentUser.displayName.slice(0, 1).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-foreground">{currentUser.displayName}</p>
                            <p className="text-xs text-muted-foreground">@{currentUser.username}</p>
                          </div>
                        </div>
                        <div className="mt-4 grid grid-cols-2 gap-2">
                          <span className="rounded-xl border border-primary/25 bg-primary/10 px-3 py-2 text-xs font-semibold capitalize text-primary">
                            <BadgeCheck className="mr-1 inline h-3.5 w-3.5" />
                            {currentUser.role}
                          </span>
                          <span className="rounded-xl border border-border bg-background px-3 py-2 text-xs font-medium text-muted-foreground">
                            <Database className="mr-1 inline h-3.5 w-3.5" />
                            Banco ativo
                          </span>
                        </div>
                      </div>

                      <div className="p-2">
                        <button
                          type="button"
                          onClick={handleOpenProfile}
                          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
                        >
                          <UserRound className="h-4 w-4 text-primary" />
                          Meu perfil
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={handleOpenAdmin}
                            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
                          >
                            <ShieldCheck className="h-4 w-4 text-primary" />
                            Administracao
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleExportBackup}
                          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
                        >
                          <Download className="h-4 w-4 text-primary" />
                          Exportar backup
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={handleImportBackupClick}
                            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
                          >
                            <Upload className="h-4 w-4 text-primary" />
                            Importar backup
                          </button>
                        )}
                      </div>

                      <div className="border-t border-border p-2">
                        <button
                          type="button"
                          onClick={handleLogout}
                          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-destructive transition-colors hover:bg-destructive/10"
                        >
                          <LogOut className="h-4 w-4" />
                          Sair da sessao
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
              <nav className="flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-2xl border border-border bg-card p-1">
                <button
                  onClick={() => requestNavigation(() => setActiveView("dashboard"))}
                  className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition-all ${
                    activeView === "dashboard"
                      ? "bg-primary text-primary-foreground shadow-md shadow-primary/15"
                      : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                  }`}
                  type="button"
                >
                  <LayoutDashboard size={16} />
                  <span>Dashboard</span>
                </button>

                <button
                  onClick={() => requestNavigation(() => setActiveView("folders"))}
                  className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition-all ${
                    activeView === "folders"
                      ? "bg-primary text-primary-foreground shadow-md shadow-primary/15"
                      : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                  }`}
                  type="button"
                >
                  <FolderOpen size={16} />
                  <span>Pastas</span>
                  <span className="rounded-lg bg-background/70 px-1.5 py-0.5 text-xs text-primary">{folders.length}</span>
                </button>

                {selectedFolder && (
                  <button
                    onClick={() => requestNavigation(() => setActiveView("files"))}
                    className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition-all ${
                      activeView === "files"
                        ? "bg-primary text-primary-foreground shadow-md shadow-primary/15"
                        : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                    }`}
                    type="button"
                  >
                    <FileText size={16} />
                    <span>Arquivos</span>
                    <span className="rounded-lg bg-background/70 px-1.5 py-0.5 text-xs text-primary">
                      {selectedFolder.files.length}
                    </span>
                  </button>
                )}
              </nav>

              {selectedFile && isFileWorkspaceView && (
                <nav className="flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-2xl border border-border bg-card/75 p-1">
                  <button
                    onClick={() => requestNavigation(() => setActiveView("file"))}
                    className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-all ${
                      activeView === "file" ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                    }`}
                    type="button"
                  >
                    <FileText size={16} />
                    <span>Relatorio</span>
                  </button>
                  <button
                    onClick={() => requestNavigation(() => setActiveView("board"))}
                    className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-all ${
                      activeView === "board" ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                    }`}
                    type="button"
                  >
                    <Paperclip size={16} />
                    <span>Evidencias</span>
                  </button>
                  {activeView === "board" && (
                    <div className="relative min-w-[220px] md:min-w-[280px]">
                      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <input
                        value={evidenceSearch}
                        onChange={(event) => setEvidenceSearch(event.target.value)}
                        placeholder="Buscar evidencia..."
                        className="h-9 w-full rounded-xl border border-border bg-background pl-9 pr-9 text-sm text-foreground outline-none transition-all placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20"
                      />
                      {evidenceSearch && (
                        <button
                          type="button"
                          onClick={() => setEvidenceSearch("")}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                          aria-label="Limpar busca de evidencias"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                  <button
                    onClick={() => requestNavigation(() => setActiveView("form"))}
                    className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-all ${
                      activeView === "form" ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                    }`}
                    type="button"
                  >
                    <Plus size={16} />
                    <span>Editar</span>
                  </button>
                  <button
                    onClick={handlePrint}
                    className="flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium text-muted-foreground transition-all hover:bg-secondary hover:text-foreground"
                    type="button"
                  >
                    <Printer size={16} />
                    <span>Imprimir</span>
                  </button>
                </nav>
              )}
            </div>

            <input ref={fileInputRef} type="file" accept="application/json,.json" className="hidden" onChange={handleImportBackup} />
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 py-6">
        {systemMessage && (
          <div className="mb-6 flex items-start gap-3 rounded-xl border border-primary/35 bg-primary/10 px-4 py-3 text-sm text-foreground print:hidden">
            <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-primary" />
            <div className="flex-1">
              <p className="font-semibold text-primary">Mensagem do sistema</p>
              <p className="text-muted-foreground">{systemMessage}</p>
            </div>
            <button type="button" onClick={() => setSystemMessage("")} className="text-muted-foreground hover:text-foreground">Fechar</button>
          </div>
        )}

        {activeView !== "folders" &&
          activeView !== "dashboard" &&
          activeView !== "admin" &&
          activeView !== "profile" &&
          selectedFolder && (
          <div className="flex items-center gap-3 mb-6 print:hidden overflow-x-auto">
            <button
              onClick={goBackToFolderList}
              className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-primary transition-colors flex-shrink-0"
              type="button"
            >
              <ChevronLeft size={14} />
              <span>Pastas</span>
            </button>
            <div className="h-4 w-px bg-border flex-shrink-0" />
            <button
              onClick={goBackToFileList}
              className="text-sm text-muted-foreground hover:text-primary transition-colors flex-shrink-0"
              type="button"
            >
              {selectedFolder.title}
            </button>
            {selectedFile && activeView !== "files" && (
              <>
                <span className="text-muted-foreground flex-shrink-0">/</span>
                <span className="font-mono font-bold text-primary flex-shrink-0">{selectedFile.caseNumber}</span>
                <span className="text-sm text-foreground truncate">{selectedFile.title || "Arquivo sem titulo"}</span>
              </>
            )}
          </div>
        )}

        <div className="animate-in fade-in duration-300">
          {activeView === "dashboard" && (
            <Dashboard
              folders={folders}
              unlockedFolderIds={unlockedFolderIds}
              onOpenFolder={handleSelectFolder}
              onOpenFile={handleOpenFileFromDashboard}
            />
          )}

          {activeView === "folders" && (
            <CaseFolderList
              folders={folders}
              selectedFolderId={selectedFolderId}
              unlockedFolderIds={unlockedFolderIds}
              onSelectFolder={handleSelectFolder}
              onDeleteFolder={handleDeleteFolder}
              onUpdateFolder={handleUpdateFolder}
              canDeleteFolders={isAdmin}
            />
          )}

          {activeView === "files" && selectedFolder && (
            <CaseList
              folder={selectedFolder}
              selectedCaseId={selectedFileId}
              onSelectCase={handleSelectFile}
              onDeleteCase={handleDeleteFile}
              canDeleteFiles={isAdmin}
            />
          )}

          {activeView === "file" && selectedFile && (
            <CaseFile caseData={selectedFile} currentPage={currentPage} onPageChange={setCurrentPage} />
          )}

          {activeView === "board" && selectedFile && <EvidenceBoard caseData={selectedFile} searchQuery={evidenceSearch} />}

          {activeView === "form" && selectedFile && (
            <CaseForm
              key={selectedFile.id}
              caseData={selectedFile}
              allFiles={allFiles}
              onSave={handleUpdateFile}
              onDirtyChange={setIsFormDirty}
            />
          )}

          {activeView === "admin" && <AdminPanel currentUser={currentUser} />}
          {activeView === "profile" && <ProfilePanel currentUser={currentUser} onUserUpdate={(user) => setCurrentUser(user)} />}

          {!selectedFolder &&
            activeView !== "folders" &&
            activeView !== "dashboard" &&
            activeView !== "admin" &&
            activeView !== "profile" && (
            <EmptyState
              title="Nenhuma pasta selecionada"
              description="Volte para a lista de pastas ou crie uma nova pasta de caso."
              onBack={() => setActiveView("folders")}
            />
          )}

          {selectedFolder &&
            !selectedFile &&
            activeView !== "folders" &&
            activeView !== "files" &&
            activeView !== "dashboard" &&
            activeView !== "admin" &&
            activeView !== "profile" && (
            <EmptyState
              title="Nenhum arquivo selecionado"
              description="Esta pasta ainda nao possui arquivo selecionado."
              onBack={() => setActiveView("files")}
            />
          )}
        </div>
      </div>

      <NewFolderDialog
        open={isNewFolderDialogOpen}
        onCancel={() => setIsNewFolderDialogOpen(false)}
        onConfirm={handleCreateFolder}
      />

      <NewFileDialog
        open={isNewFileDialogOpen}
        onCancel={() => setIsNewFileDialogOpen(false)}
        onConfirm={handleCreateFile}
      />

      <FolderPasswordDialog
        open={!!lockedFolderTarget && !!lockedFolder}
        folderTitle={lockedFolder?.title ?? ""}
        onCancel={() => setLockedFolderTarget(null)}
        onConfirm={(password) => {
          if (!lockedFolder || !lockedFolderTarget) {
            return false
          }

          if (createPasswordHash(password) !== lockedFolder.passwordHash) {
            return false
          }

          setUnlockedFolderIds((prev) => Array.from(new Set([...prev, lockedFolder.id])))
          openFolder(lockedFolder, lockedFolderTarget.fileId, lockedFolderTarget.view)
          setLockedFolderTarget(null)
          return true
        }}
      />

      <ConfirmDialog
        open={!!pendingNavigation}
        title="Existem alteracoes nao salvas"
        description="Voce alterou este arquivo e ainda nao salvou. Se continuar, essas alteracoes serao perdidas."
        confirmLabel="Sair sem salvar"
        cancelLabel="Continuar editando"
        destructive
        onCancel={() => setPendingNavigation(null)}
        onConfirm={() => {
          pendingNavigation?.()
          setPendingNavigation(null)
          setIsFormDirty(false)
        }}
      />

      <ConfirmDialog
        open={!!pendingImport}
        title="Importar backup?"
        description="A importacao vai substituir os dados atuais do navegador pelo conteudo do arquivo JSON selecionado. Exporte um backup antes caso queira preservar os dados atuais."
        confirmLabel="Importar backup"
        destructive
        onCancel={() => setPendingImport(null)}
        onConfirm={confirmImportBackup}
      />
    </main>
  )
}

function EmptyState({ title, description, onBack }: { title: string; description: string; onBack: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-20">
      <div className="w-16 h-16 rounded-full bg-secondary flex items-center justify-center mb-4">
        <FolderOpen className="w-8 h-8 text-muted-foreground" />
      </div>
      <p className="text-foreground font-medium mb-1">{title}</p>
      <p className="text-muted-foreground mb-4 text-sm text-center">{description}</p>
      <button onClick={onBack} className="text-primary hover:underline text-sm" type="button">
        Voltar
      </button>
    </div>
  )
}

function AppLoading() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="flex items-center gap-3 rounded-xl border border-border bg-card px-5 py-4 text-sm text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
        Carregando sessao e banco...
      </div>
    </main>
  )
}
