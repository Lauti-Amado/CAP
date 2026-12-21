//backend/src/services/email.service.ts
const BREVO_URL = 'https://api.brevo.com/v3/smtp/email'

type ConfiguracionBrevo = {
  apiKey: string
  plantillaCertificadoId: number
}

// Falla rápido si falta configuración, antes de intentar enviar nada
export function leerConfiguracionBrevo(): ConfiguracionBrevo {
  const apiKey = process.env.BREVO_API_KEY
  const plantillaCertificadoId = Number(process.env.BREVO_TEMPLATE_CERTIFICADO_ID)

  if (!apiKey) {
    throw new Error('Falta configurar BREVO_API_KEY')
  }
  if (!Number.isInteger(plantillaCertificadoId) || plantillaCertificadoId <= 0) {
    throw new Error('Falta configurar BREVO_TEMPLATE_CERTIFICADO_ID')
  }

  return { apiKey, plantillaCertificadoId }
}

type Adjunto = { nombre: string; contenido: Buffer }

type EnviarConPlantillaParams = {
  para: { email: string; nombre?: string }
  plantillaId: number
  parametros: Record<string, string | number>
  // Brevo solo los manda si la plantilla usa el lenguaje nuevo (el viejo ignora los adjuntos)
  adjuntos?: Adjunto[]
}

// Falla temporal: sin conexión o Brevo caído. El envío puede quedar en cola y reintentarse.
export class ErrorEmailNoDisponible extends Error {}

export async function enviarEmailConPlantilla({
  para,
  plantillaId,
  parametros,
  adjuntos = [],
}: EnviarConPlantillaParams): Promise<string | undefined> {
  const { apiKey } = leerConfiguracionBrevo()

  let respuesta: Awaited<ReturnType<typeof fetch>>
  try {
    respuesta = await fetch(BREVO_URL, {
      method: 'POST',
      headers: {
        'api-key': apiKey,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        to: [{ email: para.email, name: para.nombre }],
        templateId: plantillaId,
        params: parametros,
        ...(adjuntos.length > 0
          ? { attachment: adjuntos.map((a) => ({ name: a.nombre, content: a.contenido.toString('base64') })) }
          : {}),
      }),
    })
  } catch (error) {
    throw new ErrorEmailNoDisponible(
      `No se pudo conectar con Brevo: ${error instanceof Error ? error.message : String(error)}`,
    )
  }

  if (respuesta.status === 429 || respuesta.status >= 500) {
    throw new ErrorEmailNoDisponible(`Brevo no disponible (${respuesta.status})`)
  }

  if (!respuesta.ok) {
    const detalle = await respuesta.text()
    throw new Error(`Brevo respondió ${respuesta.status}: ${detalle}`)
  }

  const datos = (await respuesta.json()) as { messageId?: string }
  return datos.messageId
}