// backend/prisma/seed.ts
// Poblamiento integral e idempotente de la base de datos del sistema CAP.
//
// Principios de diseño:
// 1. Los datos declarativos viven separados en `./seed-data.ts`.
// 2. Siempre que existe un caso de uso en `src/services/`, se invoca esa función de negocio
//    para crear entidades o transicionar estados (categorías, plantillas, roles, dorsales/chips,
//    inscripciones presenciales, aptos médicos, entrega de kits, inicio/cierre de carrera,
//    clasificaciones manuales/RFID, resultados por categoría y lecturas RFID huérfanas).
// 3. Solo cuando NO existe función en los services de este sistema (por pertenecer al sistema web
//    o a integraciones aún pendientes), se escribe mediante la capa local `escribir()` dejando un
//    comentario explícito `// TO DO: implementar funcion para ...`.
// 4. Al apoyarse en services + `escribir()`, esta misma función `sembrar()` funciona tanto con
//    `BASE_LOCAL=prisma` como con `BASE_LOCAL=powersync`.

import "dotenv/config";
import bcrypt from "bcrypt";
import { prisma } from "../src/config/prisma";
import { escribir } from "../src/db/transaccion";
import { actualizar, insertar } from "../src/db/escritura";
import { idDeterministico } from "../src/db/ids";
import {
    EstadoCarrera,
    EstadoCompra,
    EstadoUsuario,
    MetodoPago,
    Rol,
    TipoDetalle,
} from "../src/generated/prisma/client";
import { ROLES_GESTIONABLES } from "../src/dtos/usuarioGestion.dto";

import * as categoriaService from "../src/services/categoria.service";
import * as plantillaCertificadoService from "../src/services/plantillaCertificado.service";
import * as usuarioGestionService from "../src/services/usuarioGestion.service";
import * as dorsalService from "../src/services/dorsal.service";
import * as inscripcionGestionService from "../src/services/inscripcionGestion.service";
import * as entregaKitService from "../src/services/entregaKit.service";
import * as carreraEstadoService from "../src/services/carreraEstado.service";
import * as clasificacionService from "../src/services/clasificacion.service";
import * as resultadoCategoriaService from "../src/services/resultadoCategoria.service";
import * as lecturaHuerfanaService from "../src/services/lecturaHuerfana.service";
import { detenerMonitoreoBackup } from "../src/services/backupService";

import {
    ACCIONES_CLASIFICACION_SEED,
    CARRERAS_SEED,
    CATEGORIAS_SEED,
    CERTIFICADOS_SEED,
    CORREDORES_SIN_USUARIO_SEED,
    DISTANCIAS_SEED,
    ENTIDADES_EMISORAS_SEED,
    INSCRIPCIONES_ONLINE_SEED,
    INSCRIPCIONES_PRESENCIALES_SEED,
    INVENTARIO_DORSALES_SEED,
    LECTORES_RFID_SEED,
    LECTURAS_HUERFANAS_SEED,
    LOCALIDADES_SEED,
    LUGARES_SEED,
    PRODUCTOS_SEED,
    PRECIO_AFILIACION_SEED,
    ROLES_ADMINISTRATIVOS_SEED,
    USUARIOS_SEED,
    type CarreraSeed,
    type DatosCorredorPerfilSeed,
    type DatosPersonaSeed,
} from "./seed-data";

const strId = (fila: Record<string, unknown>) => String(fila.id);

// ============================================================================
// HELPERS PARA ENTIDADES SIN SERVICE PROVENIENTES DEL SISTEMA WEB
// ============================================================================

async function asegurarPersona(datos: DatosPersonaSeed): Promise<string> {
    const existente = await prisma.persona.findUnique({ where: { dni: datos.dni } });
    if (existente) return existente.id;

    // TO DO: implementar funcion en service para crear Persona fuera de una inscripcion presencial
    const creada = await escribir((e) => insertar(e, "Persona", datos));
    return strId(creada);
}

async function asegurarPrecioAfiliacion(): Promise<string> {
    const existente = await prisma.precioAfiliacion.findFirst();
    if (existente) return existente.id;
    const creado = await escribir((e) => insertar(e, "PrecioAfiliacion", { precio: PRECIO_AFILIACION_SEED }));
    return strId(creado);
}

