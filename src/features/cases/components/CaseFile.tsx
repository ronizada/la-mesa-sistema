"use client"

import type { CaseData, CasePerson, EvidenceData, TimelineEvent } from "@/features/cases/types/case"
import {
  getEvidenceStatusLabel,
  getEvidenceTypeLabel,
  getFileTypeLabel,
  getPersonRoleLabel,
} from "@/features/cases/lib/case-utils"
import { ChevronLeft, ChevronRight, ExternalLink, FileText, Image as ImageIcon } from "lucide-react"

interface CaseFileProps {
  caseData: CaseData
  currentPage: number
  onPageChange: (page: number) => void
}

type CaseDocumentPage =
  | { type: "intro"; description: string }
  | { type: "description"; description: string; part: number }
  | { type: "fields"; fields: Array<[string, string]>; part: number }
  | { type: "people"; people: CasePerson[]; part: number }
  | { type: "timeline"; timeline: TimelineEvent[]; part: number }
  | { type: "evidence"; evidence: EvidenceData; evidenceNumber: number; totalEvidences: number }

const INTRO_DESCRIPTION_CHUNK_SIZE = 1050
const DESCRIPTION_PAGE_CAPACITY = 1900

function getSmartCutIndex(text: string, preferredSize: number, minimumSize: number) {
  if (text.length <= preferredSize) {
    return text.length
  }

  const slice = text.slice(0, preferredSize)
  const paragraphBreak = slice.lastIndexOf("\n\n")
  const sentenceBreak = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf("! "), slice.lastIndexOf("? "))
  const softBreak = Math.max(slice.lastIndexOf("\n"), slice.lastIndexOf("; "), slice.lastIndexOf(", "), slice.lastIndexOf(" "))
  const bestBreak = Math.max(paragraphBreak, sentenceBreak, softBreak)

  if (bestBreak > minimumSize) {
    return bestBreak + 1
  }

  return preferredSize
}

function splitBalancedText(text: string, maxSize: number) {
  const normalizedText = text.trim()

  if (!normalizedText) {
    return []
  }

  const pageCount = Math.max(1, Math.ceil(normalizedText.length / maxSize))
  const targetSize = Math.ceil(normalizedText.length / pageCount)
  const chunks: string[] = []
  let remainingText = normalizedText

  while (remainingText.length > targetSize && chunks.length < pageCount - 1) {
    const cutIndex = getSmartCutIndex(remainingText, Math.min(targetSize, maxSize), Math.max(600, Math.floor(targetSize * 0.72)))
    chunks.push(remainingText.slice(0, cutIndex).trim())
    remainingText = remainingText.slice(cutIndex).trim()
  }

  if (remainingText) {
    chunks.push(remainingText)
  }

  return chunks
}


function chunkArray<T>(items: T[], size: number) {
  const chunks: T[][] = []

  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size))
  }

  return chunks
}

function splitDescription(description: string) {
  const normalizedDescription = description.trim()

  if (!normalizedDescription) {
    return [""]
  }

  if (normalizedDescription.length <= INTRO_DESCRIPTION_CHUNK_SIZE) {
    return [normalizedDescription]
  }

  const introCutIndex = getSmartCutIndex(normalizedDescription, INTRO_DESCRIPTION_CHUNK_SIZE, 760)
  const introChunk = normalizedDescription.slice(0, introCutIndex).trim()
  const remainingDescription = normalizedDescription.slice(introCutIndex).trim()
  const continuationChunks = splitBalancedText(remainingDescription, DESCRIPTION_PAGE_CAPACITY)

  return [introChunk, ...continuationChunks]
}

