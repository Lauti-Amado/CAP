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
import { randomUUID } from "node:crypto";
import { actualizar as actualizarFila, actualizarDonde, insertar, type Ejecutor } from "../db/escritura";
import { enCola, escribir } from "../db/transaccion";
import { registrarModificacion } from "./registroModificacion.service";
// Etapas de la carrera en las que se aceptan inscripciones presenciales
const ESTADOS_INSCRIPCION: readonly EstadoCarrera[] = ["Activa", "Entrega_kits"];

const listadoInclude = {
    corredor: {
        include: {
            persona: { include: { usuario: { select: { email: true } } } },
            aptosMedicos: true,
        },
    },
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
    await enCola(async () => {
        const inscripcion = await prisma.inscripcion.findUnique({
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

        await escribir(async (ejecutor) => {
            const apto = await insertar(ejecutor, "AptoMedico", {
                aprobado: true,
                fechaVencimiento: datos.fechaVencimiento,
                corredorId: inscripcion.idCorredor,
            });

            await registrarModificacion(ejecutor, {
                usuarioId,
                carreraId: carrera.id,
                entidad: "AptoMedico",
                entidadId: String(apto.id),
                accion: "Creacion",
                cambios: [{ campo: "fechaVencimiento", anterior: null, nuevo: datos.fechaVencimiento }],
            });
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

// Alta presencial

type DatosPersona = CrearInscripcion["contactoEmergencia"];
type Escritura = (ejecutor: Ejecutor) => Promise<unknown>;

// Lo que una operación decide sobre personas, corredores, equipos y stock ANTES de escribir. Con PowerSync Prisma no ve
// lo escrito dentro de la transacción: las lecturas se hacen acá (con Prisma, más lo ya decidido en esta operación) y las
// escrituras se acumulan para aplicarlas todas juntas, en orden, dentro de escribir():
//     const plan = new PlanInscripcion();
//     const contactoId = await plan.guardarPersona(datos, false);
//     await escribir(async (ejecutor) => { await plan.aplicar(ejecutor); ... });
// Los ids de lo que se crea se generan acá, así se pueden usar en lo que viene después sin esperar a escribir.
class PlanInscripcion {
    private escrituras: Escritura[] = [];
    private personas = new Map<string, string>(); // DNI -> id, de las personas ya vistas o creadas en esta operación
    private equipos = new Map<string, { id: string; nombre: string; codigoEquipo: string | null }>();
    private stocks = new Map<string, number>(); // lo ya escrito en esta operación, por si una variante aparece en más de una línea

    // Una sola persona por DNI (unique): se busca antes de escribir.
    // Con `actualizar` se pisan los datos de contacto de la que ya existía.
    async guardarPersona(datos: DatosPersona, actualizar: boolean): Promise<string> {
        let id = this.personas.get(datos.dni);
        let existia = id !== undefined;
        if (id === undefined) {
            id = (await prisma.persona.findUnique({ where: { dni: datos.dni }, select: { id: true } }))?.id;
            existia = id !== undefined;
        }

        if (id === undefined) {
            const nuevoId = randomUUID();
            this.escrituras.push((ejecutor) => insertar(ejecutor, "Persona", { id: nuevoId, ...datos }));
            this.personas.set(datos.dni, nuevoId);
            return nuevoId;
        }

        this.personas.set(datos.dni, id);
        const personaId = id;
        if (actualizar && existia) {
            this.escrituras.push((ejecutor) => actualizarFila(ejecutor, "Persona", personaId, { nombre: datos.nombre, apellido: datos.apellido, telefono: datos.telefono }));
        }
        return personaId;
    }

    // Si la persona ya es corredor se reutiliza tal cual: inscribirla no modifica sus datos.
    // Si no, se crea (reusando la Persona si ya existía, por ejemplo como contacto de otro corredor).
    async obtenerOCrearCorredor(
        corredor: CrearInscripcion["corredor"],
        contacto: CrearInscripcion["contactoEmergencia"]
    ): Promise<{ id: string; personaId: string }> {
        const persona = await prisma.persona.findUnique({ where: { dni: corredor.dni }, include: { corredor: true } });
        if (persona?.corredor) {
            const corredorId = persona.corredor.id;
            const contactoId = await this.guardarPersona(contacto, true);
            this.escrituras.push((ejecutor) => actualizarFila(ejecutor, "Corredor", corredorId, { contactoEmergenciaId: contactoId }));
            return { id: corredorId, personaId: persona.corredor.personaId };
        }
        const contactoId = await this.guardarPersona(contacto, false);

        let personaId = persona?.id;
        if (personaId === undefined) {
            const nuevaId = randomUUID();
            personaId = nuevaId;
            this.personas.set(corredor.dni, nuevaId);
            this.escrituras.push((ejecutor) => insertar(ejecutor, "Persona", {
                id: nuevaId,
                dni: corredor.dni,
                nombre: corredor.nombre,
                apellido: corredor.apellido,
                telefono: corredor.telefono,
            }));
        }

        const corredorId = randomUUID();
        const personaDelCorredor = personaId;
        this.escrituras.push((ejecutor) => insertar(ejecutor, "Corredor", {
            id: corredorId,
            fechaNacimiento: corredor.fechaNacimiento,
            sexo: corredor.sexo,
            discapacidad: corredor.discapacidad,
            personaId: personaDelCorredor,
            contactoEmergenciaId: contactoId,
        }));
        return { id: corredorId, personaId: personaDelCorredor };
    }

    async obtenerOCrearEquipo(equipo: { nombre: string; codigoEquipo?: string }) {
        const codigoEquipo = equipo.codigoEquipo ?? null;
        const clave = JSON.stringify([equipo.nombre, codigoEquipo]);
        const conocido = this.equipos.get(clave);
        if (conocido) return conocido;

        const existente = await prisma.equipo.findFirst({ where: { nombre: equipo.nombre, codigoEquipo } });
        if (existente) {
            const fila = { id: existente.id, nombre: existente.nombre, codigoEquipo: existente.codigoEquipo };
            this.equipos.set(clave, fila);
            return fila;
        }

        const id = randomUUID();
        this.escrituras.push((ejecutor) => insertar(ejecutor, "Equipo", { id, nombre: equipo.nombre, codigoEquipo }));
        const fila = { id, nombre: equipo.nombre, codigoEquipo };
        this.equipos.set(clave, fila);
        return fila;
    }

    // Se descuenta o repone stock leyendo el valor actual y escribiendo el resultado (no hay "decrement" en SQL crudo).
    // `stockLeido` evita volver a leer una variante que el llamador ya tiene.
    async ajustarStock(varianteId: string, diferencia: number, stockLeido?: number) {
        let actual = this.stocks.get(varianteId) ?? stockLeido;
        if (actual === undefined) {
            const variante = await prisma.productoVariante.findUnique({ where: { id: varianteId }, select: { stock: true } });
            if (!variante) throw new ErrorNoEncontrado("El producto de la compra ya no existe.");
            actual = variante.stock;
        }
        const nuevo = actual + diferencia;
        this.stocks.set(varianteId, nuevo);
        this.escrituras.push((ejecutor) => actualizarFila(ejecutor, "ProductoVariante", varianteId, { stock: nuevo }));
    }

    async aplicar(ejecutor: Ejecutor): Promise<void> {
        for (const escritura of this.escrituras) await escritura(ejecutor);
    }
}

export async function crear(
    carreraId: string,
    datos: CrearInscripcion,
    registradaPor: string
): Promise<InscripcionDetalleDTO> {
    // Leer, decidir y escribir juntos en la cola: dos altas simultáneas no se pisan el cupo ni el stock
    const inscripcionId = await enCola(async () => {
        const plan = new PlanInscripcion();
        const carrera = await prisma.carrera.findUnique({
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
        const ocupados = await prisma.inscripcion.count({ where: ocupanCupo(carreraId) });
        if (ocupados >= carrera.participantesMax) {
            throw new ErrorReglaDeNegocio("La carrera alcanzó el cupo máximo.");
        }

        const corredor = await plan.obtenerOCrearCorredor(datos.corredor, datos.contactoEmergencia);

        // NUna inscripción anulada se reactiva (la unique corredor+carrera no deja crear otra)
        const previa = await prisma.inscripcion.findUnique({
            where: { idCorredor_idCarrera: { idCorredor: corredor.id, idCarrera: carreraId } },
        });
        if (previa && previa.estado !== "Anulada") {
            throw new ErrorReglaDeNegocio("El corredor ya está inscripto en esta carrera.");
        }

        // Productos: se valida el stock y se descuenta
        const variantes = await prisma.productoVariante.findMany({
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
        for (const { variante, cantidad } of lineas) {
            if (variante.stock < cantidad) {
                throw new ErrorReglaDeNegocio(
                    `No hay stock suficiente de ${variante.producto.nombreProducto} (${variante.nombreVariante}).`
                );
            }
            montoProductos += variante.precio * cantidad;
            await plan.ajustarStock(variante.id, -cantidad, variante.stock);
        }

        // La compra pertenece a la cuenta del corredor si la tiene; si no, a quien la registra
        const cuenta = await prisma.usuario.findUnique({
            where: { personaId: corredor.personaId },
            select: { id: true },
        });

        const montoTotal = distanciaCarrera.precioDistancia + montoProductos;

        const equipo = datos.equipo ? await plan.obtenerOCrearEquipo(datos.equipo) : null;
        const { kilometraje, tipoDistancia } = distanciaCarrera.distancia;

        return escribir(async (ejecutor) => {
            // Personas, corredor, equipo y stock decididos arriba
            await plan.aplicar(ejecutor);

            // Una inscripción presencial se paga en el momento: la compra nace Pagada con su comprobante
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
    });

    return obtener(inscripcionId);
}

// Baja lógica

export function anular(id: string, usuarioId: string): Promise<void> {
    return enCola(async () => {
        const inscripcion = await prisma.inscripcion.findUnique({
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
        const plan = new PlanInscripcion();
        const presencial = compra.metodoPago === "Pago_presencial";
        if (presencial) {
            for (const detalle of compra.detallesCompra) {
                if (!detalle.idDetalleProducto) continue;
                await plan.ajustarStock(detalle.idDetalleProducto, detalle.cantidad);
            }
        }

        await escribir(async (ejecutor) => {
            await plan.aplicar(ejecutor);
            if (presencial) await actualizarFila(ejecutor, "Compra", compra.id, { estado: "Anulada" });

            await actualizarFila(ejecutor, "Inscripcion", id, { estado: "Anulada" });

            await registrarModificacion(ejecutor, {
                usuarioId,
                carreraId: inscripcion.idCarrera,
                entidad: "Inscripcion",
                entidadId: id,
                accion: "Eliminacion",
                cambios: [{ campo: "estado", anterior: inscripcion.estado, nuevo: "Anulada" }],
            });
        });
    });
}

// Modificación: el DNI queda bloqueado. Distancia y equipo solo se cambian antes de entregar el kit.
export async function modificar(id: string, datos: ModificarInscripcion, usuarioId: string): Promise<InscripcionDetalleDTO> {
    await enCola(async () => {
        const inscripcion = await prisma.inscripcion.findUnique({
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
            const nueva = await prisma.distanciaCarrera.findFirst({
                where: {
                    idCarrera: carrera.id,
                    distancia: { kilometraje: datos.distancia.kilometraje, tipoDistancia: datos.distancia.tipoDistancia },
                },
            });
            if (!nueva) throw new ErrorReglaDeNegocio("La carrera no tiene esa distancia.");
            nuevaDistancia = { idDistancia: nueva.idDistancia, precioDistancia: nueva.precioDistancia };
        }

        const plan = new PlanInscripcion();
        const equipo = datos.equipo ? await plan.obtenerOCrearEquipo(datos.equipo) : null;
        const contactoId = await plan.guardarPersona(datos.contactoEmergencia, false);

        await escribir(async (ejecutor) => {
            // Contacto de emergencia y equipo nuevos, decididos arriba
            await plan.aplicar(ejecutor);

            // Datos personales
            await actualizarFila(ejecutor, "Persona", inscripcion.corredor.personaId, {
                nombre: datos.corredor.nombre,
                apellido: datos.corredor.apellido,
                telefono: datos.corredor.telefono,
            });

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
                await registrarModificacion(ejecutor, {
                    usuarioId,
                    carreraId: carrera.id,
                    entidad: "AptoMedico",
                    entidadId: String(apto.id),
                    accion: "Creacion",
                    cambios: [{ campo: "fechaVencimiento", anterior: null, nuevo: datos.aptoMedico.fechaVencimiento }],
                });
            }

            await actualizarFila(ejecutor, "Inscripcion", id, {
                ...(nuevaDistancia ? { idDistancia: nuevaDistancia.idDistancia } : {}),
                equipoId: equipo?.id ?? null,
            });

            if (nuevaDistancia) { // se ajusta el detalle, la compra y el comprobante
                const montoTotal =
                    compra.montoTotal - inscripcion.distanciaCarrera.precioDistancia + nuevaDistancia.precioDistancia;

                await actualizarFila(ejecutor, "DetalleCompra", inscripcion.idDetalleCompra, { monto: nuevaDistancia.precioDistancia });
                await actualizarFila(ejecutor, "Compra", compra.id, { montoTotal });
                await actualizarDonde(ejecutor, "Comprobante", { compraId: compra.id }, { montoTotalPago: montoTotal });

                await registrarModificacion(ejecutor, {
                    usuarioId,
                    carreraId: carrera.id,
                    entidad: "Inscripcion",
                    entidadId: id,
                    accion: "Modificacion",
                    cambios: [{ campo: "montoTotal", anterior: compra.montoTotal, nuevo: montoTotal }],
                });
            }

            // Trazabilidad: datos personales del corredor y de su contacto de emergencia
            await registrarModificacion(ejecutor, {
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
            await registrarModificacion(ejecutor, {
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
    });

    return obtener(id);
}