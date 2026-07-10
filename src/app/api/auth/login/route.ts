import { NextResponse } from "next/server"
import { createSession, setSessionCookie, verifyLogin } from "@/server/auth"

export const runtime = "nodejs"

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { username?: string; password?: string }
    const username = body.username?.trim() ?? ""
    const password = body.password ?? ""

    if (!username || !password) {
      return NextResponse.json({ error: "Informe usuario e senha." }, { status: 400 })
    }

    const user = await verifyLogin(username, password)

    if (!user) {
      return NextResponse.json({ error: "Usuario ou senha invalidos." }, { status: 401 })
    }

    const session = await createSession(user.id)
    const response = NextResponse.json({ user })
    setSessionCookie(response, session.token, session.expiresAt)

    return response
  } catch (error) {
    console.error("Erro ao fazer login.", error)
    return NextResponse.json({ error: "Nao foi possivel fazer login." }, { status: 500 })
  }
}
