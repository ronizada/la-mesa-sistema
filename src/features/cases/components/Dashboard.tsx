"use client"

import type React from "react"
import type { CaseData, CaseFolderData } from "@/features/cases/types/case"
import { getFileTypeLabel, getStatusLabel } from "@/features/cases/lib/case-utils"
import {
  Activity,
  AlertTriangle,
  Archive,
  Clock3,
  FileStack,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Lock,
  ShieldCheck,
  Users,
} from "lucide-react"

interface DashboardProps {
  folders: CaseFolderData[]
  unlockedFolderIds: string[]
  onOpenFolder: (folderId: string) => void
  onOpenFile: (folderId: string, fileId: string) => void
}

function countEvidences(file: CaseData) {
  return file.pages.reduce((acc, page) => acc + page.evidences.length, 0)
}

function getAllFiles(folders: CaseFolderData[]) {
  return folders.flatMap((folder) => folder.files.map((file) => ({ folder, file })))
}

function formatDate(date: string) {
  const parsedDate = new Date(date)

  if (Number.isNaN(parsedDate.getTime())) {
    return "Sem data"
  }

  return parsedDate.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

export function Dashboard({ folders, unlockedFolderIds, onOpenFolder, onOpenFile }: DashboardProps) {
  const canReadFolder = (folder: CaseFolderData) => !folder.passwordHash || unlockedFolderIds.includes(folder.id)
  const files = getAllFiles(folders).filter(({ folder }) => canReadFolder(folder))
  const totalEvidences = files.reduce((acc, item) => acc + countEvidences(item.file), 0)
  const totalPeople = files.reduce((acc, item) => acc + item.file.people.length, 0)
  const activeFolders = folders.filter(
    (folder) => !["arquivado", "concluido", "suspenso"].includes(folder.status),
  ).length
  const urgentFolders = folders.filter((folder) => folder.status === "urgente").length
  const recentFolders = [...folders]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 5)
  const recentFiles = [...files]
    .sort((a, b) => new Date(b.file.updatedAt).getTime() - new Date(a.file.updatedAt).getTime())
    .slice(0, 5)
  const recentHistory = files
    .flatMap(({ folder, file }) =>
      file.history.map((entry) => ({ folder, file, entry })),
    )
    .sort((a, b) => new Date(b.entry.date).getTime() - new Date(a.entry.date).getTime())
    .slice(0, 6)

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard icon={<FolderOpen className="w-5 h-5" />} label="Pastas" value={folders.length.toString()} />
        <StatCard icon={<FileStack className="w-5 h-5" />} label="Arquivos" value={files.length.toString()} />
        <StatCard icon={<ImageIcon className="w-5 h-5" />} label="Evidencias" value={totalEvidences.toString()} />
        <StatCard icon={<Users className="w-5 h-5" />} label="Pessoas" value={totalPeople.toString()} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatusCard
          icon={<ShieldCheck className="w-5 h-5" />}
          title="Casos ativos"
          value={activeFolders.toString()}
          description="Pastas que ainda nao foram arquivadas, concluidas ou suspensas."
        />
        <StatusCard
          icon={<AlertTriangle className="w-5 h-5" />}
          title="Casos urgentes"
          value={urgentFolders.toString()}
          description="Pastas marcadas como prioridade operacional."
        />
        <StatusCard
          icon={<Archive className="w-5 h-5" />}
          title="Arquivados/concluidos"
          value={folders.filter((folder) => ["arquivado", "concluido"].includes(folder.status)).length.toString()}
          description="Pastas que ja sairam do fluxo ativo de investigacao."
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1.1fr_0.9fr] gap-6">
        <section className="bg-card border border-border rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-border flex items-center gap-2">
            <FolderOpen className="w-5 h-5 text-primary" />
            <h2 className="font-semibold text-foreground">Pastas recentes</h2>
          </div>
          <div className="divide-y divide-border">
            {recentFolders.map((folder) => (
              <button
                key={folder.id}
                type="button"
                onClick={() => onOpenFolder(folder.id)}
                className="w-full text-left px-5 py-4 hover:bg-secondary/70 transition-colors"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="font-mono text-sm text-primary">{folder.folderNumber}</p>
                    <h3 className="font-semibold text-foreground truncate">{folder.title}</h3>
                    <p className="text-xs text-muted-foreground mt-1 truncate">
                      {folder.passwordHash && !canReadFolder(folder)
                        ? "Pasta protegida por senha."
                        : folder.description || "Sem descricao cadastrada"}
                    </p>
                  </div>
                  <div className="flex flex-shrink-0 items-center gap-2">
                    {folder.passwordHash && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-primary/25 bg-primary/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-primary">
                        <Lock className="h-3 w-3" />
                        Protegida
                      </span>
                    )}
                    <span className="status-pill">{getStatusLabel(folder.status)}</span>
                  </div>
                </div>
              </button>
            ))}
            {recentFolders.length === 0 && <EmptyLine text="Nenhuma pasta criada." />}
          </div>
        </section>

        <section className="bg-card border border-border rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-border flex items-center gap-2">
            <Clock3 className="w-5 h-5 text-primary" />
            <h2 className="font-semibold text-foreground">Arquivos editados por ultimo</h2>
          </div>
          <div className="divide-y divide-border">
            {recentFiles.map(({ folder, file }) => (
              <button
                key={file.id}
                type="button"
                onClick={() => onOpenFile(folder.id, file.id)}
                className="w-full text-left px-5 py-4 hover:bg-secondary/70 transition-colors"
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center flex-shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-xs text-primary">{file.caseNumber}</p>
                    <h3 className="font-semibold text-foreground truncate">{file.title || "Arquivo sem titulo"}</h3>
                    <p className="text-xs text-muted-foreground mt-1">
                      {getFileTypeLabel(file.fileType)} • {formatDate(file.updatedAt)}
                    </p>
                  </div>
                </div>
              </button>
            ))}
            {recentFiles.length === 0 && <EmptyLine text="Nenhum arquivo criado." />}
          </div>
        </section>
      </div>

      <section className="bg-card border border-border rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-border flex items-center gap-2">
          <Activity className="w-5 h-5 text-primary" />
          <h2 className="font-semibold text-foreground">Historico recente do sistema</h2>
        </div>
        <div className="divide-y divide-border">
          {recentHistory.map(({ folder, file, entry }) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => onOpenFile(folder.id, file.id)}
              className="w-full text-left px-5 py-4 hover:bg-secondary/70 transition-colors"
            >
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
                <div>
                  <p className="font-semibold text-foreground">{entry.action}</p>
                  <p className="text-sm text-muted-foreground">{entry.detail}</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {folder.title} / {file.title}
                  </p>
                </div>
                <p className="text-xs text-muted-foreground flex-shrink-0">{formatDate(entry.date)}</p>
              </div>
            </button>
          ))}
          {recentHistory.length === 0 && <EmptyLine text="Nenhum historico registrado." />}
        </div>
      </section>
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

function StatusCard({ icon, title, value, description }: { icon: React.ReactNode; title: string; value: string; description: string }) {
  return (
    <div className="bg-card border border-border rounded-xl p-5">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary flex-shrink-0">{icon}</div>
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">{title}</p>
          <p className="text-3xl font-black text-foreground mt-1">{value}</p>
          <p className="text-xs text-muted-foreground mt-2 leading-relaxed">{description}</p>
        </div>
      </div>
    </div>
  )
}

function EmptyLine({ text }: { text: string }) {
  return <p className="px-5 py-6 text-sm text-muted-foreground">{text}</p>
}
