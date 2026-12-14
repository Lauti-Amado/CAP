// backend/prisma/seed-data.ts
// Datos declarativos para poblar la base local del sistema de clasificaciones del CAVP
// (Círculo de Atletas Veteranos Platense). Separado de la lógica de inserción para facilitar
// su lectura y mantenimiento.

import {
    Discapacidad,
    EstadoCarrera,
    EstadoClasificacion,
    EstadoCompra,
    EstadoInscripcion,
    EstadoResultado,
    EstadoUsuario,
    Rol,
    Sexo,
    TipoDistancia,
} from "../src/generated/prisma/client";

// ============================================================================
// TIPOS DECLARATIVOS DEL SEED
// ============================================================================

export type DatosPersonaSeed = {
    dni: string;
    nombre: string;
    apellido: string;
    telefono: string;
};

export type DatosAptoMedicoSeed = {
    aprobado: boolean;
    fechaVencimiento: Date;
};

export type DatosCorredorPerfilSeed = {
    fechaNacimiento: Date;
    sexo: Sexo;
    discapacidad?: Discapacidad | null;
    contactoEmergencia: DatosPersonaSeed;
    numeroSocio?: number;
    aptosMedicos?: DatosAptoMedicoSeed[];
};

export type UsuarioSeed = {
    email: string;
    password: string;
    estado?: EstadoUsuario;
    rolesAdministrativos: Rol[];
    persona: DatosPersonaSeed;
    corredor: DatosCorredorPerfilSeed | null;
};

export type CorredorSinUsuarioSeed = {
    /** Si se define, se crea también su cuenta de Usuario web (sin rol administrativo) */
    email?: string;
    persona: DatosPersonaSeed;
    corredor: DatosCorredorPerfilSeed;
};

export type CategoriaSeed = {
    nombre: string;
    descripcion: string;
    criterios: { nombre: string; valor: string }[];
    /** Si es true, se crea luego de generar resultados de carreras finalizadas para quedar editable/eliminable en Administración */
    editableSinResultados?: boolean;
};

export type PlantillaCertificadoSeed = {
    nombre: string;
    colorPrimario: string;
    colorSecundario: string;
    colorFondo: string;
    fuente: string;
    esquinasRedondeadas: boolean;
    sombras: boolean;
    marcaDeAgua: boolean;
};

export type LocalidadSeed = {
    nombre: string;
    codigoPostal: string;
};

export type LugarSeed = {
    nombre: string;
    localidadNombre: string;
};

export type DistanciaSeed = {
    kilometraje: number;
    tipoDistancia: TipoDistancia;
};

export type ProductoSeed = {
    nombreProducto: string;
    variantes: { nombreVariante: string; precio: number; stock: number }[];
};

export type EntidadEmisoraSeed = {
    nombre: string;
    cuit: string;
};

export type ItemDorsalSeed = {
    numero: string;
    chipNumero?: string;
};

export type LectorRfidSeed = {
    codigo: number;
    fechaHora: Date;
};

export type CarreraSeed = {
    clave: string;
    nombre: string;
    fechaHoraCarrera: Date;
    fechaHoraEntregaKits: Date;
    imagenUrl: string;
    descripcion: string;
    participantesMax: number;
    lugarNombre: string;
    /** Estado objetivo en el que debe terminar la carrera al finalizar el seed */
    estadoObjetivo: EstadoCarrera;
    /** Horas reales de ejecución para carreras que pasan por En_curso / Finalizada */
    ejecucion?: {
        fechaHoraInicio: Date;
        fechaHoraFin?: Date;
    };
    distancias: {
        kilometraje: number;
        tipoDistancia: TipoDistancia;
        precioDistancia: number;
    }[];
};

export type InscripcionOnlineSeed = {
    carreraClave: string;
    corredorDni: string;
    distancia: { kilometraje: number; tipoDistancia: TipoDistancia };
    estadoInscripcion: EstadoInscripcion;
    estadoCompra: EstadoCompra;
    entidadEmisoraNombre?: string;
    codigoComprobante?: string;
    equipo?: { nombre: string; codigoEquipo?: string };
    productos?: { nombreProducto: string; nombreVariante: string; cantidad: number }[];
    /** Si se indica, se entrega este dorsal mediante entregaKitService mientras la carrera está en Entrega_kits */
    entregarDorsal?: { numero: string; chipNumero?: string };
};

export type InscripcionPresencialSeed = {
    carreraClave: string;
    corredor: DatosPersonaSeed & {
        fechaNacimiento: Date;
        sexo: Sexo;
        discapacidad?: Discapacidad;
    };
    contactoEmergencia: DatosPersonaSeed;
    distancia: { kilometraje: number; tipoDistancia: TipoDistancia };
    aptoMedico?: { fechaVencimiento: Date };
    equipo?: { nombre: string; codigoEquipo?: string };
    productos?: { nombreProducto: string; nombreVariante: string; cantidad: number }[];
    /** Acciones posteriores a ejecutar mediante los services de gestión */
    cargarAptoAdicional?: { fechaVencimiento: Date };
    modificarEquipo?: { nombre: string; codigoEquipo?: string };
    anularDespues?: boolean;
    entregarDorsal?: { numero: string; chipNumero?: string };
};

export type AccionClasificacionSeed =
    | {
          tipo: "resultado";
          carreraClave: string;
          corredorDni: string;
          puestoGeneral: number;
          /** null representa puesto entregado manualmente en meta a la espera de importar parciales del cronómetro */
          tiempoLlegadaMs: number | null;
          estadoResultado?: EstadoResultado;
          fechaHoraRegistro: Date;
          /** Si el corredor tenía chip RFID, registra también la lectura cruda de la antena */
          lecturaRfid?: { lectorCodigo: number; intensidad: number };
      }
    | {
          tipo: "estado";
          carreraClave: string;
          corredorDni: string;
          nuevoEstado: Extract<EstadoClasificacion, "No_largo" | "No_finalizo" | "Descalificado">;
      };

export type LecturaHuerfanaSeed = {
    lectorCodigo: number;
    codigoEpc: string;
    fechaHoraLectura: Date;
    intensidad: number;
};

export type CertificadoSeed = {
    carreraClave: string;
    corredorDni: string;
    enviado: boolean;
    url: string;
};

// ============================================================================
// 1. ROLES Y USUARIOS
// ============================================================================

export const ROLES_ADMINISTRATIVOS_SEED: Rol[] = [
    Rol.Administrador,
    Rol.Tesorero,
    Rol.Clasificador,
];

export const USUARIOS_SEED: UsuarioSeed[] = [
    // ---- Credenciales históricas utilizadas por el equipo ----
    {
        email: process.env.SEED_EMAIL_CORREDOR ?? "corredor@cap.test",
        password: "Corredor1234",
        estado: EstadoUsuario.Activo,
        rolesAdministrativos: [],
        persona: { dni: "22222222", nombre: "Bianca", apellido: "Petz", telefono: "2210000000" },
        corredor: {
            fechaNacimiento: new Date("2005-02-22T00:00:00.000Z"),
            sexo: Sexo.Femenino,
            contactoEmergencia: { dni: "99999999", nombre: "Kiara", apellido: "Petz", telefono: "2210000099" },
            numeroSocio: 1,
            aptosMedicos: [{ aprobado: true, fechaVencimiento: new Date("2028-03-01T00:00:00.000Z") }],
        },
    },
    {
        email: "admin@cap.test",
        password: "Admin1234",
        estado: EstadoUsuario.Activo,
        rolesAdministrativos: [Rol.Administrador, Rol.Clasificador],
        persona: { dni: "21212121", nombre: "Bianca", apellido: "Petz", telefono: "2210000022" },
        corredor: null,
    },
    {
        email: "clasificador@cap.test",
        password: "Clasificador1234",
        estado: EstadoUsuario.Activo,
        rolesAdministrativos: [Rol.Clasificador],
        persona: { dni: "44444444", nombre: "Bianca", apellido: "Clasificadora", telefono: "2210000003" },
        corredor: null,
    },
    {
        email: "superadmin@cap.test",
        password: "Superadmin1234",
        estado: EstadoUsuario.Activo,
        rolesAdministrativos: [Rol.Administrador, Rol.Tesorero, Rol.Clasificador],
        persona: { dni: "00000000", nombre: "Cuca", apellido: "Cap", telefono: "2210000004" },
        corredor: null,
    },
    // ---- Variantes adicionales de rol y EstadoUsuario ----
    {
        email: "tesorero@cap.test",
        password: "Tesorero1234",
        estado: EstadoUsuario.Activo,
        rolesAdministrativos: [Rol.Tesorero],
        persona: { dni: "11111111", nombre: "Juan", apellido: "Tesorero", telefono: "2210000002" },
        corredor: null,
    },
    {
        email: "inactivo@cap.test",
        password: "Inactivo1234",
        estado: EstadoUsuario.Inactivo,
        rolesAdministrativos: [Rol.Clasificador],
        persona: { dni: "12121212", nombre: "Esteban", apellido: "Morales", telefono: "2210000012" },
        corredor: null,
    },
    // ---- Socios del CAVP con cuenta web (para probar envío y cola de certificados) ----
    {
        email: "hector.etcheverry@cap.test",
        password: "Corredor1234",
        estado: EstadoUsuario.Activo,
        rolesAdministrativos: [],
        persona: { dni: "16450101", nombre: "Héctor", apellido: "Etcheverry", telefono: "2214500101" },
        corredor: {
            fechaNacimiento: new Date("1964-04-12T00:00:00.000Z"), // 60 a 64
            sexo: Sexo.Masculino,
            contactoEmergencia: { dni: "16990101", nombre: "Alicia", apellido: "Etcheverry", telefono: "2214509101" },
            numeroSocio: 2,
            aptosMedicos: [{ aprobado: true, fechaVencimiento: new Date("2028-01-15T00:00:00.000Z") }],
        },
    },
    {
        email: "valeria.mandarino@cap.test",
        password: "Corredor1234",
        estado: EstadoUsuario.Activo,
        rolesAdministrativos: [],
        persona: { dni: "24780202", nombre: "Valeria", apellido: "Mandarino", telefono: "2214500202" },
        corredor: {
            fechaNacimiento: new Date("1975-09-08T00:00:00.000Z"), // 50 a 54
            sexo: Sexo.Femenino,
            contactoEmergencia: { dni: "24990202", nombre: "Sergio", apellido: "Mandarino", telefono: "2214509202" },
            numeroSocio: 3,
            aptosMedicos: [{ aprobado: true, fechaVencimiento: new Date("2028-02-20T00:00:00.000Z") }],
        },
    },
    {
        email: "osvaldo.pellegrini@cap.test",
        password: "Corredor1234",
        estado: EstadoUsuario.Activo,
        rolesAdministrativos: [],
        persona: { dni: "08320303", nombre: "Osvaldo", apellido: "Pellegrini", telefono: "2214500303" },
        corredor: {
            fechaNacimiento: new Date("1944-03-19T00:00:00.000Z"), // +80 (80 a 99)
            sexo: Sexo.Masculino,
            contactoEmergencia: { dni: "28990303", nombre: "Hernán", apellido: "Pellegrini", telefono: "2214509303" },
            numeroSocio: 4,
            aptosMedicos: [{ aprobado: true, fechaVencimiento: new Date("2028-04-10T00:00:00.000Z") }],
        },
    },
    {
        email: "damian.lujan@cap.test",
        password: "Corredor1234",
        estado: EstadoUsuario.Activo,
        rolesAdministrativos: [],
        persona: { dni: "40200004", nombre: "Damián", apellido: "Luján", telefono: "2216200004" },
        corredor: null,
    },
];

