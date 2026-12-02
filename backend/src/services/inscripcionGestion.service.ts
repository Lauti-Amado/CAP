//backend/src/services/inscripcionGestion.service.ts
import { prisma } from "../config/prisma";
import type { EstadoCarrera, Prisma } from "../generated/prisma/client";
import { estaPagada } from "../rules/compra.rules";
import { ErrorNoEncontrado } from "../errors/errorNoEncontrado.error";
import { ErrorReglaDeNegocio } from "../errors/errorReglaDeNegocio.error";
import { toInscripcionDetalleDto, toInscripcionListadoDto, toOpcionesInscripcionDto, type ContactoEmergenciaDTO, type InscripcionDetalleDTO, type InscripcionListadoDTO, type OpcionesInscripcionDTO,} from "../dtos/inscripcionGestion.dto";
import { toPaginaDto, type PaginaDTO } from "../dtos/pagina.dto";
import type { CrearInscripcion, ListadoInscripciones, ModificarInscripcion, CargarAptoMedico } from "../validations/inscripcionGestion.validations";
import { requiereAptoMedico } from "../rules/aptoMedico.rules";
import { actualizar as actualizarFila, actualizarDonde, insertar } from "../db/escritura";
import { ejecutorDe } from "../db/ejecutorPrisma";
import { registrarModificacion } from "./registroModificacion.service";
// Etapas de la carrera en las que se aceptan inscripciones presenciales
const ESTADOS_INSCRIPCION: readonly EstadoCarrera[] = ["Activa", "Entrega_kits"];

const listadoInclude = {
    corredor: { include: { persona: true, aptosMedicos: true } },
    distanciaCarrera: { include: { distancia: true, carrera: true } },
    detalleCompra: { include: { compra: true } },
    entregaKit: true,
} satisfies Prisma.InscripcionInclude;

const detalleInclude = {
    detalleCompra: {
        include: {
            compra: {
                include: {
                    detallesCompra: { include: { detalleProducto: { include: { producto: true } } } },
                },
            },
        },
    },
    corredor: {
        include: {
            persona: { include: { usuario: { select: { email: true } } } },
            contactoEmergencia: true,
            aptosMedicos: true,
        },
    },
    distanciaCarrera: { include: { distancia: true, carrera: true } },
    equipo: true,
    entregaKit: { include: { dorsal: { include: { chip: true } } } },
} satisfies Prisma.InscripcionInclude;

// Las inscripciones anuladas liberan su lugar
export const ocupanCupo = (carreraId: string) => ({
    estado: { not: "Anulada" },
    distanciaCarrera: { idCarrera: carreraId },
}) satisfies Prisma.InscripcionWhereInput;

export async function listar(f: ListadoInscripciones): Promise<PaginaDTO<InscripcionListadoDTO>> {
    const distancia: Prisma.DistanciaWhereInput = {
        ...(f.kilometraje !== undefined ? { kilometraje: f.kilometraje } : {}),
        ...(f.tipoDistancia ? { tipoDistancia: f.tipoDistancia } : {}),
    };
    const filtraDistancia = Object.keys(distancia).length > 0;

    const where: Prisma.InscripcionWhereInput = {
        // Las anuladas (baja lógica) solo se ven si se filtra por ese estado
        estado: f.estado ?? { not: "Anulada" },
        ...(f.pagado !== undefined
            ? { detalleCompra: { compra: { estado: f.pagado ? { equals: "Pagada" } : { not: "Pagada" } } } }
            : {}),
        ...(f.dni ? { corredor: { persona: { dni: { contains: f.dni } } } } : {}),
        ...(f.anio !== undefined
            ? {
                  fechaHoraCreacion: {
                      gte: new Date(Date.UTC(f.anio, 0, 1)),
                      lt: new Date(Date.UTC(f.anio + 1, 0, 1)),
                  },
              }
            : {}),
        ...(f.carreraId || filtraDistancia
            ? {
                  distanciaCarrera: {
                      ...(f.carreraId ? { idCarrera: f.carreraId } : {}),
                      ...(filtraDistancia ? { distancia } : {}),
                  },
              }
            : {}),
    };

    const [total, inscripciones] = await prisma.$transaction([
        prisma.inscripcion.count({ where }),
        prisma.inscripcion.findMany({
            where,
            include: listadoInclude,
            orderBy: { fechaHoraCreacion: "desc" },
            skip: (f.pagina - 1) * f.limite,
            take: f.limite,
        }),
    ]);

    return toPaginaDto(inscripciones.map(toInscripcionListadoDto), total, f.pagina, f.limite);
}