async function asegurarPerfilCorredor(personaId: string, perfil: DatosCorredorPerfilSeed): Promise<string> {
    const contactoEmergenciaId = await asegurarPersona(perfil.contactoEmergencia);

    let corredor = await prisma.corredor.findUnique({ where: { personaId } });
    if (!corredor) {
        // TO DO: implementar funcion en service para registrar perfil de Corredor proveniente del sistema web
        const creado = await escribir((e) =>
            insertar(e, "Corredor", {
                fechaNacimiento: perfil.fechaNacimiento,
                sexo: perfil.sexo,
                discapacidad: perfil.discapacidad ?? null,
                personaId,
                contactoEmergenciaId,
            })
        );
        corredor = await prisma.corredor.findUniqueOrThrow({ where: { id: strId(creado) } });
    }

    if (perfil.numeroSocio !== undefined) {
        const afiliacionExistente = await prisma.afiliacion.findUnique({ where: { afiliadoId: corredor.id } });
        if (!afiliacionExistente) {
            // En la web la afiliación se compra: Compra pagada + DetalleCompra de tipo Afiliacion + precio vigente
            const cuenta = await prisma.usuario.findUnique({ where: { personaId } });
            if (!cuenta) throw new Error(`El socio N° ${perfil.numeroSocio} necesita una cuenta de Usuario: la afiliación es una compra`);
            const precioAfiliacionId = await asegurarPrecioAfiliacion();
            await escribir(async (e) => {
                const compra = await insertar(e, "Compra", {
                    montoTotal: PRECIO_AFILIACION_SEED,
                    estado: "Pagada",
                    metodoPago: "Pago_virtual",
                    usuarioId: cuenta.id,
                });
                const detalle = await insertar(e, "DetalleCompra", {
                    tipo: "Afiliacion",
                    descripcion: `Afiliación socio N° ${perfil.numeroSocio}`,
                    monto: PRECIO_AFILIACION_SEED,
                    cantidad: 1,
                    idCompra: strId(compra),
                });
                await insertar(e, "Afiliacion", {
                    numeroSocio: perfil.numeroSocio!,
                    afiliadoId: corredor!.id,
                    precioAfiliacionId,
                    idDetalleCompra: strId(detalle),
                });
            });
        }
    }

    if (perfil.aptosMedicos && perfil.aptosMedicos.length > 0) {
        const aptosActuales = await prisma.aptoMedico.count({ where: { corredorId: corredor.id } });
        if (aptosActuales === 0) {
            // TO DO: implementar funcion para sincronizar AptoMedico cargado en el sistema web (incluyendo estado no aprobado)
            await escribir(async (e) => {
                for (const apto of perfil.aptosMedicos!) {
                    await insertar(e, "AptoMedico", {
                        aprobado: apto.aprobado,
                        fechaVencimiento: apto.fechaVencimiento,
                        corredorId: corredor!.id,
                    });
                }
            });
        }
    }

    return corredor.id;
}

async function asegurarEquipo(datos: { nombre: string; codigoEquipo?: string }): Promise<string> {
    const codigoEquipo = datos.codigoEquipo ?? null;
    const existente = await prisma.equipo.findFirst({ where: { nombre: datos.nombre, codigoEquipo } });
    if (existente) return existente.id;

    // TO DO: implementar funcion independiente en service para crear Equipo en inscripciones online
    const creado = await escribir((e) => insertar(e, "Equipo", { nombre: datos.nombre, codigoEquipo }));
    return strId(creado);
}

// ============================================================================
// FASES DE POBLAMIENTO
// ============================================================================

async function sembrarCategorias(opciones: { soloEditablesSinResultados: boolean }): Promise<void> {
    const lote = CATEGORIAS_SEED.filter(
        (c) => Boolean(c.editableSinResultados) === opciones.soloEditablesSinResultados
    );

    for (const cat of lote) {
        const existente = await prisma.categoria.findFirst({ where: { nombre: cat.nombre } });
        if (!existente) {
            await categoriaService.crear({
                nombre: cat.nombre,
                descripcion: cat.descripcion,
                criterios: cat.criterios,
            });
        }
    }
}

