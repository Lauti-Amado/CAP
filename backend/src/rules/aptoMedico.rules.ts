//backend/src/rules/aptoMedico.rules.ts

// Desde 10 km el apto médico es obligatorio, sea la distancia competitiva o participativa.
// En distancias menores es opcional: se puede cargar, pero no se exige para inscribir ni para entregar el kit
export const KM_APTO_OBLIGATORIO = 10;

export function requiereAptoMedico(kilometraje: number): boolean {
    return kilometraje >= KM_APTO_OBLIGATORIO;
}

// Vencimiento del apto aprobado que cubre la fecha de la carrera (null si no hay ninguno)
export function vencimientoVigente(
    aptos: { aprobado: boolean; fechaVencimiento: Date }[],
    fechaCarrera: Date
): Date | null {
    const vigentes = aptos
        .filter((a) => a.aprobado && a.fechaVencimiento >= fechaCarrera)
        .map((a) => a.fechaVencimiento.getTime());

    return vigentes.length === 0 ? null : new Date(Math.max(...vigentes));
}