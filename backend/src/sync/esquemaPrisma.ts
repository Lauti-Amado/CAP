//backend/src/sync/esquemaPrisma.ts
// Deriva las columnas del schema de PowerSync a partir de prisma/schema.prisma (decisión [03]: el esquema de la base
// local lo define PowerSync y debe salir del schema de Prisma). Es pura: recibe el texto del schema.
//   String, enums, DateTime, Json -> text    Boolean, Int, BigInt -> integer    Float, Decimal -> real
// El id no es una columna: PowerSync lo agrega solo. Las relaciones no son columnas (solo las claves foráneas).

export type TipoColumna = "text" | "integer" | "real";
export type ColumnasPorTabla = Record<string, Record<string, TipoColumna>>;

const TIPOS_ESCALARES: Record<string, TipoColumna> = {
    String: "text",
    DateTime: "text",
    Json: "text",
    Boolean: "integer",
    Int: "integer",
    BigInt: "integer",
    Float: "real",
    Decimal: "real",
};

export function columnasDesdeSchema(schema: string): ColumnasPorTabla {
    const modelos = [...schema.matchAll(/^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm)];
    const enums = new Set([...schema.matchAll(/^enum\s+(\w+)\s*\{/gm)].map((m) => m[1]!));
    const nombresDeModelos = new Set(modelos.map((m) => m[1]!));

    const tablas: ColumnasPorTabla = {};
    for (const [, nombre, cuerpo] of modelos) {
        const columnas: Record<string, TipoColumna> = {};
        let tieneId = false;

        for (const linea of cuerpo!.split("\n")) {
            const campo = linea.trim().match(/^(\w+)\s+(\w+)(\[\])?(\?)?(\s|$)/);
            if (!campo || linea.trim().startsWith("//") || linea.trim().startsWith("@@")) continue;
            const [, columna, tipo, esLista] = campo;

            if (nombresDeModelos.has(tipo!)) continue; // relación: la columna real es la clave foránea
            if (esLista) throw new Error(`${nombre}.${columna}: SQLite no admite listas de ${tipo}`);

            if (columna === "id") {
                tieneId = true;
                continue;
            }
            const tipoColumna = enums.has(tipo!) ? "text" : TIPOS_ESCALARES[tipo!];
            if (!tipoColumna) throw new Error(`${nombre}.${columna}: tipo no soportado (${tipo})`);
            columnas[columna!] = tipoColumna;
        }

        if (!tieneId) throw new Error(`El modelo ${nombre} no tiene columna id`);
        tablas[nombre!] = columnas;
    }
    return tablas;
}

// Texto del archivo src/sync/columnasPowerSync.generated.ts
export function renderizarColumnas(tablas: ColumnasPorTabla): string {
    const cuerpo = Object.entries(tablas)
        .map(([tabla, columnas]) => {
            const filas = Object.entries(columnas)
                .map(([columna, tipo]) => `${columna}: "${tipo}"`)
                .join(", ");
            return `    ${tabla}: { ${filas} },`;
        })
        .join("\n");

    return [
        "//backend/src/sync/columnasPowerSync.generated.ts",
        "// GENERADO por prisma/generar-esquema-powersync.ts a partir de prisma/schema.prisma. No editar a mano:",
        "// correr `npm run sync:generar-esquema`. tests/esquemaPrisma.test.ts falla si quedó desactualizado.",
        "import type { TipoColumna } from \"./esquemaPrisma\";",
        "",
        "export const COLUMNAS_POWERSYNC: Record<string, Record<string, TipoColumna>> = {",
        cuerpo,
        "};",
        "",
    ].join("\n");
}