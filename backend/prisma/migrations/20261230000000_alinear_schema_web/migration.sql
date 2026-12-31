-- backend/prisma/migrations/20261230000000_alinear_schema_web/migration.sql
-- Alinea el schema local con el de la web (UTN-DS26-Grupo-1). Ver docs/integracion/tablas-propias-en-web.md
-- Las bases de desarrollo con afiliaciones cargadas no migran (Afiliacion pasa a exigir compra y precio): usar npm run prisma:migrate-reset

-- CreateTable
CREATE TABLE "PrecioAfiliacion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "precio" REAL NOT NULL,
    "fechaHoraCreacion" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_AptoMedico" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "aprobado" BOOLEAN NOT NULL DEFAULT false,
    "fechaVencimiento" DATETIME NOT NULL,
    "corredorId" TEXT NOT NULL,
    "fechaCreacion" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "archivoUrl" TEXT,
    CONSTRAINT "AptoMedico_corredorId_fkey" FOREIGN KEY ("corredorId") REFERENCES "Corredor" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_AptoMedico" ("id", "aprobado", "fechaVencimiento", "corredorId", "fechaCreacion") SELECT "id", "aprobado", "fechaVencimiento", "corredorId", "fechaCreacion" FROM "AptoMedico";
DROP TABLE "AptoMedico";
ALTER TABLE "new_AptoMedico" RENAME TO "AptoMedico";
CREATE TABLE "new_Carrera" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nombre" TEXT NOT NULL,
    "fechaHoraCarrera" DATETIME NOT NULL,
    "fechaHoraEntregaKits" DATETIME NOT NULL,
    "imagenUrl" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "participantesMaximos" INTEGER NOT NULL,
    "lugarId" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'Creada',
    "fechaHoraCreacion" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fechaHoraModificacion" DATETIME NOT NULL,
    "participantesInscriptos" INTEGER NOT NULL DEFAULT 0,
    "usuarioModificacionId" TEXT,
    CONSTRAINT "Carrera_lugarId_fkey" FOREIGN KEY ("lugarId") REFERENCES "Lugar" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Carrera_usuarioModificacionId_fkey" FOREIGN KEY ("usuarioModificacionId") REFERENCES "Usuario" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Carrera" ("id", "nombre", "fechaHoraCarrera", "fechaHoraEntregaKits", "imagenUrl", "descripcion", "participantesMaximos", "lugarId", "estado", "fechaHoraCreacion", "fechaHoraModificacion") SELECT "id", "nombre", "fechaHoraCarrera", "fechaHoraEntregaKits", "imagenUrl", "descripcion", "participantesMax", "lugarId", "estado", "fechaHoraCreacion", "fechaHoraModificacion" FROM "Carrera";
DROP TABLE "Carrera";
ALTER TABLE "new_Carrera" RENAME TO "Carrera";
CREATE UNIQUE INDEX "Carrera_fechaHoraCarrera_key" ON "Carrera"("fechaHoraCarrera");
CREATE UNIQUE INDEX "Carrera_fechaHoraEntregaKits_key" ON "Carrera"("fechaHoraEntregaKits");
CREATE TABLE "new_Clasificacion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "estado" TEXT NOT NULL DEFAULT 'Pendiente',
    "inscripcionId" TEXT NOT NULL,
    "fechaHoraCreacion" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fechaHoraModificacion" DATETIME NOT NULL,
    "usuarioModificacionId" TEXT,
    CONSTRAINT "Clasificacion_inscripcionId_fkey" FOREIGN KEY ("inscripcionId") REFERENCES "Inscripcion" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Clasificacion_usuarioModificacionId_fkey" FOREIGN KEY ("usuarioModificacionId") REFERENCES "Usuario" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Clasificacion" ("id", "estado", "inscripcionId", "fechaHoraCreacion", "fechaHoraModificacion") SELECT "id", "estado", "inscripcionId", "fechaHoraCreacion", "fechaHoraModificacion" FROM "Clasificacion";
DROP TABLE "Clasificacion";
ALTER TABLE "new_Clasificacion" RENAME TO "Clasificacion";
CREATE UNIQUE INDEX "Clasificacion_inscripcionId_key" ON "Clasificacion"("inscripcionId");
CREATE TABLE "new_Compra" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "montoTotal" REAL NOT NULL,
    "estado" TEXT NOT NULL,
    "metodoPago" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "fechaHoraCreacion" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fechaHoraModificacion" DATETIME NOT NULL,
    "usuarioModificacionId" TEXT,
    CONSTRAINT "Compra_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Compra_usuarioModificacionId_fkey" FOREIGN KEY ("usuarioModificacionId") REFERENCES "Usuario" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Compra" ("id", "montoTotal", "estado", "metodoPago", "usuarioId", "fechaHoraCreacion", "fechaHoraModificacion") SELECT "id", "montoTotal", "estado", "metodoPago", "usuarioId", "fechaHoraCreacion", "fechaHoraModificacion" FROM "Compra";