// ============================================================================
// 2. CATEGORÍAS Y PLANTILLAS DE CERTIFICADO
// ============================================================================

export const RANGOS_EDAD_CAVP: { etiqueta: string; rangoRegla: string }[] = [
    { etiqueta: "14 a 17", rangoRegla: "14 a 17" },
    { etiqueta: "18 a 24", rangoRegla: "18 a 24" },
    { etiqueta: "25 a 29", rangoRegla: "25 a 29" },
    { etiqueta: "30 a 34", rangoRegla: "30 a 34" },
    { etiqueta: "35 a 39", rangoRegla: "35 a 39" },
    { etiqueta: "40 a 44", rangoRegla: "40 a 44" },
    { etiqueta: "45 a 49", rangoRegla: "45 a 49" },
    { etiqueta: "50 a 54", rangoRegla: "50 a 54" },
    { etiqueta: "55 a 59", rangoRegla: "55 a 59" },
    { etiqueta: "60 a 64", rangoRegla: "60 a 64" },
    { etiqueta: "65 a 69", rangoRegla: "65 a 69" },
    { etiqueta: "70 a 74", rangoRegla: "70 a 74" },
    { etiqueta: "75 a 79", rangoRegla: "75 a 79" },
    { etiqueta: "+80", rangoRegla: "80 a 99" },
];

export const CATEGORIAS_SEED: CategoriaSeed[] = [
    {
        nombre: "Edad CAP",
        descripcion: "Clasificación oficial del CAVP por género y franja etaria cada 5 años (desde 14-17 hasta +80).",
        criterios: [Sexo.Femenino, Sexo.Masculino].flatMap((sexo) =>
            RANGOS_EDAD_CAVP.map(({ etiqueta, rangoRegla }) => ({
                nombre: `${sexo} ${etiqueta}`,
                valor: `${sexo} ${rangoRegla}`,
            }))
        ),
    },
    {
        nombre: "Sexo",
        descripcion: "Clasificación general dividida por género.",
        criterios: [
            { nombre: "General Femenino", valor: Sexo.Femenino },
            { nombre: "General Masculino", valor: Sexo.Masculino },
        ],
    },
    {
        nombre: "Discapacidades",
        descripcion: "Clasificación oficial para atletas con discapacidad (PCD).",
        criterios: [
            { nombre: "Discapacidad general", valor: Discapacidad.Discapacidad_general },
            { nombre: "Discapacidad visual", valor: Discapacidad.Discapacidad_visual },
            { nombre: "Discapacidad en silla de ruedas", valor: Discapacidad.Discapacidad_silla },
        ],
    },
    {
        nombre: "Promocional Sub-23",
        descripcion: "Categoría personalizada editable para pruebas promocionales juveniles.",
        criterios: [
            { nombre: "Femenino Sub-23", valor: "Femenino 14 a 22" },
            { nombre: "Masculino Sub-23", valor: "Masculino 14 a 22" },
        ],
        editableSinResultados: true,
    },
];

export const PLANTILLAS_CERTIFICADO_SEED: PlantillaCertificadoSeed[] = [
    {
        nombre: "Certificado Oficial CAVP",
        colorPrimario: "#175f35",
        colorSecundario: "#20bf63",
        colorFondo: "#ffffff",
        fuente: "Arial, Helvetica, sans-serif",
        esquinasRedondeadas: true,
        sombras: true,
        marcaDeAgua: false,
    },
    {
        nombre: "Certificado Aniversario Clásico",
        colorPrimario: "#1e3a8a",
        colorSecundario: "#3b82f6",
        colorFondo: "#f8fafc",
        fuente: "Georgia, serif",
        esquinasRedondeadas: false,
        sombras: false,
        marcaDeAgua: true,
    },
];

// ============================================================================
// 3. CATÁLOGOS BASE: GEOGRAFÍA, DISTANCIAS, PRODUCTOS, ENTIDADES Y RFID
// ============================================================================

export const LOCALIDADES_SEED: LocalidadSeed[] = [
    { codigoPostal: "1900", nombre: "La Plata" },
    { codigoPostal: "1923", nombre: "Berisso" },
    { codigoPostal: "1925", nombre: "Ensenada" },
    { codigoPostal: "1896", nombre: "City Bell" },
];

export const LUGARES_SEED: LugarSeed[] = [
    { nombre: "Paseo del Bosque", localidadNombre: "La Plata" },
    { nombre: "Predio CEF N°2", localidadNombre: "La Plata" },
    { nombre: "Club Villa San Carlos", localidadNombre: "Berisso" },
    { nombre: "Costanera Punta Lara", localidadNombre: "Ensenada" },
    { nombre: "Parque Ecológico", localidadNombre: "City Bell" },
];

export const DISTANCIAS_SEED: DistanciaSeed[] = [
    { kilometraje: 21, tipoDistancia: TipoDistancia.Competitiva },
    { kilometraje: 21, tipoDistancia: TipoDistancia.Participativa },
    { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva },
    { kilometraje: 10, tipoDistancia: TipoDistancia.Participativa },
    { kilometraje: 5, tipoDistancia: TipoDistancia.Competitiva },
    { kilometraje: 5, tipoDistancia: TipoDistancia.Participativa },
];

export const PRODUCTOS_SEED: ProductoSeed[] = [
    {
        nombreProducto: "Remera Recicle Cross",
        variantes: [
            { nombreVariante: "Talle XS", precio: 12500, stock: 50 },
            { nombreVariante: "Talle S", precio: 12500, stock: 50 },
            { nombreVariante: "Talle M", precio: 12500, stock: 50 },
            { nombreVariante: "Talle L", precio: 12500, stock: 50 },
            { nombreVariante: "Talle XL", precio: 12500, stock: 50 },
        ],
    },
    {
        nombreProducto: "Remera Atulp",
        variantes: [
            { nombreVariante: "Talle XS", precio: 11000, stock: 50 },
            { nombreVariante: "Talle S", precio: 11000, stock: 50 },
            { nombreVariante: "Talle M", precio: 11000, stock: 50 },
            { nombreVariante: "Talle L", precio: 11000, stock: 50 },
            { nombreVariante: "Talle XL", precio: 11000, stock: 50 },
        ],
    },
    {
        nombreProducto: "Remera Carrera de la Mujer",
        variantes: [
            { nombreVariante: "Talle XS", precio: 12000, stock: 50 },
            { nombreVariante: "Talle S", precio: 12000, stock: 50 },
            { nombreVariante: "Talle M", precio: 12000, stock: 50 },
            { nombreVariante: "Talle L", precio: 12000, stock: 50 },
            { nombreVariante: "Talle XL", precio: 12000, stock: 50 },
        ],
    },
    {
        nombreProducto: "Gorra CAP",
        variantes: [
            { nombreVariante: "Color Negro", precio: 8500, stock: 50 },
            { nombreVariante: "Color Blanco", precio: 8500, stock: 50 },
        ],
    },
];

export const ENTIDADES_EMISORAS_SEED: EntidadEmisoraSeed[] = [
    { nombre: "Mercado Pago", cuit: "30-70962158-2" },
    { nombre: "Banco Provincia", cuit: "33-99924210-9" },
];

// Dorsales 101..145 con chip RFID UHF (EPC hexadecimal) y dorsales 201..215 sin chip (clasificación manual).
// Se evitan los números 501..504, 600, 701, 702, 801, 802, 900 y 901 usados por la suite de tests.
export const INVENTARIO_DORSALES_SEED: ItemDorsalSeed[] = [
    ...Array.from({ length: 45 }, (_, i) => {
        const num = 101 + i;
        return {
            numero: String(num),
            chipNumero: `E2801160600002054C2A${String(num).padStart(4, "0")}`,
        };
    }),
    ...Array.from({ length: 15 }, (_, i) => ({
        numero: String(201 + i),
    })),
];

export const LECTORES_RFID_SEED: LectorRfidSeed[] = [
    { codigo: 1001, fechaHora: new Date("2026-10-18T07:30:00.000Z") },
    { codigo: 1002, fechaHora: new Date("2026-12-12T07:30:00.000Z") },
];

// ============================================================================
// 4. CARRERAS (TODOS LOS ESTADOS DE EstadoCarrera REPRESENTADOS)
// ============================================================================

const IMG_BOSQUE =
    "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcS8EjCtKb-4OPjBvQIZ2uHzh4WcEoBhY6XW1wCpQz4P8C61G18Nz3flBs4&s=10";