async function sembrarRolesYUsuarios(): Promise<string> {
    for (const rol of ROLES_ADMINISTRATIVOS_SEED) {
        const existe = await prisma.rolAdministrativo.findFirst({ where: { rol } });
        if (!existe) {
            // TO DO: implementar funcion en service para inicializar catalogo de RolAdministrativo
            await escribir((e) => insertar(e, "RolAdministrativo", { rol }));
        }
    }

    const cacheHashes = new Map<string, string>();
    const obtenerHash = async (password: string): Promise<string> => {
        const previo = cacheHashes.get(password);
        if (previo) return previo;
        const nuevo = await bcrypt.hash(password, 10);
        cacheHashes.set(password, nuevo);
        return nuevo;
    };

    const usuariosCreados = new Map<string, string>();

    for (const item of USUARIOS_SEED) {
        let usuario = await prisma.usuario.findUnique({ where: { email: item.email } });
        if (!usuario) {
            const passwordHash = await obtenerHash(item.password);
            const personaId = await asegurarPersona(item.persona);

            // TO DO: implementar funcion en service para registrar cuentas de Usuario (actualmente se crean en el sistema web)
            const creado = await escribir((e) =>
                insertar(e, "Usuario", {
                    email: item.email,
                    passwordHash,
                    personaId,
                })
            );
            usuario = await prisma.usuario.findUniqueOrThrow({ where: { id: strId(creado) } });
        }

        usuariosCreados.set(item.email, usuario.id);

        if (item.corredor) {
            await asegurarPerfilCorredor(usuario.personaId, item.corredor);
        }

        // Si tiene rol Tesorero (no incluido en ROLES_GESTIONABLES de CAP), se vincula primero
        if (item.rolesAdministrativos.includes(Rol.Tesorero)) {
            const rolTesorero = await prisma.rolAdministrativo.findFirstOrThrow({ where: { rol: Rol.Tesorero } });
            const yaTieneTesorero = await prisma.usuarioRol.findUnique({
                where: {
                    usuarioId_rolAdministrativoId: {
                        usuarioId: usuario.id,
                        rolAdministrativoId: rolTesorero.id,
                    },
                },
            });
            if (!yaTieneTesorero) {
                // TO DO: implementar funcion para gestionar el rol Tesorero desde usuarioGestion.service
                const uid = usuario.id;
                await escribir((e) =>
                    insertar(e, "UsuarioRol", {
                        id: idDeterministico("UsuarioRol", uid, rolTesorero.id),
                        usuarioId: uid,
                        rolAdministrativoId: rolTesorero.id,
                    })
                );
            }
        }
    }

    // Asignación de roles gestionables (Administrador / Clasificador) usando usuarioGestionService
    const adminId = usuariosCreados.get("admin@cap.test");
    const superadminId = usuariosCreados.get("superadmin@cap.test");
    if (!adminId || !superadminId) {
        throw new Error("Los usuarios admin@cap.test y superadmin@cap.test son obligatorios en el seed.");
    }

    for (const item of USUARIOS_SEED) {
        const usuarioId = usuariosCreados.get(item.email)!;
        const rolesGestionables = item.rolesAdministrativos.filter((r) => ROLES_GESTIONABLES.includes(r));

        // Para evitar las reglas de "no quitarse el propio administrador" y "no inactivarse a sí mismo", se usa otro solicitante
        const solicitanteId = usuarioId === adminId ? superadminId : adminId;

        if (rolesGestionables.length > 0) {
            await usuarioGestionService.actualizarRoles(usuarioId, rolesGestionables, solicitanteId);
        }

        const estadoDeseado = item.estado ?? EstadoUsuario.Activo;
        const actual = await prisma.usuario.findUniqueOrThrow({ where: { id: usuarioId }, select: { estado: true } });
        if (actual.estado !== estadoDeseado) {
            await usuarioGestionService.cambiarEstado(usuarioId, estadoDeseado, solicitanteId);
        }
    }

    return adminId;
}

async function sembrarCorredoresSinUsuario(): Promise<void> {
    let hashCorredor: string | null = null;

    for (const item of CORREDORES_SIN_USUARIO_SEED) {
        const personaId = await asegurarPersona(item.persona);

        if (item.email) {
            const usuarioExistente = await prisma.usuario.findUnique({ where: { email: item.email } });
            if (!usuarioExistente) {
                hashCorredor ??= await bcrypt.hash("Corredor1234", 10);
                const passwordHash = hashCorredor;
                const email = item.email;
                // TO DO: implementar funcion en service para registrar cuentas de Usuario web de corredores
                await escribir((e) =>
                    insertar(e, "Usuario", {
                        email,
                        passwordHash,
                        personaId,
                    })
                );
            }
        }

        await asegurarPerfilCorredor(personaId, item.corredor);
    }
}

