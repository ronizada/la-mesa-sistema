import type {
  CaseData,
  CaseFileType,
  CaseFolderData,
  CaseFolderStatus,
  CaseHistoryEntry,
  CasePerson,
  EvidenceData,
  EvidenceStatus,
  EvidenceType,
  PageData,
  PersonRole,
  TimelineEvent,
} from "@/features/cases/types/case"

export const folderStatusOptions: Array<{ value: CaseFolderStatus; label: string }> = [
  { value: "aberto", label: "Aberto" },
  { value: "em_andamento", label: "Em investigacao" },
  { value: "aguardando_revisao", label: "Aguardando revisao" },
  { value: "urgente", label: "Urgente" },
  { value: "suspenso", label: "Suspenso" },
  { value: "concluido", label: "Concluido" },
  { value: "arquivado", label: "Arquivado" },
]

const folderStatusTransitions: Record<CaseFolderStatus, CaseFolderStatus[]> = {
  aberto: ["em_andamento", "urgente", "suspenso"],
  em_andamento: ["aguardando_revisao", "urgente", "suspenso"],
  urgente: ["em_andamento", "aguardando_revisao", "suspenso"],
  suspenso: ["em_andamento", "arquivado"],
  aguardando_revisao: ["em_andamento", "concluido", "arquivado"],
  concluido: ["arquivado", "em_andamento"],
  arquivado: ["em_andamento"],
}

export function canTransitionFolderStatus(from: CaseFolderStatus, to: CaseFolderStatus) {
  return from === to || folderStatusTransitions[from]?.includes(to)
}

export function getAvailableFolderStatusOptions(currentStatus: CaseFolderStatus) {
  const allowedStatuses = new Set<CaseFolderStatus>([currentStatus, ...(folderStatusTransitions[currentStatus] ?? [])])

  return folderStatusOptions.filter((option) => allowedStatuses.has(option.value))
}

export const caseFileTypeOptions: Array<{ value: CaseFileType; label: string; prefix: string }> = [
  { value: "relatorio", label: "Relatorio", prefix: "REL" },
  { value: "relatorio_ocorrencia", label: "Relatorio de Ocorrencia", prefix: "ROC" },
  { value: "relatorio_investigativo", label: "Relatorio Investigativo", prefix: "RIN" },
  { value: "depoimento", label: "Depoimento", prefix: "DEP" },
  { value: "laudo", label: "Laudo Pericial", prefix: "LAU" },
  { value: "evidencia", label: "Registro de Evidencias", prefix: "REG" },
  { value: "registro_evidencia", label: "Registro de Evidencia", prefix: "REG" },
  { value: "mandado", label: "Mandado / Ordem", prefix: "ORD" },
  { value: "anotacao", label: "Anotacao Interna", prefix: "ANO" },
  { value: "relatorio_final", label: "Relatorio Final", prefix: "FIN" },
  { value: "ficha_suspeito", label: "Ficha de Suspeito", prefix: "SUS" },
  { value: "ficha_vitima", label: "Ficha de Vitima", prefix: "VIT" },
  { value: "ficha_testemunha", label: "Ficha de Testemunha", prefix: "TES" },
  { value: "outro", label: "Outro Documento", prefix: "DOC" },
]

export const evidenceTypeOptions: Array<{ value: EvidenceType; label: string }> = [
  { value: "screenshot", label: "Screenshot" },
  { value: "image", label: "Imagem" },
  { value: "link", label: "Link" },
  { value: "text", label: "Texto" },
  { value: "documento", label: "Documento" },
  { value: "objeto", label: "Objeto" },
  { value: "audio", label: "Audio" },
  { value: "video", label: "Video" },
  { value: "arma", label: "Arma" },
  { value: "digital", label: "Digital" },
]

export const evidenceStatusOptions: Array<{ value: EvidenceStatus; label: string }> = [
  { value: "pendente", label: "Pendente" },
  { value: "armazenada", label: "Armazenada" },
  { value: "em_analise", label: "Em analise" },
  { value: "analisada", label: "Analisada" },
  { value: "descartada", label: "Descartada" },
]

