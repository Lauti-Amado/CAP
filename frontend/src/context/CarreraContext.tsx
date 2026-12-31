//frontend/src/context/CarreraContext.tsx
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import type { Carrera } from "../types/carrera";

import { apiFetch } from "../services/apiService";
import { Outlet } from "react-router-dom";
import { useRecargaEnVivo } from "../hooks/useRecargaEnVivo";
import { TABLAS_CARRERAS, juntar } from "../utils/tablasEnVivo";

// La lista incluye cupos e inscriptos: también se recarga cuando cambian las inscripciones
const TABLAS = juntar(TABLAS_CARRERAS, ["Inscripcion"]);


interface CarreraContextType {
    carreras: Carrera[]

    cargando: boolean;
    error: string | undefined;

    getCarreras: (anio?: number) => Carrera[];
    getCarreraById: (id: string) => Carrera | undefined;
    recargar: () => Promise<void>; 
}

const CarreraContext = createContext<CarreraContextType | null>(null);

// En una recarga se conservan los objetos de las carreras que no cambiaron: así las pantallas que dependen de
// "la carrera actual" no vuelven a cargar todo (ni muestran la ruedita) cada vez que llega un aviso
function conservarIguales(anteriores: Carrera[], nuevas: Carrera[]): Carrera[] {
    const porId = new Map(anteriores.map((c) => [c.id, c]));
    let cambio = anteriores.length !== nuevas.length;
    const resultado = nuevas.map((nueva, i) => {
        const anterior = porId.get(nueva.id);
        const igual = anterior !== undefined && JSON.stringify(anterior) === JSON.stringify(nueva);
        if (!igual || anteriores[i] !== anterior) cambio = true;
        return igual ? anterior : nueva;
    });
    return cambio ? resultado : anteriores;
}

export function CarreraProvider() {

    const [carrerasRec, setCarrerasRec] = useState<Carrera[]>([]);
    const [cargando, setCargando] = useState(true);
    const [error, setError] = useState<string | undefined>()

    // La carga se extrae para poder repetirla (recargar)
    const cargar = useCallback(async () => {
        try {
            const nuevas = await apiFetch<Carrera[]>('/carreras');
            setCarrerasRec((anteriores) => conservarIguales(anteriores, nuevas));
            setError(undefined);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Ocurrió un error al cargar las carreras");
        } finally {
            setCargando(false);
        }
    }, []);

    useEffect(() => {
        void cargar();
    }, [cargar]);

    // Silenciosa: después de la primera carga, cargar() no vuelve a mostrar la ruedita
    useRecargaEnVivo(TABLAS, cargar);


                //FUNCIONES

    //getCarrerras por año / todas (si no se especifica año)
    const getCarreras = useCallback((anio?: number) => {
        if (!anio) return carrerasRec;
        return carrerasRec.filter(c => new Date(c.fechaHoraCarrera).getFullYear() === anio);
    }, [carrerasRec]);

    //getCarreraById
    const getCarreraById = useCallback((id: string) => {
        return carrerasRec.find(c => c.id === id);
    }, [carrerasRec]);

        const contextValue = useMemo(() => ({
        carreras: carrerasRec,
        cargando,
        error,
        getCarreras,
        getCarreraById,
        recargar: cargar
    }), [carrerasRec, cargando, error, getCarreras, getCarreraById, cargar]);

    return (
        <CarreraContext.Provider value={contextValue}>
            <Outlet />
        </CarreraContext.Provider>
    );

}

// hook para consumirlo
export function useCarrera() {
    const contexto = useContext(CarreraContext);
    if (!contexto) throw new Error('useCarrera debe usarse dentro de <CarreraProvider>');
    return contexto;
}