async function sembrarCatalogosBase(): Promise<void> {
    for (const loc of LOCALIDADES_SEED) {
        const existe = await prisma.localidad.findUnique({ where: { nombre: loc.nombre } });
        if (!existe) {
            await escribir((e) => insertar(e, "Localidad", loc));
        }
    }

    for (const lug of LUGARES_SEED) {
        const existe = await prisma.lugar.findUnique({ where: { nombre: lug.nombre } });
        if (!existe) {
            const localidad = await prisma.localidad.findUniqueOrThrow({ where: { nombre: lug.localidadNombre } });
            await escribir((e) => insertar(e, "Lugar", { nombre: lug.nombre, localidadId: localidad.id }));
        }
    }

    for (const dist of DISTANCIAS_SEED) {
        const existe = await prisma.distancia.findUnique({
            where: {
                kilometraje_tipoDistancia: {
                    kilometraje: dist.kilometraje,
                    tipoDistancia: dist.tipoDistancia,
                },
            },
        });
        if (!existe) {
            await escribir((e) => insertar(e, "Distancia", dist));
        }
    }

    for (const prod of PRODUCTOS_SEED) {
        const existe = await prisma.producto.findUnique({ where: { nombreProducto: prod.nombreProducto } });
        if (!existe) {
            await escribir(async (e) => {
                const creado = await insertar(e, "Producto", { nombreProducto: prod.nombreProducto, imagenUrl: prod.imagenUrl });
                for (const variante of prod.variantes) {
                    await insertar(e, "ProductoVariante", { ...variante, idProducto: strId(creado) });
                }
            });
        }
    }

    for (const entidad of ENTIDADES_EMISORAS_SEED) {
        const existe = await prisma.entidadEmisora.findFirst({ where: { nombre: entidad.nombre } });
        if (!existe) {
            await escribir((e) => insertar(e, "EntidadEmisora", entidad));
        }
    }

    // Inventario físico de dorsales y chips RFID UHF usando dorsalService
    await dorsalService.cargarInventario(INVENTARIO_DORSALES_SEED);

    for (const lector of LECTORES_RFID_SEED) {
        const existe = await prisma.lectorRFID.findFirst({ where: { codigo: lector.codigo } });
        if (!existe) {
            // TO DO: implementar funcion en service RFID para dar de alta dispositivos LectorRFID
            await escribir((e) => insertar(e, "LectorRFID", lector));
        }
    }
}

async function asegurarCarreraInicial(datos: CarreraSeed): Promise<{ id: string; estadoActual: EstadoCarrera }> {
    let carrera = await prisma.carrera.findUnique({ where: { fechaHoraCarrera: datos.fechaHoraCarrera } });

    if (!carrera) {
        const lugar = await prisma.lugar.findUniqueOrThrow({ where: { nombre: datos.lugarNombre } });
        const creada = await escribir((e) =>
            insertar(e, "Carrera", {
                nombre: datos.nombre,
                fechaHoraCarrera: datos.fechaHoraCarrera,
                fechaHoraEntregaKits: datos.fechaHoraEntregaKits,
                imagenUrl: datos.imagenUrl,
                descripcion: datos.descripcion,
                participantesMaximos: datos.participantesMaximos,
                lugarId: lugar.id,
                estado: EstadoCarrera.Creada,
            })
        );
        carrera = await prisma.carrera.findUniqueOrThrow({ where: { id: strId(creada) } });
    }

    for (const dc of datos.distancias) {
        const distancia = await prisma.distancia.findUniqueOrThrow({
            where: {
                kilometraje_tipoDistancia: {
                    kilometraje: dc.kilometraje,
                    tipoDistancia: dc.tipoDistancia,
                },
            },
        });
        const vinculo = await prisma.distanciaCarrera.findUnique({
            where: { idCarrera_idDistancia: { idCarrera: carrera.id, idDistancia: distancia.id } },
        });
        if (!vinculo) {
            await escribir((e) =>
                insertar(e, "DistanciaCarrera", {
                    precioDistancia: dc.precioDistancia,
                    idCarrera: carrera!.id,
                    idDistancia: distancia.id,
                })
            );
        }
    }

    // Las carreras cuyo objetivo es En_curso o Finalizada deben pasar primero por Entrega_kits
    // para poder entregar kits con entregaKitService y luego usar carreraEstadoService.iniciar() / finalizar().
    const estadoPrevioRequerido: EstadoCarrera =
        datos.estadoObjetivo === EstadoCarrera.En_curso || datos.estadoObjetivo === EstadoCarrera.Finalizada
            ? EstadoCarrera.Entrega_kits
            : datos.estadoObjetivo;

    if (carrera.estado === EstadoCarrera.Creada && estadoPrevioRequerido !== EstadoCarrera.Creada) {
        await escribir((e) => actualizar(e, "Carrera", carrera!.id, { estado: estadoPrevioRequerido }));
        carrera = await prisma.carrera.findUniqueOrThrow({ where: { id: carrera.id } });
    }

    return { id: carrera.id, estadoActual: carrera.estado };
}

