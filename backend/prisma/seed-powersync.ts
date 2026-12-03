//backend/prisma/seed-powersync.ts
// Seed para la base local creada por PowerSync (BASE_LOCAL=powersync). El seed original (seed.ts) sigue siendo el de Prisma.
// Uso: npm run prisma:seed-powersync
import { prisma } from "../src/config/prisma";
import { insertar, insertarVarias, actualizar } from "../src/db/escritura";
import { escribir } from "../src/db/transaccion";
import { inicializarBaseLocal, modoBase } from "../src/db/baseLocal";
import { detenerSincronizacion } from "../src/sync/powersync";
import { Rol, Sexo, TipoDistancia, EstadoCarrera, EstadoInscripcion, EstadoCompra, MetodoPago, TipoDetalle, EstadoClasificacion, EstadoResultado } from "../src/generated/prisma/client";
import bcrypt from "bcrypt";
import "dotenv/config";

// Lee con Prisma; toda escritura pasa por escribir() (decisión [03]: con BASE_LOCAL=powersync Prisma no puede escribir).
// Cada escritura se confirma antes de la siguiente lectura, así Prisma ve lo que se sembró.
const id = (fila: Record<string, unknown>) => String(fila.id);

const usuarios = [
    {
        email: process.env.SEED_EMAIL_CORREDOR ?? "corredor@cap.test",
        password: "Corredor1234", 
        rolesAdministrativos: [],
        persona: { dni: "22222222", nombre: "Bianca", apellido: "Petz", telefono: "2210000000" },
        corredor: { fechaNacimiento: new Date('2005-02-22'), sexo: Sexo.Femenino,
            contactoEmergencia: { dni: "99999999", nombre: "Kiara", apellido: "Petz", telefono: "2210000099" }
        }
    },
    { 
        email: "admin@cap.test", 
        password: "Admin1234", 
        rolesAdministrativos: [Rol.Administrador, Rol.Clasificador],
        persona: { dni: "21212121", nombre: "Bianca", apellido: "Petz", telefono: "2210000022" },
        corredor: null
    },
    { 
        email: "clasificador@cap.test", 
        password: "Clasificador1234", 
        rolesAdministrativos: [Rol.Clasificador],
        persona: { dni: "44444444", nombre: "Bianca", apellido: "Clasificadora", telefono: "2210000003" },
        corredor: null
    },
    { 
        email: "superadmin@cap.test", 
        password: "Superadmin1234", 
        rolesAdministrativos: [Rol.Administrador, Rol.Tesorero, Rol.Clasificador],
        persona: { dni: "00000000", nombre: "Cuca", apellido: "Cap", telefono: "2210000004" },
        corredor: null
    }
];

const localidades = [
    { codigoPostal: "1900", nombre: "La Plata" },
    { codigoPostal: "1923", nombre: "Berisso" },
    { codigoPostal: "1925", nombre: "Ensenada" }
];

const lugares = [
    { nombre: "Paseo del Bosque", localidadNombre: "La Plata" },
    { nombre: "Club Villa San Carlos", localidadNombre: "Berisso" }
];

const carreras = [
    { 
        nombre: "Las Tres Ciudades", 
        fechaHoraCarrera: new Date('2027-03-19T08:00:00.000Z'), 
        fechaHoraEntregaKits: new Date('2027-03-18T08:00:00.000Z'),
        imagenUrl: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcS8EjCtKb-4OPjBvQIZ2uHzh4WcEoBhY6XW1wCpQz4P8C61G18Nz3flBs4&s=10", 
        descripcion: "La Media Maratón mas antigua de la Provincia.", 
        participantesMax: 1500, 
        lugarNombre: "Paseo del Bosque",
        estado: EstadoCarrera.Activa,
    },
    { 
        nombre: "Maratón Villera", 
        fechaHoraCarrera: new Date('2027-06-22T08:00:00.000Z'),
        fechaHoraEntregaKits: new Date('2027-06-21T10:00:00.000Z'),
        imagenUrl: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcScWSQ8Qa-Gq_f8YeoQRu2JVESzFOZJoUlTgii_QXdu5e7asJWpG5284I_G&s=10", 
        descripcion: "En el marco de los festejos por los 100 años del Club Atlético Villa San Carlos, la Maratón Villera!", 
        participantesMax: 500, 
        lugarNombre: "Club Villa San Carlos",
        estado: EstadoCarrera.Entrega_kits,
    },
    {
        nombre: "Carrera de Prueba (Finalizada)",
        fechaHoraCarrera: new Date('2026-10-18T08:00:00.000Z'),
        fechaHoraEntregaKits: new Date('2026-10-17T10:00:00.000Z'),
        imagenUrl: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcScWSQ8Qa-Gq_f8YeoQRu2JVESzFOZJoUlTgii_QXdu5e7asJWpG5284I_G&s=10",
        descripcion: "Carrera finalizada para probar resultados y certificados.",
        participantesMax: 100,
        lugarNombre: "Paseo del Bosque",
        estado: EstadoCarrera.Finalizada,
    },
];