DROP TABLE "Compra";
ALTER TABLE "new_Compra" RENAME TO "Compra";
CREATE TABLE "new_DetalleCompra" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tipo" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "monto" REAL NOT NULL,
    "cantidad" INTEGER NOT NULL,
    "idCompra" TEXT NOT NULL,
    "idDetalleProducto" TEXT,
    "fechaHoraCreacion" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fechaHoraModificacion" DATETIME NOT NULL,
    "usuarioModificacionId" TEXT,
    CONSTRAINT "DetalleCompra_idCompra_fkey" FOREIGN KEY ("idCompra") REFERENCES "Compra" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "DetalleCompra_idDetalleProducto_fkey" FOREIGN KEY ("idDetalleProducto") REFERENCES "ProductoVariante" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "DetalleCompra_usuarioModificacionId_fkey" FOREIGN KEY ("usuarioModificacionId") REFERENCES "Usuario" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_DetalleCompra" ("id", "tipo", "descripcion", "monto", "cantidad", "idCompra", "idDetalleProducto", "fechaHoraCreacion", "fechaHoraModificacion") SELECT "id", "tipo", "descripcion", "monto", "cantidad", "idCompra", "idDetalleProducto", "fechaHoraCreacion", "fechaHoraModificacion" FROM "DetalleCompra";
DROP TABLE "DetalleCompra";
ALTER TABLE "new_DetalleCompra" RENAME TO "DetalleCompra";
CREATE TABLE "new_EntregaKit" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "inscripcionId" TEXT NOT NULL,
    "dorsalId" TEXT NOT NULL,
    "fechaHoraEntrega" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fechaHoraModificacion" DATETIME NOT NULL,
    "usuarioModificacionId" TEXT,
    CONSTRAINT "EntregaKit_inscripcionId_fkey" FOREIGN KEY ("inscripcionId") REFERENCES "Inscripcion" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "EntregaKit_dorsalId_fkey" FOREIGN KEY ("dorsalId") REFERENCES "Dorsal" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "EntregaKit_usuarioModificacionId_fkey" FOREIGN KEY ("usuarioModificacionId") REFERENCES "Usuario" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_EntregaKit" ("id", "inscripcionId", "dorsalId", "fechaHoraEntrega", "fechaHoraModificacion") SELECT "id", "inscripcionId", "dorsalId", "fechaHoraEntrega", "fechaHoraModificacion" FROM "EntregaKit";
DROP TABLE "EntregaKit";
ALTER TABLE "new_EntregaKit" RENAME TO "EntregaKit";
CREATE UNIQUE INDEX "EntregaKit_inscripcionId_key" ON "EntregaKit"("inscripcionId");
CREATE TABLE "new_Equipo" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nombre" TEXT NOT NULL,
    "codigoEquipo" TEXT,
    "fechaHoraCreacion" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fechaHoraModificacion" DATETIME NOT NULL,
    "usuarioModificacionId" TEXT,
    CONSTRAINT "Equipo_usuarioModificacionId_fkey" FOREIGN KEY ("usuarioModificacionId") REFERENCES "Usuario" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Equipo" ("id", "nombre", "codigoEquipo", "fechaHoraCreacion", "fechaHoraModificacion") SELECT "id", "nombre", "codigoEquipo", "fechaHoraCreacion", "fechaHoraModificacion" FROM "Equipo";
DROP TABLE "Equipo";
ALTER TABLE "new_Equipo" RENAME TO "Equipo";
CREATE TABLE "new_Inscripcion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "estado" TEXT NOT NULL DEFAULT 'En_proceso',
    "idDetalleCompra" TEXT NOT NULL,
    "idCorredor" TEXT NOT NULL,
    "idCarrera" TEXT NOT NULL,
    "idDistancia" TEXT NOT NULL,
    "equipoId" TEXT,
    "fechaHoraCreacion" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fechaHoraModificacion" DATETIME NOT NULL,
    "usuarioModificacionId" TEXT,
    CONSTRAINT "Inscripcion_idDetalleCompra_fkey" FOREIGN KEY ("idDetalleCompra") REFERENCES "DetalleCompra" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Inscripcion_idCorredor_fkey" FOREIGN KEY ("idCorredor") REFERENCES "Corredor" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Inscripcion_idCarrera_idDistancia_fkey" FOREIGN KEY ("idCarrera", "idDistancia") REFERENCES "DistanciaCarrera" ("idCarrera", "idDistancia") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Inscripcion_equipoId_fkey" FOREIGN KEY ("equipoId") REFERENCES "Equipo" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Inscripcion_usuarioModificacionId_fkey" FOREIGN KEY ("usuarioModificacionId") REFERENCES "Usuario" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Inscripcion" ("id", "estado", "idDetalleCompra", "idCorredor", "idCarrera", "idDistancia", "equipoId", "fechaHoraCreacion", "fechaHoraModificacion") SELECT "id", "estado", "idDetalleCompra", "idCorredor", "idCarrera", "idDistancia", "equipoId", "fechaHoraCreacion", "fechaHoraModificacion" FROM "Inscripcion";