export async function obtener(id: string): Promise<InscripcionDetalleDTO> {
    const inscripcion = await prisma.inscripcion.findUnique({ where: { id }, include: detalleInclude });
    if (!inscripcion) throw new ErrorNoEncontrado("Inscripción no encontrada.");
    return toInscripcionDetalleDto(inscripcion);
}

// Carga de apto médico para una inscripción existente
export async function cargarAptoMedico(
    id: string,
    datos: CargarAptoMedico,
    usuarioId: string
): Promise<InscripcionDetalleDTO> {
    await prisma.$transaction(async (tx) => {
        const inscripcion = await tx.inscripcion.findUnique({
            where: { id },
            include: {
                corredor: true,
                distanciaCarrera: {
                    include: {
                        distancia: true,
                        carrera: true,
                    },
                },
            },
        });

        if (!inscripcion) {
            throw new ErrorNoEncontrado("Inscripción no encontrada.");
        }

        if (inscripcion.estado === "Anulada") {
            throw new ErrorReglaDeNegocio(
                "No se puede cargar un apto médico para una inscripción anulada."
            );
        }

        const { distancia, carrera } = inscripcion.distanciaCarrera;

        if (!requiereAptoMedico(distancia.kilometraje, distancia.tipoDistancia)) {
            throw new ErrorReglaDeNegocio(
                "Esta inscripción no requiere apto médico."
            );
        }

        if (datos.fechaVencimiento < carrera.fechaHoraCarrera) {
            throw new ErrorReglaDeNegocio(
                "El apto médico debe estar vigente hasta la fecha de la carrera."
            );
        }

        const apto = await insertar(ejecutorDe(tx), "AptoMedico", {
            aprobado: true,
            fechaVencimiento: datos.fechaVencimiento,
            corredorId: inscripcion.idCorredor,
        });

        await registrarModificacion(tx, {
            usuarioId,
            carreraId: carrera.id,
            entidad: "AptoMedico",
            entidadId: String(apto.id),
            accion: "Creacion",
            cambios: [{ campo: "fechaVencimiento", anterior: null, nuevo: datos.fechaVencimiento }],
        });
    });

    return obtener(id);
}

// Distancias con precio, productos y cupo para armar el formulario de nueva inscripción
export async function opciones(carreraId: string): Promise<OpcionesInscripcionDTO> {
    const carrera = await prisma.carrera.findUnique({
        where: { id: carreraId },
        include: { distanciaCarrera: { include: { distancia: true } } },
    });
    if (!carrera) throw new ErrorNoEncontrado("Carrera no encontrada.");

    const [ocupados, productos] = await Promise.all([
        prisma.inscripcion.count({ where: ocupanCupo(carreraId) }),
        prisma.producto.findMany({ include: { variantes: true }, orderBy: { nombreProducto: "asc" } }),
    ]);

    return toOpcionesInscripcionDto(carrera, productos, ocupados, ESTADOS_INSCRIPCION.includes(carrera.estado));
}

// Un contacto de emergencia es una persona: se busca por DNI
export async function buscarContactoEmergencia(dni: string): Promise<ContactoEmergenciaDTO> {
    const persona = await prisma.persona.findUnique({ where: { dni } });
    if (!persona) throw new ErrorNoEncontrado("No existe una persona registrada con ese DNI.");

    return { dni: persona.dni, nombre: persona.nombre, apellido: persona.apellido, telefono: persona.telefono };
}