const distancias = [
    { kilometraje: 21, tipoDistancia: TipoDistancia.Competitiva },
    { kilometraje: 21, tipoDistancia: TipoDistancia.Participativa },
    { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva },
    { kilometraje: 10, tipoDistancia: TipoDistancia.Participativa },
    { kilometraje: 5,  tipoDistancia: TipoDistancia.Competitiva },
    { kilometraje: 5,  tipoDistancia: TipoDistancia.Participativa },
];

const distanciasCarreras = [
    { fechaHoraCarrera: new Date('2027-03-19T08:00:00.000Z'), kilometraje: 21, tipoDistancia: TipoDistancia.Competitiva, precioDistancia: 30000 },
    { fechaHoraCarrera: new Date('2027-03-19T08:00:00.000Z'), kilometraje: 21, tipoDistancia: TipoDistancia.Participativa, precioDistancia: 20000 },
    { fechaHoraCarrera: new Date('2027-03-19T08:00:00.000Z'), kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva, precioDistancia: 20000 },
    { fechaHoraCarrera: new Date('2027-03-19T08:00:00.000Z'), kilometraje: 10, tipoDistancia: TipoDistancia.Participativa, precioDistancia: 15000 },
    { fechaHoraCarrera: new Date('2027-06-22T08:00:00.000Z'), kilometraje: 5,  tipoDistancia: TipoDistancia.Competitiva, precioDistancia: 15000 },
    { fechaHoraCarrera: new Date('2027-06-22T08:00:00.000Z'), kilometraje: 5,  tipoDistancia: TipoDistancia.Participativa, precioDistancia: 15000 },
        { fechaHoraCarrera: new Date('2026-10-18T08:00:00.000Z'), kilometraje: 5, tipoDistancia: TipoDistancia.Competitiva, precioDistancia: 15000 },
];

const productos = [
    {
        nombreProducto: "Remera Recicle Cross",
        imagenUrl: "/recursosHomeP/remeraRecicle.png",
        variantes: [
            { nombreVariante: "Talle XS", precio: 12500, stock: 50 },
            { nombreVariante: "Talle S", precio: 12500, stock: 50 },
            { nombreVariante: "Talle M", precio: 12500, stock: 50 },
            { nombreVariante: "Talle L", precio: 12500, stock: 50 },
            { nombreVariante: "Talle XL", precio: 12500, stock: 50 }
        ]
    },
    {
        nombreProducto: "Remera Atulp",
        imagenUrl: "/recursosHomeP/remeraAtulp.jpg",
        variantes: [
            { nombreVariante: "Talle XS", precio: 11000, stock: 50 },
            { nombreVariante: "Talle S", precio: 11000, stock: 50 },
            { nombreVariante: "Talle M", precio: 11000, stock: 50 },
            { nombreVariante: "Talle L", precio: 11000, stock: 50 },
            { nombreVariante: "Talle XL", precio: 11000, stock: 50 }
        ]
    },
    {
        nombreProducto: "Remera Carrera de la Mujer",
        imagenUrl: "/recursosHomeP/remeraMujer.png",
        variantes: [
            { nombreVariante: "Talle XS", precio: 12000, stock: 50 },
            { nombreVariante: "Talle S", precio: 12000, stock: 50 },
            { nombreVariante: "Talle M", precio: 12000, stock: 50 },
            { nombreVariante: "Talle L", precio: 12000, stock: 50 },
            { nombreVariante: "Talle XL", precio: 12000, stock: 50 }            
        ]
    }
];

// Ajustar a la realidad del CAP
const rangosEdad = [
  "14 a 17", "18 a 24", "25 a 29", "30 a 34", "35 a 39", "40 a 44",
  "45 a 49", "50 a 54", "55 a 59", "60 a 64", "65 a 69", "70 a 99",
];