export function CaseFile({ caseData, currentPage, onPageChange }: CaseFileProps) {
  const evidences = caseData.pages.flatMap((page) => page.evidences)
  const descriptionParts = splitDescription(caseData.description)
  const specificFields = Object.entries(caseData.fileFields).filter((entry): entry is [string, string] => Boolean(entry[1]?.trim()))
  const fieldPages = chunkArray(specificFields, 8)
  const peoplePages = chunkArray(caseData.people, 6)
  const timelinePages = chunkArray(caseData.timeline, 7)
  const documentPages: CaseDocumentPage[] = [
    { type: "intro", description: descriptionParts[0] ?? "" },
    ...descriptionParts.slice(1).map((description, index) => ({
      type: "description" as const,
      description,
      part: index + 2,
    })),
    ...fieldPages.map((fields, index) => ({
      type: "fields" as const,
      fields,
      part: index + 1,
    })),
    ...peoplePages.map((people, index) => ({
      type: "people" as const,
      people,
      part: index + 1,
    })),
    ...timelinePages.map((timeline, index) => ({
      type: "timeline" as const,
      timeline,
      part: index + 1,
    })),
    ...evidences.map((evidence, index) => ({
      type: "evidence" as const,
      evidence,
      evidenceNumber: index + 1,
      totalEvidences: evidences.length,
    })),
  ]

  const totalPhysicalPages = Math.max(1, documentPages.length)
  const totalSpreads = Math.max(1, Math.ceil(totalPhysicalPages / 2))
  const safeCurrentPage = Math.min(currentPage, totalSpreads - 1)
  const leftPageIndex = safeCurrentPage * 2
  const rightPageIndex = leftPageIndex + 1
  const visibleLastPage = Math.min(rightPageIndex + 1, totalPhysicalPages)

  return (
    <div className="flex flex-col items-center py-8 overflow-x-auto">
      <div className="relative min-w-fit">
        <div className="absolute inset-0 bg-black/40 rounded-xl blur-xl transform translate-y-4 scale-95" />
        <div className="absolute inset-0 folder-texture rounded-xl transform -rotate-[0.5deg] translate-x-1 translate-y-1" />

        <div className="relative flex folder-texture rounded-xl folder-shadow overflow-hidden">
          <div className="absolute left-0 top-0 bottom-0 w-6 bg-gradient-to-r from-black/25 via-transparent to-transparent z-20 pointer-events-none" />
          <div className="folder-spine flex-shrink-0 z-10" />

          <div className="relative p-5 pl-3">
            <DocumentPage caseData={caseData} pageNumber={leftPageIndex + 1} totalPages={totalPhysicalPages} documentPage={documentPages[leftPageIndex]} />
          </div>

          <div className="w-3 bg-gradient-to-r from-black/15 via-black/25 to-black/15 flex-shrink-0" />

          <div className="relative p-5 pr-5">
            <DocumentPage caseData={caseData} pageNumber={rightPageIndex + 1} totalPages={totalPhysicalPages} documentPage={documentPages[rightPageIndex]} />
          </div>

          <div className="absolute right-0 top-0 bottom-0 w-6 bg-gradient-to-l from-black/25 via-transparent to-transparent z-20 pointer-events-none" />
        </div>
      </div>

      {totalSpreads > 1 && (
        <div className="flex items-center gap-4 mt-8 print:hidden">
          <button onClick={() => onPageChange(Math.max(0, safeCurrentPage - 1))} disabled={safeCurrentPage === 0} className="p-3 rounded-xl bg-card border border-border text-foreground disabled:opacity-30 hover:bg-secondary hover:border-primary/50 transition-all" type="button">
            <ChevronLeft size={20} />
          </button>
          <div className="bg-card border border-border px-5 py-2.5 rounded-xl">
            <span className="text-sm font-medium text-foreground">
              {leftPageIndex + 1 === visibleLastPage ? `Pagina ${leftPageIndex + 1} de ${totalPhysicalPages}` : `Paginas ${leftPageIndex + 1}-${visibleLastPage} de ${totalPhysicalPages}`}
            </span>
          </div>
          <button onClick={() => onPageChange(Math.min(totalSpreads - 1, safeCurrentPage + 1))} disabled={safeCurrentPage === totalSpreads - 1} className="p-3 rounded-xl bg-card border border-border text-foreground disabled:opacity-30 hover:bg-secondary hover:border-primary/50 transition-all" type="button">
            <ChevronRight size={20} />
          </button>
        </div>
      )}
    </div>
  )
}

interface DocumentPageProps {
  caseData: CaseData
  pageNumber: number
  totalPages: number
  documentPage?: CaseDocumentPage
}

