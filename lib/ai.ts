export type PlatformDescriptionInput = {
  platformName: string
  accountModel?: "private" | "mother"
  productType?: string
}

const DEFAULT_AI_BASE_URL = "https://keybusy-api.duckdns.org"
const DEFAULT_AI_MODEL = "gpt-6-luna"

const productTypeHints: Record<string, string> = {
  profile: "perfil individual",
  seat: "cupo o acceso personal",
  account: "cuenta completa",
}

type ResponsesOutputItem = {
  type?: string
  content?: Array<{
    type?: string
    text?: string
  }>
}

type ResponsesPayload = {
  output_text?: string
  output?: ResponsesOutputItem[]
}

function cleanGeneratedDescription(raw: string): string {
  const withoutCitations = raw
    .replace(/\s*\(\[[^\]]+\]\(https?:\/\/[^)]+\)\)/g, "")
    .replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")

  const normalized = withoutCitations
    .replace(/[*_`>#]/g, "")
    .replace(/^["'“”«»]+|["'“”«»]+$/g, "")
    .replace(/\s+/g, " ")
    .trim()

  if (normalized.length <= 360) {
    return normalized
  }

  const sliced = normalized.slice(0, 360)
  const lastPeriod = sliced.lastIndexOf(".")
  if (lastPeriod >= 140) {
    return sliced.slice(0, lastPeriod + 1).trim()
  }

  return `${sliced.trimEnd()}...`
}

function extractResponsesText(payload: ResponsesPayload): string {
  if (typeof payload.output_text === "string" && payload.output_text.trim()) {
    return payload.output_text
  }

  const parts: string[] = []
  for (const item of payload.output ?? []) {
    if (item.type !== "message") continue
    for (const chunk of item.content ?? []) {
      if (typeof chunk.text === "string" && chunk.text.trim()) {
        parts.push(chunk.text)
      }
    }
  }

  return parts.join(" ")
}

/**
 * Searches the web via the configured AI endpoint and writes an accurate Spanish shop description.
 */
export async function generatePlatformDescription({
  platformName,
  productType = "profile",
}: PlatformDescriptionInput): Promise<string> {
  const name = platformName.trim()
  if (!name) {
    throw new Error("Escribe el nombre de la plataforma antes de generar la descripción")
  }

  const apiKey = process.env.KEYBUSY_AI_API_KEY?.trim()
  if (!apiKey) {
    throw new Error("Falta configurar KEYBUSY_AI_API_KEY en el servidor")
  }

  const baseUrl = (process.env.KEYBUSY_AI_BASE_URL?.trim() || DEFAULT_AI_BASE_URL).replace(/\/+$/, "")
  const model = process.env.KEYBUSY_AI_MODEL?.trim() || DEFAULT_AI_MODEL
  const typeHint = productTypeHints[productType] ?? "suscripción digital"

  const instructions =
    "Eres redactor de fichas de producto para una tienda online (shop) de suscripciones digitales. Usa siempre web_search para investigar qué es realmente la plataforma o servicio indicado y qué incluye (por ejemplo: canales en vivo, deportes, series y películas, herramientas de IA, diseño, música, almacenamiento, etc.). Redacta una descripción real, precisa y atractiva para el comprador final en español (2 oraciones claras, máximo 320 caracteres). Prohibido usar markdown, asteriscos, negritas, viñetas, emojis, enlaces, citas o nombres de fuentes. No inventes precios ni detalles falsos y no uses jerga interna como 'cuenta madre' o 'proveedor'."

  const prompt = `Investiga en internet qué es "${name}" y redacta su descripción real para nuestra tienda online. Formato principal del producto: ${typeHint}.`

  const response = await fetch(`${baseUrl}/v1/responses`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      tools: [{ type: "web_search" }],
      instructions,
      input: prompt,
    }),
    signal: AbortSignal.timeout(25000),
  })

  if (!response.ok) {
    const errorText = await response.text().catch(() => "")
    throw new Error(
      `La IA respondió con error (${response.status})${errorText ? `: ${errorText.slice(0, 140)}` : ""}`
    )
  }

  const payload = (await response.json()) as ResponsesPayload
  const rawText = extractResponsesText(payload)
  const cleaned = rawText ? cleanGeneratedDescription(rawText) : ""

  if (!cleaned) {
    throw new Error("La IA no devolvió una descripción válida")
  }

  return cleaned
}
