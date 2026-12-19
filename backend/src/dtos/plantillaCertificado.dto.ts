//backend/src/dtos/plantillaCertificado.dto.ts
import type { PlantillaCertificado } from "../generated/prisma/client";
import { leerBloques, type BloqueCertificado } from "../validations/plantillaCertificado.validations";

export type PlantillaCertificadoDTO = Omit<PlantillaCertificado, "fechaHoraCreacion" | "bloques"> & {
    bloques: BloqueCertificado[];
};

export function toPlantillaCertificadoDto(p: PlantillaCertificado): PlantillaCertificadoDTO {
    const { fechaHoraCreacion: _omitida, bloques, ...resto } = p;
    return { ...resto, bloques: leerBloques(bloques) };
}