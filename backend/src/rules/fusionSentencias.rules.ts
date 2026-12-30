//backend/src/rules/fusionSentencias.rules.ts
// Convierte el plan de fusión (fusionPersonas.rules.ts) en sentencias SQL. Es pura: no toca la base.
// Con las vistas de PowerSync (docs/decisiones/03-convivencia-prisma-powersync.md, opción A) las escrituras se hacen
// con SQL dentro de una writeTransaction del SDK, y las vistas no tienen @updatedAt ni defaults.
import { fechaComoTexto } from "../db/escritura";
import { tieneConflictos, type OperacionFusion } from "./fusionPersonas.rules";

export type Sentencia = {
    sql: string;
    params: (string | number)[];
    // Toda sentencia termina en RETURNING "id": debe afectar exactamente una fila (rowsAffected no es confiable en las vistas)
    descripcion: string;
};

// Campos que se pueden repuntar en cada tabla y si la tabla tiene fechaHoraModificacion (@updatedAt en el schema)
const REPUNTES_PERMITIDOS = new Map<string, { campos: string[]; conFechaModificacion: boolean }>([
    ["Corredor", { campos: ["personaId", "contactoEmergenciaId"], conFechaModificacion: false }],
    ["Usuario", { campos: ["personaId"], conFechaModificacion: true }],
    ["AptoMedico", { campos: ["corredorId"], conFechaModificacion: false }],
    ["Afiliacion", { campos: ["afiliadoId"], conFechaModificacion: false }],
    ["Inscripcion", { campos: ["idCorredor"], conFechaModificacion: true }],
]);

const ELIMINACIONES_PERMITIDAS = new Set(["Persona", "Corredor"]);

// Estados en los que una Compra presencial todavía se puede anular (las ya anuladas, expiradas o reembolsadas no se tocan)
const ESTADOS_COMPRA_ANULABLES = new Set(["En_proceso", "Pagada"]);

// `ahora` se guarda en fechaHoraModificacion de las tablas que la tienen, con el mismo formato que usa db/escritura.ts
export function aSentencias(plan: OperacionFusion[], ahora: Date): Sentencia[] {
    if (tieneConflictos(plan)) {
        throw new Error("El plan de fusión tiene conflictos: no se puede ejecutar.");
    }

    const fecha = fechaComoTexto(ahora);
    return plan.flatMap((operacion): Sentencia[] => {
        if (operacion.tipo === "repuntar") {
            const regla = REPUNTES_PERMITIDOS.get(operacion.tabla);
            if (!regla || !regla.campos.includes(operacion.campo)) {
                throw new Error(`Repunte no permitido: ${operacion.tabla}.${operacion.campo}`);
            }
            if (!operacion.id || !operacion.hacia) {
                throw new Error(`Repunte sin id o sin destino: ${operacion.tabla}.${operacion.campo}`);
            }
            // tabla y campo salen de la lista de arriba, por eso se pueden interpolar
            const asignaciones = regla.conFechaModificacion
                ? `"${operacion.campo}" = ?, "fechaHoraModificacion" = ?`
                : `"${operacion.campo}" = ?`;
            const params = regla.conFechaModificacion
                ? [operacion.hacia, fecha, operacion.id]
                : [operacion.hacia, operacion.id];
            return [{
                sql: `UPDATE "${operacion.tabla}" SET ${asignaciones} WHERE "id" = ? RETURNING "id"`,
                params,
                descripcion: `Repuntar ${operacion.tabla}.${operacion.campo} (${operacion.id}) hacia ${operacion.hacia}`,
            }];
        }

        if (operacion.tipo === "eliminar") {
            if (!ELIMINACIONES_PERMITIDAS.has(operacion.tabla)) {
                throw new Error(`Eliminación no permitida: ${operacion.tabla}`);
            }
            if (!operacion.id) throw new Error(`Eliminación sin id: ${operacion.tabla}`);
            return [{
                sql: `DELETE FROM "${operacion.tabla}" WHERE "id" = ? RETURNING "id"`,
                params: [operacion.id],
                descripcion: `Eliminar ${operacion.tabla} (${operacion.id})`,
            }];
        }

        if (operacion.tipo === "descartarInscripcion") {
            if (!operacion.inscripcionId) throw new Error("Descarte de inscripción sin id.");
            const sentencias: Sentencia[] = [];
            const { compra } = operacion;

            // Igual que anular() en inscripcionGestion: solo la compra presencial se maneja acá (stock y reembolso
            // de las compras web los gestiona el sistema web).
            if (compra && compra.metodoPago === "Pago_presencial" && ESTADOS_COMPRA_ANULABLES.has(compra.estado)) {
                const porVariante = new Map<string, number>();
                for (const producto of compra.productos) {
                    porVariante.set(producto.varianteId, (porVariante.get(producto.varianteId) ?? 0) + producto.cantidad);
                }
                for (const [varianteId, cantidad] of porVariante) {
                    sentencias.push({
                        sql: `UPDATE "ProductoVariante" SET "stock" = "stock" + ?, "fechaHoraModificacion" = ? WHERE "id" = ? RETURNING "id"`,
                        params: [cantidad, fecha, varianteId],
                        descripcion: `Reponer ${cantidad} de stock en ProductoVariante (${varianteId})`,
                    });
                }
                sentencias.push({
                    sql: `UPDATE "Compra" SET "estado" = ?, "fechaHoraModificacion" = ? WHERE "id" = ? RETURNING "id"`,
                    params: ["Anulada", fecha, compra.id],
                    descripcion: `Anular Compra (${compra.id})`,
                });
            }

            // Va última: si algo falló antes, la transacción revierte y la inscripción sigue existiendo
            sentencias.push({
                sql: `DELETE FROM "Inscripcion" WHERE "id" = ? RETURNING "id"`,
                params: [operacion.inscripcionId],
                descripcion: `Eliminar Inscripcion descartada (${operacion.inscripcionId})`,
            });
            return sentencias;
        }

        throw new Error("Operación de fusión desconocida.");
    });
}
