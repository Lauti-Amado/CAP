# Cerrar el spike de convivencia: verificaciones 8, 9 y 10 con un servicio real

Complementa la decisión [03]. El spike en modo local-only ya resolvió las verificaciones 1 a 7, 11 y 12. Quedan las que **necesitan un servicio de PowerSync con las sync rules reales**: la 8, la 9 y la parte de la 10 que llega por sync. El script `backend/spike/spike-sync.ts` las corre todas.

## Qué necesita el script
1. **Un servicio de PowerSync** configurado con las sync rules de `docs/sincronizacion/sync-rules.md`, conectado a la base web, y con la clave de `POWERSYNC_JWT_SECRET` (HS256) y la audiencia que usa el backend. Cómo se arma en PowerSync Cloud: `servicio-powersync-cloud.md`.
2. **En la base web, al menos una `ClaveRespaldo` con `claveCifrada`** (generar claves desde el sistema). Sin eso la 8 queda "NO VERIFICABLE".
3. **Variables de entorno** (las mismas de `backend/.env`): `POWERSYNC_URL`, `POWERSYNC_JWT_SECRET`, `POWERSYNC_AUDIENCE` (si no, usa la URL) y `POWERSYNC_JWT_KID` (PowerSync Cloud la exige para las claves HS256).

## Cómo se ejecuta (desde `backend/`)
```
npx tsx spike/spike-sync.ts
```
Para la parte "cambio en vivo" de la 10, pedirle que espere y cambiar una fila de `ClaveRespaldo` en la base web mientras corre:
```
SPIKE_ESPERA_CAMBIO_SEG=60 npx tsx spike/spike-sync.ts
```

## Qué hace (sin tocar la web)
- Abre dos bases descartables en `spike/.tmp-sync/` (se borran al terminar): una como **Administrador** y otra como **Clasificador**, con el conector real (`ConectorCap`) y tokens firmados como en la aplicación.
- La subida apunta a un servidor local falso que responde `200` y anota lo que recibe: **no se escribe nada en la base web**.

| # | Qué comprueba | Resultado esperado |
|---|---|---|
| 0 | El Administrador descarga `ClaveRespaldo` con `claveCifrada` | OK (condición previa) |
| 8 | El Clasificador nunca recibe `claveCifrada` | OK: 0 claves con `claveCifrada` |
| 8 | Al marcar una clave como usada, el Clasificador sube solo las columnas cambiadas (`PATCH`), sin `claveCifrada` | OK. Si subiera un `PUT` con `claveCifrada` vacía, **la web la borraría**: habría que avisar a quien implemente el endpoint de subida |
| 8 | Tras la subida, la fila local sigue sin `claveCifrada` | OK |
| 9 | Fila local en una tabla sin stream de descarga para el Clasificador (`UsoClaveRespaldo`): ¿se sube? ¿persiste en local? | INFO: el resultado dice si desaparece de local tras el checkpoint. La web igual la recibe por la subida |
| 10 | `db.watch` avisa de lo que llega por sync | OK (descarga inicial); y OK si se pidió esperar un cambio en vivo |

## Cómo cerrar el spike
1. Correr el script y copiar la tabla que imprime al final.
2. En `docs/decisiones/03-convivencia-prisma-powersync.md`: reemplazar las filas 8, 9 y 10 con esos resultados, y cambiar el **Estado** a `aceptado (opción A); verificaciones completas`.
3. Si la 8 falla o la 9 muestra que la fila desaparece y eso afecta a un flujo real (por ejemplo, el uso de claves de respaldo en un equipo Clasificador), anotarlo en **Consecuencias** y en `docs/sincronizacion/restricciones-locales.md`.
4. Tachar el spike en el cronograma (Backend y PowerSync).

## Límites
- La subida es falsa, así que no prueba cómo la web aplica el `PATCH`/`PUT`: eso se acuerda y prueba con `docs/integracion/subida-powersync-web.md`.
- La verificación 9 con la web real (la fila subida y luego no descargada) se completa cuando exista el endpoint de subida.