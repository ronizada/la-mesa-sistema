"use client"

import type React from "react"
import { useEffect, useMemo, useState } from "react"
import { ConfirmDialog } from "@/features/cases/components/AppDialog"
import {
  caseFileTypeOptions,
  createEvidence,
  createHistoryEntry,
  createPage,
  createPerson,
  createTimelineEvent,
  evidenceStatusOptions,
  evidenceTypeOptions,
  getEvidenceStatusLabel,
  getEvidenceTypeLabel,
  getFileTypeLabel,
  getNextEvidenceCode,
  getPersonRoleLabel,
  personRoleOptions,
} from "@/features/cases/lib/case-utils"
import type {
  CaseData,
  CaseFileType,
  CasePerson,
  EvidenceData,
  EvidenceStatus,
  EvidenceType,
  PageData,
  PersonRole,
  TimelineEvent,
} from "@/features/cases/types/case"
import {
  AlertTriangle,
  Building,
  Calendar,
  CheckCircle,
  Clock,
  FileText,
  Hash,
  ImagePlus,
  MapPin,
  NotebookPen,
  PenTool,
  Plus,
  Save,
  Shield,
  Timer,
  Trash2,
  Type,
  User,
  Users,
} from "lucide-react"

interface CaseFormProps {
  caseData: CaseData
  onSave: (data: CaseData) => void
  allFiles?: CaseData[]
  onDirtyChange?: (dirty: boolean) => void
}

interface PendingDeletion {
  title: string
  description: string
  confirmLabel: string
  onConfirm: () => void
}

const fileSpecificFields: Record<CaseFileType, Array<{ key: string; label: string; placeholder?: string; multiline?: boolean }>> = {
  relatorio: [
    { key: "resumoOperacional", label: "Resumo operacional", multiline: true },
    { key: "encaminhamento", label: "Encaminhamento" },
  ],
  relatorio_ocorrencia: [
    { key: "naturezaOcorrencia", label: "Natureza da ocorrencia" },
    { key: "unidadeAcionada", label: "Unidade acionada" },
    { key: "procedimentos", label: "Procedimentos realizados", multiline: true },
  ],
  relatorio_investigativo: [
    { key: "metodoInvestigativo", label: "Metodo investigativo", multiline: true },
    { key: "hipotesePrincipal", label: "Hipotese principal" },
    { key: "conclusaoPreliminar", label: "Conclusao preliminar", multiline: true },
  ],
  depoimento: [
    { key: "depoenteNome", label: "Nome do depoente" },
    { key: "depoenteDocumento", label: "Documento do depoente" },
    { key: "responsavelDepoimento", label: "Oficial responsavel" },
    { key: "declaracao", label: "Declaracao resumida", multiline: true },
  ],
  laudo: [
    { key: "peritoResponsavel", label: "Perito responsavel" },
    { key: "metodoAnalise", label: "Metodo de analise", multiline: true },
    { key: "resultadoLaudo", label: "Resultado do laudo", multiline: true },
  ],
  evidencia: [
    { key: "localArmazenamentoGeral", label: "Local geral de armazenamento" },
    { key: "observacaoCustodia", label: "Observacao de custodia", multiline: true },
  ],
  registro_evidencia: [
    { key: "localArmazenamentoGeral", label: "Local geral de armazenamento" },
    { key: "observacaoCustodia", label: "Observacao de custodia", multiline: true },
  ],
  mandado: [
    { key: "autoridadeSolicitante", label: "Autoridade solicitante" },
    { key: "alvoOrdem", label: "Alvo da ordem" },
    { key: "justificativaOrdem", label: "Justificativa", multiline: true },
  ],
  anotacao: [
    { key: "nivelSigilo", label: "Nivel de sigilo" },
    { key: "observacaoInterna", label: "Observacao interna", multiline: true },
  ],
  relatorio_final: [
    { key: "resultadoFinal", label: "Resultado final", multiline: true },
    { key: "recomendacao", label: "Recomendacao" },
    { key: "motivoEncerramento", label: "Motivo do encerramento", multiline: true },
  ],
  ficha_suspeito: [
    { key: "nomePessoa", label: "Nome do suspeito" },
    { key: "alcunha", label: "Alcunha" },
    { key: "risco", label: "Nivel de risco" },
    { key: "observacoesPessoa", label: "Observacoes", multiline: true },
  ],
  ficha_vitima: [
    { key: "nomePessoa", label: "Nome da vitima" },
    { key: "estadoVitima", label: "Estado atual" },
    { key: "observacoesPessoa", label: "Observacoes", multiline: true },
  ],
  ficha_testemunha: [
    { key: "nomePessoa", label: "Nome da testemunha" },
    { key: "contatoTestemunha", label: "Contato" },
    { key: "observacoesPessoa", label: "Observacoes", multiline: true },
  ],
  outro: [
    { key: "classificacaoDocumento", label: "Classificacao do documento" },
    { key: "observacaoDocumento", label: "Observacao", multiline: true },
  ],
}