const IMG_VILLERA =
    "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcScWSQ8Qa-Gq_f8YeoQRu2JVESzFOZJoUlTgii_QXdu5e7asJWpG5284I_G&s=10";

export const CARRERAS_SEED: CarreraSeed[] = [
    {
        clave: "creada-cross-ecologico",
        nombre: "Cross Country Parque Ecológico",
        fechaHoraCarrera: new Date("2027-09-12T09:00:00.000Z"),
        fechaHoraEntregaKits: new Date("2027-09-11T10:00:00.000Z"),
        imagenUrl: IMG_BOSQUE,
        descripcion: "Fecha de primavera del calendario de cross del CAVP en los senderos de City Bell.",
        participantesMax: 400,
        lugarNombre: "Parque Ecológico",
        estadoObjetivo: EstadoCarrera.Creada,
        distancias: [
            { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva, precioDistancia: 18000 },
            { kilometraje: 5, tipoDistancia: TipoDistancia.Participativa, precioDistancia: 12000 },
        ],
    },
    {
        clave: "publicada-malvinas",
        nombre: "Prueba Atlética Héroes de Malvinas",
        fechaHoraCarrera: new Date("2027-04-02T08:30:00.000Z"),
        fechaHoraEntregaKits: new Date("2027-04-01T10:00:00.000Z"),
        imagenUrl: IMG_BOSQUE,
        descripcion: "Tradicional homenaje platense fiscalizado por el CAVP con circuito certificado.",
        participantesMax: 800,
        lugarNombre: "Predio CEF N°2",
        estadoObjetivo: EstadoCarrera.Publicada,
        distancias: [
            { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva, precioDistancia: 20000 },
            { kilometraje: 5, tipoDistancia: TipoDistancia.Participativa, precioDistancia: 14000 },
        ],
    },
    {
        clave: "activa-tres-ciudades",
        nombre: "Las Tres Ciudades",
        fechaHoraCarrera: new Date("2027-03-19T08:00:00.000Z"),
        fechaHoraEntregaKits: new Date("2027-03-18T08:00:00.000Z"),
        imagenUrl: IMG_BOSQUE,
        descripcion: "La Media Maratón más antigua de la Provincia uniendo Ensenada, Berisso y La Plata.",
        participantesMax: 1500,
        lugarNombre: "Paseo del Bosque",
        estadoObjetivo: EstadoCarrera.Activa,
        distancias: [
            { kilometraje: 21, tipoDistancia: TipoDistancia.Competitiva, precioDistancia: 30000 },
            { kilometraje: 21, tipoDistancia: TipoDistancia.Participativa, precioDistancia: 20000 },
            { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva, precioDistancia: 20000 },
            { kilometraje: 10, tipoDistancia: TipoDistancia.Participativa, precioDistancia: 15000 },
        ],
    },
    {
        clave: "kits-maraton-villera",
        nombre: "Maratón Villera",
        fechaHoraCarrera: new Date("2027-06-22T08:00:00.000Z"),
        fechaHoraEntregaKits: new Date("2027-06-21T10:00:00.000Z"),
        imagenUrl: IMG_VILLERA,
        descripcion: "En el marco de los festejos por los 100 años del Club Atlético Villa San Carlos, ¡la Maratón Villera!",
        participantesMax: 500,
        lugarNombre: "Club Villa San Carlos",
        estadoObjetivo: EstadoCarrera.Entrega_kits,
        distancias: [
            { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva, precioDistancia: 20000 },
            { kilometraje: 5, tipoDistancia: TipoDistancia.Competitiva, precioDistancia: 15000 },
            { kilometraje: 5, tipoDistancia: TipoDistancia.Participativa, precioDistancia: 15000 },
        ],
    },
    {
        clave: "en-curso-inmigrante",
        nombre: "Carrera del Inmigrante",
        fechaHoraCarrera: new Date("2026-12-12T08:00:00.000Z"),
        fechaHoraEntregaKits: new Date("2026-12-11T10:00:00.000Z"),
        imagenUrl: IMG_VILLERA,
        descripcion: "Clásica prueba atlética de Berisso fiscalizada por el CAVP, actualmente en plena competencia.",
        participantesMax: 600,
        lugarNombre: "Club Villa San Carlos",
        estadoObjetivo: EstadoCarrera.En_curso,
        ejecucion: {
            fechaHoraInicio: new Date("2026-12-12T08:04:00.000Z"),
        },
        distancias: [
            { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva, precioDistancia: 18000 },
            { kilometraje: 5, tipoDistancia: TipoDistancia.Participativa, precioDistancia: 12000 },
        ],
    },
    {
        clave: "finalizada-aniversario-cavp",
        nombre: "Gran Carrera Aniversario CAVP",
        fechaHoraCarrera: new Date("2026-10-18T08:00:00.000Z"),
        fechaHoraEntregaKits: new Date("2026-10-17T10:00:00.000Z"),
        imagenUrl: IMG_BOSQUE,
        descripcion: "Prueba oficial finalizada en el Paseo del Bosque con podios completos por género, categorías de edad y PCD.",
        participantesMax: 800,
        lugarNombre: "Paseo del Bosque",
        estadoObjetivo: EstadoCarrera.Finalizada,
        ejecucion: {
            fechaHoraInicio: new Date("2026-10-18T08:02:00.000Z"),
            fechaHoraFin: new Date("2026-10-18T10:15:00.000Z"),
        },
        distancias: [
            { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva, precioDistancia: 18000 },
            { kilometraje: 5, tipoDistancia: TipoDistancia.Competitiva, precioDistancia: 15000 },
        ],
    },
    {
        clave: "cancelada-nocturna",
        nombre: "Cross Nocturno Punta Lara",
        fechaHoraCarrera: new Date("2026-11-15T20:00:00.000Z"),
        fechaHoraEntregaKits: new Date("2026-11-15T14:00:00.000Z"),
        imagenUrl: IMG_BOSQUE,
        descripcion: "Evento nocturno suspendido por alerta meteorológica en la ribera de Ensenada.",
        participantesMax: 300,
        lugarNombre: "Costanera Punta Lara",
        estadoObjetivo: EstadoCarrera.Cancelada,
        distancias: [
            { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva, precioDistancia: 16000 },
            { kilometraje: 5, tipoDistancia: TipoDistancia.Participativa, precioDistancia: 10000 },
        ],
    },
];

// ============================================================================
// 5. CORREDORES SIN CUENTA DE USUARIO (WEB / HISTÓRICOS)
// ============================================================================

const CONTACTO_ENTRENADORA: DatosPersonaSeed = {
    dni: "60000001",
    nombre: "Marta",
    apellido: "Domínguez",
    telefono: "2215000001",
};

const CONTACTO_FAMILIAR_A: DatosPersonaSeed = {
    dni: "60000002",
    nombre: "Ricardo",
    apellido: "Sosa",
    telefono: "2215000002",
};

const CONTACTO_FAMILIAR_B: DatosPersonaSeed = {
    dni: "60000003",
    nombre: "Claudia",
    apellido: "Ferreyra",
    telefono: "2215000003",
};

const APTO_VIGENTE: DatosAptoMedicoSeed = {
    aprobado: true,
    fechaVencimiento: new Date("2028-06-30T00:00:00.000Z"),
};

