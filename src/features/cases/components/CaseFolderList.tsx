"use client"

import type React from "react"
import { useMemo, useState } from "react"
import type { CaseFolderData } from "@/features/cases/types/case"
import { ConfirmDialog, FolderEditDialog, ProtectedFolderDeleteDialog } from "@/features/cases/components/AppDialog"
import {
  createPasswordHash,
  folderStatusOptions,
  getAvailableFolderStatusOptions,
  getStatusLabel,
} from "@/features/cases/lib/case-utils"
import {
  Archive,
  Calendar,
  FileStack,
  FolderOpen,
  Image as ImageIcon,
  Lock,
  Pencil,
  Search,
  Shield,
  Trash2,
} from "lucide-react"

interface CaseFolderListProps {
  folders: CaseFolderData[]
  selectedFolderId: string | null
  unlockedFolderIds: string[]
  onSelectFolder: (folderId: string) => void
  onDeleteFolder: (folderId: string) => void
  onUpdateFolder: (folderId: string, data: Partial<Pick<CaseFolderData, "title" | "description" | "status">>) => boolean
  canDeleteFolders: boolean
}

function countFolderEvidences(folder: CaseFolderData) {
  return folder.files.reduce(
    (fileAcc, file) => fileAcc + file.pages.reduce((pageAcc, page) => pageAcc + page.evidences.length, 0),
    0,
  )
}

function normalizeText(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
}

