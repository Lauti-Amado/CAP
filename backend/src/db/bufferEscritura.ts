//backend/src/db/bufferEscritura.ts
// Junta escrituras de alta frecuencia (por ejemplo, lecturas RFID) y las guarda de a lotes en una sola operación.
// Cada elemento sigue siendo una fila propia; lo que se agrupa es la escritura, para no llenar la cola de subida
// de PowerSync con una transacción por lectura.
export type OpcionesBuffer = {
    // Se guarda apenas se junta esta cantidad
    tamanoLote?: number;
    // O, como máximo, pasado este tiempo desde el primer elemento pendiente
    esperaMs?: number;
    // Si guardar falla se reintenta, pero sin acumular más que esto (se descartan los más viejos)
    maximoPendientes?: number;
    alFallar?: (error: unknown, cantidadPendiente: number) => void;
};

export type BufferEscritura<T> = {
    agregar(elemento: T): void;
    // Guarda lo pendiente y espera a que termine. Usar al apagar la aplicación.
    vaciar(): Promise<void>;
    pendientes(): number;
};

export function crearBuffer<T>(guardar: (lote: T[]) => Promise<void>, opciones: OpcionesBuffer = {}): BufferEscritura<T> {
    const tamanoLote = opciones.tamanoLote ?? 50;
    const esperaMs = opciones.esperaMs ?? 1000;
    const maximo = opciones.maximoPendientes ?? 5000;
    const alFallar = opciones.alFallar ?? ((error, n) => console.error(`No se pudieron guardar ${n} registros pendientes:`, error));

    let pendientes: T[] = [];
    let temporizador: NodeJS.Timeout | undefined;
    // Los lotes se guardan de a uno, en orden
    let cola: Promise<void> = Promise.resolve();

    function programar() {
        if (temporizador) return;
        temporizador = setTimeout(() => {
            temporizador = undefined;
            void vaciar();
        }, esperaMs);
        // No impide que el proceso termine; para no perder lo pendiente se usa vaciar()
        temporizador.unref();
    }

    function vaciar(): Promise<void> {
        if (temporizador) {
            clearTimeout(temporizador);
            temporizador = undefined;
        }
        const lote = pendientes;
        pendientes = [];
        if (lote.length === 0) return cola;

        cola = cola.then(() => guardar(lote)).catch((error) => {
            pendientes = [...lote, ...pendientes].slice(-maximo);
            alFallar(error, pendientes.length);
            programar(); // reintento
        });
        return cola;
    }

    return {
        agregar(elemento) {
            pendientes.push(elemento);
            if (pendientes.length >= tamanoLote) void vaciar();
            else programar();
        },
        vaciar,
        pendientes: () => pendientes.length,
    };
}
