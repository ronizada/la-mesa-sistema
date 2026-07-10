export type EvidenceType =
  | "screenshot"
  | "image"
  | "link"
  | "text"
  | "documento"
  | "objeto"
  | "audio"
  | "video"
  | "arma"
  | "digital"

export type EvidenceStatus = "pendente" | "armazenada" | "em_analise" | "analisada" | "descartada"

export type CaseFileType =
  | "relatorio"
  | "relatorio_ocorrencia"
  | "relatorio_investigativo"
  | "depoimento"
  | "laudo"
  | "evidencia"
  | "registro_evidencia"
  | "mandado"
  | "anotacao"
  | "relatorio_final"
  | "ficha_suspeito"
  | "ficha_vitima"
  | "ficha_testemunha"
  | "outro"

export type CaseFolderStatus =
  | "aberto"
  | "em_andamento"
  | "aguardando_revisao"
  | "concluido"
  | "arquivado"
  | "suspenso"
  | "urgente"

export type PersonRole = "vitima" | "suspeito" | "testemunha" | "oficial" | "perito" | "outro"

export interface CasePerson {
  id: string
  role: PersonRole
  name: string
  age: string
  document: string
  phone: string
  address: string
  notes: string
  createdAt: string
  updatedAt: string
}

export interface TimelineEvent {
  id: string
  time: string
  title: string
  location: string
  description: string
  createdAt: string
  updatedAt: string
}

export interface CaseHistoryEntry {
  id: string
  date: string
  author: string
  action: string
  detail: string
}

export interface EvidenceData {
  id: string
  code: string
  type: EvidenceType
  status: EvidenceStatus
  content: string
  label: string
  description: string
  collectionLocation: string
  collectedAt: string
  collectedBy: string
  storageLocation: string
  chainOfCustody: string
  createdAt: string
  updatedAt: string
}

export interface PageData {
  id: string
  evidences: EvidenceData[]
}

/**
 * Representa um arquivo/documento dentro de uma pasta de caso.
 * Mantivemos o nome CaseData para reaproveitar os componentes antigos
 * sem precisar reescrever toda a tela de relatorio/evidencias/edicao.
 */
export interface CaseData {
  id: string
  caseNumber: string
  fileType: CaseFileType
  department: string
  district: string
  date: string
  location: string
  period: string
  author: string
  title: string
  suspect: string
  involved: string
  description: string
  approvedBy: string
  officers: string[]
  signature: string
  fileFields: Record<string, string>
  people: CasePerson[]
  timeline: TimelineEvent[]
  history: CaseHistoryEntry[]
  pages: PageData[]
  createdAt: string
  updatedAt: string
}

export interface CaseFolderData {
  id: string
  folderNumber: string
  title: string
  description: string
  status: CaseFolderStatus
  passwordHash: string
  files: CaseData[]
  createdAt: string
  updatedAt: string
}