async function crearCategoria(nombre: string, descripcion: string, criterios: { nombre: string; valor: string }[]) {
    await escribir(async (e) => {
        const categoria = await insertar(e, "Categoria", { nombre, descripcion });
        await insertarVarias(e, "CriterioCategoria", criterios.map((c) => ({ ...c, categoriaId: id(categoria) })));
    });
}

async function seedCategorias() {
    // Categoría de rangos de edad (si ya existe, solo se agregan los rangos que falten)
    const edadExistente = await prisma.categoria.findFirst({
        where: { nombre: "Edad CAP" },
        include: { criterios: true },
    });

    if (!edadExistente) {
        await crearCategoria("Edad CAP", "Clasificación por rango de edad (cada 5 años).",
            rangosEdad.map((valor) => ({ nombre: "edad", valor })));
    } else {
        const cargados = new Set(edadExistente.criterios.map((c) => c.valor));
        const faltantes = rangosEdad.filter((valor) => !cargados.has(valor));
        if (faltantes.length > 0) {
            await escribir((e) => insertarVarias(e, "CriterioCategoria",
                faltantes.map((valor) => ({ nombre: "edad", valor, categoriaId: edadExistente.id }))));
        }
    }

    // Categoría de sexo: la "general" separada en masculino y femenino
    if (!(await prisma.categoria.findFirst({ where: { nombre: "Sexo" } }))) {
        await crearCategoria("Sexo", "Clasificación general separada por sexo.", [
            { nombre: "sexo", valor: Sexo.Masculino },
            { nombre: "sexo", valor: Sexo.Femenino },
        ]);
    }

    // Categoría de discapacidades
    if (!(await prisma.categoria.findFirst({ where: { nombre: "Discapacidades" } }))) {
        await crearCategoria("Discapacidades", "Clasificación por tipo de discapacidad.", [
            { nombre: "Discapacidad general", valor: "Discapacidad_general" },
            { nombre: "Discapacidad visual", valor: "Discapacidad_visual" },
            { nombre: "Discapacidad silla", valor: "Discapacidad_silla" },
        ]);
    }
}

async function seedPlantillaCertificado() {
    if ((await prisma.plantillaCertificado.count()) > 0) return;

    await escribir((e) => insertar(e, "PlantillaCertificado", {
        nombre: "Certificado CAP",
        activa: true,
        colorPrimario: "#175f35",
        colorSecundario: "#20bf63",
        colorFondo: "#ffffff",
        fuente: "Arial, Helvetica, sans-serif",
    }));
}

// Equivale a upsert con update vacío: si ya existe, no toca nada
async function asegurarPersona(datos: { dni: string; nombre: string; apellido: string; telefono: string }): Promise<string> {
    const existente = await prisma.persona.findUnique({ where: { dni: datos.dni } });
    if (existente) return existente.id;
    return id(await escribir((e) => insertar(e, "Persona", datos)));
}

async function asegurarCorredor(datos: { fechaNacimiento: Date; sexo: Sexo; personaId: string; contactoEmergenciaId: string }): Promise<string> {
    const existente = await prisma.corredor.findUnique({ where: { personaId: datos.personaId } });
    if (existente) return existente.id;
    return id(await escribir((e) => insertar(e, "Corredor", datos)));
}

async function seedAfiliacionBianca() {
    const corredor = await prisma.corredor.findFirst({ where: { persona: { dni: "22222222" } } });
    if (!corredor) return;

    if (await prisma.afiliacion.findUnique({ where: { afiliadoId: corredor.id } })) return;
    await escribir((e) => insertar(e, "Afiliacion", { numeroSocio: 1, afiliadoId: corredor.id }));
}