export function CaseFolderList({
  folders,
  selectedFolderId,
  unlockedFolderIds,
  onSelectFolder,
  onDeleteFolder,
  onUpdateFolder,
  canDeleteFolders,
}: CaseFolderListProps) {
  const [folderToEdit, setFolderToEdit] = useState<CaseFolderData | null>(null)
  const [folderToDelete, setFolderToDelete] = useState<CaseFolderData | null>(null)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<"todos" | CaseFolderData["status"]>("todos")

  const totalFiles = folders.reduce((acc, folder) => acc + folder.files.length, 0)
  const totalEvidences = folders.reduce((acc, folder) => acc + countFolderEvidences(folder), 0)
  const activeFolders = folders.filter((folder) => !["arquivado", "concluido", "suspenso"].includes(folder.status)).length
  const canReadFolder = (folder: CaseFolderData) => !folder.passwordHash || unlockedFolderIds.includes(folder.id)

  const filteredFolders = useMemo(() => {
    const normalizedSearch = normalizeText(search.trim())

    return folders.filter((folder) => {
      const matchesStatus = statusFilter === "todos" || folder.status === statusFilter
      const fileSearchFields = canReadFolder(folder)
        ? folder.files.flatMap((file) => [file.caseNumber, file.title, file.suspect, file.involved, file.author])
        : ["pasta protegida", "com senha"]
      const searchableText = normalizeText([
        folder.folderNumber,
        folder.title,
        folder.description,
        getStatusLabel(folder.status),
        ...fileSearchFields,
      ].join(" "))
      const matchesSearch = !normalizedSearch || searchableText.includes(normalizedSearch)

      return matchesStatus && matchesSearch
    })
  }, [folders, search, statusFilter, unlockedFolderIds])

  if (folders.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <div className="w-20 h-20 rounded-2xl bg-secondary flex items-center justify-center mb-6">
          <FolderOpen className="w-10 h-10 text-muted-foreground" />
        </div>
        <h3 className="text-lg font-medium text-foreground mb-2">Nenhuma pasta de caso criada</h3>
        <p className="text-sm text-muted-foreground">
          Clique em &quot;Nova Pasta&quot; para iniciar um arquivo de investigacao.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <StatCard icon={<FolderOpen className="w-5 h-5" />} label="Pastas" value={folders.length.toString()} />
        <StatCard icon={<FileStack className="w-5 h-5" />} label="Arquivos" value={totalFiles.toString()} />
        <StatCard icon={<ImageIcon className="w-5 h-5" />} label="Evidencias" value={totalEvidences.toString()} />
        <StatCard icon={<Shield className="w-5 h-5" />} label="Ativas" value={activeFolders.toString()} />
      </div>

      <div className="bg-card border border-border rounded-xl p-4">
        <div className="grid grid-cols-1 md:grid-cols-[1fr_240px] gap-3">
          <label className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por pasta, numero, suspeito, local, autor ou arquivo..."
              className="w-full pl-10 pr-4 py-2.5 bg-secondary border border-border rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
            />
          </label>
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as "todos" | CaseFolderData["status"])}
            className="w-full px-4 py-2.5 bg-secondary border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
          >
            <option value="todos">Todos os status</option>
            {folderStatusOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filteredFolders.length === 0 ? (
        <div className="bg-card border border-border rounded-xl p-8 text-center">
          <p className="text-foreground font-medium">Nenhuma pasta encontrada</p>
          <p className="text-sm text-muted-foreground mt-1">Altere a busca ou o filtro de status.</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredFolders.map((folder) => {
            const isSelected = selectedFolderId === folder.id
            const isLocked = Boolean(folder.passwordHash && !unlockedFolderIds.includes(folder.id))
            const evidenceCount = isLocked ? 0 : countFolderEvidences(folder)

            return (
              <div
                key={folder.id}
                onClick={() => onSelectFolder(folder.id)}
                className={`case-list-card group relative bg-card rounded-xl border transition-all cursor-pointer hover:border-primary/50 hover:shadow-lg hover:shadow-primary/5 ${
                  isSelected ? "border-primary shadow-lg shadow-primary/10" : "border-border"
                }`}
              >
                <div className="flex items-start justify-between p-4 pb-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${isSelected ? "badge-gold" : "bg-secondary"}`}>
                      <FolderOpen className={`w-5 h-5 ${isSelected ? "text-background" : "text-muted-foreground"}`} />
                    </div>
                    <div className="min-w-0">
                      <p className="font-mono font-bold text-foreground text-sm">{folder.folderNumber}</p>
                      <p className="text-xs text-muted-foreground flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {new Date(folder.updatedAt).toLocaleDateString("pt-BR")}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={(event) => {
                        event.stopPropagation()

                        if (isLocked) {
                          onSelectFolder(folder.id)
                          return
                        }

                        setFolderToEdit(folder)
                      }}
                      className="p-2 rounded-lg hover:bg-secondary text-muted-foreground hover:text-primary transition-colors"
                      title="Editar pasta"
                      type="button"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    {canDeleteFolders && (
                      <button
                        onClick={(event) => {
                          event.stopPropagation()

                          setFolderToDelete(folder)
                        }}
                        className="p-2 rounded-lg hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
                        title="Excluir pasta"
                        type="button"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="px-4 pb-4 space-y-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-semibold text-foreground truncate">{folder.title}</h3>
                      <div className="flex flex-shrink-0 items-center gap-1">
                        {folder.passwordHash && (
                          <span
                            className="inline-flex items-center gap-1 rounded-full border border-primary/25 bg-primary/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-primary"
                            title="Pasta protegida por senha"
                          >
                            <Lock className="h-3 w-3" />
                            Protegida
                          </span>
                        )}
                        <span className="status-pill">{getStatusLabel(folder.status)}</span>
                      </div>
                    </div>
                    {folder.description && (
                      <p className="case-card-description text-sm text-muted-foreground mt-1" title={isLocked ? "Pasta protegida por senha" : folder.description}>
                        <span>{isLocked ? "Pasta protegida por senha." : folder.description}</span>
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2">
                    <span className="inline-flex items-center gap-1 px-2 py-1 bg-secondary rounded-md text-xs text-muted-foreground">
                      <FileStack className="w-3 h-3" />
                      {folder.files.length} {folder.files.length === 1 ? "arquivo" : "arquivos"}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-1 bg-secondary rounded-md text-xs text-muted-foreground">
                      <ImageIcon className="w-3 h-3" />
                      {isLocked ? "--" : evidenceCount} {isLocked ? "evidencias" : evidenceCount === 1 ? "evidencia" : "evidencias"}
                    </span>
                    {folder.passwordHash && (
                      <span className="inline-flex items-center gap-1 px-2 py-1 bg-secondary rounded-md text-xs text-muted-foreground">
                        <Lock className="w-3 h-3" />
                        Com senha
                      </span>
                    )}
                    {folder.status === "arquivado" && (
                      <span className="inline-flex items-center gap-1 px-2 py-1 bg-secondary rounded-md text-xs text-muted-foreground">
                        <Archive className="w-3 h-3" />
                        Arquivado
                      </span>
                    )}
                  </div>
                </div>

                {isSelected && (
                  <div className="absolute -top-px -left-px -right-px h-1 bg-gradient-to-r from-primary via-gold to-primary rounded-t-xl" />
                )}
              </div>
            )
          })}
        </div>
      )}

      <FolderEditDialog
        open={!!folderToEdit}
        folder={folderToEdit}
        statusOptions={folderToEdit ? getAvailableFolderStatusOptions(folderToEdit.status) : folderStatusOptions}
        onCancel={() => setFolderToEdit(null)}
        onConfirm={(data) => {
          if (!folderToEdit) {
            return
          }

          const wasUpdated = onUpdateFolder(folderToEdit.id, data)

          if (wasUpdated) {
            setFolderToEdit(null)
          }
        }}
      />

      <ConfirmDialog
        open={!!folderToDelete && !folderToDelete.passwordHash}
        title="Excluir pasta?"
        description={`A pasta ${folderToDelete?.title ?? "selecionada"} e todos os arquivos dentro dela serao removidos.`}
        confirmLabel="Excluir pasta"
        destructive
        onCancel={() => setFolderToDelete(null)}
        onConfirm={() => {
          if (!folderToDelete) {
            return
          }

          onDeleteFolder(folderToDelete.id)
          setFolderToDelete(null)
        }}
      />

      <ProtectedFolderDeleteDialog
        open={!!folderToDelete?.passwordHash}
        folderTitle={folderToDelete?.title ?? ""}
        onCancel={() => setFolderToDelete(null)}
        onConfirm={(password) => {
          if (!folderToDelete?.passwordHash) {
            return false
          }

          if (createPasswordHash(password) !== folderToDelete.passwordHash) {
            return false
          }

          onDeleteFolder(folderToDelete.id)
          setFolderToDelete(null)
          return true
        }}
      />
    </div>
  )
}

function StatCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="bg-card border border-border rounded-xl p-4">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary">{icon}</div>
        <div>
          <p className="text-2xl font-bold text-foreground">{value}</p>
          <p className="text-xs text-muted-foreground">{label}</p>
        </div>
      </div>
    </div>
  )
}
