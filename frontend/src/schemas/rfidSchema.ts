//frontend/src/schemas/rfidSchema.ts
import { z } from 'zod'

const entero = (minimo: number, maximo: number, nombre: string) =>
  z.number({ error: `${nombre}: ingresá un número.` })
    .int(`${nombre}: tiene que ser un número entero.`)
    .min(minimo, `${nombre}: mínimo ${minimo}.`)
    .max(maximo, `${nombre}: máximo ${maximo}.`)

// Mismas reglas que backend/src/rfid/configRfid.ts. La dirección vacía apaga el lector
export const configuracionRfidSchema = z.object({
  host: z.string().trim().regex(/^[A-Za-z0-9.-]*$/, 'Solo letras, números, puntos y guiones (por ejemplo 192.168.1.10).'),
  puerto: entero(1, 65535, 'Puerto'),
  codigoLector: entero(1, 9999, 'Código del lector'),
  bounceSegundos: entero(1, 600, 'Bounce time'),
  lecturasMinimas: entero(1, 1000, 'Lecturas mínimas'),
  minutosSinLecturas: entero(1, 600, 'Minutos sin lecturas'),
})

export type ConfiguracionRfidForm = z.infer<typeof configuracionRfidSchema>