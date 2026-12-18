# [10] - Plantillas de certificado: firmas, textos, marca de agua y campos

- **Afecta:** frontend, backend y base de datos compartida con el sistema web
- **Estado:** aplicado

## Contexto y problemática
El editor de plantillas (CU de gestión de certificados) tenía problemas de comprensión y funcionamiento:
- El botón "Vista previa" no hacía nada.
- El certificado se dibujaba horizontal al crear y vertical al seleccionarlo.
- La marca de agua se guardaba pero no se veía en ningún lado.
- Los tres colores estaban juntos y sin explicar qué pintaba cada uno.
- La vista mostraba siempre "Juan Pérez" y la misma carrera, sin dejar claro qué datos son fijos y cuáles se completan solos.
- No había forma de firmar el certificado ni de agregar el nombre de la organización.

## Decisión
- **Una sola orientación: horizontal (A4 apaisado).** El certificado se dibuja sobre una hoja fija de 840x594 que se escala al ancho disponible, así se ve igual en el editor, en el listado y en la vista previa.
- **Campos dinámicos visibles.** Por defecto el certificado se muestra con los campos resaltados (línea punteada y su nombre: "Nombre completo", "Carrera", etc.). Un selector permite "Ver con datos de ejemplo", y la pantalla aclara que esos datos son inventados. "Vista previa" abre un modal grande con datos de ejemplo. Los campos (`{{nombre}}`, `{{carrera}}`, `{{distancia}}`, `{{puesto}}`, `{{tiempo}}`) ya están en el cuerpo y también se pueden escribir en los textos del pie.
- **Colores con nombre y función:** color principal (títulos, nombre del corredor, líneas de firma, marca de agua), color de detalle (marco y raya bajo el título) y color de fondo.
- **Marca de agua funcional:** el texto (por defecto `CAP`, hasta 30 caracteres) se repite grande, en diagonal y muy tenue detrás del contenido.
- **Pie del certificado con hasta 4 bloques ordenables:**
  - *Firma:* se dibuja con mouse, lápiz o dedo y se acompaña con nombre y cargo ("firmado por…"). Permite varias firmas (por ejemplo, el CAP y otras personas que validen).
  - *Texto:* texto libre (por ejemplo, "Círculo de Atletas Veteranos Platense") con letra, tamaño, negrita, cursiva y color a elección. No es obligatorio que sean firmas.
- **Persistencia:** dos columnas nuevas en `PlantillaCertificado`: `textoMarcaDeAgua` (texto, por defecto `CAP`) y `bloques` (texto con JSON, por defecto `[]`). La firma se guarda como un *path SVG* (solo comandos `M` y `L`, dentro de una caja de 300x120, máximo 10000 caracteres), no como imagen. La validación vive en `plantillaCertificado.validations.ts`.

## Consecuencias
- Las plantillas existentes siguen funcionando: quedan sin bloques y con marca de agua `CAP`.
- **Cambio de columnas en el schema compartido:** la web debe agregar `textoMarcaDeAgua` y `bloques` a `PlantillaCertificado` (ver `integracion/tablas-propias-en-web.md`). Para PowerSync, `columnasPowerSync.generated.ts` se regeneró con `npm run sync:generar-esquema`; las reglas de sync no cambian (`SELECT *`).
- Se redujo el alcance de lo visible en el editor a la orientación horizontal; no hay plantillas verticales.
- La posición de los bloques es solo el orden en el pie (izquierda a derecha); no se pueden ubicar libremente en la hoja.

## Pendiente de definir
- **El mail que reciben los corredores sale de una plantilla de Brevo** (`obtenerParametrosEstiloActivo` solo le pasa colores, fuente y las banderas de esquinas, sombras y marca de agua). Las firmas, los textos y el texto de la marca de agua **todavía no viajan a ese mail**: hay que decidir si se pasan como parámetros (y se actualiza la plantilla de Brevo) o si el certificado pasa a generarse como PDF/imagen desde este mismo diseño.