async function obtenerOCrearEquipo(tx: Tx, equipo: { nombre: string; codigoEquipo?: string }) {
    const codigoEquipo = equipo.codigoEquipo ?? null;
    const existente = await tx.equipo.findFirst({ where: { nombre: equipo.nombre, codigoEquipo } });
    if (existente) return existente;

    const fila = await insertar(ejecutorDe(tx), "Equipo", { nombre: equipo.nombre, codigoEquipo });
    return { id: String(fila.id), nombre: equipo.nombre, codigoEquipo };
}

// Alta presencial

type Tx = Prisma.TransactionClient;

type DatosPersona = CrearInscripcion["contactoEmergencia"];

// Una sola persona por DNI (unique): se busca antes de escribir, en la misma transacción.
// Con `actualizar` se pisan los datos de contacto de la que ya existía.
async function guardarPersona(tx: Tx, datos: DatosPersona, actualizar: boolean): Promise<string> {
    const ejecutor = ejecutorDe(tx);
    const existente = await tx.persona.findUnique({ where: { dni: datos.dni }, select: { id: true } });
    if (!existente) return String((await insertar(ejecutor, "Persona", datos)).id);

    if (actualizar) {
        await actualizarFila(ejecutor, "Persona", existente.id, { nombre: datos.nombre, apellido: datos.apellido, telefono: datos.telefono });
    }
    return existente.id;
}

// Se descuenta o repone stock leyendo el valor actual y escribiendo el resultado (no hay "decrement" en SQL crudo).
// `stocks` lleva el valor ya escrito en esta transacción, por si una variante aparece en más de una línea.
async function ajustarStock(tx: Tx, stocks: Map<string, number>, varianteId: string, diferencia: number) {
    let actual = stocks.get(varianteId);
    if (actual === undefined) {
        const variante = await tx.productoVariante.findUnique({ where: { id: varianteId }, select: { stock: true } });
        if (!variante) throw new ErrorNoEncontrado("El producto de la compra ya no existe.");
        actual = variante.stock;
    }
    const nuevo = actual + diferencia;
    stocks.set(varianteId, nuevo);
    await actualizarFila(ejecutorDe(tx), "ProductoVariante", varianteId, { stock: nuevo });
}

// Si la persona ya es corredor se reutiliza tal cual: inscribirla no modifica sus datos.
// Si no, se crea (reusando la Persona si ya existía, por ejemplo como contacto de otro corredor).
async function obtenerOCrearCorredor(
    tx: Tx,
    corredor: CrearInscripcion["corredor"],
    contacto: CrearInscripcion["contactoEmergencia"]
): Promise<{ id: string; personaId: string }> {
    const ejecutor = ejecutorDe(tx);
    const persona = await tx.persona.findUnique({ where: { dni: corredor.dni }, include: { corredor: true } });
    if (persona?.corredor) {
        const contactoId = await guardarPersona(tx, contacto, true);
        await actualizarFila(ejecutor, "Corredor", persona.corredor.id, { contactoEmergenciaId: contactoId });
        return { id: persona.corredor.id, personaId: persona.corredor.personaId };
    }
    const contactoId = await guardarPersona(tx, contacto, false);

    const personaId = persona?.id ?? String((await insertar(ejecutor, "Persona", {
        dni: corredor.dni,
        nombre: corredor.nombre,
        apellido: corredor.apellido,
        telefono: corredor.telefono,
    })).id);

    const fila = await insertar(ejecutor, "Corredor", {
        fechaNacimiento: corredor.fechaNacimiento,
        sexo: corredor.sexo,
        discapacidad: corredor.discapacidad,
        personaId,
        contactoEmergenciaId: contactoId,
    });
    return { id: String(fila.id), personaId };
}

