"use client"

import type { CaseData, EvidenceData } from "@/features/cases/types/case"
import { getEvidenceStatusLabel, getEvidenceTypeLabel } from "@/features/cases/lib/case-utils"
import { FileText, Image as ImageIcon, Link, Pin } from "lucide-react"

interface EvidenceBoardProps {
  caseData: CaseData
  searchQuery?: string
}

const rotationPattern = [-3, 2, -2, 3, -1, 1]
const tapeRotationPattern = [2, -1, 1, -2, 3, -3]

function normalizeText(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
}

function evidenceMatchesSearch(evidence: EvidenceData, searchQuery: string) {
  const normalizedSearch = normalizeText(searchQuery.trim())

  if (!normalizedSearch) {
    return true
  }

  const searchableText = normalizeText([
    evidence.code,
    evidence.label,
    evidence.description,
    evidence.content,
    evidence.collectedBy,
    evidence.collectionLocation,
    evidence.storageLocation,
    evidence.chainOfCustody,
    getEvidenceTypeLabel(evidence.type),
    getEvidenceStatusLabel(evidence.status),
  ].join(" "))

  return searchableText.includes(normalizedSearch)
}

export function EvidenceBoard({ caseData, searchQuery = "" }: EvidenceBoardProps) {
  const allEvidences = caseData.pages.flatMap((page) => page.evidences)
  const filteredEvidences = allEvidences.filter((evidence) => evidenceMatchesSearch(evidence, searchQuery))
  const hasSearch = Boolean(searchQuery.trim())

  return (
    <div className="relative min-h-[600px] rounded-2xl p-8 overflow-hidden cork-texture shadow-2xl border border-amber-900/30">
      {/* Board frame effect */}
      <div className="absolute inset-0 border-8 border-amber-900/40 rounded-2xl pointer-events-none" />
      <div className="absolute inset-2 border border-amber-700/20 rounded-xl pointer-events-none" />

      {/* Title Card */}
      <div className="text-center mb-10 relative z-10">
        <div className="inline-block relative">
          {/* Pin */}
          <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-20">
            <div className="w-6 h-6 rounded-full bg-gradient-to-br from-red-400 to-red-600 shadow-lg border-2 border-red-700 flex items-center justify-center">
              <Pin className="w-3 h-3 text-white rotate-45" />
            </div>
          </div>
          <div className="bg-[#faf8f3] px-8 py-4 rounded shadow-xl border border-stone-200 relative">
            <p className="text-xs text-stone-500 uppercase tracking-widest mb-1">Investigacao</p>
            <h2 className="text-xl font-bold text-stone-800">Arquivo {caseData.caseNumber}</h2>
            <p className="text-xs text-stone-500 mt-1">
              {hasSearch ? `${filteredEvidences.length} de ${allEvidences.length}` : allEvidences.length} evidencias catalogadas
            </p>
            {caseData.suspect && (
              <p className="text-sm text-stone-600 mt-1">Suspeito: {caseData.suspect}</p>
            )}
          </div>
        </div>
      </div>

      {/* Red String Connections */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none z-0" preserveAspectRatio="none">
        <defs>
          <filter id="glow">
            <feGaussianBlur stdDeviation="2" result="coloredBlur" />
            <feMerge>
              <feMergeNode in="coloredBlur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <path
          d="M 15% 25% Q 35% 40%, 50% 45% T 85% 30%"
          stroke="#dc2626"
          strokeWidth="1.5"
          fill="none"
          opacity="0.6"
          filter="url(#glow)"
        />
        <path
          d="M 50% 45% Q 45% 60%, 30% 75%"
          stroke="#dc2626"
          strokeWidth="1.5"
          fill="none"
          opacity="0.6"
          filter="url(#glow)"
        />
        <path
          d="M 50% 45% Q 65% 55%, 75% 70%"
          stroke="#dc2626"
          strokeWidth="1.5"
          fill="none"
          opacity="0.6"
          filter="url(#glow)"
        />
        <circle cx="15%" cy="25%" r="4" fill="#dc2626" filter="url(#glow)" />
        <circle cx="50%" cy="45%" r="5" fill="#dc2626" filter="url(#glow)" />
        <circle cx="85%" cy="30%" r="4" fill="#dc2626" filter="url(#glow)" />
        <circle cx="30%" cy="75%" r="4" fill="#dc2626" filter="url(#glow)" />
        <circle cx="75%" cy="70%" r="4" fill="#dc2626" filter="url(#glow)" />
      </svg>

      {/* Evidence Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-10 relative z-10">
        {filteredEvidences.map((evidence, index) => (
          <EvidenceItem key={evidence.id} evidence={evidence} index={index + 1} />
        ))}

        {allEvidences.length === 0 && (
          <div className="col-span-full flex justify-center">
            <div className="bg-[#faf8f3] rounded-lg p-6 shadow-xl border border-stone-200 max-w-sm text-center">
              <ImageIcon className="text-stone-400 mx-auto mb-3" size={32} />
              <p className="text-sm text-stone-700 font-medium">Nenhuma evidencia registrada</p>
              <p className="text-xs text-stone-500 mt-2">
                Adicione imagens, links ou textos na aba de edicao para montar o quadro.
              </p>
            </div>
          </div>
        )}

        {allEvidences.length > 0 && filteredEvidences.length === 0 && (
          <div className="col-span-full flex justify-center">
            <div className="bg-[#faf8f3] rounded-lg p-6 shadow-xl border border-stone-200 max-w-sm text-center">
              <ImageIcon className="text-stone-400 mx-auto mb-3" size={32} />
              <p className="text-sm text-stone-700 font-medium">Nenhuma evidencia encontrada</p>
              <p className="text-xs text-stone-500 mt-2">
                Ajuste a busca para localizar outra evidencia deste arquivo.
              </p>
            </div>
          </div>
        )}

      </div>
    </div>
  )
}

interface EvidenceItemProps {
  evidence: EvidenceData
  index: number
}

function EvidenceItem({ evidence, index }: EvidenceItemProps) {
  const rotation = rotationPattern[(index - 1) % rotationPattern.length]
  const tapeRotation = tapeRotationPattern[(index - 1) % tapeRotationPattern.length]

  return (
    <div
      className="relative flex flex-col items-center z-10"
      style={{ transform: `rotate(${rotation}deg)` }}
    >
      <div className="relative">
        {/* Tape */}
        <div
          className="tape absolute -top-4 left-1/2 -translate-x-1/2 w-20 h-6 rounded-sm z-20"
          style={{ transform: `rotate(${tapeRotation}deg)` }}
        />

        {/* Polaroid style card */}
        <div className="bg-white p-2 pb-12 shadow-2xl rounded-sm border border-stone-200">
          <EvidenceContent evidence={evidence} />
          {/* Handwritten label on polaroid */}
          <p className="absolute bottom-3 left-0 right-0 handwritten text-lg text-stone-600 text-center px-2 truncate">
            {evidence.label || evidence.code}
          </p>
        </div>
      </div>

      {/* Evidence number label */}
      <p className="handwritten text-2xl text-[#faf8f3] mt-4 text-center drop-shadow-lg">
        {evidence.code || `Evidencia ${index}`}
      </p>
      <p className="text-xs text-[#faf8f3]/80 text-center drop-shadow-lg">
        {getEvidenceTypeLabel(evidence.type)} • {getEvidenceStatusLabel(evidence.status)}
      </p>
    </div>
  )
}

function EvidenceContent({ evidence }: { evidence: EvidenceData }) {
  const baseClass = "relative aspect-square w-44 overflow-hidden bg-stone-100 flex items-center justify-center"

  if (!evidence.content) {
    return (
      <div className={baseClass}>
        <ImageIcon className="text-stone-400" size={32} />
      </div>
    )
  }

  if (evidence.type === "link") {
    return (
      <div className={`${baseClass} p-4 text-center`}>
        <Link className="text-stone-400 mb-3" size={28} />
        <p className="text-[10px] text-primary break-all line-clamp-5">{evidence.content}</p>
      </div>
    )
  }

  if (["text", "documento", "objeto", "audio", "video", "arma", "digital"].includes(evidence.type)) {
    return (
      <div className={`${baseClass} p-4 text-left items-start`}>
        <FileText className="text-stone-400 mb-2 flex-shrink-0" size={24} />
        <p className="text-xs text-stone-700 line-clamp-6 leading-relaxed">{evidence.content}</p>
      </div>
    )
  }

  return (
    <div className={baseClass}>
      <img
        src={evidence.content}
        alt={evidence.label || evidence.code}
        className="w-full h-full object-cover"
      />
    </div>
  )
}