async function sembrarInscripcionesDeCarrera(carreraClave: string, carreraId: string, adminId: string): Promise<void> {
    // Inscripciones online (provenientes de la web con MetodoPago.Pago_virtual)
    const onlineDeCarrera = INSCRIPCIONES_ONLINE_SEED.filter((i) => i.carreraClave === carreraClave);

    for (const item of onlineDeCarrera) {
        const persona = await prisma.persona.findUniqueOrThrow({
            where: { dni: item.corredorDni },
            include: { corredor: true, usuario: true },
        });
        if (!persona.corredor) {
            throw new Error(`La persona con DNI ${item.corredorDni} no tiene perfil de corredor.`);
        }

        let inscripcion = await prisma.inscripcion.findUnique({
            where: { idCorredor_idCarrera: { idCorredor: persona.corredor.id, idCarrera: carreraId } },
            include: { entregaKit: true },
        });

        if (!inscripcion) {
            const distanciaCarrera = await prisma.distanciaCarrera.findFirstOrThrow({
                where: {
                    idCarrera: carreraId,
                    distancia: {
                        kilometraje: item.distancia.kilometraje,
                        tipoDistancia: item.distancia.tipoDistancia,
                    },
                },
            });

            const equipoId = item.equipo ? await asegurarEquipo(item.equipo) : null;
            const entidadEmisora = item.entidadEmisoraNombre
                ? await prisma.entidadEmisora.findFirst({ where: { nombre: item.entidadEmisoraNombre } })
                : null;
            const usuarioTitularId = persona.usuario?.id ?? adminId;

            const productosOnline: {
                id: string;
                nombreProducto: string;
                nombreVariante: string;
                precio: number;
                stock: number;
                cantidad: number;
            }[] = [];

            for (const prod of item.productos ?? []) {
                const variante = await prisma.productoVariante.findFirstOrThrow({
                    where: {
                        nombreVariante: prod.nombreVariante,
                        producto: { nombreProducto: prod.nombreProducto },
                    },
                    include: { producto: true },
                });
                productosOnline.push({
                    id: variante.id,
                    nombreProducto: variante.producto.nombreProducto,
                    nombreVariante: variante.nombreVariante,
                    precio: variante.precio,
                    stock: variante.stock,
                    cantidad: prod.cantidad,
                });
            }

            const montoProductos = productosOnline.reduce(
                (acum, prod) => acum + prod.precio * prod.cantidad,
                0
            );
            const montoTotal = distanciaCarrera.precioDistancia + montoProductos;

            // TO DO: implementar funciones para registrar inscripciones web (Pago_virtual) y transicionar Compra/Inscripcion a Pagada, Expirada, Reembolsada o Anulada
            const inscripcionCreadaId = await escribir(async (e) => {
                const compra = await insertar(e, "Compra", {
                    montoTotal,
                    estado: item.estadoCompra,
                    metodoPago: MetodoPago.Pago_virtual,
                    usuarioId: usuarioTitularId,
                });

                if (
                    item.estadoCompra === EstadoCompra.Pagada ||
                    item.estadoCompra === EstadoCompra.Reembolsada
                ) {
                    await insertar(e, "Comprobante", {
                        compraId: strId(compra),
                        montoTotalPago: montoTotal,
                        fechaHoraPago: new Date("2026-10-10T14:30:00.000Z"),
                        documentoTitularPago: persona.dni,
                        nombreApellidoTitularPago: `${persona.nombre} ${persona.apellido}`,
                        codigoComprobante: item.codigoComprobante ?? null,
                        entidadEmisoraId: entidadEmisora?.id ?? null,
                    });
                }

                const detalle = await insertar(e, "DetalleCompra", {
                    tipo: TipoDetalle.Inscripcion,
                    descripcion: `Inscripción web ${item.distancia.kilometraje}K ${item.distancia.tipoDistancia}`,
                    monto: distanciaCarrera.precioDistancia,
                    cantidad: 1,
                    idCompra: strId(compra),
                });

                const descuentaStock =
                    item.estadoCompra !== EstadoCompra.Expirada &&
                    item.estadoCompra !== EstadoCompra.Reembolsada;

                for (const prod of productosOnline) {
                    if (descuentaStock) {
                        await actualizar(e, "ProductoVariante", prod.id, {
                            stock: prod.stock - prod.cantidad,
                        });
                    }
                    await insertar(e, "DetalleCompra", {
                        tipo: TipoDetalle.Producto,
                        descripcion: `${prod.nombreProducto} (${prod.nombreVariante})`,
                        monto: prod.precio,
                        cantidad: prod.cantidad,
                        idCompra: strId(compra),
                        idDetalleProducto: prod.id,
                    });
                }

                const creada = await insertar(e, "Inscripcion", {
                    estado: item.estadoInscripcion,
                    idDetalleCompra: strId(detalle),
                    idCorredor: persona.corredor!.id,
                    idCarrera: carreraId,
                    idDistancia: distanciaCarrera.idDistancia,
                    equipoId,
                });
                return strId(creada);
            });

            inscripcion = await prisma.inscripcion.findUniqueOrThrow({
                where: { id: inscripcionCreadaId },
                include: { entregaKit: true },
            });
        }

        if (item.entregarDorsal && !inscripcion.entregaKit) {
            await entregaKitService.entregarKit(inscripcion.id, item.entregarDorsal, adminId);
        }
    }

    // Inscripciones presenciales (personas SIN Usuario, gestionadas 100% con inscripcionGestionService)
    const presencialesDeCarrera = INSCRIPCIONES_PRESENCIALES_SEED.filter((i) => i.carreraClave === carreraClave);

    for (const item of presencialesDeCarrera) {
        const personaExistente = await prisma.persona.findUnique({
            where: { dni: item.corredor.dni },
            include: { corredor: true },
        });
        const previa = personaExistente?.corredor
            ? await prisma.inscripcion.findUnique({
                  where: { idCorredor_idCarrera: { idCorredor: personaExistente.corredor.id, idCarrera: carreraId } },
                  include: { entregaKit: true },
              })
            : null;

        if (previa) continue;

        const productosResueltos: { varianteId: string; cantidad: number }[] = [];
        for (const prod of item.productos ?? []) {
            const variante = await prisma.productoVariante.findFirstOrThrow({
                where: {
                    nombreVariante: prod.nombreVariante,
                    producto: { nombreProducto: prod.nombreProducto },
                },
            });
            productosResueltos.push({ varianteId: variante.id, cantidad: prod.cantidad });
        }

        const creada = await inscripcionGestionService.crear(
            carreraId,
            {
                corredor: item.corredor,
                contactoEmergencia: item.contactoEmergencia,
                distancia: item.distancia,
                aptoMedico: item.aptoMedico,
                equipo: item.equipo,
                productos: productosResueltos,
            },
            adminId
        );

        if (item.modificarEquipo) {
            await inscripcionGestionService.modificar(
                creada.id,
                {
                    corredor: {
                        nombre: item.corredor.nombre,
                        apellido: item.corredor.apellido,
                        telefono: item.corredor.telefono,
                        fechaNacimiento: item.corredor.fechaNacimiento,
                        sexo: item.corredor.sexo,
                        discapacidad: item.corredor.discapacidad ?? null,
                    },
                    contactoEmergencia: item.contactoEmergencia,
                    distancia: item.distancia,
                    equipo: item.modificarEquipo,
                },
                adminId
            );
        }

        if (item.cargarAptoAdicional) {
            await inscripcionGestionService.cargarAptoMedico(creada.id, item.cargarAptoAdicional, adminId);
        }

        if (item.anularDespues) {
            await inscripcionGestionService.anular(creada.id, adminId);
        } else if (item.entregarDorsal) {
            await entregaKitService.entregarKit(creada.id, item.entregarDorsal, adminId);
        }
    }
}