export async function crear(
    carreraId: string,
    datos: CrearInscripcion,
    registradaPor: string
): Promise<InscripcionDetalleDTO> {
    const inscripcionId = await prisma.$transaction(async (tx) => {
        const carrera = await tx.carrera.findUnique({
            where: { id: carreraId },
            include: { distanciaCarrera: { include: { distancia: true } } },
        });
        if (!carrera) throw new ErrorNoEncontrado("Carrera no encontrada.");
        if (!ESTADOS_INSCRIPCION.includes(carrera.estado)) {
            throw new ErrorReglaDeNegocio("La carrera no admite inscripciones en este momento.");
        }

        const distanciaCarrera = carrera.distanciaCarrera.find(
            (dc) =>
                dc.distancia.kilometraje === datos.distancia.kilometraje &&
                dc.distancia.tipoDistancia === datos.distancia.tipoDistancia
        );
        if (!distanciaCarrera) throw new ErrorReglaDeNegocio("La carrera no tiene esa distancia.");
        const necesitaApto = requiereAptoMedico(
            distanciaCarrera.distancia.kilometraje,
            distanciaCarrera.distancia.tipoDistancia
        );
        if (necesitaApto && !datos.aptoMedico) {
            throw new ErrorReglaDeNegocio(
                "Para inscribirse en esta distancia, el corredor debe presentar un apto médico."
            );
        }

        if (
            datos.aptoMedico &&
            datos.aptoMedico.fechaVencimiento < carrera.fechaHoraCarrera
        ) {
            throw new ErrorReglaDeNegocio(
                "El apto médico debe estar vigente hasta la fecha de la carrera."
            );
        }
        const ocupados = await tx.inscripcion.count({ where: ocupanCupo(carreraId) });
        if (ocupados >= carrera.participantesMax) {
            throw new ErrorReglaDeNegocio("La carrera alcanzó el cupo máximo.");
        }

        const corredor = await obtenerOCrearCorredor(tx, datos.corredor, datos.contactoEmergencia);

        // NUna inscripción anulada se reactiva (la unique corredor+carrera no deja crear otra)
        const previa = await tx.inscripcion.findUnique({
            where: { idCorredor_idCarrera: { idCorredor: corredor.id, idCarrera: carreraId } },
        });
        if (previa && previa.estado !== "Anulada") {
            throw new ErrorReglaDeNegocio("El corredor ya está inscripto en esta carrera.");
        }

        // Productos: se valida el stock y se descuenta
        const variantes = await tx.productoVariante.findMany({
            where: { id: { in: datos.productos.map((p) => p.varianteId) } },
            include: { producto: true },
        });
        if (variantes.length !== datos.productos.length) {
            throw new ErrorNoEncontrado("Alguno de los productos elegidos no existe.");
        }

        const lineas = datos.productos.map(({ varianteId, cantidad }) => ({
            variante: variantes.find((v) => v.id === varianteId)!, // existe: se verificó arriba
            cantidad,
        }));

        let montoProductos = 0;
        const stocks = new Map(variantes.map((variante) => [variante.id, variante.stock]));
        for (const { variante, cantidad } of lineas) {
            if (variante.stock < cantidad) {
                throw new ErrorReglaDeNegocio(
                    `No hay stock suficiente de ${variante.producto.nombreProducto} (${variante.nombreVariante}).`
                );
            }
            montoProductos += variante.precio * cantidad;
            await ajustarStock(tx, stocks, variante.id, -cantidad);
        }

        // La compra pertenece a la cuenta del corredor si la tiene; si no, a quien la registra
        const cuenta = await tx.usuario.findUnique({
            where: { personaId: corredor.personaId },
            select: { id: true },
        });

        const montoTotal = distanciaCarrera.precioDistancia + montoProductos;

        // Una inscripción presencial se paga en el momento: la compra nace Pagada con su comprobante
        const ejecutor = ejecutorDe(tx);
        const compra = await insertar(ejecutor, "Compra", {
            montoTotal,
            estado: "Pagada",
            metodoPago: "Pago_presencial",
            usuarioId: cuenta?.id ?? registradaPor,
        });
        await insertar(ejecutor, "Comprobante", {
            compraId: String(compra.id),
            montoTotalPago: montoTotal,
            fechaHoraPago: new Date(),
            documentoTitularPago: datos.corredor.dni,
            nombreApellidoTitularPago: `${datos.corredor.nombre} ${datos.corredor.apellido}`,
        });

        // Un DetalleCompra por la inscripción y uno por cada producto
        const { kilometraje, tipoDistancia } = distanciaCarrera.distancia;
        const detalleInscripcion = await insertar(ejecutor, "DetalleCompra", {
            tipo: "Inscripcion",
            descripcion: `Inscripción ${carrera.nombre} ${kilometraje}K ${tipoDistancia}`,
            monto: distanciaCarrera.precioDistancia,
            cantidad: 1,
            idCompra: String(compra.id),
        });
        for (const { variante, cantidad } of lineas) {
            await insertar(ejecutor, "DetalleCompra", {
                tipo: "Producto",
                descripcion: `${variante.producto.nombreProducto} (${variante.nombreVariante})`,
                monto: variante.precio, // unitario
                cantidad,
                idCompra: String(compra.id),
                idDetalleProducto: variante.id,
            });
        }

        const equipo = datos.equipo ? await obtenerOCrearEquipo(tx, datos.equipo) : null;

        const datosInscripcion = {
            estado: "Pagada",
            idDetalleCompra: String(detalleInscripcion.id),
            idDistancia: distanciaCarrera.idDistancia,
            equipoId: equipo?.id ?? null,
        };

        let inscripcionNuevaId: string;
        if (previa) {
            await actualizarFila(ejecutor, "Inscripcion", previa.id, datosInscripcion);
            inscripcionNuevaId = previa.id;
        } else {
            const fila = await insertar(ejecutor, "Inscripcion", { ...datosInscripcion, idCorredor: corredor.id, idCarrera: carreraId });
            inscripcionNuevaId = String(fila.id);
        }

        if (datos.aptoMedico) {
            await insertar(ejecutor, "AptoMedico", {
                aprobado: true,
                fechaVencimiento: datos.aptoMedico.fechaVencimiento,
                corredorId: corredor.id,
            });
        }

        return inscripcionNuevaId;
    });

    return obtener(inscripcionId);
}

