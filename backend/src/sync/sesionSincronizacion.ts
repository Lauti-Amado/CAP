//backend/src/sync/sesionSincronizacion.ts
// Engancha el login con la sincronización (decisión [08]). Nunca hace fallar ni demorar el login:
// se lanza en segundo plano y cualquier error solo se registra.
import { iniciarSincronizacion } from "./powersync";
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