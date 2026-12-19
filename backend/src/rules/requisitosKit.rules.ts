//backend/src/rules/requisitosKit.rules.ts
import { requiereAptoMedico } from "./aptoMedico.rules";

// Lo que le falta a una inscripción para que se le pueda entregar el kit y que se resuelve en el momento
export type RequisitosPendientes = { pago: boolean; aptoMedico: boolean };

export function calcularRequisitosPendientes(
    pagada: boolean,
    distancia: { kilometraje: number; tipoDistancia: string },
    vencimientoAptoVigente: Date | null
): RequisitosPendientes {
    return {
        pago: !pagada,
        aptoMedico: requiereAptoMedico(distancia.kilometraje, distancia.tipoDistancia) && vencimientoAptoVigente === null,
    };
}