export const personRoleOptions: Array<{ value: PersonRole; label: string }> = [
  { value: "vitima", label: "Vitima" },
  { value: "suspeito", label: "Suspeito" },
  { value: "testemunha", label: "Testemunha" },
  { value: "oficial", label: "Oficial" },
  { value: "perito", label: "Perito" },
  { value: "outro", label: "Outro" },
]

export function getStatusLabel(status: CaseFolderStatus) {
  return folderStatusOptions.find((option) => option.value === status)?.label ?? "Aberto"
}

export function getFileTypeLabel(fileType: CaseFileType) {
  return caseFileTypeOptions.find((option) => option.value === fileType)?.label ?? "Documento"
}

export function getEvidenceTypeLabel(type: EvidenceType) {
  return evidenceTypeOptions.find((option) => option.value === type)?.label ?? "Evidencia"
}

export function getEvidenceStatusLabel(status: EvidenceStatus) {
  return evidenceStatusOptions.find((option) => option.value === status)?.label ?? "Pendente"
}

export function getPersonRoleLabel(role: PersonRole) {
  return personRoleOptions.find((option) => option.value === role)?.label ?? "Pessoa"
}

export function createPasswordHash(password: string) {
  const normalizedPassword = password.trim()

  if (!normalizedPassword) {
    return ""
  }

  let hash = 2166136261

  for (let index = 0; index < normalizedPassword.length; index += 1) {
    hash ^= normalizedPassword.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }

  return `lm-${normalizedPassword.length}-${(hash >>> 0).toString(16).padStart(8, "0")}`
}

export function isFolderProtected(folder: Pick<CaseFolderData, "passwordHash"> | null | undefined) {
  return Boolean(folder?.passwordHash?.trim())
}