// Baja lógica

export async function anular(id: string, usuarioId: string): Promise<void> {
    await prisma.$transaction(async (tx) => {
        const inscripcion = await tx.inscripcion.findUnique({
            where: { id },
            include: {
                entregaKit: true,
                clasificacion: true,
                detalleCompra: { include: { compra: { include: { detallesCompra: true } } } },
            },
        });
        if (!inscripcion) throw new ErrorNoEncontrado("Inscripción no encontrada.");
        if (inscripcion.estado === "Anulada") throw new ErrorReglaDeNegocio("La inscripción ya está anulada.");
        if (inscripcion.entregaKit || inscripcion.clasificacion) {
            throw new ErrorReglaDeNegocio(
                "No se puede eliminar la inscripción porque el corredor tiene un dorsal o tiempos registrados en la carrera."
            );
        }

        // Solo las compras presenciales se manejan acá: stock y reembolso de las web los gestiona el sistema web
        const { compra } = inscripcion.detalleCompra;
        if (compra.metodoPago === "Pago_presencial") {
            const stocks = new Map<string, number>();
            for (const detalle of compra.detallesCompra) {
                if (!detalle.idDetalleProducto) continue;
                await ajustarStock(tx, stocks, detalle.idDetalleProducto, detalle.cantidad);
            }
            await actualizarFila(ejecutorDe(tx), "Compra", compra.id, { estado: "Anulada" });
        }

        await actualizarFila(ejecutorDe(tx), "Inscripcion", id, { estado: "Anulada" });

        await registrarModificacion(tx, {
            usuarioId,
            carreraId: inscripcion.idCarrera,
            entidad: "Inscripcion",
            entidadId: id,
            accion: "Eliminacion",
            cambios: [{ campo: "estado", anterior: inscripcion.estado, nuevo: "Anulada" }],
        });
    });
}

