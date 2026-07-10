"use client"

import type React from "react"
import { useMemo, useState } from "react"
import type { CaseData, CaseFolderData, CaseHistoryEntry, CasePerson, EvidenceData, TimelineEvent } from "@/features/cases/types/case"
import { ConfirmDialog } from "@/features/cases/components/AppDialog"
import { caseFileTypeOptions, getEvidenceStatusLabel, getEvidenceTypeLabel, getFileTypeLabel, getPersonRoleLabel } from "@/features/cases/lib/case-utils"
import {
  Activity,
  AlignLeft,
  Calendar,
  Clock3,
  Eye,
  FileStack,
  FileText,
  Image as ImageIcon,
  MapPin,
  Search,
  Trash2,
  User,
  Users,
} from "lucide-react"

interface CaseListProps {
  folder: CaseFolderData
  selectedCaseId: string | null
  onSelectCase: (caseId: string) => void
  onDeleteCase: (caseId: string) => void
  canDeleteFiles: boolean
}

type FolderTab = "arquivos" | "pessoas" | "evidencias" | "linha_tempo" | "historico"

type PersonRecord = { person: CasePerson; file: CaseData }
type EvidenceRecord = { evidence: EvidenceData; file: CaseData }
type TimelineRecord = { event: TimelineEvent; file: CaseData }
type HistoryRecord = { entry: CaseHistoryEntry; file: CaseData }

function countEvidences(file: CaseData) {
  return file.pages.reduce((acc, page) => acc + page.evidences.length, 0)
}

function normalizeText(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
}