async function sembrarInscripcionPrueba(o: {
    corredorId: string; carreraId: string; idDistancia: string;
    precio: number; usuarioId: string; pagada: boolean;
}) {
    const estadoCompra = o.pagada ? EstadoCompra.Pagada : EstadoCompra.En_proceso;
    const estadoInscripcion = o.pagada ? EstadoInscripcion.Pagada : EstadoInscripcion.En_proceso;

    const existente = await prisma.inscripcion.findUnique({
        where: { idCorredor_idCarrera: { idCorredor: o.corredorId, idCarrera: o.carreraId } },
        include: { detalleCompra: true },
    });

    if (existente) {
        await escribir(async (e) => {
            await actualizar(e, "Compra", existente.detalleCompra.idCompra, { estado: estadoCompra });
            await actualizar(e, "Inscripcion", existente.id, { estado: estadoInscripcion });
        });
        return;
    }

    await escribir(async (e) => {
        const compra = await insertar(e, "Compra", { montoTotal: o.precio, estado: estadoCompra, metodoPago: MetodoPago.Pago_virtual, usuarioId: o.usuarioId });
        const detalle = await insertar(e, "DetalleCompra", { tipo: TipoDetalle.Inscripcion, descripcion: "Inscripcion", monto: o.precio, cantidad: 1, idCompra: id(compra) });
        await insertar(e, "Inscripcion", {
            estado: estadoInscripcion,
            idDetalleCompra: id(detalle),
            idCorredor: o.corredorId,
            idCarrera: o.carreraId,
            idDistancia: o.idDistancia,
        });
    });
}

async function sembrarFinalista(o: {
    dni: string; carreraId: string; idDistancia: string; precio: number;
    usuarioId: string; dorsal: string; puesto: number; tiempoMs: number;
}) {
    const corredor = await prisma.corredor.findFirst({ where: { persona: { dni: o.dni } } });
    if (!corredor) return;

    await sembrarInscripcionPrueba({
        corredorId: corredor.id, carreraId: o.carreraId, idDistancia: o.idDistancia,
        precio: o.precio, usuarioId: o.usuarioId, pagada: true,
    });

    const inscripcion = await prisma.inscripcion.findUnique({
        where: { idCorredor_idCarrera: { idCorredor: corredor.id, idCarrera: o.carreraId } },
    });
    if (!inscripcion) return;

    await escribir((e) => actualizar(e, "Inscripcion", inscripcion.id, { estado: EstadoInscripcion.Confirmada }));

    if (!(await prisma.entregaKit.findUnique({ where: { inscripcionId: inscripcion.id } }))) {
        await escribir(async (e) => {
            const dorsal = await insertar(e, "Dorsal", { numero: o.dorsal });
            await insertar(e, "EntregaKit", { inscripcionId: inscripcion.id, dorsalId: id(dorsal) });
        });
    }

    const clasificacionExistente = await prisma.clasificacion.findUnique({ where: { inscripcionId: inscripcion.id } });
    const clasificacionId = await escribir(async (e) => {
        if (clasificacionExistente) {
            await actualizar(e, "Clasificacion", clasificacionExistente.id, { estado: EstadoClasificacion.Finalizo });
            return clasificacionExistente.id;
        }
        return id(await insertar(e, "Clasificacion", { inscripcionId: inscripcion.id, estado: EstadoClasificacion.Finalizo }));
    });

    if (!(await prisma.resultado.findUnique({ where: { clasificacionId } }))) {
        await escribir((e) => insertar(e, "Resultado", {
            clasificacionId,
            puestoGeneral: o.puesto,
            tiempoLlegada: o.tiempoMs,
            estado: EstadoResultado.Oficial,
        }));
    }
}

// Corredor de prueba sin usuario, con su contacto de emergencia
async function sembrarCorredorSinUsuario(o: {
    persona: { dni: string; nombre: string; apellido: string; telefono: string };
    contacto: { dni: string; nombre: string; apellido: string; telefono: string };
    fechaNacimiento: Date; sexo: Sexo;
}): Promise<string> {
    const personaId = await asegurarPersona(o.persona);
    const contactoEmergenciaId = await asegurarPersona(o.contacto);
    return asegurarCorredor({ fechaNacimiento: o.fechaNacimiento, sexo: o.sexo, personaId, contactoEmergenciaId });
}