function DocumentPage({ caseData, pageNumber, totalPages, documentPage }: DocumentPageProps) {
  if (!documentPage) {
    return (
      <div className="document-page official-report-page blank-report-page print:hidden w-[360px] md:w-[440px] h-[620px] md:h-[720px] bg-[#faf8f3] paper-texture-enhanced rounded paper-inset relative overflow-hidden opacity-80">
        <div className="h-full" />
      </div>
    )
  }

  const isLastPage = pageNumber === totalPages

  return (
    <div className="document-page official-report-page w-[360px] md:w-[440px] h-[620px] md:h-[720px] bg-[#faf8f3] paper-texture-enhanced rounded paper-inset relative overflow-hidden">
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
        <span className="confidential-stamp text-4xl md:text-5xl select-none">CONFIDENCIAL</span>
      </div>

      <div className="relative z-20 flex h-full flex-col p-5 text-stone-950">
        <ReportHeader caseData={caseData} />

        <div className="report-body flex-1 min-h-0 pt-4">
          {documentPage.type === "intro" && <CaseIntro caseData={caseData} description={documentPage.description} />}
          {documentPage.type === "description" && <DescriptionPage description={documentPage.description} part={documentPage.part} />}
          {documentPage.type === "fields" && <FieldsPage fields={documentPage.fields} part={documentPage.part} />}
          {documentPage.type === "people" && <PeoplePage people={documentPage.people} part={documentPage.part} />}
          {documentPage.type === "timeline" && <TimelinePage timeline={documentPage.timeline} part={documentPage.part} />}
          {documentPage.type === "evidence" && (
            <EvidencePage evidence={documentPage.evidence} evidenceNumber={documentPage.evidenceNumber} totalEvidences={documentPage.totalEvidences} compact={isLastPage} />
          )}
        </div>

        {isLastPage && <ReportFinalFooter caseData={caseData} />}

        <p className="text-center text-[10px] text-stone-950 pt-4 font-sans">Pagina {pageNumber} de {totalPages}</p>
      </div>
    </div>
  )
}

function ReportHeader({ caseData }: { caseData: CaseData }) {
  return (
    <header className="official-report-header">
      <div className="report-emblem" aria-hidden="true">
        <img src="/logo-la-mesa.png" alt="" className="report-emblem-logo" />
      </div>

      <div className="report-header-text">
        <h1>{caseData.department || "DEPARTAMENTO DE POLICIA - LA MESA"}</h1>
        <p className="report-header-division">Departamento de Investigacao Criminal</p>
        <p className="report-header-district">{caseData.district || "Distrito nao informado"}</p>
        <p className="report-header-number">Arquivo No. {caseData.caseNumber}</p>
      </div>
    </header>
  )
}

function CaseIntro({ caseData, description }: { caseData: CaseData; description: string }) {
  return (
    <div className="space-y-4">
      <section>
        <p className="report-section-title">Informacoes do Arquivo</p>
        <ReportInfoTable caseData={caseData} />
      </section>

      <section>
        <p className="report-section-title">Descricao do Arquivo</p>
        {description ? (
          <p className="case-report-description text-[10px] md:text-[11px] text-stone-950 leading-relaxed">{description}</p>
        ) : (
          <p className="text-[10px] md:text-[11px] text-stone-500 italic">Nenhuma descricao informada.</p>
        )}
      </section>

    </div>
  )
}

function DescriptionPage({ description, part }: { description: string; part: number }) {
  return (
    <section>
      <p className="report-section-title">Descricao do Arquivo - Continuacao {part}</p>
      <p className="case-report-description text-[10px] md:text-[11px] text-stone-950 leading-relaxed">{description}</p>
    </section>
  )
}

function ReportInfoTable({ caseData }: { caseData: CaseData }) {
  const primaryInfo = [
    { label: "Tipo", value: getFileTypeLabel(caseData.fileType) },
    { label: "Local", value: caseData.location || "-" },
    { label: "Data", value: caseData.date || "-" },
    { label: "Autor", value: caseData.author || "-" },
  ]

  return (
    <div className="official-case-panel text-stone-950">
      <div className="official-case-row official-case-row-primary">
        {primaryInfo.map((item) => <InfoCell key={item.label} label={item.label} value={item.value} />)}
      </div>
      <div className="official-case-row official-case-row-secondary">
        <InfoCell label="Titulo" value={caseData.title || "-"} />
        <InfoCell label="Investigado" value={caseData.suspect || "Desconhecido"} />
      </div>
      <div className="official-case-row official-case-row-full">
        <InfoCell label="Envolvidos" value={caseData.involved || "-"} />
      </div>
    </div>
  )
}

function InfoCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="official-case-cell">
      <p className="official-case-label">{label}</p>
      <p className="official-case-value">{value}</p>
    </div>
  )
}

function FieldsPage({ fields, part }: { fields: Array<[string, string]>; part: number }) {
  return (
    <section>
      <p className="report-section-title">Dados Especificos{part > 1 ? ` - Parte ${part}` : ""}</p>
      <div className="grid grid-cols-2 gap-1.5">
        {fields.map(([key, value]) => (
          <InfoCell key={key} label={key.replace(/([A-Z])/g, " $1")} value={value} />
        ))}
      </div>
    </section>
  )
}

function PeoplePage({ people, part }: { people: CasePerson[]; part: number }) {
  return (
    <section>
      <p className="report-section-title">Pessoas Envolvidas{part > 1 ? ` - Parte ${part}` : ""}</p>
      <div className="space-y-2">
        {people.map((person) => (
          <div key={person.id} className="border border-stone-950/70 p-2 bg-white/30">
            <div className="flex justify-between gap-2">
              <p className="text-[10px] font-black uppercase">{person.name || "Nome nao informado"}</p>
              <p className="text-[8px] font-mono uppercase">{getPersonRoleLabel(person.role)}</p>
            </div>
            <p className="text-[8px] mt-1">Documento: {person.document || "-"} • Idade: {person.age || "-"} • Telefone: {person.phone || "-"}</p>
            <p className="text-[8px] mt-1">Endereco: {person.address || "-"}</p>
            {person.notes && <p className="text-[8px] mt-1 leading-relaxed">Obs: {person.notes}</p>}
          </div>
        ))}
      </div>
    </section>
  )
}