export const CORREDORES_SIN_USUARIO_SEED: CorredorSinUsuarioSeed[] = [
    // ---- Corredores históricos del seed original (con cuenta web sin rol administrativo) ----
    {
        email: "lucas.gomez@cap.test",
        persona: { dni: "33333333", nombre: "Lucas", apellido: "Gómez", telefono: "2210000033" },
        corredor: {
            fechaNacimiento: new Date("2000-05-15T00:00:00.000Z"), // 25 a 29
            sexo: Sexo.Masculino,
            contactoEmergencia: { dni: "88888888", nombre: "Pedro", apellido: "Gómez", telefono: "2210000088" },
            aptosMedicos: [APTO_VIGENTE],
        },
    },
    {
        email: "martina.lopez@cap.test",
        persona: { dni: "55555555", nombre: "Martina", apellido: "López", telefono: "2210000044" },
        corredor: {
            fechaNacimiento: new Date("2001-08-12T00:00:00.000Z"), // 25 a 29
            sexo: Sexo.Femenino,
            contactoEmergencia: { dni: "77777777", nombre: "Laura", apellido: "López", telefono: "2210000077" },
        },
    },

    // ---- Rama Femenina (todas las franjas etarias + discapacidades, provenientes del sistema web) ----
    {
        email: "sofia.aguirre@cap.test",
        persona: { dni: "40100001", nombre: "Sofía", apellido: "Aguirre", telefono: "2214100001" },
        corredor: { fechaNacimiento: new Date("2010-03-14T00:00:00.000Z"), sexo: Sexo.Femenino, contactoEmergencia: CONTACTO_ENTRENADORA, aptosMedicos: [APTO_VIGENTE] }, // 14 a 17
    },
    {
        email: "camila.villarreal@cap.test",
        persona: { dni: "40100002", nombre: "Camila", apellido: "Villarreal", telefono: "2214100002" },
        corredor: { fechaNacimiento: new Date("1998-07-20T00:00:00.000Z"), sexo: Sexo.Femenino, contactoEmergencia: CONTACTO_FAMILIAR_A, aptosMedicos: [APTO_VIGENTE] }, // 25 a 29
    },
    {
        email: "julieta.pereyra@cap.test",
        persona: { dni: "40100003", nombre: "Julieta", apellido: "Pereyra", telefono: "2214100003" },
        corredor: { fechaNacimiento: new Date("1994-02-11T00:00:00.000Z"), sexo: Sexo.Femenino, contactoEmergencia: CONTACTO_FAMILIAR_B, aptosMedicos: [APTO_VIGENTE] }, // 30 a 34
    },
    {
        email: "carolina.bustos@cap.test",
        persona: { dni: "40100004", nombre: "Carolina", apellido: "Bustos", telefono: "2214100004" },
        corredor: { fechaNacimiento: new Date("1989-06-05T00:00:00.000Z"), sexo: Sexo.Femenino, contactoEmergencia: CONTACTO_ENTRENADORA, aptosMedicos: [APTO_VIGENTE] }, // 35 a 39
    },
    {
        email: "natalia.quiroga@cap.test",
        persona: { dni: "40100005", nombre: "Natalia", apellido: "Quiroga", telefono: "2214100005" },
        corredor: { fechaNacimiento: new Date("1984-01-25T00:00:00.000Z"), sexo: Sexo.Femenino, contactoEmergencia: CONTACTO_FAMILIAR_A, aptosMedicos: [APTO_VIGENTE] }, // 40 a 44
    },
    {
        email: "mariana.ledesma@cap.test",
        persona: { dni: "40100006", nombre: "Mariana", apellido: "Ledesma", telefono: "2214100006" },
        corredor: { fechaNacimiento: new Date("1979-08-30T00:00:00.000Z"), sexo: Sexo.Femenino, contactoEmergencia: CONTACTO_FAMILIAR_B, aptosMedicos: [APTO_VIGENTE] }, // 45 a 49
    },
    {
        email: "patricia.moyano@cap.test",
        persona: { dni: "40100007", nombre: "Patricia", apellido: "Moyano", telefono: "2214100007" },
        corredor: { fechaNacimiento: new Date("1969-05-18T00:00:00.000Z"), sexo: Sexo.Femenino, contactoEmergencia: CONTACTO_ENTRENADORA, aptosMedicos: [APTO_VIGENTE] }, // 55 a 59
    },
    {
        email: "graciela.roldan@cap.test",
        persona: { dni: "40100008", nombre: "Graciela", apellido: "Roldán", telefono: "2214100008" },
        corredor: { fechaNacimiento: new Date("1962-09-03T00:00:00.000Z"), sexo: Sexo.Femenino, contactoEmergencia: CONTACTO_FAMILIAR_A, aptosMedicos: [APTO_VIGENTE] }, // 60 a 64
    },
    {
        email: "susana.cardenas@cap.test",
        persona: { dni: "40100009", nombre: "Susana", apellido: "Cárdenas", telefono: "2214100009" },
        corredor: { fechaNacimiento: new Date("1958-04-22T00:00:00.000Z"), sexo: Sexo.Femenino, contactoEmergencia: CONTACTO_FAMILIAR_B, aptosMedicos: [APTO_VIGENTE] }, // 65 a 69
    },
    {
        email: "mirta.salgado@cap.test",
        persona: { dni: "40100010", nombre: "Mirta", apellido: "Salgado", telefono: "2214100010" },
        corredor: { fechaNacimiento: new Date("1953-07-10T00:00:00.000Z"), sexo: Sexo.Femenino, contactoEmergencia: CONTACTO_ENTRENADORA, aptosMedicos: [APTO_VIGENTE] }, // 70 a 74
    },
    {
        email: "nelida.benitez@cap.test",
        persona: { dni: "40100011", nombre: "Nélida", apellido: "Benítez", telefono: "2214100011" },
        corredor: { fechaNacimiento: new Date("1948-02-28T00:00:00.000Z"), sexo: Sexo.Femenino, contactoEmergencia: CONTACTO_FAMILIAR_A, aptosMedicos: [APTO_VIGENTE] }, // 75 a 79
    },
    {
        email: "elsa.echeverria@cap.test",
        persona: { dni: "40100012", nombre: "Elsa", apellido: "Echeverría", telefono: "2214100012" },
        corredor: { fechaNacimiento: new Date("1943-06-15T00:00:00.000Z"), sexo: Sexo.Femenino, contactoEmergencia: CONTACTO_FAMILIAR_B, aptosMedicos: [APTO_VIGENTE] }, // +80
    },
    {
        email: "rocio.mansilla@cap.test",
        persona: { dni: "40100013", nombre: "Rocío", apellido: "Mansilla", telefono: "2214100013" },
        corredor: { fechaNacimiento: new Date("1993-04-09T00:00:00.000Z"), sexo: Sexo.Femenino, discapacidad: Discapacidad.Discapacidad_visual, contactoEmergencia: CONTACTO_ENTRENADORA, aptosMedicos: [APTO_VIGENTE] },
    },
    {
        email: "florencia.ibanez@cap.test",
        persona: { dni: "40100014", nombre: "Florencia", apellido: "Ibáñez", telefono: "2214100014" },
        corredor: { fechaNacimiento: new Date("1987-08-19T00:00:00.000Z"), sexo: Sexo.Femenino, discapacidad: Discapacidad.Discapacidad_silla, contactoEmergencia: CONTACTO_FAMILIAR_A, aptosMedicos: [APTO_VIGENTE] },
    },
    {
        email: "lorena.peralta@cap.test",
        persona: { dni: "40100015", nombre: "Lorena", apellido: "Peralta", telefono: "2214100015" },
        corredor: { fechaNacimiento: new Date("1991-03-27T00:00:00.000Z"), sexo: Sexo.Femenino, discapacidad: Discapacidad.Discapacidad_general, contactoEmergencia: CONTACTO_FAMILIAR_B, aptosMedicos: [APTO_VIGENTE] },
    },

    // ---- Rama Masculina (todas las franjas etarias + podio completo de 5 en 40-44 + discapacidades) ----
    {
        email: "tomas.santillan@cap.test",
        persona: { dni: "40100016", nombre: "Tomás", apellido: "Santillán", telefono: "2214100016" },
        corredor: { fechaNacimiento: new Date("2009-05-12T00:00:00.000Z"), sexo: Sexo.Masculino, contactoEmergencia: CONTACTO_ENTRENADORA, aptosMedicos: [APTO_VIGENTE] }, // 14 a 17
    },
    {
        email: "mateo.ceballos@cap.test",
        persona: { dni: "40100017", nombre: "Mateo", apellido: "Ceballos", telefono: "2214100017" },
        corredor: { fechaNacimiento: new Date("2004-03-08T00:00:00.000Z"), sexo: Sexo.Masculino, contactoEmergencia: CONTACTO_FAMILIAR_A, aptosMedicos: [APTO_VIGENTE] }, // 18 a 24
    },
    {
        email: "facundo.acosta@cap.test",
        persona: { dni: "40100018", nombre: "Facundo", apellido: "Acosta", telefono: "2214100018" },
        corredor: { fechaNacimiento: new Date("1993-09-14T00:00:00.000Z"), sexo: Sexo.Masculino, contactoEmergencia: CONTACTO_FAMILIAR_B, aptosMedicos: [APTO_VIGENTE] }, // 30 a 34
    },
    {
        email: "nicolas.zarate@cap.test",
        persona: { dni: "40100019", nombre: "Nicolás", apellido: "Zárate", telefono: "2214100019" },
        corredor: { fechaNacimiento: new Date("1988-07-02T00:00:00.000Z"), sexo: Sexo.Masculino, contactoEmergencia: CONTACTO_ENTRENADORA, aptosMedicos: [APTO_VIGENTE] }, // 35 a 39
    },
    {
        email: "diego.carrizo@cap.test",
        persona: { dni: "40100020", nombre: "Diego", apellido: "Carrizo", telefono: "2214100020" },
        corredor: { fechaNacimiento: new Date("1984-04-16T00:00:00.000Z"), sexo: Sexo.Masculino, contactoEmergencia: CONTACTO_FAMILIAR_A, aptosMedicos: [APTO_VIGENTE] }, // 40 a 44 (#1)
    },
    {
        email: "sebastian.molina@cap.test",
        persona: { dni: "40100021", nombre: "Sebastián", apellido: "Molina", telefono: "2214100021" },
        corredor: { fechaNacimiento: new Date("1983-08-21T00:00:00.000Z"), sexo: Sexo.Masculino, contactoEmergencia: CONTACTO_FAMILIAR_B, aptosMedicos: [APTO_VIGENTE] }, // 40 a 44 (#2)
    },
    {
        email: "pablo.herrera@cap.test",
        persona: { dni: "40100022", nombre: "Pablo", apellido: "Herrera", telefono: "2214100022" },
        corredor: { fechaNacimiento: new Date("1985-02-04T00:00:00.000Z"), sexo: Sexo.Masculino, contactoEmergencia: CONTACTO_ENTRENADORA, aptosMedicos: [APTO_VIGENTE] }, // 40 a 44 (#3)
    },
    {
        email: "martin.godoy@cap.test",
        persona: { dni: "40100023", nombre: "Martín", apellido: "Godoy", telefono: "2214100023" },
        corredor: { fechaNacimiento: new Date("1982-06-29T00:00:00.000Z"), sexo: Sexo.Masculino, contactoEmergencia: CONTACTO_FAMILIAR_A, aptosMedicos: [APTO_VIGENTE] }, // 40 a 44 (#4)
    },
    {
        email: "andres.villalba@cap.test",
        persona: { dni: "40100024", nombre: "Andrés", apellido: "Villalba", telefono: "2214100024" },
        corredor: { fechaNacimiento: new Date("1986-01-11T00:00:00.000Z"), sexo: Sexo.Masculino, contactoEmergencia: CONTACTO_FAMILIAR_B, aptosMedicos: [APTO_VIGENTE] }, // 40 a 44 (#5)
    },
    {
        email: "javier.ocampo@cap.test",
        persona: { dni: "40100025", nombre: "Javier", apellido: "Ocampo", telefono: "2214100025" },
        corredor: { fechaNacimiento: new Date("1978-05-23T00:00:00.000Z"), sexo: Sexo.Masculino, contactoEmergencia: CONTACTO_ENTRENADORA, aptosMedicos: [APTO_VIGENTE] }, // 45 a 49
    },
    {
        email: "marcelo.ponce@cap.test",
        persona: { dni: "40100026", nombre: "Marcelo", apellido: "Ponce", telefono: "2214100026" },
        corredor: { fechaNacimiento: new Date("1973-03-17T00:00:00.000Z"), sexo: Sexo.Masculino, contactoEmergencia: CONTACTO_FAMILIAR_A, aptosMedicos: [APTO_VIGENTE] }, // 50 a 54
    },
    {
        email: "guillermo.navarro@cap.test",
        persona: { dni: "40100027", nombre: "Guillermo", apellido: "Navarro", telefono: "2214100027" },
        corredor: { fechaNacimiento: new Date("1968-07-09T00:00:00.000Z"), sexo: Sexo.Masculino, contactoEmergencia: CONTACTO_FAMILIAR_B, aptosMedicos: [APTO_VIGENTE] }, // 55 a 59
    },
    {
        email: "ruben.maidana@cap.test",
        persona: { dni: "40100028", nombre: "Rubén", apellido: "Maidana", telefono: "2214100028" },
        corredor: { fechaNacimiento: new Date("1959-02-14T00:00:00.000Z"), sexo: Sexo.Masculino, contactoEmergencia: CONTACTO_ENTRENADORA, aptosMedicos: [APTO_VIGENTE] }, // 65 a 69
    },
    {
        email: "jorge.correa@cap.test",
        persona: { dni: "40100029", nombre: "Jorge", apellido: "Correa", telefono: "2214100029" },
        corredor: { fechaNacimiento: new Date("1954-08-06T00:00:00.000Z"), sexo: Sexo.Masculino, contactoEmergencia: CONTACTO_FAMILIAR_A, aptosMedicos: [APTO_VIGENTE] }, // 70 a 74
    },
    {
        email: "alberto.gimenez@cap.test",
        persona: { dni: "40100030", nombre: "Alberto", apellido: "Giménez", telefono: "2214100030" },
        corredor: { fechaNacimiento: new Date("1949-04-01T00:00:00.000Z"), sexo: Sexo.Masculino, contactoEmergencia: CONTACTO_FAMILIAR_B, aptosMedicos: [APTO_VIGENTE] }, // 75 a 79
    },
    {
        email: "hernan.figueroa@cap.test",
        persona: { dni: "40100031", nombre: "Hernán", apellido: "Figueroa", telefono: "2214100031" },
        corredor: { fechaNacimiento: new Date("1990-06-18T00:00:00.000Z"), sexo: Sexo.Masculino, discapacidad: Discapacidad.Discapacidad_general, contactoEmergencia: CONTACTO_ENTRENADORA, aptosMedicos: [APTO_VIGENTE] },
    },
    {
        email: "gabriel.paz@cap.test",
        persona: { dni: "40100032", nombre: "Gabriel", apellido: "Paz", telefono: "2214100032" },
        corredor: { fechaNacimiento: new Date("1985-09-25T00:00:00.000Z"), sexo: Sexo.Masculino, discapacidad: Discapacidad.Discapacidad_visual, contactoEmergencia: CONTACTO_FAMILIAR_A, aptosMedicos: [APTO_VIGENTE] },
    },
    {
        email: "ramiro.caceres@cap.test",
        persona: { dni: "40100033", nombre: "Ramiro", apellido: "Cáceres", telefono: "2214100033" },
        corredor: { fechaNacimiento: new Date("1995-01-30T00:00:00.000Z"), sexo: Sexo.Masculino, discapacidad: Discapacidad.Discapacidad_silla, contactoEmergencia: CONTACTO_FAMILIAR_B, aptosMedicos: [APTO_VIGENTE] },
    },

    // ---- Casos específicos de validación de Apto Médico en Entrega de Kits (10K Competitiva) ----
    {
        // Sin ningún apto médico cargado: bloqueado hasta cargarlo en mesa de acreditación
        email: "agustina.farias@cap.test",
        persona: { dni: "40100034", nombre: "Agustina", apellido: "Farias", telefono: "2214100034" },
        corredor: { fechaNacimiento: new Date("1996-11-04T00:00:00.000Z"), sexo: Sexo.Femenino, contactoEmergencia: CONTACTO_FAMILIAR_A },
    },
    {
        // Apto médico aprobado pero vencido antes de la carrera
        email: "leandro.quinones@cap.test",
        persona: { dni: "40100035", nombre: "Leandro", apellido: "Quiñones", telefono: "2214100035" },
        corredor: {
            fechaNacimiento: new Date("1992-01-19T00:00:00.000Z"),
            sexo: Sexo.Masculino,
            contactoEmergencia: CONTACTO_FAMILIAR_B,
            aptosMedicos: [{ aprobado: true, fechaVencimiento: new Date("2026-05-01T00:00:00.000Z") }],
        },
    },
    {
        // Apto médico con fecha futura pero pendiente de aprobación (aprobado: false)
        email: "micaela.serrano@cap.test",
        persona: { dni: "40100036", nombre: "Micaela", apellido: "Serrano", telefono: "2214100036" },
        corredor: {
            fechaNacimiento: new Date("1997-08-23T00:00:00.000Z"),
            sexo: Sexo.Femenino,
            contactoEmergencia: CONTACTO_ENTRENADORA,
            aptosMedicos: [{ aprobado: false, fechaVencimiento: new Date("2028-05-01T00:00:00.000Z") }],
        },
    },
];

