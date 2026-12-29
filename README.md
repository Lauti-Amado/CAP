# CAP - Sistema de clasificaciones
Bienvenid@ al repositorio del Sistema de clasificaciones del Circulo de Atletas Platense (CAP).

En el presente proyecto se encuentran los archivos / código de la aplicación que compone al sistema.

## Descripción

El sistema está orientado a la gestión de clasificaciones y resultados de carreras atléticas llevadas a cabo por el CAP.
Se articulan diversas entidades como corredores, carreras y resultados de las mismas (clasificaciones).

Este sistema está sincronizado con el ***sistema web*** de CAP; trayendo la información del mismo para vincular datos de corredores y sus participaciones.

El proyecto cuenta con un **sistema integrado de chips RFID**, mediante el cual se realiza la clasificación por ondas de radio electromagnéticas.

## Tecnologías
- **App de escritorio:** Electron (solo empaqueta frontend y backend).
- **Frontend:** React, TypeScript, Vite y Bootstrap.
- **Backend:** Node.js, Express, TypeScript, Prisma y Zod, con base SQLite local.
- **Sincronización con la web:** PowerSync.

## Documentación
- Instalación, ejecución e instalador: `docs/setup/instalacion.md`
- Arquitectura y estructura de archivos: `docs/arquitectura/`
- API: `docs/api/`
- Decisiones del sistema: `docs/decisiones/`
- Sincronización con PowerSync: `docs/sincronizacion/`
- Lo que tiene que implementar la web: `docs/integracion/`
- Chips RFID: `docs/rfid/`