function formatDate(date: string) {
  const parsedDate = new Date(date)

  if (Number.isNaN(parsedDate.getTime())) {
    return date || "-"
  }

  return parsedDate.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

export function CaseList({ folder, selectedCaseId, onSelectCase, onDeleteCase, canDeleteFiles }: CaseListProps) {
  const [fileToDelete, setFileToDelete] = useState<CaseData | null>(null)
  const [search, setSearch] = useState("")
  const [typeFilter, setTypeFilter] = useState<"todos" | CaseData["fileType"]>("todos")
  const [activeTab, setActiveTab] = useState<FolderTab>("arquivos")
  const files = folder.files

  const filteredFiles = useMemo(() => {
    const normalizedSearch = normalizeText(search.trim())

    return files.filter((file) => {
      const matchesType = typeFilter === "todos" || file.fileType === typeFilter
      const searchableText = normalizeText([
        file.caseNumber,
        file.title,
        getFileTypeLabel(file.fileType),
        file.author,
        file.suspect,
        file.involved,
        file.location,
        file.description,
        ...file.officers,
        ...file.people.flatMap((person) => [person.name, person.role, person.document, person.phone, person.address]),
        ...file.timeline.flatMap((event) => [event.time, event.title, event.location, event.description]),
        ...file.pages.flatMap((page) => page.evidences.flatMap((evidence) => [evidence.code, evidence.label, evidence.description, evidence.collectedBy])),
      ].join(" "))
      const matchesSearch = !normalizedSearch || searchableText.includes(normalizedSearch)

      return matchesType && matchesSearch
    })
  }, [files, search, typeFilter])

  const peopleRecords = useMemo<PersonRecord[]>(
    () => files.flatMap((file) => file.people.map((person) => ({ person, file }))),
    [files],
  )
  const evidenceRecords = useMemo<EvidenceRecord[]>(
    () => files.flatMap((file) => file.pages.flatMap((page) => page.evidences.map((evidence) => ({ evidence, file })))),
    [files],
  )
  const timelineRecords = useMemo<TimelineRecord[]>(
    () =>
      files
        .flatMap((file) => file.timeline.map((event) => ({ event, file })))
        .sort((a, b) => `${a.event.time} ${a.event.title}`.localeCompare(`${b.event.time} ${b.event.title}`)),
    [files],
  )
  const historyRecords = useMemo<HistoryRecord[]>(
    () =>
      files
        .flatMap((file) => file.history.map((entry) => ({ entry, file })))
        .sort((a, b) => new Date(b.entry.date).getTime() - new Date(a.entry.date).getTime()),
    [files],
  )

  const folderTabs: Array<{ id: FolderTab; label: string; count: number; icon: React.ReactNode }> = [
    { id: "arquivos", label: "Arquivos", count: files.length, icon: <FileStack className="h-4 w-4" /> },
    { id: "pessoas", label: "Pessoas", count: peopleRecords.length, icon: <Users className="h-4 w-4" /> },
    { id: "evidencias", label: "Evidencias", count: evidenceRecords.length, icon: <ImageIcon className="h-4 w-4" /> },
    { id: "linha_tempo", label: "Linha do tempo", count: timelineRecords.length, icon: <Clock3 className="h-4 w-4" /> },
    { id: "historico", label: "Historico", count: historyRecords.length, icon: <Activity className="h-4 w-4" /> },
  ]

  return (
    <div className="space-y-4">
      <div className="bg-card border border-border rounded-xl p-5 mb-2">
        <p className="text-xs uppercase tracking-[0.25em] text-muted-foreground mb-2">Pasta aberta</p>
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-foreground">{folder.title}</h2>
            {folder.description && <p className="text-sm text-muted-foreground mt-1">{folder.description}</p>}
          </div>
          <span className="font-mono text-sm text-primary">{folder.folderNumber}</span>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <StatCard icon={<FileStack className="w-5 h-5" />} label="Arquivos" value={files.length.toString()} />
        <StatCard icon={<ImageIcon className="w-5 h-5" />} label="Evidencias" value={evidenceRecords.length.toString()} />
        <StatCard icon={<Users className="w-5 h-5" />} label="Pessoas" value={peopleRecords.length.toString()} />
        <StatCard icon={<User className="w-5 h-5" />} label="Suspeitos" value={files.reduce((acc, file) => acc + file.people.filter((person) => person.role === "suspeito").length, 0).toString()} />
      </div>

      <nav className="flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl border border-border bg-card p-1">
        {folderTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-all ${
              activeTab === tab.id ? "bg-primary text-primary-foreground shadow-md shadow-primary/15" : "text-muted-foreground hover:bg-secondary hover:text-foreground"
            }`}
          >
            {tab.icon}
            <span className="whitespace-nowrap">{tab.label}</span>
            <span className={`rounded-lg px-1.5 py-0.5 text-xs ${activeTab === tab.id ? "bg-background/25 text-primary-foreground" : "bg-background/70 text-primary"}`}>
              {tab.count}
            </span>
          </button>
        ))}
      </nav>

      {activeTab === "arquivos" && (
        <>
          <div className="bg-card border border-border rounded-xl p-4">
            <div className="grid grid-cols-1 md:grid-cols-[1fr_240px] gap-3">
              <label className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  type="text"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Buscar por numero, titulo, suspeito, pessoa, evidencia, local ou oficial..."
                  className="w-full pl-10 pr-4 py-2.5 bg-secondary border border-border rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
                />
              </label>
              <select
                value={typeFilter}
                onChange={(event) => setTypeFilter(event.target.value as "todos" | CaseData["fileType"])}
                className="w-full px-4 py-2.5 bg-secondary border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
              >
                <option value="todos">Todos os tipos</option>
                {caseFileTypeOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {files.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20">
          <div className="w-20 h-20 rounded-2xl bg-secondary flex items-center justify-center mb-6">
            <FileText className="w-10 h-10 text-muted-foreground" />
          </div>
          <h3 className="text-lg font-medium text-foreground mb-2">Nenhum arquivo nesta pasta</h3>
          <p className="text-sm text-muted-foreground">
            Clique em &quot;Novo Arquivo&quot; para criar um relatorio, depoimento, laudo ou anotacao.
          </p>
        </div>
      ) : filteredFiles.length === 0 ? (
        <div className="bg-card border border-border rounded-xl p-8 text-center">
          <p className="text-foreground font-medium">Nenhum arquivo encontrado</p>
          <p className="text-sm text-muted-foreground mt-1">Altere a busca ou o filtro de tipo.</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredFiles.map((caseItem) => {
            const isSelected = selectedCaseId === caseItem.id
            const evidenceCount = countEvidences(caseItem)

            return (
              <div
                key={caseItem.id}
                onClick={() => onSelectCase(caseItem.id)}
                className={`case-list-card group relative bg-card rounded-xl border transition-all cursor-pointer hover:border-primary/50 hover:shadow-lg hover:shadow-primary/5 ${
                  isSelected ? "border-primary shadow-lg shadow-primary/10" : "border-border"
                }`}
              >
                <div className="flex items-start justify-between p-4 pb-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${isSelected ? "badge-gold" : "bg-secondary"}`}>
                      <FileText className={`w-5 h-5 ${isSelected ? "text-background" : "text-muted-foreground"}`} />
                    </div>
                    <div className="min-w-0">
                      <p className="font-mono font-bold text-foreground text-sm">{caseItem.caseNumber}</p>
                      <p className="text-xs text-muted-foreground flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {caseItem.date}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={(event) => {
                        event.stopPropagation()
                        onSelectCase(caseItem.id)
                      }}
                      className="p-2 rounded-lg hover:bg-secondary text-muted-foreground hover:text-primary transition-colors"
                      title="Visualizar"
                      type="button"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    {canDeleteFiles && (
                      <button
                        onClick={(event) => {
                          event.stopPropagation()
                          setFileToDelete(caseItem)
                        }}
                        className="p-2 rounded-lg hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
                        title="Excluir"
                        type="button"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="px-4 pb-4 space-y-3">
                  <div>
                    <h3 className="font-semibold text-foreground truncate">{caseItem.title || "Arquivo sem titulo"}</h3>
                    <p className="text-xs text-primary mt-1">{getFileTypeLabel(caseItem.fileType)}</p>
                  </div>

                  {caseItem.suspect && (
                    <div className="flex items-center gap-2 text-sm">
                      <User className="w-4 h-4 text-primary" />
                      <span className="text-foreground font-medium truncate">{caseItem.suspect}</span>
                    </div>
                  )}

                  {caseItem.description && (
                    <p className="case-card-description text-sm text-muted-foreground flex items-start gap-2" title={caseItem.description}>
                      <AlignLeft className="w-4 h-4 mt-0.5 flex-shrink-0" />
                      <span>{caseItem.description}</span>
                    </p>
                  )}

                  <div className="flex flex-wrap gap-2 pt-2">
                    <span className="inline-flex items-center gap-1 px-2 py-1 bg-secondary rounded-md text-xs text-muted-foreground">
                      <FileStack className="w-3 h-3" />
                      {caseItem.pages.length} {caseItem.pages.length === 1 ? "pagina" : "paginas"}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-1 bg-secondary rounded-md text-xs text-muted-foreground">
                      <ImageIcon className="w-3 h-3" />
                      {evidenceCount} {evidenceCount === 1 ? "evidencia" : "evidencias"}
                    </span>
                    {caseItem.people.length > 0 && (
                      <span className="inline-flex items-center gap-1 px-2 py-1 bg-secondary rounded-md text-xs text-muted-foreground">
                        <Users className="w-3 h-3" />
                        {caseItem.people.length} pessoas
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
        </>
      )}

      {activeTab === "pessoas" && (
        <PeoplePanel peopleRecords={peopleRecords} onOpenFile={onSelectCase} />
      )}

      {activeTab === "evidencias" && (
        <EvidencePanel evidenceRecords={evidenceRecords} onOpenFile={onSelectCase} />
      )}

      {activeTab === "linha_tempo" && (
        <TimelinePanel timelineRecords={timelineRecords} onOpenFile={onSelectCase} />
      )}

      {activeTab === "historico" && (
        <HistoryPanel historyRecords={historyRecords} onOpenFile={onSelectCase} />
      )}

      <ConfirmDialog
        open={!!fileToDelete}
        title="Excluir arquivo?"
        description={`O arquivo ${fileToDelete?.caseNumber ?? "selecionado"} sera removido da pasta ${folder.title}.`}
        confirmLabel="Excluir arquivo"
        destructive
        onCancel={() => setFileToDelete(null)}
        onConfirm={() => {
          if (!fileToDelete) {
            return
          }

          onDeleteCase(fileToDelete.id)
          setFileToDelete(null)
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

function EmptyTab({ icon, title, description }: { icon: React.ReactNode; title: string; description: string }) {
  return (
    <div className="rounded-xl border border-border bg-card px-6 py-14 text-center">
      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-secondary text-muted-foreground">
        {icon}
      </div>
      <p className="font-semibold text-foreground">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
    </div>
  )
}

function SourceFileLine({ file }: { file: CaseData }) {
  return (
    <p className="mt-3 truncate border-t border-border pt-3 text-xs text-muted-foreground">
      {file.caseNumber} / {file.title || "Arquivo sem titulo"}
    </p>
  )
}

function PeoplePanel({ peopleRecords, onOpenFile }: { peopleRecords: PersonRecord[]; onOpenFile: (fileId: string) => void }) {
  if (peopleRecords.length === 0) {
    return (
      <EmptyTab
        icon={<Users className="h-7 w-7" />}
        title="Nenhuma pessoa cadastrada"
        description="Pessoas envolvidas aparecem aqui quando forem adicionadas nos arquivos da pasta."
      />
    )
  }

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {peopleRecords.map(({ person, file }) => (
        <button
          key={`${file.id}-${person.id}`}
          type="button"
          onClick={() => onOpenFile(file.id)}
          className="rounded-xl border border-border bg-card p-4 text-left transition-all hover:border-primary/50 hover:bg-secondary/35"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-primary/10 font-black text-primary">
              {(person.name || "?").slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="truncate font-semibold text-foreground">{person.name || "Nome nao informado"}</p>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">{getPersonRoleLabel(person.role)}</p>
            </div>
          </div>
          <div className="mt-4 grid gap-2 text-sm text-muted-foreground">
            {person.document && <p className="truncate">Documento: {person.document}</p>}
            {person.phone && <p className="truncate">Telefone: {person.phone}</p>}
            {person.address && <p className="truncate">Endereco: {person.address}</p>}
            {person.notes && <p className="line-clamp-3 leading-relaxed">{person.notes}</p>}
          </div>
          <SourceFileLine file={file} />
        </button>
      ))}
    </div>
  )
}

function EvidencePanel({ evidenceRecords, onOpenFile }: { evidenceRecords: EvidenceRecord[]; onOpenFile: (fileId: string) => void }) {
  if (evidenceRecords.length === 0) {
    return (
      <EmptyTab
        icon={<ImageIcon className="h-7 w-7" />}
        title="Nenhuma evidencia anexada"
        description="Evidencias cadastradas nos arquivos da pasta aparecem reunidas aqui."
      />
    )
  }

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {evidenceRecords.map(({ evidence, file }) => (
        <button
          key={`${file.id}-${evidence.id}`}
          type="button"
          onClick={() => onOpenFile(file.id)}
          className="rounded-xl border border-border bg-card p-4 text-left transition-all hover:border-primary/50 hover:bg-secondary/35"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono text-xs font-semibold text-primary">{evidence.code}</p>
              <h3 className="mt-1 truncate font-semibold text-foreground">{evidence.label || "Evidencia sem titulo"}</h3>
            </div>
            <span className="rounded-lg border border-border bg-secondary px-2 py-1 text-[11px] font-semibold text-muted-foreground">
              {getEvidenceStatusLabel(evidence.status)}
            </span>
          </div>
          <p className="mt-2 text-xs font-semibold uppercase tracking-[0.14em] text-primary">{getEvidenceTypeLabel(evidence.type)}</p>
          {evidence.description && <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-muted-foreground">{evidence.description}</p>}
          <div className="mt-4 grid gap-1 text-xs text-muted-foreground">
            {(evidence.collectedAt || evidence.collectedBy) && (
              <p className="truncate">Coleta: {evidence.collectedAt || "-"} / {evidence.collectedBy || "-"}</p>
            )}
            {evidence.storageLocation && <p className="truncate">Guarda: {evidence.storageLocation}</p>}
          </div>
          <SourceFileLine file={file} />
        </button>
      ))}
    </div>
  )
}

function TimelinePanel({ timelineRecords, onOpenFile }: { timelineRecords: TimelineRecord[]; onOpenFile: (fileId: string) => void }) {
  if (timelineRecords.length === 0) {
    return (
      <EmptyTab
        icon={<Clock3 className="h-7 w-7" />}
        title="Nenhum evento registrado"
        description="Eventos adicionados aos arquivos formam a linha do tempo geral da pasta."
      />
    )
  }

  return (
    <div className="rounded-xl border border-border bg-card">
      <div className="divide-y divide-border">
        {timelineRecords.map(({ event, file }) => (
          <button
            key={`${file.id}-${event.id}`}
            type="button"
            onClick={() => onOpenFile(file.id)}
            className="grid w-full gap-3 px-5 py-4 text-left transition-colors hover:bg-secondary/45 md:grid-cols-[96px_1fr]"
          >
            <div className="font-mono text-sm font-black text-primary">{event.time || "--:--"}</div>
            <div className="min-w-0">
              <div className="flex flex-col gap-1 md:flex-row md:items-center md:justify-between">
                <h3 className="font-semibold text-foreground">{event.title || "Evento sem titulo"}</h3>
                <p className="truncate text-xs text-muted-foreground">{file.caseNumber}</p>
              </div>
              {event.location && (
                <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                  <MapPin className="h-3.5 w-3.5 text-primary" />
                  {event.location}
                </p>
              )}
              {event.description && <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted-foreground">{event.description}</p>}
            </div>
          </button>
        ))}
      </div>
    </div>
  )
}

function HistoryPanel({ historyRecords, onOpenFile }: { historyRecords: HistoryRecord[]; onOpenFile: (fileId: string) => void }) {
  if (historyRecords.length === 0) {
    return (
      <EmptyTab
        icon={<Activity className="h-7 w-7" />}
        title="Nenhum historico registrado"
        description="Alteracoes salvas nos arquivos ficam reunidas nesta linha de auditoria da pasta."
      />
    )
  }

  return (
    <div className="rounded-xl border border-border bg-card">
      <div className="divide-y divide-border">
        {historyRecords.map(({ entry, file }) => (
          <button
            key={`${file.id}-${entry.id}`}
            type="button"
            onClick={() => onOpenFile(file.id)}
            className="grid w-full gap-3 px-5 py-4 text-left transition-colors hover:bg-secondary/45 lg:grid-cols-[1fr_auto]"
          >
            <div className="min-w-0">
              <p className="font-semibold text-foreground">{entry.action}</p>
              <p className="mt-1 text-sm text-muted-foreground">{entry.detail}</p>
              <p className="mt-2 truncate text-xs text-primary">
                {entry.author || "Sistema"} / {file.caseNumber} / {file.title || "Arquivo sem titulo"}
              </p>
            </div>
            <p className="text-xs text-muted-foreground">{formatDate(entry.date)}</p>
          </button>
        ))}
      </div>
    </div>
  )
}
