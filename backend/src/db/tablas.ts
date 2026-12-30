//backend/src/db/tablas.ts
// Valores que la base completaba sola y que las vistas de PowerSync no completan (decisión [03]).
// Se deriva de backend/prisma/schema.prisma: tests/escritura.test.ts falla si el schema cambia y esto no.
//   ahora:        columnas con @default(now()) o @updatedAt; se completan al insertar
//   actualizadas: columnas con @updatedAt; se completan en cada update
//   valores:      @default de negocio (estado, activa, stock...)
// El id (@default(uuid())) lo completa siempre el módulo de escritura.

export type DefaultsTabla = {
    ahora: readonly string[];
    actualizadas: readonly string[];
    valores: Readonly<Record<string, string | number | boolean>>;
};

export const TABLAS = {
    Carrera: { ahora: ["fechaHoraCreacion", "fechaHoraModificacion"], actualizadas: ["fechaHoraModificacion"], valores: { estado: "Creada", participantesInscriptos: 0 } },
    Clasificacion: { ahora: ["fechaHoraCreacion", "fechaHoraModificacion"], actualizadas: ["fechaHoraModificacion"], valores: { estado: "Pendiente" } },
    Categoria: { ahora: [], actualizadas: [], valores: {} },
    CriterioCategoria: { ahora: [], actualizadas: [], valores: {} },
    CertificadoCarrera: { ahora: ["fechaHoraCreacion"], actualizadas: [], valores: {} },
    Resultado: { ahora: ["fechaHoraCreacion", "fechaHoraModificacion"], actualizadas: ["fechaHoraModificacion"], valores: {} },
    ResultadoCategoria: { ahora: [], actualizadas: [], valores: {} },
    ClaveRespaldo: { ahora: ["fechaHoraCreacion"], actualizadas: [], valores: { estado: "Disponible" } },
    UsoClaveRespaldo: { ahora: ["fechaHoraUso"], actualizadas: [], valores: {} },
    Dorsal: { ahora: [], actualizadas: [], valores: {} },
    Chip: { ahora: [], actualizadas: [], valores: {} },
    EntregaKit: { ahora: ["fechaHoraEntrega", "fechaHoraModificacion"], actualizadas: ["fechaHoraModificacion"], valores: {} },
    Inscripcion: { ahora: ["fechaHoraCreacion", "fechaHoraModificacion"], actualizadas: ["fechaHoraModificacion"], valores: { estado: "En_proceso" } },
    AptoMedico: { ahora: ["fechaCreacion"], actualizadas: [], valores: { aprobado: false } },
    Equipo: { ahora: ["fechaHoraCreacion", "fechaHoraModificacion"], actualizadas: ["fechaHoraModificacion"], valores: {} },
    Persona: { ahora: ["fechaHoraCreacion", "fechaHoraModificacion"], actualizadas: ["fechaHoraModificacion"], valores: {} },
    Corredor: { ahora: [], actualizadas: [], valores: {} },
    ProductoVariante: { ahora: ["fechaHoraCreacion", "fechaHoraModificacion"], actualizadas: ["fechaHoraModificacion"], valores: { stock: 0 } },
    Compra: { ahora: ["fechaHoraCreacion", "fechaHoraModificacion"], actualizadas: ["fechaHoraModificacion"], valores: {} },
    DetalleCompra: { ahora: ["fechaHoraCreacion", "fechaHoraModificacion"], actualizadas: ["fechaHoraModificacion"], valores: {} },
    Comprobante: { ahora: [], actualizadas: [], valores: {} },
    LecturaHuerfana: { ahora: [], actualizadas: [], valores: {} },
    PlantillaCertificado: { ahora: ["fechaHoraCreacion", "fechaHoraModificacion"], actualizadas: ["fechaHoraModificacion"], valores: { activa: false, esquinasRedondeadas: true, sombras: true, marcaDeAgua: false, textoMarcaDeAgua: "CAP", bloques: "[]" } },
    RegistroModificacion: { ahora: [], actualizadas: [], valores: {} },
    Usuario: { ahora: ["fechaHoraCreacion", "fechaHoraModificacion"], actualizadas: ["fechaHoraModificacion"], valores: { estado: "Activo" } },
    Afiliacion: { ahora: ["fechaHoraAlta"], actualizadas: [], valores: {} },
    PrecioAfiliacion: { ahora: ["fechaHoraCreacion"], actualizadas: [], valores: {} },
    RolAdministrativo: { ahora: [], actualizadas: [], valores: {} },
    Producto: { ahora: ["fechaHoraCreacion", "fechaHoraModificacion"], actualizadas: ["fechaHoraModificacion"], valores: {} },
    Distancia: { ahora: [], actualizadas: [], valores: {} },
    DistanciaCarrera: { ahora: [], actualizadas: [], valores: {} },
    Localidad: { ahora: [], actualizadas: [], valores: {} },
    Lugar: { ahora: [], actualizadas: [], valores: {} },
    UsuarioRol: { ahora: [], actualizadas: [], valores: {} },
    EjecucionCarrera: { ahora: [], actualizadas: [], valores: {} },
    EntidadEmisora: { ahora: [], actualizadas: [], valores: {} },
    LectorRFID: { ahora: [], actualizadas: [], valores: {} },
    LecturaRFID: { ahora: [], actualizadas: [], valores: {} },
} as const satisfies Record<string, DefaultsTabla>;

export type NombreTabla = keyof typeof TABLAS;
