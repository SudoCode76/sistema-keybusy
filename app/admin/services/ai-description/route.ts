import type { NextRequest } from "next/server"

import { generatePlatformDescription } from "@/lib/ai"
import { getCurrentUser } from "@/lib/auth"

export async function POST(request: NextRequest) {
  const { user, profile } = await getCurrentUser()

  if (!user) {
    return Response.json({ error: "No autorizado" }, { status: 401 })
  }
  if (profile?.role !== "admin") {
    return Response.json({ error: "Prohibido" }, { status: 403 })
  }

  let body: {
    platformName?: unknown
    accountModel?: unknown
    productType?: unknown
  }

  try {
    body = (await request.json()) as typeof body
  } catch {
    return Response.json({ error: "Solicitud inválida" }, { status: 400 })
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return Response.json({ error: "Solicitud inválida" }, { status: 400 })
  }

  const platformName =
    typeof body.platformName === "string" ? body.platformName.trim() : ""

  if (!platformName) {
    return Response.json(
      { error: "Escribe el nombre de la plataforma para generar su descripción" },
      { status: 400 }
    )
  }

  const accountModel = body.accountModel === "mother" ? "mother" : "private"
  const productType =
    typeof body.productType === "string" ? body.productType : "profile"

  try {
    const description = await generatePlatformDescription({
      platformName,
      accountModel,
      productType,
    })
    return Response.json({ description })
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "No se pudo generar la descripción con IA"
    return Response.json({ error: message }, { status: 502 })
  }
}
