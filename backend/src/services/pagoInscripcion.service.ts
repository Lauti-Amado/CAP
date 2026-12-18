//backend/src/services/pagoInscripcion.service.ts
import { prisma } from "../config/prisma";
import type { EstadoCarrera } from "../generated/prisma/client";
import { actualizar as actualizarFila, insertar } from "../db/escritura";
import { enCola, escribir } from "../db/transaccion";
import { ErrorNoEncontrado } from "../errors/errorNoEncontrado.error";
import { ErrorReglaDeNegocio } from "../errors/errorReglaDeNegocio.error";
import { registrarModificacion } from "./registroModificacion.service";

// Etapas de la carrera en las que se puede cobrar una inscripción que llegó sin pagar
const ESTADOS_COBRO: readonly EstadoCarrera[] = ["Entrega_kits"];

// El corredor paga en el lugar: la compra pasa a Pagada como pago presencial y se emite su comprobante
export function confirmarPagoPresencial(inscripcionId: string, usuarioId: string): Promise<void> {
    return enCola(async () => {
        const inscripcion = await prisma.inscripcion.findUnique({
            where: { id: inscripcionId },
            include: {
                detalleCompra: { include: { compra: { include: { comprobante: true } } } },
                corredor: { include: { persona: true } },
                distanciaCarrera: { include: { carrera: true } },
            },
        });
        if (!inscripcion) throw new ErrorNoEncontrado("Inscripción no encontrada.");
        if (inscripcion.estado === "Anulada") throw new ErrorReglaDeNegocio("La inscripción está anulada.");

        const { carrera } = inscripcion.distanciaCarrera;
        if (!ESTADOS_COBRO.includes(carrera.estado)) {
            throw new ErrorReglaDeNegocio("Solo se puede registrar el pago durante la etapa de entrega de kits.");
        }

        const { compra } = inscripcion.detalleCompra;
        if (compra.estado === "Pagada") throw new ErrorReglaDeNegocio("La inscripción ya está paga.");
        if (compra.estado !== "En_proceso") {
            throw new ErrorReglaDeNegocio(`No se puede registrar el pago: la compra está ${compra.estado.toLowerCase()}.`);
        }
        if (compra.comprobante) throw new ErrorReglaDeNegocio("La compra ya tiene un comprobante registrado.");

        const { persona } = inscripcion.corredor;
        const estadoInscripcion = inscripcion.estado === "En_proceso" ? "Pagada" : inscripcion.estado;

        await escribir(async (ejecutor) => {
            await actualizarFila(ejecutor, "Compra", compra.id, { estado: "Pagada", metodoPago: "Pago_presencial" });
            await insertar(ejecutor, "Comprobante", {
                compraId: compra.id,
                montoTotalPago: compra.montoTotal,
                fechaHoraPago: new Date(),
                documentoTitularPago: persona.dni,
                nombreApellidoTitularPago: `${persona.nombre} ${persona.apellido}`,
            });
            await actualizarFila(ejecutor, "Inscripcion", inscripcionId, { estado: estadoInscripcion });

            await registrarModificacion(ejecutor, {
                usuarioId,
                carreraId: carrera.id,
                entidad: "Inscripcion",
                entidadId: inscripcionId,
                accion: "Modificacion",
                cambios: [
                    { campo: "estado", anterior: inscripcion.estado, nuevo: estadoInscripcion },
                    { campo: "estadoPago", anterior: compra.estado, nuevo: "Pagada" },
                    { campo: "metodoPago", anterior: compra.metodoPago, nuevo: "Pago_presencial" },
                ],
            });
        });
    });
}