// ============================================================================
// 6. INSCRIPCIONES ONLINE (PROVENIENTES DEL SISTEMA WEB) Y PRESENCIALES
// ============================================================================

export const INSCRIPCIONES_ONLINE_SEED: InscripcionOnlineSeed[] = [
    // ---- Carrera Activa: "Las Tres Ciudades" ----
    {
        carreraClave: "activa-tres-ciudades",
        corredorDni: "22222222", // Bianca Petz
        distancia: { kilometraje: 21, tipoDistancia: TipoDistancia.Competitiva },
        estadoInscripcion: EstadoInscripcion.Pagada,
        estadoCompra: EstadoCompra.Pagada,
        entidadEmisoraNombre: "Mercado Pago",
        codigoComprobante: "MP-2027-00101",
        equipo: { nombre: "CAVP La Plata", codigoEquipo: "CAVP" },
    },
    {
        carreraClave: "activa-tres-ciudades",
        corredorDni: "16450101", // Héctor Etcheverry
        distancia: { kilometraje: 21, tipoDistancia: TipoDistancia.Competitiva },
        estadoInscripcion: EstadoInscripcion.Pagada,
        estadoCompra: EstadoCompra.Pagada,
        entidadEmisoraNombre: "Banco Provincia",
        codigoComprobante: "BAPRO-2027-00442",
        equipo: { nombre: "CAVP La Plata", codigoEquipo: "CAVP" },
    },
    {
        carreraClave: "activa-tres-ciudades",
        corredorDni: "40100002", // Camila Villarreal (pago pendiente en la web)
        distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Participativa },
        estadoInscripcion: EstadoInscripcion.En_proceso,
        estadoCompra: EstadoCompra.En_proceso,
    },

    // ---- Carrera en Entrega_kits: "Maratón Villera" ----
    // 1) Inscripciones pagas listas para retirar dorsal por DNI (incluye Bianca y Lucas sin kit previo)
    {
        carreraClave: "kits-maraton-villera",
        corredorDni: "22222222", // Bianca Petz
        distancia: { kilometraje: 5, tipoDistancia: TipoDistancia.Competitiva },
        estadoInscripcion: EstadoInscripcion.Pagada,
        estadoCompra: EstadoCompra.Pagada,
        entidadEmisoraNombre: "Mercado Pago",
        codigoComprobante: "MP-VILL-0001",
    },
    {
        carreraClave: "kits-maraton-villera",
        corredorDni: "33333333", // Lucas Gómez
        distancia: { kilometraje: 5, tipoDistancia: TipoDistancia.Competitiva },
        estadoInscripcion: EstadoInscripcion.Pagada,
        estadoCompra: EstadoCompra.Pagada,
        entidadEmisoraNombre: "Mercado Pago",
        codigoComprobante: "MP-VILL-0002",
    },
    {
        carreraClave: "kits-maraton-villera",
        corredorDni: "16450101", // Héctor Etcheverry
        distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva },
        estadoInscripcion: EstadoInscripcion.Pagada,
        estadoCompra: EstadoCompra.Pagada,
        entidadEmisoraNombre: "Banco Provincia",
        codigoComprobante: "BAPRO-VILL-0003",
        equipo: { nombre: "CAVP La Plata", codigoEquipo: "CAVP" },
    },
    {
        carreraClave: "kits-maraton-villera",
        corredorDni: "24780202", // Valeria Mandarino
        distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva },
        estadoInscripcion: EstadoInscripcion.Pagada,
        estadoCompra: EstadoCompra.Pagada,
        entidadEmisoraNombre: "Mercado Pago",
        codigoComprobante: "MP-VILL-0004",
    },
    {
        carreraClave: "kits-maraton-villera",
        corredorDni: "40100001", // Sofía Aguirre
        distancia: { kilometraje: 5, tipoDistancia: TipoDistancia.Participativa },
        estadoInscripcion: EstadoInscripcion.Pagada,
        estadoCompra: EstadoCompra.Pagada,
        entidadEmisoraNombre: "Mercado Pago",
        codigoComprobante: "MP-VILL-0005",
    },
    {
        carreraClave: "kits-maraton-villera",
        corredorDni: "40100003", // Julieta Pereyra
        distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva },
        estadoInscripcion: EstadoInscripcion.Pagada,
        estadoCompra: EstadoCompra.Pagada,
        entidadEmisoraNombre: "Mercado Pago",
        codigoComprobante: "MP-VILL-0006",
    },
    {
        carreraClave: "kits-maraton-villera",
        corredorDni: "40100018", // Facundo Acosta
        distancia: { kilometraje: 5, tipoDistancia: TipoDistancia.Competitiva },
        estadoInscripcion: EstadoInscripcion.Pagada,
        estadoCompra: EstadoCompra.Pagada,
        entidadEmisoraNombre: "Banco Provincia",
        codigoComprobante: "BAPRO-VILL-0007",
    },
    {
        carreraClave: "kits-maraton-villera",
        corredorDni: "40100020", // Diego Carrizo
        distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva },
        estadoInscripcion: EstadoInscripcion.Pagada,
        estadoCompra: EstadoCompra.Pagada,
        entidadEmisoraNombre: "Mercado Pago",
        codigoComprobante: "MP-VILL-0008",
    },
    // 2) Kits ya entregados (EstadoInscripcion.Confirmada vía entregaKitService: con chip RFID y manual sin chip)
    {
        carreraClave: "kits-maraton-villera",
        corredorDni: "40100004", // Carolina Bustos -> Dorsal 101 (con chip RFID)
        distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva },
        estadoInscripcion: EstadoInscripcion.Pagada,
        estadoCompra: EstadoCompra.Pagada,
        entidadEmisoraNombre: "Mercado Pago",
        codigoComprobante: "MP-VILL-0009",
        entregarDorsal: { numero: "101" },
    },
    {
        carreraClave: "kits-maraton-villera",
        corredorDni: "40100017", // Mateo Ceballos -> Dorsal 201 (sin chip, dorsal manual)
        distancia: { kilometraje: 5, tipoDistancia: TipoDistancia.Participativa },
        estadoInscripcion: EstadoInscripcion.Pagada,
        estadoCompra: EstadoCompra.Pagada,
        entidadEmisoraNombre: "Mercado Pago",
        codigoComprobante: "MP-VILL-0010",
        entregarDorsal: { numero: "201" },
    },
    // 3) Inscripciones bloqueadas al intentar entregar kit (impaga, sin apto, apto vencido, apto no aprobado)
    {
        carreraClave: "kits-maraton-villera",
        corredorDni: "55555555", // Martina López -> En_proceso (impaga)
        distancia: { kilometraje: 5, tipoDistancia: TipoDistancia.Competitiva },
        estadoInscripcion: EstadoInscripcion.En_proceso,
        estadoCompra: EstadoCompra.En_proceso,
    },
    {
        carreraClave: "kits-maraton-villera",
        corredorDni: "40100034", // Agustina Farias -> 10K Competitiva sin apto médico
        distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva },
        estadoInscripcion: EstadoInscripcion.Pagada,
        estadoCompra: EstadoCompra.Pagada,
        entidadEmisoraNombre: "Mercado Pago",
        codigoComprobante: "MP-VILL-0011",
    },
    {
        carreraClave: "kits-maraton-villera",
        corredorDni: "40100035", // Leandro Quiñones -> 10K Competitiva con apto médico vencido + remera y gorra
        distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva },
        estadoInscripcion: EstadoInscripcion.Pagada,
        estadoCompra: EstadoCompra.Pagada,
        entidadEmisoraNombre: "Mercado Pago",
        codigoComprobante: "MP-VILL-0012",
        productos: [
            { nombreProducto: "Remera Atulp", nombreVariante: "Talle L", cantidad: 1 },
            { nombreProducto: "Gorra CAP", nombreVariante: "Color Negro", cantidad: 1 },
        ],
    },
    {
        carreraClave: "kits-maraton-villera",
        corredorDni: "40100036", // Micaela Serrano -> 10K Competitiva con apto no aprobado
        distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva },
        estadoInscripcion: EstadoInscripcion.Pagada,
        estadoCompra: EstadoCompra.Pagada,
        entidadEmisoraNombre: "Mercado Pago",
        codigoComprobante: "MP-VILL-0013",
    },
    // 4) Estados restantes de Compra / Inscripcion online: Expirada y Reembolsada
    {
        carreraClave: "kits-maraton-villera",
        corredorDni: "40100005", // Natalia Quiroga -> Compra Expirada / Inscripción Anulada
        distancia: { kilometraje: 5, tipoDistancia: TipoDistancia.Competitiva },
        estadoInscripcion: EstadoInscripcion.Anulada,
        estadoCompra: EstadoCompra.Expirada,
    },
    {
        carreraClave: "kits-maraton-villera",
        corredorDni: "40100006", // Mariana Ledesma -> Compra Reembolsada / Inscripción Anulada
        distancia: { kilometraje: 5, tipoDistancia: TipoDistancia.Participativa },
        estadoInscripcion: EstadoInscripcion.Anulada,
        estadoCompra: EstadoCompra.Reembolsada,
        entidadEmisoraNombre: "Mercado Pago",
        codigoComprobante: "MP-VILL-REEMB-01",
    },

    // ---- Carrera En_curso: "Carrera del Inmigrante" ----
    // 10K Competitiva (con chips RFID, dorsales 103..110): 8 participantes confirmados
    { carreraClave: "en-curso-inmigrante", corredorDni: "40100020", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "103" } },
    { carreraClave: "en-curso-inmigrante", corredorDni: "40100018", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "104" } },
    { carreraClave: "en-curso-inmigrante", corredorDni: "22222222", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "105" } },
    { carreraClave: "en-curso-inmigrante", corredorDni: "16450101", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "106" } },
    { carreraClave: "en-curso-inmigrante", corredorDni: "24780202", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "107" } },
    { carreraClave: "en-curso-inmigrante", corredorDni: "40100003", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "108" } },
    { carreraClave: "en-curso-inmigrante", corredorDni: "40100025", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "109" } }, // DNS (No_largo)
    { carreraClave: "en-curso-inmigrante", corredorDni: "40100026", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "110" } }, // Descalificado

    // 5K Participativa (dorsales manuales sin chip 202..206: puestos entregados en mano esperando Excel de tiempos parciales)
    { carreraClave: "en-curso-inmigrante", corredorDni: "40100001", distancia: { kilometraje: 5, tipoDistancia: TipoDistancia.Participativa }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "202" } },
    { carreraClave: "en-curso-inmigrante", corredorDni: "40100016", distancia: { kilometraje: 5, tipoDistancia: TipoDistancia.Participativa }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "203" } },
    { carreraClave: "en-curso-inmigrante", corredorDni: "40100002", distancia: { kilometraje: 5, tipoDistancia: TipoDistancia.Participativa }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "204" } },
    { carreraClave: "en-curso-inmigrante", corredorDni: "40100007", distancia: { kilometraje: 5, tipoDistancia: TipoDistancia.Participativa }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "205" } },
    { carreraClave: "en-curso-inmigrante", corredorDni: "08320303", distancia: { kilometraje: 5, tipoDistancia: TipoDistancia.Participativa }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "206" } },

    // ---- Carrera Finalizada: "Gran Carrera Aniversario CAVP" ----
    // 10K Competitiva (dorsales con RFID 111..143): 33 participantes (30 Finalizo + 1 No_finalizo + 1 No_largo + 1 Descalificado)
    // Cubre top 5+ General Femenino, top 5+ General Masculino, todas las edades 14-17 a +80, podio de 5 en M 40-44 y las 3 discapacidades.
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100018", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, equipo: { nombre: "Bosque Running", codigoEquipo: "BRUN" }, entregarDorsal: { numero: "111" } },
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100020", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, equipo: { nombre: "CAVP La Plata", codigoEquipo: "CAVP" }, entregarDorsal: { numero: "112" } },
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "33333333", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "113" } },
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100017", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "114" } },
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "22222222", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, equipo: { nombre: "CAVP La Plata", codigoEquipo: "CAVP" }, entregarDorsal: { numero: "115" } },
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100019", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "116" } },
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100021", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, equipo: { nombre: "CAVP La Plata", codigoEquipo: "CAVP" }, entregarDorsal: { numero: "117" } },
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100003", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "118" } },
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100022", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "119" } },
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100002", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "120" } },
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100033", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "121" } }, // PCD Silla M
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100014", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "122" } }, // PCD Silla F
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100016", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "123" } }, // 14-17 M
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100004", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "124" } }, // 35-39 F
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100023", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "125" } }, // 40-44 M (#4)
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100005", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "126" } }, // 40-44 F
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100024", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "127" } }, // 40-44 M (#5)
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100001", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "128" } }, // 14-17 F
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100025", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "129" } }, // 45-49 M
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100006", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "130" } }, // 45-49 F
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100031", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "131" } }, // PCD General M
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "24780202", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, equipo: { nombre: "CAVP La Plata", codigoEquipo: "CAVP" }, entregarDorsal: { numero: "132" } }, // Socia #3, 50-54 F
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100026", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "133" } }, // 50-54 M
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "16450101", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, equipo: { nombre: "CAVP La Plata", codigoEquipo: "CAVP" }, entregarDorsal: { numero: "134" } }, // Socio #2, 60-64 M
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100015", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "135" } }, // PCD General F
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100032", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "136" } }, // PCD Visual M
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100013", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "137" } }, // PCD Visual F
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100008", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "138" } }, // 60-64 F
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "08320303", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, equipo: { nombre: "CAVP La Plata", codigoEquipo: "CAVP" }, entregarDorsal: { numero: "139" } }, // Socio #4, +80 M
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100012", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "140" } }, // +80 F
    // Casos de No_finalizo (queda Pendiente y finalizar() lo pasa a No_finalizo), No_largo y Descalificado en 10K:
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100027", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "141" } }, // Queda Pendiente -> No_finalizo al cerrar
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100028", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "142" } }, // No_largo
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100029", distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "143" } }, // Descalificado

    // 5K Competitiva en Carrera Finalizada (dorsales manuales sin chip 208..211):
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100007", distancia: { kilometraje: 5, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "208" } },
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100009", distancia: { kilometraje: 5, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "209" } },
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100010", distancia: { kilometraje: 5, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "210" } },
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100011", distancia: { kilometraje: 5, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "211" } },
    { carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100030", distancia: { kilometraje: 5, tipoDistancia: TipoDistancia.Competitiva }, estadoInscripcion: EstadoInscripcion.Pagada, estadoCompra: EstadoCompra.Pagada, entregarDorsal: { numero: "212" } },
];