function updateAt() {
  return new Date().toISOString()
}

function getAllEvidences(file: CaseData) {
  return file.pages.flatMap((page) => page.evidences)
}

export function CaseForm({ caseData, onSave, allFiles = [], onDirtyChange }: CaseFormProps) {
  const [formData, setFormData] = useState<CaseData>(caseData)
  const [newOfficer, setNewOfficer] = useState("")
  const [newPersonRole, setNewPersonRole] = useState<PersonRole>("testemunha")
  const [newPersonName, setNewPersonName] = useState("")
  const [saved, setSaved] = useState(false)
  const [errors, setErrors] = useState<string[]>([])
  const [isDirty, setIsDirty] = useState(false)
  const [pendingDeletion, setPendingDeletion] = useState<PendingDeletion | null>(null)

  useEffect(() => {
    setFormData(caseData)
    setSaved(false)
    setErrors([])
    setIsDirty(false)
    onDirtyChange?.(false)
  }, [caseData, onDirtyChange])

  const markAsUnsaved = () => {
    setSaved(false)
    setErrors([])
    setIsDirty(true)
    onDirtyChange?.(true)
  }

  const requestDeletion = (deletion: PendingDeletion) => {
    setPendingDeletion(deletion)
  }

  const specificFields = fileSpecificFields[formData.fileType] ?? fileSpecificFields.outro

  const evidenceCount = useMemo(() => getAllEvidences(formData).length, [formData])

  const handleBasicChange = (field: keyof CaseData, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value, updatedAt: updateAt() }))
    markAsUnsaved()
  }

  const handleFileTypeChange = (fileType: CaseFileType) => {
    setFormData((prev) => ({ ...prev, fileType, updatedAt: updateAt() }))
    markAsUnsaved()
  }

  const handleFileFieldChange = (field: string, value: string) => {
    setFormData((prev) => ({
      ...prev,
      fileFields: {
        ...prev.fileFields,
        [field]: value,
      },
      updatedAt: updateAt(),
    }))
    markAsUnsaved()
  }

  const handleAddOfficer = () => {
    const officerName = newOfficer.trim()

    if (!officerName) {
      return
    }

    setFormData((prev) => ({
      ...prev,
      officers: [...prev.officers, officerName],
      updatedAt: updateAt(),
    }))
    setNewOfficer("")
    markAsUnsaved()
  }

  const handleRemoveOfficer = (index: number) => {
    const officerName = formData.officers[index] || "oficial selecionado"

    requestDeletion({
      title: "Remover oficial?",
      description: `O oficial ${officerName} sera removido deste arquivo.`,
      confirmLabel: "Remover oficial",
      onConfirm: () => {
        setFormData((prev) => ({
          ...prev,
          officers: prev.officers.filter((_, officerIndex) => officerIndex !== index),
          updatedAt: updateAt(),
        }))
        markAsUnsaved()
      },
    })
  }

  const handleAddPerson = () => {
    const person = createPerson(newPersonRole)
    const personName = newPersonName.trim()

    if (!personName) {
      setErrors(["Informe o nome da pessoa antes de adicionar."])
      return
    }

    setFormData((prev) => ({
      ...prev,
      people: [...prev.people, { ...person, name: personName, updatedAt: updateAt() }],
      updatedAt: updateAt(),
    }))
    setNewPersonName("")
    markAsUnsaved()
  }

  const handleUpdatePerson = <K extends keyof CasePerson>(personIndex: number, field: K, value: CasePerson[K]) => {
    setFormData((prev) => ({
      ...prev,
      people: prev.people.map((person, index) =>
        index === personIndex ? { ...person, [field]: value, updatedAt: updateAt() } : person,
      ),
      updatedAt: updateAt(),
    }))
    markAsUnsaved()
  }

  const handleRemovePerson = (personIndex: number) => {
    const personName = formData.people[personIndex]?.name || "pessoa selecionada"

    requestDeletion({
      title: "Remover pessoa envolvida?",
      description: `A pessoa ${personName} sera removida do cadastro deste arquivo.`,
      confirmLabel: "Remover pessoa",
      onConfirm: () => {
        setFormData((prev) => ({
          ...prev,
          people: prev.people.filter((_, index) => index !== personIndex),
          updatedAt: updateAt(),
        }))
        markAsUnsaved()
      },
    })
  }

  const handleAddTimelineEvent = () => {
    setFormData((prev) => ({
      ...prev,
      timeline: [...prev.timeline, createTimelineEvent()],
      updatedAt: updateAt(),
    }))
    markAsUnsaved()
  }

  const handleUpdateTimelineEvent = <K extends keyof TimelineEvent>(eventIndex: number, field: K, value: TimelineEvent[K]) => {
    setFormData((prev) => ({
      ...prev,
      timeline: prev.timeline.map((event, index) =>
        index === eventIndex ? { ...event, [field]: value, updatedAt: updateAt() } : event,
      ),
      updatedAt: updateAt(),
    }))
    markAsUnsaved()
  }

  const handleRemoveTimelineEvent = (eventIndex: number) => {
    const eventTitle = formData.timeline[eventIndex]?.title || "evento selecionado"

    requestDeletion({
      title: "Remover evento da linha do tempo?",
      description: `O evento ${eventTitle} sera removido deste arquivo.`,
      confirmLabel: "Remover evento",
      onConfirm: () => {
        setFormData((prev) => ({
          ...prev,
          timeline: prev.timeline.filter((_, index) => index !== eventIndex),
          updatedAt: updateAt(),
        }))
        markAsUnsaved()
      },
    })
  }

  const handleAddPage = () => {
    const newPage: PageData = createPage()

    setFormData((prev) => ({
      ...prev,
      pages: [...prev.pages, newPage],
      updatedAt: updateAt(),
    }))
    markAsUnsaved()
  }

  const handleAddEvidence = (pageIndex: number) => {
    setFormData((prev) => {
      const newPages = [...prev.pages]
      const filesForSequence = [...allFiles.filter((file) => file.id !== prev.id), prev]
      const newEvidence = createEvidence("screenshot", getNextEvidenceCode(filesForSequence))
      newPages[pageIndex] = {
        ...newPages[pageIndex],
        evidences: [...newPages[pageIndex].evidences, newEvidence],
      }

      return { ...prev, pages: newPages, updatedAt: updateAt() }
    })
    markAsUnsaved()
  }

  const handleUpdateEvidence = <K extends keyof EvidenceData>(
    pageIndex: number,
    evidenceIndex: number,
    field: K,
    value: EvidenceData[K],
  ) => {
    setFormData((prev) => {
      const newPages = [...prev.pages]
      const newEvidences = [...newPages[pageIndex].evidences]

      newEvidences[evidenceIndex] = {
        ...newEvidences[evidenceIndex],
        [field]: value,
        updatedAt: updateAt(),
      }
      newPages[pageIndex] = { ...newPages[pageIndex], evidences: newEvidences }

      return { ...prev, pages: newPages, updatedAt: updateAt() }
    })
    markAsUnsaved()
  }

  const handleRemoveEvidence = (pageIndex: number, evidenceIndex: number) => {
    const evidence = formData.pages[pageIndex]?.evidences[evidenceIndex]

    requestDeletion({
      title: "Remover evidencia?",
      description: `A evidencia ${evidence?.code || evidence?.label || "selecionada"} sera removida da pagina ${pageIndex + 1}.`,
      confirmLabel: "Remover evidencia",
      onConfirm: () => {
        setFormData((prev) => {
          const newPages = [...prev.pages]
          newPages[pageIndex] = {
            ...newPages[pageIndex],
            evidences: newPages[pageIndex].evidences.filter((_, currentEvidenceIndex) => currentEvidenceIndex !== evidenceIndex),
          }

          return { ...prev, pages: newPages, updatedAt: updateAt() }
        })
        markAsUnsaved()
      },
    })
  }

  const handleRemovePage = (pageIndex: number) => {
    const evidenceCountInPage = formData.pages[pageIndex]?.evidences.length ?? 0

    requestDeletion({
      title: "Remover pagina?",
      description: `A pagina ${pageIndex + 1} sera removida${evidenceCountInPage > 0 ? ` junto com ${evidenceCountInPage} evidencia(s)` : ""}.`,
      confirmLabel: "Remover pagina",
      onConfirm: () => {
        setFormData((prev) => ({
          ...prev,
          pages: prev.pages.filter((_, currentPageIndex) => currentPageIndex !== pageIndex),
          updatedAt: updateAt(),
        }))
        markAsUnsaved()
      },
    })
  }

  const validateFile = () => {
    const nextErrors: string[] = []

    if (!formData.title.trim()) {
      nextErrors.push("Informe o titulo do arquivo.")
    }

    if (!formData.author.trim()) {
      nextErrors.push("Informe o autor/responsavel pelo arquivo.")
    }

    if (["relatorio", "relatorio_ocorrencia", "relatorio_investigativo", "relatorio_final"].includes(formData.fileType) && !formData.description.trim()) {
      nextErrors.push("Relatorios precisam de uma descricao principal.")
    }

    if (formData.fileType === "depoimento" && !formData.fileFields.depoenteNome?.trim()) {
      nextErrors.push("Depoimentos precisam do nome do depoente.")
    }

    if (formData.fileType === "laudo" && !formData.fileFields.peritoResponsavel?.trim()) {
      nextErrors.push("Laudos precisam do perito responsavel.")
    }

    if (["evidencia", "registro_evidencia"].includes(formData.fileType) && evidenceCount === 0) {
      nextErrors.push("Registros de evidencia precisam ter pelo menos uma evidencia anexada.")
    }

    if (formData.fileType === "relatorio_final" && (!formData.approvedBy.trim() || !formData.signature.trim())) {
      nextErrors.push("Relatorio final precisa de aprovacao e assinatura.")
    }

    const evidenceErrors = getAllEvidences(formData)
      .map((evidence, index) => {
        if (!evidence.code.trim()) {
          return `Evidencia ${index + 1}: informe o codigo.`
        }
        if (!evidence.label.trim()) {
          return `Evidencia ${index + 1}: informe o titulo/rotulo.`
        }
        if (!evidence.description.trim()) {
          return `Evidencia ${index + 1}: informe a descricao.`
        }
        return null
      })
      .filter((error): error is string => Boolean(error))

    const emptyTimelineEvents = formData.timeline.filter((event) => !event.title.trim()).length

    if (emptyTimelineEvents > 0) {
      nextErrors.push("Todos os eventos da linha do tempo precisam de um titulo.")
    }

    setErrors([...nextErrors, ...evidenceErrors])
    return nextErrors.length === 0 && evidenceErrors.length === 0
  }

  const handleSave = () => {
    if (!validateFile()) {
      setSaved(false)
      return
    }

    const now = updateAt()
    const historyEntry = createHistoryEntry(
      "Arquivo atualizado",
      `${getFileTypeLabel(formData.fileType)} ${formData.caseNumber} salvo com validacao do sistema.`,
      formData.author || "Sistema",
    )
    const savedFile = {
      ...formData,
      updatedAt: now,
      history: [historyEntry, ...formData.history].slice(0, 100),
    }

    setFormData(savedFile)
    onSave(savedFile)
    setSaved(true)
    setErrors([])
    setIsDirty(false)
    onDirtyChange?.(false)
    setTimeout(() => setSaved(false), 3000)
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {errors.length > 0 && (
        <div className="bg-destructive/10 border border-destructive/35 rounded-xl p-4 text-sm text-foreground">
          <div className="flex items-center gap-2 font-semibold text-destructive mb-2">
            <AlertTriangle className="w-4 h-4" />
            Corrija antes de salvar
          </div>
          <ul className="list-disc list-inside space-y-1 text-muted-foreground">
            {errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        </div>
      )}


      {isDirty && !saved && errors.length === 0 && (
        <div className="bg-primary/10 border border-primary/30 rounded-xl p-4 text-sm text-foreground">
          <div className="flex items-center gap-2 font-semibold text-primary mb-1">
            <AlertTriangle className="w-4 h-4" />
            Alteracoes pendentes
          </div>
          <p className="text-muted-foreground">Voce tem alteracoes nao salvas. Clique em "Validar e salvar alteracoes" antes de sair desta tela.</p>
        </div>
      )}

      <SectionCard
        title="Editar arquivo do caso"
        description="Dados principais do documento e classificacao oficial."
        icon={<FileText className="w-5 h-5" />}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <InputField icon={<Hash className="w-4 h-4" />} label="Numero Oficial" value={formData.caseNumber} onChange={(value) => handleBasicChange("caseNumber", value)} readOnly helper="Gerado automaticamente pelo sistema" />
          <InputField icon={<FileText className="w-4 h-4" />} label="Tipo de Arquivo" value={getFileTypeLabel(formData.fileType)} onChange={() => undefined} readOnly helper="Tipo travado apos a criacao para preservar a numeracao oficial" />
          <InputField icon={<Building className="w-4 h-4" />} label="Departamento" value={formData.department} onChange={(value) => handleBasicChange("department", value)} />
          <InputField icon={<Building className="w-4 h-4" />} label="Distrito" value={formData.district} onChange={(value) => handleBasicChange("district", value)} />
          <InputField icon={<Calendar className="w-4 h-4" />} label="Data do Ocorrido" value={formData.date} onChange={(value) => handleBasicChange("date", value)} />
          <InputField icon={<MapPin className="w-4 h-4" />} label="Local" value={formData.location} onChange={(value) => handleBasicChange("location", value)} />
          <InputField icon={<Clock className="w-4 h-4" />} label="Periodo" value={formData.period} onChange={(value) => handleBasicChange("period", value)} />
          <InputField icon={<NotebookPen className="w-4 h-4" />} label="Autor / Responsavel" value={formData.author} onChange={(value) => handleBasicChange("author", value)} />
          <InputField icon={<Type className="w-4 h-4" />} label="Titulo" value={formData.title} onChange={(value) => handleBasicChange("title", value)} />
          <InputField icon={<User className="w-4 h-4" />} label="Investigado / Suspeito principal" value={formData.suspect} onChange={(value) => handleBasicChange("suspect", value)} />
        </div>

        <div className="space-y-2 mt-4">
          <label className="text-sm font-medium text-foreground flex items-center gap-2">
            <Users className="w-4 h-4 text-primary" />
            Envolvidos resumidos
          </label>
          <input
            type="text"
            value={formData.involved}
            onChange={(event) => handleBasicChange("involved", event.target.value)}
            placeholder="Resumo rapido dos envolvidos no arquivo"
            className="w-full px-4 py-2.5 bg-secondary border border-border rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
          />
        </div>

        <div className="space-y-2 mt-4">
          <label className="text-sm font-medium text-foreground flex items-center gap-2">
            <FileText className="w-4 h-4 text-primary" />
            Descricao principal
          </label>
          <textarea
            value={formData.description}
            onChange={(event) => handleBasicChange("description", event.target.value)}
            placeholder="Descreva os detalhes deste arquivo..."
            rows={5}
            className="w-full px-4 py-3 bg-secondary border border-border rounded-lg text-foreground placeholder:text-muted-foreground resize-y focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
          <InputField icon={<CheckCircle className="w-4 h-4" />} label="Aprovado por" value={formData.approvedBy} onChange={(value) => handleBasicChange("approvedBy", value)} />
          <InputField icon={<PenTool className="w-4 h-4" />} label="Assinatura" value={formData.signature} onChange={(value) => handleBasicChange("signature", value)} />
        </div>
      </SectionCard>

      <SectionCard
        title={`Campos de ${getFileTypeLabel(formData.fileType)}`}
        description="Campos especificos mudam de acordo com o tipo de arquivo escolhido."
        icon={<Shield className="w-5 h-5" />}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {specificFields.map((field) => (
            <SpecificField
              key={field.key}
              label={field.label}
              value={formData.fileFields[field.key] || ""}
              placeholder={field.placeholder}
              multiline={field.multiline}
              onChange={(value) => handleFileFieldChange(field.key, value)}
            />
          ))}
        </div>
      </SectionCard>

      <SectionCard title="Oficiais envolvidos" description={`${formData.officers.length} oficiais vinculados a este arquivo.`} icon={<Users className="w-5 h-5" />}>
        <div className="flex flex-wrap gap-2 mb-4">
          {formData.officers.map((officer, index) => (
            <span key={`${officer}-${index}`} className="inline-flex items-center gap-2 px-3 py-1.5 bg-secondary border border-border text-foreground rounded-lg text-sm group">
              {officer}
              <button onClick={() => handleRemoveOfficer(index)} className="text-muted-foreground hover:text-destructive transition-colors" type="button">
                <Trash2 size={14} />
              </button>
            </span>
          ))}
          {formData.officers.length === 0 && <p className="text-sm text-muted-foreground">Nenhum oficial adicionado</p>}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={newOfficer}
            onChange={(event) => setNewOfficer(event.target.value)}
            placeholder="Nome do oficial"
            className="flex-1 px-4 py-2.5 bg-secondary border border-border rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault()
                handleAddOfficer()
              }
            }}
          />
          <button onClick={handleAddOfficer} className="px-4 py-2.5 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors" type="button">
            <Plus size={18} />
          </button>
        </div>
      </SectionCard>

      <SectionCard title="Pessoas envolvidas" description="Cadastre vitimas, suspeitos, testemunhas, oficiais, peritos e outros envolvidos." icon={<User className="w-5 h-5" />}>
        <div className="grid grid-cols-1 md:grid-cols-[180px_1fr_auto] gap-2 mb-4">
          <select value={newPersonRole} onChange={(event) => setNewPersonRole(event.target.value as PersonRole)} className="px-4 py-2.5 bg-secondary border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all">
            {personRoleOptions.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
          <input value={newPersonName} onChange={(event) => setNewPersonName(event.target.value)} placeholder="Nome da pessoa" className="px-4 py-2.5 bg-secondary border border-border rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all" />
          <button onClick={handleAddPerson} className="px-4 py-2.5 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors" type="button">Adicionar</button>
        </div>

        <div className="space-y-3">
          {formData.people.map((person, personIndex) => (
            <div key={person.id} className="p-4 bg-secondary/30 border border-border rounded-xl space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-[160px_1fr_120px_auto] gap-3">
                <select value={person.role} onChange={(event) => handleUpdatePerson(personIndex, "role", event.target.value as PersonRole)} className="px-3 py-2 bg-secondary border border-border rounded-lg text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all">
                  {personRoleOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
                <input value={person.name} onChange={(event) => handleUpdatePerson(personIndex, "name", event.target.value)} placeholder="Nome" className="px-3 py-2 bg-secondary border border-border rounded-lg text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all" />
                <input value={person.age} onChange={(event) => handleUpdatePerson(personIndex, "age", event.target.value)} placeholder="Idade" className="px-3 py-2 bg-secondary border border-border rounded-lg text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all" />
                <button onClick={() => handleRemovePerson(personIndex)} className="p-2 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors" type="button"><Trash2 size={16} /></button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input value={person.document} onChange={(event) => handleUpdatePerson(personIndex, "document", event.target.value)} placeholder="Documento" className="px-3 py-2 bg-secondary border border-border rounded-lg text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all" />
                <input value={person.phone} onChange={(event) => handleUpdatePerson(personIndex, "phone", event.target.value)} placeholder="Telefone" className="px-3 py-2 bg-secondary border border-border rounded-lg text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all" />
                <input value={person.address} onChange={(event) => handleUpdatePerson(personIndex, "address", event.target.value)} placeholder="Endereco" className="px-3 py-2 bg-secondary border border-border rounded-lg text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all" />
              </div>
              <textarea value={person.notes} onChange={(event) => handleUpdatePerson(personIndex, "notes", event.target.value)} placeholder="Observacoes da pessoa" rows={2} className="w-full px-3 py-2 bg-secondary border border-border rounded-lg text-foreground text-sm resize-y focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all" />
            </div>
          ))}
          {formData.people.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma pessoa cadastrada neste arquivo.</p>}
        </div>
      </SectionCard>

      <SectionCard title="Linha do tempo" description="Organize os acontecimentos principais em ordem narrativa/cronologica." icon={<Timer className="w-5 h-5" />}>
        <div className="flex justify-end mb-4">
          <button onClick={handleAddTimelineEvent} className="flex items-center gap-2 px-3 py-1.5 bg-primary text-primary-foreground rounded-lg text-sm hover:bg-primary/90 transition-colors" type="button">
            <Plus size={14} />
            Novo evento
          </button>
        </div>
        <div className="space-y-3">
          {formData.timeline.map((event, eventIndex) => (
            <div key={event.id} className="p-4 bg-secondary/30 border border-border rounded-xl space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-[120px_1fr_1fr_auto] gap-3">
                <input value={event.time} onChange={(inputEvent) => handleUpdateTimelineEvent(eventIndex, "time", inputEvent.target.value)} placeholder="Hora" className="px-3 py-2 bg-secondary border border-border rounded-lg text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all" />
                <input value={event.title} onChange={(inputEvent) => handleUpdateTimelineEvent(eventIndex, "title", inputEvent.target.value)} placeholder="Titulo do evento" className="px-3 py-2 bg-secondary border border-border rounded-lg text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all" />
                <input value={event.location} onChange={(inputEvent) => handleUpdateTimelineEvent(eventIndex, "location", inputEvent.target.value)} placeholder="Local" className="px-3 py-2 bg-secondary border border-border rounded-lg text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all" />
                <button onClick={() => handleRemoveTimelineEvent(eventIndex)} className="p-2 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors" type="button"><Trash2 size={16} /></button>
              </div>
              <textarea value={event.description} onChange={(inputEvent) => handleUpdateTimelineEvent(eventIndex, "description", inputEvent.target.value)} placeholder="Descricao do acontecimento" rows={2} className="w-full px-3 py-2 bg-secondary border border-border rounded-lg text-foreground text-sm resize-y focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all" />
            </div>
          ))}
          {formData.timeline.length === 0 && <p className="text-sm text-muted-foreground">Nenhum evento cadastrado.</p>}
        </div>
      </SectionCard>

      <SectionCard title="Paginas e evidencias" description="Evidencias agora possuem codigo, status, custodia, coleta e armazenamento." icon={<ImagePlus className="w-5 h-5" />}>
        <div className="flex justify-end mb-4">
          <button onClick={handleAddPage} className="flex items-center gap-2 px-3 py-1.5 bg-primary text-primary-foreground rounded-lg text-sm hover:bg-primary/90 transition-colors" type="button">
            <Plus size={14} />
            Nova pagina
          </button>
        </div>

        <div className="space-y-4">
          {formData.pages.map((page, pageIndex) => (
            <div key={page.id} className="border border-border rounded-xl overflow-hidden bg-secondary/30">
              <div className="flex items-center justify-between px-4 py-3 bg-secondary/50 border-b border-border">
                <h4 className="font-medium text-foreground">Pagina {pageIndex + 1}</h4>
                <div className="flex gap-2">
                  <button onClick={() => handleAddEvidence(pageIndex)} className="flex items-center gap-1.5 px-3 py-1.5 bg-card border border-border text-foreground rounded-lg text-sm hover:border-primary transition-colors" type="button">
                    <ImagePlus size={14} />
                    Evidencia
                  </button>
                  {formData.pages.length > 1 && (
                    <button onClick={() => handleRemovePage(pageIndex)} className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors" type="button">
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>

              <div className="p-4 space-y-3">
                {page.evidences.map((evidence, evidenceIndex) => (
                  <EvidenceEditor
                    key={evidence.id}
                    evidence={evidence}
                    onChange={(field, value) => handleUpdateEvidence(pageIndex, evidenceIndex, field, value)}
                    onRemove={() => handleRemoveEvidence(pageIndex, evidenceIndex)}
                  />
                ))}
                {page.evidences.length === 0 && (
                  <div className="text-center py-8">
                    <ImagePlus className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
                    <p className="text-sm text-muted-foreground">Nenhuma evidencia nesta pagina</p>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard title="Historico de alteracoes" description="Registro automatico das ultimas alteracoes salvas neste arquivo." icon={<Clock className="w-5 h-5" />}>
        <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
          {formData.history.map((entry) => (
            <div key={entry.id} className="p-3 bg-secondary/30 border border-border rounded-lg">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-1">
                <p className="font-semibold text-foreground">{entry.action}</p>
                <p className="text-xs text-muted-foreground">{new Date(entry.date).toLocaleString("pt-BR")}</p>
              </div>
              <p className="text-sm text-muted-foreground mt-1">{entry.detail}</p>
              <p className="text-xs text-primary mt-2">Responsavel: {entry.author}</p>
            </div>
          ))}
        </div>
      </SectionCard>

      <button onClick={handleSave} className={`w-full flex items-center justify-center gap-2 px-6 py-4 rounded-xl font-medium transition-all ${saved ? "bg-success text-white" : "bg-primary text-primary-foreground hover:bg-primary/90"}`} type="button">
        {saved ? (
          <>
            <CheckCircle size={20} />
            Salvo com sucesso!
          </>
        ) : (
          <>
            <Save size={20} />
            Validar e salvar alteracoes
          </>
        )}
      </button>

      <ConfirmDialog
        open={!!pendingDeletion}
        title={pendingDeletion?.title ?? "Confirmar remocao?"}
        description={pendingDeletion?.description ?? "Esta acao nao pode ser desfeita."}
        confirmLabel={pendingDeletion?.confirmLabel ?? "Remover"}
        destructive
        onCancel={() => setPendingDeletion(null)}
        onConfirm={() => {
          pendingDeletion?.onConfirm()
          setPendingDeletion(null)
        }}
      />
    </div>
  )
}

function EvidenceEditor({ evidence, onChange, onRemove }: { evidence: EvidenceData; onChange: <K extends keyof EvidenceData>(field: K, value: EvidenceData[K]) => void; onRemove: () => void }) {
  return (
    <div className="p-4 bg-card border border-border rounded-lg space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-xs text-primary">{evidence.code}</p>
          <p className="text-sm text-muted-foreground">{getEvidenceTypeLabel(evidence.type)} • {getEvidenceStatusLabel(evidence.status)}</p>
        </div>
        <button onClick={onRemove} className="p-2 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors" type="button">
          <Trash2 size={16} />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[1fr_160px_160px] gap-3">
        <input value={evidence.label} onChange={(event) => onChange("label", event.target.value)} placeholder="Titulo da evidencia" className="w-full px-3 py-2 bg-secondary border border-border rounded-lg text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all" />
        <select value={evidence.type} onChange={(event) => onChange("type", event.target.value as EvidenceType)} className="w-full px-3 py-2 bg-secondary border border-border rounded-lg text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all">
          {evidenceTypeOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        <select value={evidence.status} onChange={(event) => onChange("status", event.target.value as EvidenceStatus)} className="w-full px-3 py-2 bg-secondary border border-border rounded-lg text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all">
          {evidenceStatusOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <input value={evidence.code} onChange={(event) => onChange("code", event.target.value)} placeholder="Codigo da evidencia" className="px-3 py-2 bg-secondary border border-border rounded-lg text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all" />
        <input value={evidence.content} onChange={(event) => onChange("content", event.target.value)} placeholder={evidence.type === "link" ? "URL do link" : evidence.type === "text" ? "Texto ou referencia" : "URL, caminho ou referencia do anexo"} className="px-3 py-2 bg-secondary border border-border rounded-lg text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all" />
      </div>

      <textarea value={evidence.description} onChange={(event) => onChange("description", event.target.value)} placeholder="Descricao da evidencia" rows={2} className="w-full px-3 py-2 bg-secondary border border-border rounded-lg text-foreground text-sm resize-y focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all" />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <input value={evidence.collectionLocation} onChange={(event) => onChange("collectionLocation", event.target.value)} placeholder="Local de coleta" className="px-3 py-2 bg-secondary border border-border rounded-lg text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all" />
        <input value={evidence.collectedAt} onChange={(event) => onChange("collectedAt", event.target.value)} placeholder="Data/hora de coleta" className="px-3 py-2 bg-secondary border border-border rounded-lg text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all" />
        <input value={evidence.collectedBy} onChange={(event) => onChange("collectedBy", event.target.value)} placeholder="Responsavel pela coleta" className="px-3 py-2 bg-secondary border border-border rounded-lg text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all" />
        <input value={evidence.storageLocation} onChange={(event) => onChange("storageLocation", event.target.value)} placeholder="Local de armazenamento" className="px-3 py-2 bg-secondary border border-border rounded-lg text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all" />
      </div>

      <textarea value={evidence.chainOfCustody} onChange={(event) => onChange("chainOfCustody", event.target.value)} placeholder="Cadeia de custodia / movimentacoes" rows={2} className="w-full px-3 py-2 bg-secondary border border-border rounded-lg text-foreground text-sm resize-y focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all" />

      <EvidencePreview evidence={evidence} />
    </div>
  )
}

function EvidencePreview({ evidence }: { evidence: EvidenceData }) {
  if (!evidence.content) {
    return <div className="rounded-lg overflow-hidden bg-secondary flex items-center justify-center text-muted-foreground text-xs text-center px-2 py-6">Sem preview</div>
  }

  if (["text", "documento", "objeto", "audio", "video", "arma", "digital"].includes(evidence.type)) {
    return <div className="rounded-lg overflow-hidden bg-secondary p-3 text-xs text-muted-foreground break-words">{evidence.content}</div>
  }

  if (evidence.type === "link") {
    return <div className="rounded-lg overflow-hidden bg-secondary p-3 text-xs text-primary break-all">{evidence.content}</div>
  }

  return (
    <div className="w-full max-h-52 rounded-lg overflow-hidden bg-secondary flex items-center justify-center">
      <img src={evidence.content} alt={evidence.label} className="max-h-52 w-auto object-contain" />
    </div>
  )
}

function SectionCard({ title, description, icon, children }: { title: string; description?: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden">
      <div className="px-6 py-4 border-b border-border bg-gradient-to-r from-primary/10 via-primary/5 to-transparent">
        <div className="flex items-center gap-2">
          <span className="text-primary">{icon}</span>
          <h3 className="font-semibold text-foreground">{title}</h3>
        </div>
        {description && <p className="text-sm text-muted-foreground mt-1">{description}</p>}
      </div>
      <div className="p-6">{children}</div>
    </div>
  )
}

function SpecificField({ label, value, onChange, placeholder, multiline = false }: { label: string; value: string; onChange: (value: string) => void; placeholder?: string; multiline?: boolean }) {
  return (
    <label className={`space-y-2 ${multiline ? "md:col-span-2" : ""}`}>
      <span className="text-sm font-medium text-foreground">{label}</span>
      {multiline ? (
        <textarea value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} rows={3} className="w-full px-4 py-3 bg-secondary border border-border rounded-lg text-foreground placeholder:text-muted-foreground resize-y focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all" />
      ) : (
        <input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className="w-full px-4 py-2.5 bg-secondary border border-border rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all" />
      )}
    </label>
  )
}

function SelectField({ icon, label, value, onChange, options }: { icon: React.ReactNode; label: string; value: string; onChange: (value: string) => void; options: { value: string; label: string }[] }) {
  return (
    <div className="space-y-2">
      <label className="text-sm font-medium text-foreground flex items-center gap-2">
        <span className="text-primary">{icon}</span>
        {label}
      </label>
      <select value={value} onChange={(event) => onChange(event.target.value)} className="w-full px-4 py-2.5 bg-secondary border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all">
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </div>
  )
}

function InputField({ icon, label, value, onChange, readOnly = false, helper }: { icon: React.ReactNode; label: string; value: string; onChange: (value: string) => void; readOnly?: boolean; helper?: string }) {
  return (
    <div className="space-y-2">
      <label className="text-sm font-medium text-foreground flex items-center gap-2">
        <span className="text-primary">{icon}</span>
        {label}
      </label>
      <input type="text" value={value} readOnly={readOnly} onChange={(event) => onChange(event.target.value)} className={`w-full px-4 py-2.5 bg-secondary border border-border rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all ${readOnly ? "opacity-80 cursor-not-allowed" : ""}`} />
      {helper && <p className="text-xs text-muted-foreground">{helper}</p>}
    </div>
  )
}
