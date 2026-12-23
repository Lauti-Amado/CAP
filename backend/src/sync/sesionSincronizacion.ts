//backend/src/sync/sesionSincronizacion.ts
// Engancha el login con la sincronización (decisión [08]). Nunca hace fallar ni demorar el login:
// se lanza en segundo plano y cualquier error solo se registra.
import { iniciarSincronizacion } from "./powersync";
import { ROL_DISPOSITIVO } from "./tokenSincronizacion";
import type { SesionSincronizacion } from "./conectorCap";

export function iniciarSincronizacionSegura(
    usuario: SesionSincronizacion,
    iniciar: (u: SesionSincronizacion) => Promise<void> = iniciarSincronizacion,
): Promise<void> {
    let promesa: Promise<void>;
    try {
        promesa = iniciar({ id: usuario.id, roles: usuario.roles });
    } catch (error) {
        promesa = Promise.reject(error);
    }
    return promesa.catch((error) => console.error("No se pudo iniciar la sincronización", error));
}

// Primer arranque del instalado (decisión [08]): la base local nace vacía y la sincronización solo empezaba al iniciar
// sesión, pero sin usuarios locales nadie puede iniciar sesión. Si no hay ningún usuario, se sincroniza con un token de
// dispositivo (rol Dispositivo, firmado con POWERSYNC_JWT_SECRET, que el backend ya tiene) hasta que bajen los usuarios.
// Ese rol solo descarga los usuarios del personal y sus roles (sync-rules.md): nada de claves, comprobantes ni certificados.
// Cuando alguien inicia sesión se reconecta con su propio token. No escribe nada, así que no sube nada a la web.
export const SESION_DE_DISPOSITIVO: SesionSincronizacion = { id: "dispositivo", roles: [ROL_DISPOSITIVO] };

async function haySinUsuarios(): Promise<boolean> {
    const { prisma } = await import("../config/prisma.js");
    return (await prisma.usuario.count()) === 0;
}

export async function iniciarSincronizacionDeArranque(
    sinUsuarios: () => Promise<boolean> = haySinUsuarios,
    iniciar: (u: SesionSincronizacion) => Promise<void> = iniciarSincronizacion,
): Promise<boolean> {
    try {
        if (!(await sinUsuarios())) return false;
        await iniciar(SESION_DE_DISPOSITIVO);
        return true;
    } catch (error) {
        console.error("No se pudo iniciar la sincronización de arranque", error);
        return false;
    }
}