// Modificación: el DNI queda bloqueado. Distancia y equipo solo se cambian antes de entregar el kit.
export async function modificar(id: string, datos: ModificarInscripcion, usuarioId: string): Promise<InscripcionDetalleDTO> {
    await prisma.$transaction(async (tx) => {
        const inscripcion = await tx.inscripcion.findUnique({
            where: { id },
            include: {
                detalleCompra: { include: { compra: true } },
                equipo: true,
                entregaKit: true,
                corredor: { include: { persona: true, aptosMedicos: true, contactoEmergencia: true } },
                distanciaCarrera: { include: { distancia: true, carrera: true } },
            },
        });
        if (!inscripcion) throw new ErrorNoEncontrado("Inscripción no encontrada.");
            const { compra } = inscripcion.detalleCompra;
        if (inscripcion.estado === "Anulada") throw new ErrorReglaDeNegocio("La inscripción está anulada.");

        const { carrera, distancia } = inscripcion.distanciaCarrera;
        if (!ESTADOS_INSCRIPCION.includes(carrera.estado)) {
            throw new ErrorReglaDeNegocio("La carrera no admite modificaciones en este momento.");
        }
        if (datos.contactoEmergencia.dni === inscripcion.corredor.persona.dni) {
            throw new ErrorReglaDeNegocio("El contacto de emergencia no puede ser el mismo corredor.");
        }

        const cambiaDistancia =
            datos.distancia.kilometraje !== distancia.kilometraje ||
            datos.distancia.tipoDistancia !== distancia.tipoDistancia;
        const necesitaApto = requiereAptoMedico(
            datos.distancia.kilometraje,
            datos.distancia.tipoDistancia
        );
        const aptoExistenteVigente = inscripcion.corredor.aptosMedicos.some(
            (apto: { aprobado: boolean; fechaVencimiento: Date }) =>
                apto.aprobado &&
                apto.fechaVencimiento >= carrera.fechaHoraCarrera
        );

        const aptoNuevoVigente =
            datos.aptoMedico &&
            datos.aptoMedico.fechaVencimiento >= carrera.fechaHoraCarrera;

        if (necesitaApto && !aptoExistenteVigente && !aptoNuevoVigente) {
            throw new ErrorReglaDeNegocio(
                "Para cambiar a esta distancia, el corredor debe tener un apto médico aprobado y vigente hasta la fecha de la carrera."
            );
        }

        if (
            datos.aptoMedico &&
            datos.aptoMedico.fechaVencimiento < carrera.fechaHoraCarrera
        ) {
            throw new ErrorReglaDeNegocio(
                "El apto médico debe estar vigente hasta la fecha de la carrera."
            );
        }
        const cambiaEquipo =
            (datos.equipo?.nombre ?? null) !== (inscripcion.equipo?.nombre ?? null) ||
            (datos.equipo?.codigoEquipo ?? null) !== (inscripcion.equipo?.codigoEquipo ?? null);

        if ((cambiaDistancia || cambiaEquipo) && inscripcion.entregaKit) {
            throw new ErrorReglaDeNegocio("No se puede cambiar la distancia ni el equipo: el kit ya fue entregado.");
        }

        let nuevaDistancia: { idDistancia: string; precioDistancia: number } | null = null;   // CAMBIO

        if (cambiaDistancia) {
            // El pago virtual lo gestiona el sistema web: acá no se puede alterar el monto cobrado
            if (compra.metodoPago === "Pago_virtual") {
                throw new ErrorReglaDeNegocio("No se puede cambiar la distancia de una inscripción pagada por la web.");
            }
            const nueva = await tx.distanciaCarrera.findFirst({
                where: {
                    idCarrera: carrera.id,
                    distancia: { kilometraje: datos.distancia.kilometraje, tipoDistancia: datos.distancia.tipoDistancia },
                },
            });
            if (!nueva) throw new ErrorReglaDeNegocio("La carrera no tiene esa distancia.");
            nuevaDistancia = { idDistancia: nueva.idDistancia, precioDistancia: nueva.precioDistancia };
        }

        const equipo = datos.equipo ? await obtenerOCrearEquipo(tx, datos.equipo) : null;

        // Datos personales
        const ejecutor = ejecutorDe(tx);
        await actualizarFila(ejecutor, "Persona", inscripcion.corredor.personaId, {
            nombre: datos.corredor.nombre,
            apellido: datos.corredor.apellido,
            telefono: datos.corredor.telefono,
        });

        const contactoId = await guardarPersona(tx, datos.contactoEmergencia, false);

        await actualizarFila(ejecutor, "Corredor", inscripcion.idCorredor, {
            fechaNacimiento: datos.corredor.fechaNacimiento,
            sexo: datos.corredor.sexo,
            discapacidad: datos.corredor.discapacidad,
            contactoEmergenciaId: contactoId,
        });

        if (datos.aptoMedico) {
            const apto = await insertar(ejecutor, "AptoMedico", {
                aprobado: true,
                fechaVencimiento: datos.aptoMedico.fechaVencimiento,
                corredorId: inscripcion.idCorredor,
            });
            await registrarModificacion(tx, {
                usuarioId,
                carreraId: carrera.id,
                entidad: "AptoMedico",
                entidadId: String(apto.id),
                accion: "Creacion",
                cambios: [{ campo: "fechaVencimiento", anterior: null, nuevo: datos.aptoMedico.fechaVencimiento }],
            });
        }

        await actualizarFila(ejecutor, "Inscripcion", id, {
            ...(nuevaDistancia ? { idDistancia: nuevaDistancia.idDistancia } : {}),   // CAMBIO
            equipoId: equipo?.id ?? null,
        });

        if (nuevaDistancia) {   // CAMBIO: se ajusta el detalle, la compra y el comprobante
            const montoTotal =
                compra.montoTotal - inscripcion.distanciaCarrera.precioDistancia + nuevaDistancia.precioDistancia;

            await actualizarFila(ejecutor, "DetalleCompra", inscripcion.idDetalleCompra, { monto: nuevaDistancia.precioDistancia });
            await actualizarFila(ejecutor, "Compra", compra.id, { montoTotal });
            await actualizarDonde(ejecutor, "Comprobante", { compraId: compra.id }, { montoTotalPago: montoTotal });

            await registrarModificacion(tx, {
                usuarioId,
                carreraId: carrera.id,
                entidad: "Inscripcion",
                entidadId: id,
                accion: "Modificacion",
                cambios: [{ campo: "montoTotal", anterior: compra.montoTotal, nuevo: montoTotal }],
            });
        }

        // Trazabilidad: datos personales del corredor y de su contacto de emergencia
        await registrarModificacion(tx, {
            usuarioId,
            carreraId: carrera.id,
            entidad: "Corredor",
            entidadId: inscripcion.idCorredor,
            accion: "Modificacion",
            cambios: [
                { campo: "nombre", anterior: inscripcion.corredor.persona.nombre, nuevo: datos.corredor.nombre },
                { campo: "apellido", anterior: inscripcion.corredor.persona.apellido, nuevo: datos.corredor.apellido },
                { campo: "telefono", anterior: inscripcion.corredor.persona.telefono, nuevo: datos.corredor.telefono },
                { campo: "fechaNacimiento", anterior: inscripcion.corredor.fechaNacimiento, nuevo: datos.corredor.fechaNacimiento },
                { campo: "sexo", anterior: inscripcion.corredor.sexo, nuevo: datos.corredor.sexo },
                { campo: "discapacidad", anterior: inscripcion.corredor.discapacidad, nuevo: datos.corredor.discapacidad },
                { campo: "contactoEmergenciaDni", anterior: inscripcion.corredor.contactoEmergencia.dni, nuevo: datos.contactoEmergencia.dni },
            ],
        });

        // Trazabilidad: distancia y equipo de la inscripción
        await registrarModificacion(tx, {
            usuarioId,
            carreraId: carrera.id,
            entidad: "Inscripcion",
            entidadId: id,
            accion: "Modificacion",
            cambios: [
                { campo: "distancia", anterior: `${distancia.kilometraje} ${distancia.tipoDistancia}`, nuevo: `${datos.distancia.kilometraje} ${datos.distancia.tipoDistancia}` },
                { campo: "equipo", anterior: inscripcion.equipo?.nombre, nuevo: equipo?.nombre },
                { campo: "codigoEquipo", anterior: inscripcion.equipo?.codigoEquipo, nuevo: equipo?.codigoEquipo },
            ],
        });
    });

    return obtener(id);
}
