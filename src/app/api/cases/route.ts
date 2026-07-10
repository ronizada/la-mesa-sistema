import { NextResponse } from "next/server"
import { normalizeImportedFolders } from "@/features/cases/lib/storage"
import type { CaseFolderData } from "@/features/cases/types/case"
import { getCurrentUser } from "@/server/auth"
import { appendAuditLog, readDb, updateDb } from "@/server/db"

export const runtime = "nodejs"

async function requireUser() {
  const user = await getCurrentUser()

  if (!user) {
    return null
  }

  return user
}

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
  type?: CasesWriteAction
  targetId?: string
  targetLabel?: string
  detail?: string
}

const actionLabels: Record<CasesWriteAction, string> = {
  sync: "Dados sincronizados",
  create_folder: "Pasta criada",
  update_folder: "Pasta atualizada",
  delete_folder: "Pasta excluida",
  create_file: "Arquivo criado",
  update_file: "Arquivo atualizado",
  delete_file: "Arquivo excluido",
  import_backup: "Backup importado",
}

function normalizeOperation(operation: unknown): CasesWriteOperation {
  if (!operation || typeof operation !== "object") {
    return { type: "sync" }
  }

  const rawOperation = operation as CasesWriteOperation
  const type = rawOperation.type && rawOperation.type in actionLabels ? rawOperation.type : "sync"

  return {
    type,
    targetId: typeof rawOperation.targetId === "string" ? rawOperation.targetId : undefined,
    targetLabel: typeof rawOperation.targetLabel === "string" ? rawOperation.targetLabel : undefined,
    detail: typeof rawOperation.detail === "string" ? rawOperation.detail : undefined,
  }
}

function hasFoldersPayload(value: unknown) {
  return (
    Array.isArray(value) ||
    Boolean(value && typeof value === "object" && "folders" in value && Array.isArray((value as { folders?: unknown }).folders))
  )
}

function hasDeletedRecords(currentFolders: CaseFolderData[], nextFolders: CaseFolderData[]) {
  const nextFolderIds = new Set(nextFolders.map((folder) => folder.id))

  if (currentFolders.some((folder) => !nextFolderIds.has(folder.id))) {
    return true
  }

  return currentFolders.some((folder) => {
    const nextFolder = nextFolders.find((item) => item.id === folder.id)

    if (!nextFolder) {
      return true
    }

    const nextFileIds = new Set(nextFolder.files.map((file) => file.id))
    return folder.files.some((file) => !nextFileIds.has(file.id))
  })
}

export async function GET() {
  const user = await requireUser()

  if (!user) {
    return NextResponse.json({ error: "Sessao expirada ou ausente." }, { status: 401 })
  }

  const db = await readDb()

  return NextResponse.json({
    folders: db.folders,
    user,
    updatedAt: db.updatedAt,
  })
}

export async function PUT(request: Request) {
  const user = await requireUser()

  if (!user) {
    return NextResponse.json({ error: "Sessao expirada ou ausente." }, { status: 401 })
  }

  try {
    const body = (await request.json()) as { folders?: unknown; operation?: unknown }
    const operation = normalizeOperation(body.operation)

    if (!hasFoldersPayload(body.folders)) {
      return NextResponse.json({ error: "Formato de pastas invalido." }, { status: 400 })
    }

    const folders = normalizeImportedFolders(body.folders)

    const result = await updateDb((db) => {
      if (user.role !== "admin" && operation.type === "import_backup") {
        return { error: "Somente administradores podem importar backup." }
      }

      if (user.role !== "admin" && hasDeletedRecords(db.folders, folders)) {
        return { error: "Somente administradores podem excluir pastas ou arquivos." }
      }

      db.folders = folders

      if (operation.type && operation.type !== "sync") {
        appendAuditLog(db, {
          actor: user,
          area: operation.type === "import_backup" ? "backup" : "cases",
          action: actionLabels[operation.type],
          targetId: operation.targetId,
          targetLabel: operation.targetLabel,
          detail: operation.detail || `${user.displayName} executou ${actionLabels[operation.type].toLowerCase()}.`,
        })
      }

      return { folders }
    })

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: 403 })
    }

    return NextResponse.json({ folders: result.folders })
  } catch (error) {
    console.error("Erro ao salvar pastas no banco.", error)
    return NextResponse.json({ error: "Nao foi possivel salvar os dados." }, { status: 500 })
  }
}