async function aplicarClasificacionesDeCarrera(
    carreraClave: string,
    carreraId: string,
    adminId: string
): Promise<void> {
    const acciones = ACCIONES_CLASIFICACION_SEED.filter((a) => a.carreraClave === carreraClave);

    for (const accion of acciones) {
        const inscripcion = await prisma.inscripcion.findFirstOrThrow({
            where: { idCarrera: carreraId, corredor: { persona: { dni: accion.corredorDni } } },
            include: {
                clasificacion: { include: { resultado: true } },
                entregaKit: { include: { dorsal: { include: { chip: true } } } },
            },
        });

        const clasificacion = inscripcion.clasificacion;
        if (!clasificacion) {
            throw new Error(`El corredor DNI ${accion.corredorDni} no tiene clasificación inicializada en ${carreraClave}.`);
        }

        if (accion.tipo === "resultado") {
            if (!clasificacion.resultado) {
                await clasificacionService.registrarResultado(
                    clasificacion.id,
                    {
                        puestoGeneral: accion.puestoGeneral,
                        tiempoLlegada: accion.tiempoLlegadaMs,
                        estado: accion.estadoResultado,
                    },
                    adminId,
                    accion.fechaHoraRegistro
                );
            }

            const chip = inscripcion.entregaKit?.dorsal.chip;
            if (accion.lecturaRfid && chip) {
                const lector = await prisma.lectorRFID.findFirstOrThrow({
                    where: { codigo: accion.lecturaRfid.lectorCodigo },
                });
                const yaRegistrada = await prisma.lecturaRFID.findFirst({
                    where: {
                        chipId: chip.id,
                        lectorRFIDId: lector.id,
                        fechaHoraLectura: accion.fechaHoraRegistro,
                    },
                });
                if (!yaRegistrada) {
                    // TO DO: implementar funcion en service RFID para registrar LecturaRFID y disparar clasificacion automatica
                    await escribir((e) =>
                        insertar(e, "LecturaRFID", {
                            chipId: chip.id,
                            lectorRFIDId: lector.id,
                            fechaHoraLectura: accion.fechaHoraRegistro,
                            intensidad: accion.lecturaRfid!.intensidad,
                        })
                    );
                }
            }
        } else {
            if (clasificacion.estado !== accion.nuevoEstado) {
                await clasificacionService.cambiarEstado(clasificacion.id, accion.nuevoEstado, adminId);
            }
        }
    }
}