// Corredores que se presentan presencialmente SIN tener cuenta de Usuario en el sistema web:
// se crean íntegramente con inscripcionGestionService.crear() (y prueban además modificar, cargarAptoMedico y anular).
export const INSCRIPCIONES_PRESENCIALES_SEED: InscripcionPresencialSeed[] = [
    // 1) En "Las Tres Ciudades" (Activa): inscripción presencial 10K Competitiva con modificación de equipo y nuevo apto
    {
        carreraClave: "activa-tres-ciudades",
        corredor: {
            dni: "40200001",
            nombre: "Gonzalo",
            apellido: "Barrientos",
            telefono: "2216200001",
            fechaNacimiento: new Date("1991-10-12T00:00:00.000Z"),
            sexo: Sexo.Masculino,
        },
        contactoEmergencia: { dni: "60200001", nombre: "Silvina", apellido: "Barrientos", telefono: "2216290001" },
        distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva },
        aptoMedico: { fechaVencimiento: new Date("2027-08-15T00:00:00.000Z") },
        equipo: { nombre: "Diagonal Runners" },
        modificarEquipo: { nombre: "Diagonal Runners LP", codigoEquipo: "DRLP" },
        cargarAptoAdicional: { fechaVencimiento: new Date("2028-08-15T00:00:00.000Z") },
    },
    // 2) En "Maratón Villera" (Entrega_kits): inscripción presencial lista para retirar dorsal (con compra de remera)
    {
        carreraClave: "kits-maraton-villera",
        corredor: {
            dni: "40200002",
            nombre: "Valentina",
            apellido: "Chávez",
            telefono: "2216200002",
            fechaNacimiento: new Date("1999-04-03T00:00:00.000Z"),
            sexo: Sexo.Femenino,
        },
        contactoEmergencia: { dni: "60200002", nombre: "Raúl", apellido: "Chávez", telefono: "2216290002" },
        distancia: { kilometraje: 5, tipoDistancia: TipoDistancia.Competitiva },
        productos: [{ nombreProducto: "Remera Atulp", nombreVariante: "Talle M", cantidad: 1 }],
    },
    // 3) En "Maratón Villera" (Entrega_kits): inscripción presencial 10K Competitiva con equipo y kit ya entregado
    {
        carreraClave: "kits-maraton-villera",
        corredor: {
            dni: "40200003",
            nombre: "Ezequiel",
            apellido: "Montenegro",
            telefono: "2216200003",
            fechaNacimiento: new Date("1986-12-07T00:00:00.000Z"),
            sexo: Sexo.Masculino,
        },
        contactoEmergencia: { dni: "60200003", nombre: "Lorena", apellido: "Montenegro", telefono: "2216290003" },
        distancia: { kilometraje: 10, tipoDistancia: TipoDistancia.Competitiva },
        aptoMedico: { fechaVencimiento: new Date("2028-01-31T00:00:00.000Z") },
        equipo: { nombre: "Berisso Atletismo", codigoEquipo: "BERI" },
        entregarDorsal: { numero: "102" },
    },
    // 4) En "Maratón Villera" (Entrega_kits): inscripción presencial luego anulada (EstadoInscripcion.Anulada + EstadoCompra.Anulada + reposición de stock)
    {
        carreraClave: "kits-maraton-villera",
        corredor: {
            dni: "40200004",
            nombre: "Damián",
            apellido: "Luján",
            telefono: "2216200004",
            fechaNacimiento: new Date("1995-07-19T00:00:00.000Z"),
            sexo: Sexo.Masculino,
        },
        contactoEmergencia: { dni: "60200001", nombre: "Silvina", apellido: "Barrientos", telefono: "2216290001" },
        distancia: { kilometraje: 5, tipoDistancia: TipoDistancia.Participativa },
        productos: [{ nombreProducto: "Remera Carrera de la Mujer", nombreVariante: "Talle L", cantidad: 1 }],
        anularDespues: true,
    },
];