function TimelinePage({ timeline, part }: { timeline: TimelineEvent[]; part: number }) {
  return (
    <section>
      <p className="report-section-title">Linha do Tempo{part > 1 ? ` - Parte ${part}` : ""}</p>
      <div className="space-y-2">
        {timeline.map((event) => (
          <div key={event.id} className="grid grid-cols-[58px_1fr] gap-2 border-b border-stone-950/40 pb-2">
            <p className="font-mono text-[9px] font-black">{event.time || "--:--"}</p>
            <div>
              <p className="text-[10px] font-black uppercase">{event.title}</p>
              <p className="text-[8px] font-semibold">{event.location || "Local nao informado"}</p>
              <p className="text-[8px] leading-relaxed mt-1">{event.description || "Sem descricao."}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

function ReportFinalFooter({ caseData }: { caseData: CaseData }) {
  return (
    <footer className="official-final-footer mt-4 text-stone-950">
      <div className="official-approval-row">
        <div>
          <p className="text-[8px] font-black uppercase leading-none">Aprovado por</p>
          <p className="text-[9px] font-mono uppercase">Undersheriff{caseData.approvedBy ? `, ${caseData.approvedBy}` : ""}</p>
        </div>
        <p className="handwritten text-[20px] leading-none text-stone-950">{caseData.approvedBy || caseData.signature || "________________"}</p>
      </div>

      <div className="official-signature-grid">
        <div className="official-officers-box">
          <p className="text-[8px] font-black uppercase">Oficiais Envolvidos</p>
          <p className="mt-3 text-[10px] leading-relaxed">{caseData.officers.join(", ") || "Nenhum oficial listado"}</p>
        </div>
        <div className="official-signature-box">
          <div className="border-b border-stone-950 w-40 mb-2" />
          <p className="handwritten text-[18px] leading-none text-stone-950">{caseData.signature || caseData.author || "Assinatura"}</p>
          <div className="official-seal official-seal-image" aria-hidden="true">
            <img src="/logo-la-mesa.png" alt="" className="official-seal-logo" />
          </div>
        </div>
      </div>
    </footer>
  )
}

function EvidencePage({ evidence, evidenceNumber, totalEvidences, compact = false }: { evidence: EvidenceData; evidenceNumber: number; totalEvidences: number; compact?: boolean }) {
  return (
    <section className="evidence-report-section">
      <p className="report-section-title">Evidencias Anexadas</p>
      <div className="evidence-report-meta">
        <span>{evidence.code || `Evidencia ${String(evidenceNumber).padStart(2, "0")}`}</span>
        <span>{String(evidenceNumber).padStart(2, "0")} de {String(totalEvidences).padStart(2, "0")}</span>
      </div>

      <div className="grid grid-cols-2 gap-1.5 mb-3">
        <InfoCell label="Tipo" value={getEvidenceTypeLabel(evidence.type)} />
        <InfoCell label="Status" value={getEvidenceStatusLabel(evidence.status)} />
        <InfoCell label="Coleta" value={evidence.collectedAt || "-"} />
        <InfoCell label="Responsavel" value={evidence.collectedBy || "-"} />
      </div>

      <div className="relative mt-2">
        <EvidenceContent evidence={evidence} compact={compact} />
        <div className="mt-3 text-center">
          <p className="text-xs text-stone-700 font-semibold">{evidence.label}</p>
          {evidence.description && <p className="text-[9px] text-stone-600 mt-1 leading-relaxed">{evidence.description}</p>}
          {(evidence.collectionLocation || evidence.storageLocation) && (
            <p className="text-[8px] text-stone-500 mt-1">Coleta: {evidence.collectionLocation || "-"} • Guarda: {evidence.storageLocation || "-"}</p>
          )}
        </div>
      </div>
    </section>
  )
}

function EvidenceContent({ evidence, compact = false }: { evidence: EvidenceData; compact?: boolean }) {
  if (!evidence.content) {
    return (
      <div className="mx-auto max-w-full">
        <div className="bg-stone-800 rounded-lg p-2 shadow-xl border border-stone-600 inline-block">
          <div className={`w-[300px] md:w-[380px] ${compact ? "h-[150px] md:h-[185px]" : "h-[210px] md:h-[250px]"} rounded overflow-hidden bg-stone-900 flex items-center justify-center`}>
            <ImageIcon className="text-stone-500" size={40} />
          </div>
        </div>
      </div>
    )
  }

  if (evidence.type === "link") {
    return (
      <div className="mx-auto max-w-full">
        <div className="bg-stone-800 rounded-lg p-2 shadow-xl border border-stone-600 inline-block">
          <div className={`w-[300px] md:w-[380px] ${compact ? "min-h-[110px] md:min-h-[130px]" : "min-h-[140px] md:min-h-[160px]"} rounded overflow-hidden bg-stone-900 flex flex-col items-center justify-center p-6 text-center`}>
            <ExternalLink className="text-stone-400 mb-3" size={32} />
            <p className="text-xs text-primary break-all leading-relaxed">{evidence.content}</p>
          </div>
        </div>
      </div>
    )
  }

  if (["text", "documento", "objeto", "audio", "video", "arma", "digital"].includes(evidence.type)) {
    return (
      <div className="mx-auto max-w-full">
        <div className="bg-stone-800 rounded-lg p-2 shadow-xl border border-stone-600 inline-block">
          <div className={`w-[300px] md:w-[380px] ${compact ? "min-h-[130px] md:min-h-[150px]" : "min-h-[160px] md:min-h-[200px]"} rounded overflow-hidden bg-[#faf8f3] p-5 text-left overflow-hidden`}>
            <FileText className="text-stone-500 mb-3" size={28} />
            <p className="text-xs text-stone-700 leading-relaxed whitespace-pre-wrap">{evidence.content}</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-full">
      <div className="bg-stone-800 rounded-lg p-2 shadow-xl border border-stone-600 inline-block">
        <div className="relative rounded overflow-hidden bg-stone-900">
          <img src={evidence.content} alt={evidence.label} className={`max-w-[300px] md:max-w-[380px] ${compact ? "max-h-[170px] md:max-h-[210px]" : "max-h-[230px] md:max-h-[270px]"} w-auto h-auto object-contain`} style={{ display: "block" }} />
        </div>
      </div>
    </div>
  )
}