DROP TABLE "Inscripcion";
ALTER TABLE "new_Inscripcion" RENAME TO "Inscripcion";
CREATE UNIQUE INDEX "Inscripcion_idDetalleCompra_key" ON "Inscripcion"("idDetalleCompra");
CREATE UNIQUE INDEX "Inscripcion_idCorredor_idCarrera_key" ON "Inscripcion"("idCorredor", "idCarrera");
CREATE TABLE "new_Resultado" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tiempoLlegada" INTEGER,
    "puestoGeneral" INTEGER NOT NULL,
    "estado" TEXT NOT NULL,
    "clasificacionId" TEXT NOT NULL,
    "fechaHoraCreacion" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fechaHoraModificacion" DATETIME NOT NULL,
    "usuarioModificacionId" TEXT,
    CONSTRAINT "Resultado_clasificacionId_fkey" FOREIGN KEY ("clasificacionId") REFERENCES "Clasificacion" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Resultado_usuarioModificacionId_fkey" FOREIGN KEY ("usuarioModificacionId") REFERENCES "Usuario" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Resultado" ("id", "tiempoLlegada", "puestoGeneral", "estado", "clasificacionId", "fechaHoraCreacion", "fechaHoraModificacion") SELECT "id", "tiempoLlegada", "puestoGeneral", "estado", "clasificacionId", "fechaHoraCreacion", "fechaHoraModificacion" FROM "Resultado";
DROP TABLE "Resultado";
ALTER TABLE "new_Resultado" RENAME TO "Resultado";
CREATE UNIQUE INDEX "Resultado_clasificacionId_key" ON "Resultado"("clasificacionId");
CREATE TABLE "new_Producto" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nombreProducto" TEXT NOT NULL,
    "imagenUrl" TEXT NOT NULL,
    "fechaHoraCreacion" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fechaHoraModificacion" DATETIME NOT NULL,
    "usuarioModificacionId" TEXT,
    CONSTRAINT "Producto_usuarioModificacionId_fkey" FOREIGN KEY ("usuarioModificacionId") REFERENCES "Usuario" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Producto" ("id", "nombreProducto", "imagenUrl", "fechaHoraModificacion") SELECT "id", "nombreProducto", '', CURRENT_TIMESTAMP FROM "Producto";
DROP TABLE "Producto";
ALTER TABLE "new_Producto" RENAME TO "Producto";
CREATE UNIQUE INDEX "Producto_nombreProducto_key" ON "Producto"("nombreProducto");
CREATE TABLE "new_ProductoVariante" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nombreVariante" TEXT NOT NULL,
    "precio" REAL NOT NULL,
    "stock" INTEGER NOT NULL DEFAULT 0,
    "idProducto" TEXT NOT NULL,
    "fechaHoraCreacion" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fechaHoraModificacion" DATETIME NOT NULL,
    "usuarioModificacionId" TEXT,
    CONSTRAINT "ProductoVariante_idProducto_fkey" FOREIGN KEY ("idProducto") REFERENCES "Producto" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_ProductoVariante" ("id", "nombreVariante", "precio", "stock", "idProducto", "fechaHoraModificacion") SELECT "id", "nombreVariante", "precio", "stock", "idProducto", CURRENT_TIMESTAMP FROM "ProductoVariante";
DROP TABLE "ProductoVariante";
ALTER TABLE "new_ProductoVariante" RENAME TO "ProductoVariante";
CREATE TABLE "new_Afiliacion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "numeroSocio" INTEGER NOT NULL,
    "afiliadoId" TEXT NOT NULL,
    "fechaHoraAlta" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "imagenUrl" TEXT,
    "precioAfiliacionId" TEXT NOT NULL,
    "idDetalleCompra" TEXT NOT NULL,
    CONSTRAINT "Afiliacion_afiliadoId_fkey" FOREIGN KEY ("afiliadoId") REFERENCES "Corredor" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Afiliacion_precioAfiliacionId_fkey" FOREIGN KEY ("precioAfiliacionId") REFERENCES "PrecioAfiliacion" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Afiliacion_idDetalleCompra_fkey" FOREIGN KEY ("idDetalleCompra") REFERENCES "DetalleCompra" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Afiliacion" ("id", "numeroSocio", "afiliadoId", "fechaHoraAlta") SELECT "id", "numeroSocio", "afiliadoId", "fechaHoraAlta" FROM "Afiliacion";
DROP TABLE "Afiliacion";
ALTER TABLE "new_Afiliacion" RENAME TO "Afiliacion";
CREATE UNIQUE INDEX "Afiliacion_numeroSocio_key" ON "Afiliacion"("numeroSocio");
CREATE UNIQUE INDEX "Afiliacion_afiliadoId_key" ON "Afiliacion"("afiliadoId");
CREATE UNIQUE INDEX "Afiliacion_idDetalleCompra_key" ON "Afiliacion"("idDetalleCompra");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