async function sembrarCertificados(carrerasPorClave: Map<string, string>): Promise<void> {
    for (const cert of CERTIFICADOS_SEED) {
        const carreraId = carrerasPorClave.get(cert.carreraClave);
        if (!carreraId) continue;

        const inscripcion = await prisma.inscripcion.findFirstOrThrow({
            where: { idCarrera: carreraId, corredor: { persona: { dni: cert.corredorDni } } },
        });
        const existente = await prisma.certificadoCarrera.findUnique({ where: { inscripcionId: inscripcion.id } });
        if (!existente) {
            // TO DO: implementar funcion en certificados.service para registrar estado de CertificadoCarrera sin llamada externa a Brevo
            await escribir((e) =>
                insertar(e, "CertificadoCarrera", {
                    inscripcionId: inscripcion.id,
                    enviado: cert.enviado,
                    url: cert.url,
                })
            );
        }
    }
}

async function sembrarLecturasHuerfanas(): Promise<void> {
    let encoladas = 0;
    for (const lectura of LECTURAS_HUERFANAS_SEED) {
        const lector = await prisma.lectorRFID.findFirstOrThrow({ where: { codigo: lectura.lectorCodigo } });
        const codigoNormalizado = lectura.codigoEpc.trim().toUpperCase();
        const yaExiste = await prisma.lecturaHuerfana.findFirst({
            where: { codigoEpc: codigoNormalizado, lectorRFIDId: lector.id },
        });
        if (!yaExiste) {
            lecturaHuerfanaService.registrarLecturaHuerfana({
                codigoEpc: codigoNormalizado,
                fechaHoraLectura: lectura.fechaHoraLectura,
                intensidad: lectura.intensidad,
                lectorRFIDId: lector.id,
            });
            encoladas++;
        }
    }
    if (encoladas > 0) {
        await lecturaHuerfanaService.vaciarLecturasHuerfanas();
    }
}

