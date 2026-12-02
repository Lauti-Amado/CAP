//backend/src/sync/conectorCap.ts
// Conector de PowerSync: le da credenciales al SDK y sube a la web las escrituras de la cola local.
// Contrato de subida: docs/integracion/subida-powersync-web.md
import type { AbstractPowerSyncDatabase, PowerSyncBackendConnector, PowerSyncCredentials } from "@powersync/node";

export type SesionSincronizacion = { id: string; roles: readonly string[] };

export type OpcionesConector = {
    urlPowerSync: string;
    urlSubida: string;
    // Quién está usando la aplicación ahora (null si nadie inició sesión)
    sesionActual: () => SesionSincronizacion | null;
    emitirToken: (sesion: SesionSincronizacion) => { token: string; venceEn: Date };
    // Se inyecta para poder probar sin red
    peticion?: typeof fetch;
};

export class ConectorCap implements PowerSyncBackendConnector {
    constructor(private readonly opciones: OpcionesConector) {}

    async fetchCredentials(): Promise<PowerSyncCredentials | null> {
        const sesion = this.opciones.sesionActual();
        if (!sesion) return null;
        const { token, venceEn } = this.opciones.emitirToken(sesion);
        return { endpoint: this.opciones.urlPowerSync, token, expiresAt: venceEn };
    }

    // Sube de a una transacción. Si la web no responde 2xx se lanza un error: el SDK reintenta con espera y la cola
    // queda intacta (no se descarta nada). Los rechazos de la web se ven en el estado de sincronización.
    async uploadData(base: AbstractPowerSyncDatabase): Promise<void> {
        const transaccion = await base.getNextCrudTransaction();
        if (!transaccion) return;

        const sesion = this.opciones.sesionActual();
        if (!sesion) throw new Error("No hay sesión para subir los cambios.");
        const { token } = this.opciones.emitirToken(sesion);

        const peticion = this.opciones.peticion ?? fetch;
        const respuesta = await peticion(this.opciones.urlSubida, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
            body: JSON.stringify({
                operaciones: transaccion.crud.map((operacion) => ({
                    op: operacion.op,
                    tabla: operacion.table,
                    id: operacion.id,
                    datos: operacion.opData ?? null,
                })),
            }),
        });
        if (!respuesta.ok) {
            throw new Error(`La web rechazó la subida (${respuesta.status}): ${(await respuesta.text()).slice(0, 200)}`);
        }

        await transaccion.complete();
    }
}