export function createId(prefix = "id") {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID()}`
  }

  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export function getTodayPtBr() {
  return new Date().toLocaleDateString("pt-BR")
}

function getCurrentYear() {
  return new Date().getFullYear()
}

function extractSequence(value: string) {
  const match = value.match(/(\d{4,})$/)
  return match ? Number.parseInt(match[1], 10) : 0
}

function getHighestOfficialSequence(values: string[], prefix: string) {
  return values.reduce((highest, value) => {
    if (!value.includes(prefix)) {
      return highest
    }

    const parsedNumber = extractSequence(value)

    if (Number.isNaN(parsedNumber)) {
      return highest
    }

    return Math.max(highest, parsedNumber)
  }, 0)
}

export function getNextFolderNumber(folders: CaseFolderData[] = []) {
  const year = getCurrentYear()
  const prefix = `LM-INV-${year}-`
  const highestNumber = getHighestOfficialSequence(
    folders.map((folder) => folder.folderNumber),
    prefix,
  )

  return `${prefix}${String(highestNumber + 1).padStart(4, "0")}`
}

function getFilePrefix(fileType: CaseFileType) {
  return caseFileTypeOptions.find((option) => option.value === fileType)?.prefix ?? "DOC"
}

export function getNextCaseNumber(files: CaseData[] = [], fileType: CaseFileType = "relatorio") {
  const year = getCurrentYear()
  const prefix = `LM-${getFilePrefix(fileType)}-${year}-`
  const highestNumber = getHighestOfficialSequence(
    files.map((file) => file.caseNumber),
    prefix,
  )

  return `${prefix}${String(highestNumber + 1).padStart(4, "0")}`
}

export function getNextEvidenceCode(filesOrEvidences: CaseData[] | EvidenceData[] = []) {
  const evidences = filesOrEvidences.flatMap((item) => {
    if ("pages" in item) {
      return item.pages.flatMap((page) => page.evidences)
    }

    return item
  })
  const year = getCurrentYear()
  const prefix = `LM-EVI-${year}-`
  const highestNumber = getHighestOfficialSequence(
    evidences.map((evidence) => evidence.code || ""),
    prefix,
  )

  return `${prefix}${String(highestNumber + 1).padStart(4, "0")}`
}

export function createHistoryEntry(action: string, detail: string, author = "Sistema"): CaseHistoryEntry {
  return {
    id: createId("history"),
    date: new Date().toISOString(),
    author: author.trim() || "Sistema",
    action,
    detail,
  }
}

export function createPerson(role: PersonRole = "testemunha"): CasePerson {
  const now = new Date().toISOString()

  return {
    id: createId("person"),
    role,
    name: "",
    age: "",
    document: "",
    phone: "",
    address: "",
    notes: "",
    createdAt: now,
    updatedAt: now,
  }
}

export function createTimelineEvent(): TimelineEvent {
  const now = new Date().toISOString()

  return {
    id: createId("timeline"),
    time: "",
    title: "Novo evento",
    location: "",
    description: "",
    createdAt: now,
    updatedAt: now,
  }
}

export function createEvidence(type: EvidenceType = "screenshot", code = ""): EvidenceData {
  const now = new Date().toISOString()

  return {
    id: createId("evidence"),
    code: code || `LM-EVI-${getCurrentYear()}-0001`,
    type,
    status: "pendente",
    content: "",
    label: "Nova Evidencia",
    description: "",
    collectionLocation: "",
    collectedAt: getTodayPtBr(),
    collectedBy: "",
    storageLocation: "",
    chainOfCustody: "",
    createdAt: now,
    updatedAt: now,
  }
}

export function createPage(): PageData {
  return {
    id: createId("page"),
    evidences: [],
  }
}

function getDefaultTitle(fileType: CaseFileType, title: string) {
  if (title.trim()) {
    return title.trim()
  }

  return getFileTypeLabel(fileType)
}

export function createCaseFile(caseNumber = "LM-REL-2026-0001", title = "Novo Arquivo", fileType: CaseFileType = "relatorio"): CaseData {
  const now = new Date().toISOString()
  const finalTitle = getDefaultTitle(fileType, title)

  return {
    id: createId("file"),
    caseNumber,
    fileType,
    department: "DEPARTAMENTO DE POLICIA - LA MESA",
    district: "Distrito de La Mesa",
    date: getTodayPtBr(),
    location: "",
    period: "",
    author: "",
    title: finalTitle,
    suspect: "",
    involved: "",
    description: "",
    approvedBy: "",
    officers: [],
    signature: "",
    fileFields: {},
    people: [],
    timeline: [],
    history: [createHistoryEntry("Arquivo criado", `Arquivo ${caseNumber} criado como ${getFileTypeLabel(fileType)}.`)],
    pages: [createPage()],
    createdAt: now,
    updatedAt: now,
  }
}

export function createCaseFolder(title = "Nova Pasta de Caso", folderNumber = "LM-INV-2026-0001", passwordHash = ""): CaseFolderData {
  const now = new Date().toISOString()

  return {
    id: createId("folder"),
    folderNumber,
    title,
    description: "",
    status: "aberto",
    passwordHash,
    files: [],
    createdAt: now,
    updatedAt: now,
  }
}

export const defaultCaseData: CaseData = (() => {
  const now = new Date().toISOString()

  return {
    id: "file-demo-1345",
    caseNumber: `LM-REL-${getCurrentYear()}-0001`,
    fileType: "relatorio_investigativo",
    department: "DEPARTAMENTO DE POLICIA - LA MESA",
    district: "Distrito de La Mesa",
    date: getTodayPtBr(),
    location: "Sandy Shores",
    period: "Noturno",
    author: "Ryan Christian",
    title: "Relatorio inicial",
    suspect: "umbramortem",
    involved: "umbramortem; testemunhas digitais; oficiais de apoio",
    description:
      "Investigacao de atividade suspeita em redes sociais. O suspeito foi flagrado postando conteudo relacionado a atividades ilegais.",
    approvedBy: "Ana Stakovisk",
    officers: ["Ryan C.", "Misael M.", "Clark R.", "Maida O.", "Raphael K.", "Satt K."],
    signature: "Ryan Christian",
    fileFields: {
      metodoInvestigativo: "Analise de conteudo publico e verificacao de registros digitais.",
      conclusaoPreliminar: "Material anexado para continuidade da investigacao.",
    },
    people: [
      {
        id: "person-demo-1",
        role: "suspeito",
        name: "umbramortem",
        age: "",
        document: "",
        phone: "",
        address: "",
        notes: "Perfil monitorado por atividade suspeita.",
        createdAt: now,
        updatedAt: now,
      },
    ],
    timeline: [
      {
        id: "timeline-demo-1",
        time: "22:15",
        title: "Postagem identificada",
        location: "Rede social",
        description: "Conteudo suspeito foi registrado e anexado ao arquivo.",
        createdAt: now,
        updatedAt: now,
      },
    ],
    history: [
      createHistoryEntry("Arquivo criado", "Relatorio inicial criado para demonstracao.", "Sistema"),
      createHistoryEntry("Evidencia anexada", "Duas evidencias digitais foram vinculadas ao arquivo.", "Sistema"),
    ],
    pages: [
      {
        id: "page-demo-1",
        evidences: [
          {
            id: "evidence-demo-1",
            code: `LM-EVI-${getCurrentYear()}-0001`,
            type: "screenshot",
            status: "armazenada",
            content:
              "https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-MTEwp7VgrR1LuWY8OTBDM693inW9sN.png",
            label: "Perfil Social Media",
            description: "Captura do perfil vinculado ao investigado.",
            collectionLocation: "Rede social",
            collectedAt: getTodayPtBr(),
            collectedBy: "Ryan C.",
            storageLocation: "Arquivo digital interno",
            chainOfCustody: "Coletado por Ryan C. e anexado ao relatorio inicial.",
            createdAt: now,
            updatedAt: now,
          },
          {
            id: "evidence-demo-2",
            code: `LM-EVI-${getCurrentYear()}-0002`,
            type: "screenshot",
            status: "armazenada",
            content:
              "https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-aeNUSeppaRNIK8qlFuKDyjdSczfVp1.png",
            label: "Postagens do Suspeito",
            description: "Captura de postagens relacionadas ao caso.",
            collectionLocation: "Rede social",
            collectedAt: getTodayPtBr(),
            collectedBy: "Ryan C.",
            storageLocation: "Arquivo digital interno",
            chainOfCustody: "Coletado por Ryan C. e anexado ao relatorio inicial.",
            createdAt: now,
            updatedAt: now,
          },
        ],
      },
    ],
    createdAt: now,
    updatedAt: now,
  }
})()

export const defaultCaseFolder: CaseFolderData = (() => {
  const now = new Date().toISOString()

  return {
    id: "folder-demo-assassinato-will",
    folderNumber: `LM-INV-${getCurrentYear()}-0001`,
    title: "Caso do Assassino Will",
    description: "Pasta principal com documentos, evidencias e relatorios vinculados ao caso.",
    status: "em_andamento",
    passwordHash: "",
    files: [defaultCaseData],
    createdAt: now,
    updatedAt: now,
  }
})()

function normalizeEvidence(rawEvidence: Partial<EvidenceData>, evidenceIndex: number): EvidenceData {
  const now = new Date().toISOString()

  return {
    id: rawEvidence.id || createId(`evidence-${evidenceIndex + 1}`),
    code: rawEvidence.code || `LM-EVI-${getCurrentYear()}-${String(evidenceIndex + 1).padStart(4, "0")}`,
    type: rawEvidence.type || "screenshot",
    status: rawEvidence.status || "pendente",
    content: rawEvidence.content || "",
    label: rawEvidence.label || `Evidencia ${evidenceIndex + 1}`,
    description: rawEvidence.description || "",
    collectionLocation: rawEvidence.collectionLocation || "",
    collectedAt: rawEvidence.collectedAt || rawEvidence.createdAt || getTodayPtBr(),
    collectedBy: rawEvidence.collectedBy || "",
    storageLocation: rawEvidence.storageLocation || "",
    chainOfCustody: rawEvidence.chainOfCustody || "",
    createdAt: rawEvidence.createdAt || now,
    updatedAt: rawEvidence.updatedAt || now,
  }
}

function normalizePerson(rawPerson: Partial<CasePerson>, personIndex: number): CasePerson {
  const now = new Date().toISOString()

  return {
    id: rawPerson.id || createId(`person-${personIndex + 1}`),
    role: rawPerson.role || "outro",
    name: rawPerson.name || "",
    age: rawPerson.age || "",
    document: rawPerson.document || "",
    phone: rawPerson.phone || "",
    address: rawPerson.address || "",
    notes: rawPerson.notes || "",
    createdAt: rawPerson.createdAt || now,
    updatedAt: rawPerson.updatedAt || now,
  }
}

function normalizeTimelineEvent(rawEvent: Partial<TimelineEvent>, eventIndex: number): TimelineEvent {
  const now = new Date().toISOString()

  return {
    id: rawEvent.id || createId(`timeline-${eventIndex + 1}`),
    time: rawEvent.time || "",
    title: rawEvent.title || `Evento ${eventIndex + 1}`,
    location: rawEvent.location || "",
    description: rawEvent.description || "",
    createdAt: rawEvent.createdAt || now,
    updatedAt: rawEvent.updatedAt || now,
  }
}

function normalizeHistoryEntry(rawEntry: Partial<CaseHistoryEntry>, entryIndex: number): CaseHistoryEntry {
  return {
    id: rawEntry.id || createId(`history-${entryIndex + 1}`),
    date: rawEntry.date || new Date().toISOString(),
    author: rawEntry.author || "Sistema",
    action: rawEntry.action || "Registro",
    detail: rawEntry.detail || "Alteracao registrada.",
  }
}

export function normalizeCase(rawCase: Partial<CaseData>): CaseData {
  const now = new Date().toISOString()
  const fallback = createCaseFile(rawCase.caseNumber || `LM-REL-${getCurrentYear()}-0001`, rawCase.title || "Arquivo sem titulo")

  return {
    id: rawCase.id || createId("file"),
    caseNumber: rawCase.caseNumber || fallback.caseNumber,
    fileType: rawCase.fileType || "relatorio",
    department: rawCase.department || fallback.department,
    district: rawCase.district || fallback.district,
    date: rawCase.date || getTodayPtBr(),
    location: rawCase.location || "",
    period: rawCase.period || "",
    author: rawCase.author || "",
    title: rawCase.title || "Arquivo sem titulo",
    suspect: rawCase.suspect || "",
    involved: rawCase.involved || "",
    description: rawCase.description || "",
    approvedBy: rawCase.approvedBy || "",
    officers: Array.isArray(rawCase.officers) ? rawCase.officers : [],
    signature: rawCase.signature || "",
    fileFields: rawCase.fileFields && typeof rawCase.fileFields === "object" ? rawCase.fileFields : {},
    people: Array.isArray(rawCase.people)
      ? rawCase.people.map((person, personIndex) => normalizePerson(person, personIndex))
      : [],
    timeline: Array.isArray(rawCase.timeline)
      ? rawCase.timeline.map((event, eventIndex) => normalizeTimelineEvent(event, eventIndex))
      : [],
    history: Array.isArray(rawCase.history) && rawCase.history.length > 0
      ? rawCase.history.map((entry, entryIndex) => normalizeHistoryEntry(entry, entryIndex))
      : [createHistoryEntry("Arquivo migrado", "Arquivo normalizado pela versao atual do sistema.")],
    pages:
      Array.isArray(rawCase.pages) && rawCase.pages.length > 0
        ? rawCase.pages.map((page, pageIndex) => ({
            id: page.id || createId(`page-${pageIndex + 1}`),
            evidences: Array.isArray(page.evidences)
              ? page.evidences.map((evidence, evidenceIndex) => normalizeEvidence(evidence, evidenceIndex))
              : [],
          }))
        : [createPage()],
    createdAt: rawCase.createdAt || now,
    updatedAt: rawCase.updatedAt || now,
  }
}

export function normalizeFolder(rawFolder: Partial<CaseFolderData>): CaseFolderData {
  const now = new Date().toISOString()

  return {
    id: rawFolder.id || createId("folder"),
    folderNumber: rawFolder.folderNumber || `LM-INV-${getCurrentYear()}-0001`,
    title: rawFolder.title || "Pasta sem titulo",
    description: rawFolder.description || "",
    status: (rawFolder.status as CaseFolderStatus) || "aberto",
    passwordHash: rawFolder.passwordHash || "",
    files: Array.isArray(rawFolder.files) ? rawFolder.files.map((file) => normalizeCase(file)) : [],
    createdAt: rawFolder.createdAt || now,
    updatedAt: rawFolder.updatedAt || now,
  }
}
