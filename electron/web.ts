//electron/web.ts
//Dirección del sistema web que configura los equipos nuevos (no es secreta: va dentro del instalador).
//CAP_URL_ACTIVACION permite probar contra un servidor de prueba sin volver a generar el instalador.
export const URL_ACTIVACION =
  process.env.CAP_URL_ACTIVACION ?? 'https://sistema-web-cap.onrender.com/api/sistema-chips/dispositivos/activar';