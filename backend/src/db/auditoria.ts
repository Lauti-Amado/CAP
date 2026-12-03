//backend/src/db/auditoria.ts
// Escritura del registro de modificaciones sobre un Ejecutor (trazabilidad: docs/decisiones/07-trazabilidad-de-modificaciones-manuales.md).
// Está acá, y no en el service, para poder usarla con cualquier ejecutor (Prisma hoy, PowerSync después) y sin depender del cliente de Prisma.
import type { AccionAuditada, EntidadAuditada } from "../generated/prisma/client";
import { cambiosRegistrables, type CambioCampo } from "../rules/registroModificacion.rules";
import { insertarVarias, type Ejecutor } from "./escritura";

export type EntradaRegistro = {
    usuarioId: string;
    carreraId: string;
    entidad: EntidadAuditada;
    entidadId: string;
    accion: AccionAuditada;
    cambios: CambioCampo[];
    // Se recibe como parámetro para no depender del reloj dentro de la lógica
    ahora?: Date;
};

// Guarda una fila por cada campo que cambió. Debe llamarse dentro de la misma transacción que hace la modificación.
export async function guardarModificaciones(ejecutor: Ejecutor, entrada: EntradaRegistro): Promise<void> {
    const cambios = cambiosRegistrables(entrada.cambios);
    if (cambios.length === 0) return;

    const fechaHora = entrada.ahora ?? new Date();

    await insertarVarias(ejecutor, "RegistroModificacion", cambios.map((cambio) => ({
        entidad: entrada.entidad,
        entidadId: entrada.entidadId,
        accion: entrada.accion,
        campo: cambio.campo,
        valorAnterior: cambio.valorAnterior,
        valorNuevo: cambio.valorNuevo,
        carreraId: entrada.carreraId,
        usuarioId: entrada.usuarioId,
        fechaHora,
    })));
}
