//backend/src/sync/tokenSincronizacion.ts
// Token que el backend local le presenta al servicio de PowerSync (docs/decisiones/08-conexion-powersync-en-el-backend.md).
// Es distinto del token de sesión: lo firma otro secreto y no sale del backend (nunca se manda al navegador).
import jwt from "jsonwebtoken";
import { POWERSYNC } from "../config/powersync";

export type RolSincronizacion = "Administrador" | "Clasificador";

export type ConfigTokenSincronizacion = {
    secreto: string;
    audiencia: string;
    kid?: string;
    // Segundos de vida: el SDK pide credenciales nuevas antes de que venza
    duracion: number;
};

// El rol de mayor jerarquía (sync-rules.md): quien no es Administrador ni Clasificador no sincroniza
export function rolDeSincronizacion(roles: readonly string[]): RolSincronizacion | null {
    if (roles.includes("Administrador")) return "Administrador";
    if (roles.includes("Clasificador")) return "Clasificador";
    return null;
}

export function configDesdeEntorno(): ConfigTokenSincronizacion | null {
    if (!POWERSYNC.jwtSecret || !POWERSYNC.audiencia) return null;
    return { secreto: POWERSYNC.jwtSecret, audiencia: POWERSYNC.audiencia, kid: POWERSYNC.kid, duracion: 3600 };
}

export function emitirTokenSincronizacion(
    usuarioId: string,
    roles: readonly string[],
    config: ConfigTokenSincronizacion
): { token: string; venceEn: Date } {
    const rol = rolDeSincronizacion(roles);
    if (!rol) throw new Error("Este usuario no tiene un rol que sincronice (Administrador o Clasificador).");

    const token = jwt.sign({ rol }, config.secreto, {
        algorithm: "HS256",
        subject: usuarioId,
        audience: config.audiencia,
        expiresIn: config.duracion,
        keyid: config.kid,
    });
    return { token, venceEn: new Date(Date.now() + config.duracion * 1000) };
}