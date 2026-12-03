//backend/src/config/powersync.ts
import "dotenv/config";

// Sincronización con PowerSync (docs/decisiones/08-conexion-powersync-en-el-backend.md).
// Son opcionales: sin POWERSYNC_URL y POWERSYNC_JWT_SECRET la app funciona solo con la base local.
export const POWERSYNC = {
  url: process.env.POWERSYNC_URL || undefined,
  // Secreto propio de sincronización: distinto de JWT_SECRET (la sesión) y compartido solo con el servicio de PowerSync
  jwtSecret: process.env.POWERSYNC_JWT_SECRET || undefined,
  audiencia: process.env.POWERSYNC_AUDIENCE || process.env.POWERSYNC_URL || undefined,
  kid: process.env.POWERSYNC_JWT_KID || undefined,
  // Endpoint de la web que recibe las escrituras de la cola de subida
  urlSubida: process.env.POWERSYNC_UPLOAD_URL || undefined,
};