export async function sembrar() {
    await seedCategorias();
    await seedPlantillaCertificado();

    //Roles administrativos
    const rolesEnum = [Rol.Administrador, Rol.Tesorero, Rol.Clasificador];
    for (const rolName of rolesEnum) {
        if (!(await prisma.rolAdministrativo.findFirst({ where: { rol: rolName } }))) {
            await escribir((e) => insertar(e, "RolAdministrativo", { rol: rolName }));
        }
    }

    //Usuarios
    for (const { password, persona, rolesAdministrativos, corredor, ...datos } of usuarios) {
        let usuario = await prisma.usuario.findUnique({ where: { email: datos.email } });
        if (!usuario) {
            const passwordHash = await bcrypt.hash(password, 10);
            const personaId = await asegurarPersona(persona);
            const creado = await escribir((e) => insertar(e, "Usuario", { ...datos, passwordHash, personaId }));
            usuario = await prisma.usuario.findUniqueOrThrow({ where: { id: id(creado) } });
        }

        if (corredor) {
            const contactoEmergenciaId = await asegurarPersona(corredor.contactoEmergencia);
            await asegurarCorredor({
                fechaNacimiento: corredor.fechaNacimiento,
                sexo: corredor.sexo,
                personaId: usuario.personaId,
                contactoEmergenciaId,
            });
        }

        for (const rolName of rolesAdministrativos) {
            const rolDb = await prisma.rolAdministrativo.findFirst({ where: { rol: rolName } });
            if (!rolDb) continue;

            const yaTiene = await prisma.usuarioRol.findUnique({
                where: { usuarioId_rolAdministrativoId: { usuarioId: usuario.id, rolAdministrativoId: rolDb.id } },
            });
            if (!yaTiene) {
                await escribir((e) => insertar(e, "UsuarioRol", { usuarioId: usuario!.id, rolAdministrativoId: rolDb.id }));
            }
        }
    }

    await seedAfiliacionBianca();

    //Localidades y Lugares
    for (const localidad of localidades) {
        if (!(await prisma.localidad.findUnique({ where: { nombre: localidad.nombre } }))) {
            await escribir((e) => insertar(e, "Localidad", localidad));
        }
    }

    for (const lug of lugares) {
        if (await prisma.lugar.findUnique({ where: { nombre: lug.nombre } })) continue;
        const localidad = await prisma.localidad.findUnique({ where: { nombre: lug.localidadNombre } });
        if (!localidad) continue;
        await escribir((e) => insertar(e, "Lugar", { nombre: lug.nombre, localidadId: localidad.id }));
    }

    //Carreras
    for (const { lugarNombre, ...datos } of carreras) {
        try {
            const existente = await prisma.carrera.findUnique({ where: { fechaHoraCarrera: datos.fechaHoraCarrera } });
            if (existente) {
                await escribir((e) => actualizar(e, "Carrera", existente.id, { estado: datos.estado }));
                continue;
            }
            const lugar = await prisma.lugar.findUniqueOrThrow({ where: { nombre: lugarNombre } });
            await escribir((e) => insertar(e, "Carrera", { ...datos, lugarId: lugar.id }));
        } catch (e) {
            console.error(`Error creando carrera ${datos.nombre}:`, e);
        }
    }

    //Distancias
    for (const distancia of distancias) {
        const existente = await prisma.distancia.findUnique({
            where: { kilometraje_tipoDistancia: { kilometraje: distancia.kilometraje, tipoDistancia: distancia.tipoDistancia } },
        });
        if (!existente) await escribir((e) => insertar(e, "Distancia", distancia));
    }

    for (const dc of distanciasCarreras) {
        const carrera = await prisma.carrera.findUnique({ where: { fechaHoraCarrera: dc.fechaHoraCarrera } });
        const distancia = await prisma.distancia.findUnique({
            where: { kilometraje_tipoDistancia: { kilometraje: dc.kilometraje, tipoDistancia: dc.tipoDistancia } },
        });
        if (!carrera || !distancia) continue;

        const yaExiste = await prisma.distanciaCarrera.findFirst({ where: { idCarrera: carrera.id, idDistancia: distancia.id } });
        if (yaExiste) continue;
        await escribir((e) => insertar(e, "DistanciaCarrera", {
            precioDistancia: dc.precioDistancia,
            idCarrera: carrera.id,
            idDistancia: distancia.id,
        }));
    }

    // Inscripción de prueba para Entrega de Kits
    const corredor = await prisma.corredor.findFirst({ where: { persona: { dni: "22222222" } } });
    const carrera = await prisma.carrera.findFirst({ where: { nombre: "Maratón Villera" } });
    const distanciaCarrera = carrera
        ? await prisma.distanciaCarrera.findFirst({
            where: {
                idCarrera: carrera.id,
                distancia: { kilometraje: 5, tipoDistancia: TipoDistancia.Competitiva },
            },
        })
        : null;
    const usuarioAdmin = await prisma.usuario.findUnique({ where: { email: "admin@cap.test" } });

    if (corredor && carrera && distanciaCarrera && usuarioAdmin) {
        await sembrarInscripcionPrueba({
            corredorId: corredor.id,
            carreraId: carrera.id,
            idDistancia: distanciaCarrera.idDistancia,
            precio: distanciaCarrera.precioDistancia,
            usuarioId: usuarioAdmin.id,
            pagada: true,
        });
        console.log("Inscripción de prueba para Entrega de Kits creada/verificada.");
    } else {
        console.error("No se pudo crear la inscripción de prueba: faltan datos relacionados.");
    }

    // Corredor de prueba para validar entrega de kits (sin usuario)
    const corredorLucas = await sembrarCorredorSinUsuario({
        persona: { dni: "33333333", nombre: "Lucas", apellido: "Gómez", telefono: "2210000033" },
        contacto: { dni: "88888888", nombre: "Pedro", apellido: "Gómez", telefono: "2210000088" },
        fechaNacimiento: new Date("2000-05-15"),
        sexo: Sexo.Masculino,
    });

    // Inscripción paga de Lucas en Maratón Villera
    if (carrera && distanciaCarrera && usuarioAdmin) {
        await sembrarInscripcionPrueba({
            corredorId: corredorLucas,
            carreraId: carrera.id,
            idDistancia: distanciaCarrera.idDistancia,
            precio: distanciaCarrera.precioDistancia,
            usuarioId: usuarioAdmin.id,
            pagada: true,
        });
        console.log("Inscripción de Lucas creada/verificada.");
    }

    // Corredora de prueba para validar que no se entregue el kit si no pagó
    const corredorMartina = await sembrarCorredorSinUsuario({
        persona: { dni: "55555555", nombre: "Martina", apellido: "López", telefono: "2210000044" },
        contacto: { dni: "77777777", nombre: "Laura", apellido: "López", telefono: "2210000077" },
        fechaNacimiento: new Date("2001-08-12"),
        sexo: Sexo.Femenino,
    });

    // Inscripción impaga de Martina en Maratón Villera
    if (carrera && distanciaCarrera && usuarioAdmin) {
        await sembrarInscripcionPrueba({
            corredorId: corredorMartina,
            carreraId: carrera.id,
            idDistancia: distanciaCarrera.idDistancia,
            precio: distanciaCarrera.precioDistancia,
            usuarioId: usuarioAdmin.id,
            pagada: false,
        });
        console.log("Inscripción impaga de Martina creada/verificada.");
    }

    // Carrera finalizada: Bianca (socia) y Lucas (no socio) terminaron
    const carreraFinalizada = await prisma.carrera.findUnique({
        where: { fechaHoraCarrera: new Date('2026-10-18T08:00:00.000Z') },
    });
    const distanciaFinalizada = carreraFinalizada
        ? await prisma.distanciaCarrera.findFirst({ where: { idCarrera: carreraFinalizada.id } })
        : null;

    if (carreraFinalizada && distanciaFinalizada && usuarioAdmin) {
        const base = {
            carreraId: carreraFinalizada.id,
            idDistancia: distanciaFinalizada.idDistancia,
            precio: distanciaFinalizada.precioDistancia,
            usuarioId: usuarioAdmin.id,
        };
        await sembrarFinalista({ ...base, dni: "22222222", dorsal: "9001", puesto: 1, tiempoMs: 1294000 }); // 00:21:34
        await sembrarFinalista({ ...base, dni: "33333333", dorsal: "9002", puesto: 2, tiempoMs: 1390000 }); // 00:23:10
        console.log("Carrera finalizada con finalistas creada/verificada.");
    }

    //Productos
    for (const prod of productos) {
        if (await prisma.producto.findUnique({ where: { nombreProducto: prod.nombreProducto } })) continue;
        await escribir(async (e) => {
            const producto = await insertar(e, "Producto", { nombreProducto: prod.nombreProducto });
            await insertarVarias(e, "ProductoVariante", prod.variantes.map((v) => ({ ...v, idProducto: id(producto) })));
        });
    }
}

async function main() {
    // Este seed es solo para PowerSync: fuerza el modo aunque no esté en el entorno
    process.env.BASE_LOCAL = "powersync";
    // Con BASE_LOCAL=powersync crea la base (y respalda la vieja de Prisma); con prisma no hace nada
    await inicializarBaseLocal();
    await sembrar();
    console.log(`Seed terminado (base local: ${modoBase()}).`);
}

if (require.main === module) {
    main()
        .catch((e) => {
            console.error(e);
            process.exit(1);
        })
        .finally(async () => {
            await detenerSincronizacion();
            await prisma.$disconnect();
        });
}