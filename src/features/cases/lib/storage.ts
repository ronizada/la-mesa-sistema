import type { CaseData, CaseFolderData } from "@/features/cases/types/case"
import { defaultCaseFolder, normalizeCase, normalizeFolder } from "@/features/cases/lib/case-utils"

export const FOLDERS_STORAGE_KEY = "investigation-case-folders-v1"
const LEGACY_CASES_STORAGE_KEY = "investigation-cases-v1"

export interface CaseFoldersBackup {
  app: "la-mesa-registros"
  version: 2
  exportedAt: string
  folders: CaseFolderData[]
}

function migrateLegacyCases(rawCases: unknown): CaseFolderData[] | null {
  if (!Array.isArray(rawCases)) {
    return null
  }

  const migratedFiles = rawCases.map((caseItem) => normalizeCase(caseItem as Partial<CaseData>))

  if (migratedFiles.length === 0) {
    return null
  }

  const now = new Date().toISOString()
  const year = new Date().getFullYear()

  return [
    {
      id: "folder-migrated-legacy-cases",
      folderNumber: `LM-INV-${year}-0001`,
      title: "Casos Migrados",
      description: "Pasta criada automaticamente a partir dos casos salvos na versao anterior do sistema.",
      status: "em_andamento",
      passwordHash: "",
      files: migratedFiles,
      createdAt: now,
      updatedAt: now,
    },
  ]
}

export function normalizeImportedFolders(rawData: unknown): CaseFolderData[] {
  const possibleFolders =
    Array.isArray(rawData)
      ? rawData
      : rawData && typeof rawData === "object" && "folders" in rawData && Array.isArray((rawData as { folders?: unknown }).folders)
        ? (rawData as { folders: unknown[] }).folders
        : []

  return possibleFolders.map((folder) => normalizeFolder(folder as Partial<CaseFolderData>))
}

export function createBackupPayload(folders: CaseFolderData[]): CaseFoldersBackup {
  return {
    app: "la-mesa-registros",
    version: 2,
    exportedAt: new Date().toISOString(),
    folders,
  }
}

export function loadCaseFolders(): CaseFolderData[] {
  if (typeof window === "undefined") {
    return [defaultCaseFolder]
  }

  try {
    const storedFolders = window.localStorage.getItem(FOLDERS_STORAGE_KEY)

    if (storedFolders) {
      const parsedFolders = JSON.parse(storedFolders)
      const normalizedFolders = normalizeImportedFolders(parsedFolders)
      return normalizedFolders.length > 0 ? normalizedFolders : [defaultCaseFolder]
    }

    const legacyCases = window.localStorage.getItem(LEGACY_CASES_STORAGE_KEY)

    if (legacyCases) {
      const migratedFolders = migrateLegacyCases(JSON.parse(legacyCases))

      if (migratedFolders) {
        saveCaseFolders(migratedFolders)
        return migratedFolders
      }
    }

    return [defaultCaseFolder]
  } catch (error) {
    console.error("Nao foi possivel carregar as pastas de casos salvas.", error)
    return [defaultCaseFolder]
  }
}

export function saveCaseFolders(folders: CaseFolderData[]) {
  if (typeof window === "undefined") {
    return
  }

  try {
    window.localStorage.setItem(FOLDERS_STORAGE_KEY, JSON.stringify(folders))
  } catch (error) {
    console.error("Nao foi possivel salvar as pastas de casos.", error)
  }
}
