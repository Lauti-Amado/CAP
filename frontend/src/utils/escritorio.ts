//frontend/src/utils/escritorio.ts
//Electron agrega "Electron/<versión>" al user agent: así se sabe si la pantalla corre en la app de escritorio o en un navegador
export const esAppDeEscritorio = navigator.userAgent.includes('Electron/')

//Tiene que coincidir con titleBarOverlay.height de electron/window.ts
export const ALTO_BARRA_VENTANA = 32

//Un tono más oscuro que el bg-success del menú lateral (es el hover de los botones success de Bootstrap).
//Tiene que coincidir con titleBarOverlay.color de electron/window.ts
export const COLOR_BARRA_VENTANA = '#157347'