// ============================================================================
// 7. CLASIFICACIONES, RESULTADOS (RFID + MANUAL) Y CERTIFICADOS
// ============================================================================

export const ACCIONES_CLASIFICACION_SEED: AccionClasificacionSeed[] = [
    // ---- Carrera En_curso ("Carrera del Inmigrante", largada real 08:04:00Z) ----
    // A) 10K Competitiva: detección con RFID (tiempo y hora exacta de llegada + LecturaRFID)
    //    Quedan 3 corredores en Pendiente (16450101, 24780202, 40100003) aún corriendo en el circuito.
    {
        tipo: "resultado",
        carreraClave: "en-curso-inmigrante",
        corredorDni: "40100018", // Facundo Acosta
        puestoGeneral: 1,
        tiempoLlegadaMs: 1_992_000, // 00:33:12
        estadoResultado: EstadoResultado.Oficial,
        fechaHoraRegistro: new Date("2026-12-12T08:37:12.000Z"),
        lecturaRfid: { lectorCodigo: 1002, intensidad: -46 },
    },
    {
        tipo: "resultado",
        carreraClave: "en-curso-inmigrante",
        corredorDni: "40100020", // Diego Carrizo
        puestoGeneral: 2,
        tiempoLlegadaMs: 2_055_000, // 00:34:15
        estadoResultado: EstadoResultado.Oficial,
        fechaHoraRegistro: new Date("2026-12-12T08:38:15.000Z"),
        lecturaRfid: { lectorCodigo: 1002, intensidad: -49 },
    },
    {
        tipo: "resultado",
        carreraClave: "en-curso-inmigrante",
        corredorDni: "22222222", // Bianca Petz (en revisión por llegada ajustada)
        puestoGeneral: 3,
        tiempoLlegadaMs: 2_218_000, // 00:36:58
        estadoResultado: EstadoResultado.En_revision,
        fechaHoraRegistro: new Date("2026-12-12T08:40:58.000Z"),
        lecturaRfid: { lectorCodigo: 1002, intensidad: -54 },
    },
    {
        tipo: "estado",
        carreraClave: "en-curso-inmigrante",
        corredorDni: "40100025",
        nuevoEstado: EstadoClasificacion.No_largo,
    },
    {
        tipo: "estado",
        carreraClave: "en-curso-inmigrante",
        corredorDni: "40100026",
        nuevoEstado: EstadoClasificacion.Descalificado,
    },

    // B) 5K Participativa: modalidad manual actual en línea de meta (tarjetas de puesto entregadas en mano,
    //    tiempoLlegada = null esperando que el cronometrista importe el Excel de tiempos parciales).
    //    Quedan 2 corredores en Pendiente (40100007 y 08320303).
    {
        tipo: "resultado",
        carreraClave: "en-curso-inmigrante",
        corredorDni: "40100016", // Tomás Santillán
        puestoGeneral: 1,
        tiempoLlegadaMs: null,
        estadoResultado: EstadoResultado.En_revision,
        fechaHoraRegistro: new Date("2026-12-12T08:23:10.000Z"),
    },
    {
        tipo: "resultado",
        carreraClave: "en-curso-inmigrante",
        corredorDni: "40100001", // Sofía Aguirre
        puestoGeneral: 2,
        tiempoLlegadaMs: null,
        estadoResultado: EstadoResultado.En_revision,
        fechaHoraRegistro: new Date("2026-12-12T08:24:05.000Z"),
    },
    {
        tipo: "resultado",
        carreraClave: "en-curso-inmigrante",
        corredorDni: "40100002", // Camila Villarreal
        puestoGeneral: 3,
        tiempoLlegadaMs: null,
        estadoResultado: EstadoResultado.En_revision,
        fechaHoraRegistro: new Date("2026-12-12T08:25:42.000Z"),
    },

    // ---- Carrera Finalizada ("Gran Carrera Aniversario CAVP", largada real 08:02:00Z) ----
    // A) 10K Competitiva: 30 llegadas ordenadas (15 Masculino + 15 Femenino), más 1 No_largo, 1 Descalificado,
    //    y 1 corredor (40100027) que queda sin llegada para que carreraEstadoService.finalizar() lo pase a No_finalizo.
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100033", puestoGeneral: 1,  tiempoLlegadaMs: 1_745_000, estadoResultado: EstadoResultado.Oficial,     fechaHoraRegistro: new Date("2026-10-18T08:31:05.000Z"), lecturaRfid: { lectorCodigo: 1001, intensidad: -42 } }, // PCD Silla M
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100014", puestoGeneral: 2,  tiempoLlegadaMs: 1_890_000, estadoResultado: EstadoResultado.Oficial,     fechaHoraRegistro: new Date("2026-10-18T08:33:30.000Z"), lecturaRfid: { lectorCodigo: 1001, intensidad: -44 } }, // PCD Silla F
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100018", puestoGeneral: 3,  tiempoLlegadaMs: 1_964_000, estadoResultado: EstadoResultado.Oficial,     fechaHoraRegistro: new Date("2026-10-18T08:34:44.000Z"), lecturaRfid: { lectorCodigo: 1001, intensidad: -45 } }, // M 30-34
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100020", puestoGeneral: 4,  tiempoLlegadaMs: 2_012_000, estadoResultado: EstadoResultado.Oficial,     fechaHoraRegistro: new Date("2026-10-18T08:35:32.000Z"), lecturaRfid: { lectorCodigo: 1001, intensidad: -47 } }, // M 40-44 (#1)
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "33333333", puestoGeneral: 5,  tiempoLlegadaMs: 2_068_000, estadoResultado: EstadoResultado.Oficial,     fechaHoraRegistro: new Date("2026-10-18T08:36:28.000Z"), lecturaRfid: { lectorCodigo: 1001, intensidad: -48 } }, // M 25-29 (Lucas)
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100017", puestoGeneral: 6,  tiempoLlegadaMs: 2_115_000, estadoResultado: EstadoResultado.Oficial,     fechaHoraRegistro: new Date("2026-10-18T08:37:15.000Z"), lecturaRfid: { lectorCodigo: 1001, intensidad: -46 } }, // M 18-24
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "22222222", puestoGeneral: 7,  tiempoLlegadaMs: 2_174_000, estadoResultado: EstadoResultado.Oficial,     fechaHoraRegistro: new Date("2026-10-18T08:38:14.000Z"), lecturaRfid: { lectorCodigo: 1001, intensidad: -45 } }, // F 18-24 (Bianca, Socia #1)
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100019", puestoGeneral: 8,  tiempoLlegadaMs: 2_210_000, estadoResultado: EstadoResultado.Oficial,     fechaHoraRegistro: new Date("2026-10-18T08:38:50.000Z"), lecturaRfid: { lectorCodigo: 1001, intensidad: -50 } }, // M 35-39
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100021", puestoGeneral: 9,  tiempoLlegadaMs: 2_248_000, estadoResultado: EstadoResultado.Oficial,     fechaHoraRegistro: new Date("2026-10-18T08:39:28.000Z"), lecturaRfid: { lectorCodigo: 1001, intensidad: -49 } }, // M 40-44 (#2)
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100003", puestoGeneral: 10, tiempoLlegadaMs: 2_295_000, estadoResultado: EstadoResultado.Oficial,     fechaHoraRegistro: new Date("2026-10-18T08:40:15.000Z"), lecturaRfid: { lectorCodigo: 1001, intensidad: -51 } }, // F 30-34
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100022", puestoGeneral: 11, tiempoLlegadaMs: 2_332_000, estadoResultado: EstadoResultado.Oficial,     fechaHoraRegistro: new Date("2026-10-18T08:40:52.000Z"), lecturaRfid: { lectorCodigo: 1001, intensidad: -48 } }, // M 40-44 (#3)
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100002", puestoGeneral: 12, tiempoLlegadaMs: 2_376_000, estadoResultado: EstadoResultado.Oficial,     fechaHoraRegistro: new Date("2026-10-18T08:41:36.000Z"), lecturaRfid: { lectorCodigo: 1001, intensidad: -52 } }, // F 25-29
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100016", puestoGeneral: 13, tiempoLlegadaMs: 2_415_000, estadoResultado: EstadoResultado.Oficial,     fechaHoraRegistro: new Date("2026-10-18T08:42:15.000Z"), lecturaRfid: { lectorCodigo: 1001, intensidad: -47 } }, // M 14-17
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100004", puestoGeneral: 14, tiempoLlegadaMs: 2_458_000, estadoResultado: EstadoResultado.Oficial,     fechaHoraRegistro: new Date("2026-10-18T08:42:58.000Z"), lecturaRfid: { lectorCodigo: 1001, intensidad: -53 } }, // F 35-39
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100023", puestoGeneral: 15, tiempoLlegadaMs: 2_499_000, estadoResultado: EstadoResultado.Oficial,     fechaHoraRegistro: new Date("2026-10-18T08:43:39.000Z"), lecturaRfid: { lectorCodigo: 1001, intensidad: -50 } }, // M 40-44 (#4)
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100005", puestoGeneral: 16, tiempoLlegadaMs: 2_542_000, estadoResultado: EstadoResultado.Oficial,     fechaHoraRegistro: new Date("2026-10-18T08:44:22.000Z"), lecturaRfid: { lectorCodigo: 1001, intensidad: -51 } }, // F 40-44
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100024", puestoGeneral: 17, tiempoLlegadaMs: 2_585_000, estadoResultado: EstadoResultado.Oficial,     fechaHoraRegistro: new Date("2026-10-18T08:45:05.000Z"), lecturaRfid: { lectorCodigo: 1001, intensidad: -54 } }, // M 40-44 (#5: completa top 5!)
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100001", puestoGeneral: 18, tiempoLlegadaMs: 2_630_000, estadoResultado: EstadoResultado.Oficial,     fechaHoraRegistro: new Date("2026-10-18T08:45:50.000Z"), lecturaRfid: { lectorCodigo: 1001, intensidad: -49 } }, // F 14-17
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100025", puestoGeneral: 19, tiempoLlegadaMs: 2_678_000, estadoResultado: EstadoResultado.Oficial,     fechaHoraRegistro: new Date("2026-10-18T08:46:38.000Z"), lecturaRfid: { lectorCodigo: 1001, intensidad: -52 } }, // M 45-49
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100006", puestoGeneral: 20, tiempoLlegadaMs: 2_724_000, estadoResultado: EstadoResultado.Oficial,     fechaHoraRegistro: new Date("2026-10-18T08:47:24.000Z"), lecturaRfid: { lectorCodigo: 1001, intensidad: -55 } }, // F 45-49
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100031", puestoGeneral: 21, tiempoLlegadaMs: 2_770_000, estadoResultado: EstadoResultado.Oficial,     fechaHoraRegistro: new Date("2026-10-18T08:48:10.000Z"), lecturaRfid: { lectorCodigo: 1001, intensidad: -50 } }, // PCD General M
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "24780202", puestoGeneral: 22, tiempoLlegadaMs: 2_825_000, estadoResultado: EstadoResultado.Oficial,     fechaHoraRegistro: new Date("2026-10-18T08:49:05.000Z"), lecturaRfid: { lectorCodigo: 1001, intensidad: -48 } }, // F 50-54 (Valeria, Socia #3)
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100026", puestoGeneral: 23, tiempoLlegadaMs: 2_880_000, estadoResultado: EstadoResultado.Oficial,     fechaHoraRegistro: new Date("2026-10-18T08:50:00.000Z"), lecturaRfid: { lectorCodigo: 1001, intensidad: -53 } }, // M 50-54
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "16450101", puestoGeneral: 24, tiempoLlegadaMs: 2_940_000, estadoResultado: EstadoResultado.Oficial,     fechaHoraRegistro: new Date("2026-10-18T08:51:00.000Z"), lecturaRfid: { lectorCodigo: 1001, intensidad: -49 } }, // M 60-64 (Héctor, Socio #2)
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100015", puestoGeneral: 25, tiempoLlegadaMs: 3_010_000, estadoResultado: EstadoResultado.Oficial,     fechaHoraRegistro: new Date("2026-10-18T08:52:10.000Z"), lecturaRfid: { lectorCodigo: 1001, intensidad: -56 } }, // PCD General F
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100032", puestoGeneral: 26, tiempoLlegadaMs: 3_095_000, estadoResultado: EstadoResultado.En_revision, fechaHoraRegistro: new Date("2026-10-18T08:53:35.000Z"), lecturaRfid: { lectorCodigo: 1001, intensidad: -58 } }, // PCD Visual M (En revisión)
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100013", puestoGeneral: 27, tiempoLlegadaMs: 3_180_000, estadoResultado: EstadoResultado.Oficial,     fechaHoraRegistro: new Date("2026-10-18T08:55:00.000Z"), lecturaRfid: { lectorCodigo: 1001, intensidad: -54 } }, // PCD Visual F
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100008", puestoGeneral: 28, tiempoLlegadaMs: 3_320_000, estadoResultado: EstadoResultado.Oficial,     fechaHoraRegistro: new Date("2026-10-18T08:57:20.000Z"), lecturaRfid: { lectorCodigo: 1001, intensidad: -55 } }, // F 60-64
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "08320303", puestoGeneral: 29, tiempoLlegadaMs: 3_690_000, estadoResultado: EstadoResultado.Oficial,     fechaHoraRegistro: new Date("2026-10-18T09:03:30.000Z"), lecturaRfid: { lectorCodigo: 1001, intensidad: -57 } }, // M +80 (Osvaldo, Socio #4)
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100012", puestoGeneral: 30, tiempoLlegadaMs: 3_885_000, estadoResultado: EstadoResultado.Oficial,     fechaHoraRegistro: new Date("2026-10-18T09:06:45.000Z"), lecturaRfid: { lectorCodigo: 1001, intensidad: -59 } }, // F +80
    { tipo: "estado",    carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100028", nuevoEstado: EstadoClasificacion.No_largo },
    { tipo: "estado",    carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100029", nuevoEstado: EstadoClasificacion.Descalificado },

    // B) 5K Competitiva en Carrera Finalizada (clasificación manual con tiempos parciales ya consolidados):
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100007", puestoGeneral: 1, tiempoLlegadaMs: 1_480_000, estadoResultado: EstadoResultado.Oficial, fechaHoraRegistro: new Date("2026-10-18T08:26:40.000Z") }, // F 55-59
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100009", puestoGeneral: 2, tiempoLlegadaMs: 1_610_000, estadoResultado: EstadoResultado.Oficial, fechaHoraRegistro: new Date("2026-10-18T08:28:50.000Z") }, // F 65-69
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100010", puestoGeneral: 3, tiempoLlegadaMs: 1_740_000, estadoResultado: EstadoResultado.Oficial, fechaHoraRegistro: new Date("2026-10-18T08:31:00.000Z") }, // F 70-74
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100030", puestoGeneral: 4, tiempoLlegadaMs: 1_865_000, estadoResultado: EstadoResultado.Oficial, fechaHoraRegistro: new Date("2026-10-18T08:33:05.000Z") }, // M 75-79
    { tipo: "resultado", carreraClave: "finalizada-aniversario-cavp", corredorDni: "40100011", puestoGeneral: 5, tiempoLlegadaMs: 1_950_000, estadoResultado: EstadoResultado.Oficial, fechaHoraRegistro: new Date("2026-10-18T08:34:30.000Z") }, // F 75-79
];

export const LECTURAS_HUERFANAS_SEED: LecturaHuerfanaSeed[] = [
    {
        lectorCodigo: 1001,
        codigoEpc: "E280116060000205DEAD0001",
        fechaHoraLectura: new Date("2026-10-18T08:15:22.000Z"),
        intensidad: -68,
    },
    {
        lectorCodigo: 1002,
        codigoEpc: "E280116060000205DEAD0002",
        fechaHoraLectura: new Date("2026-12-12T08:19:45.000Z"),
        intensidad: -71,
    },
];

// Certificados de socios en la carrera finalizada:
// - Héctor (Socio #2): enviado = true
// - Valeria (Socia #3): enviado = false (en cola pendiente de reintento)
// - Bianca (Socia #1) y Osvaldo (Socio #4): sin fila aún (listos para enviar desde la UI)
export const CERTIFICADOS_SEED: CertificadoSeed[] = [
    {
        carreraClave: "finalizada-aniversario-cavp",
        corredorDni: "16450101",
        enviado: true,
        url: "",
    },
    {
        carreraClave: "finalizada-aniversario-cavp",
        corredorDni: "24780202",
        enviado: false,
        url: "",
    },
];