// ============================================================================
// ORQUESTADOR PRINCIPAL (EXPORTADO PARA REUTILIZAR EN POWERSYNC Y TESTS)
// ============================================================================

export async function sembrar(): Promise<void> {
    try {
        // Configuración global y catálogos
        await sembrarCategorias({ soloEditablesSinResultados: false });
        const adminId = await sembrarRolesYUsuarios();
        await sembrarCorredoresSinUsuario();
        await sembrarCatalogosBase();

        // Carreras: se procesan primero las que no quedan En_curso (incluida Finalizada) y al final
        // la carrera En_curso, respetando la regla de negocio de "una sola carrera En_curso a la vez".
        const ordenCarreras = [
            ...CARRERAS_SEED.filter((c) => c.estadoObjetivo !== EstadoCarrera.En_curso),
            ...CARRERAS_SEED.filter((c) => c.estadoObjetivo === EstadoCarrera.En_curso),
        ];

        const carrerasPorClave = new Map<string, string>();

        for (const datosCarrera of ordenCarreras) {
            const { id: carreraId } = await asegurarCarreraInicial(datosCarrera);
            carrerasPorClave.set(datosCarrera.clave, carreraId);

            await sembrarInscripcionesDeCarrera(datosCarrera.clave, carreraId, adminId);

            if (
                datosCarrera.estadoObjetivo === EstadoCarrera.En_curso ||
                datosCarrera.estadoObjetivo === EstadoCarrera.Finalizada
            ) {
                let estadoActual = (
                    await prisma.carrera.findUniqueOrThrow({ where: { id: carreraId }, select: { estado: true } })
                ).estado;

                if (estadoActual === EstadoCarrera.Entrega_kits) {
                    const inicioReal = datosCarrera.ejecucion?.fechaHoraInicio ?? datosCarrera.fechaHoraCarrera;
                    await carreraEstadoService.iniciar(carreraId, inicioReal);
                    detenerMonitoreoBackup();
                    estadoActual = EstadoCarrera.En_curso;
                }

                await aplicarClasificacionesDeCarrera(datosCarrera.clave, carreraId, adminId);

                if (
                    datosCarrera.estadoObjetivo === EstadoCarrera.Finalizada &&
                    estadoActual === EstadoCarrera.En_curso
                ) {
                    const finReal =
                        datosCarrera.ejecucion?.fechaHoraFin ??
                        new Date(datosCarrera.fechaHoraCarrera.getTime() + 2 * 3600_000);
                    await carreraEstadoService.finalizar(carreraId, finReal);
                }

                if (datosCarrera.estadoObjetivo === EstadoCarrera.Finalizada) {
                    const resultadosCatActuales = await prisma.resultadoCategoria.count({
                        where: { resultado: { clasificacion: { inscripcion: { idCarrera: carreraId } } } },
                    });
                    if (resultadosCatActuales === 0) {
                        await resultadoCategoriaService.generarTodas(carreraId);
                    }
                }
            }
        }

        // Certificados de socios, lecturas RFID huérfanas y categoría personalizada editable
        await sembrarCertificados(carrerasPorClave);
        await sembrarLecturasHuerfanas();
        await sembrarCategorias({ soloEditablesSinResultados: true });
    } finally {
        detenerMonitoreoBackup();
    }
}

async function main(): Promise<void> {
    await sembrar();
    console.log("Seed del sistema CAP completado correctamente.");
}

if (require.main === module) {
    main()
        .catch((e) => {
            console.error("Error ejecutando el seed:", e);
            process.exit(1);
        })
        .finally(async () => {
            detenerMonitoreoBackup();
            await prisma.$disconnect();
        });
}
