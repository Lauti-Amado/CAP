# Probar el instalador en una máquina virtual

Guía para hacer la "prueba en máquina limpia" de `instalacion.md` sin otra PC: se crea un Windows 10 u 11 virtual, se instala el `.exe` y se comprueba que la app funciona sin Node, Git ni el proyecto.

Probada con VMware Workstation Pro 26H2 sobre Windows 11 Home: en Windows 10 el 20/12/2026 y en Windows 11 el 22/12/2026.

## Por qué VMware y no VirtualBox
En muchas PC con Windows 11 el hipervisor de Windows queda siempre activo. VirtualBox funciona encima de él muy lento y la instalación de Windows se cuelga (ícono de tortuga verde abajo a la derecha). VMware está preparado para convivir con ese hipervisor. No hace falta desactivar ninguna protección de Windows.

## Qué hace falta
- 16 GB de RAM y unos 70 GB libres por máquina virtual.
- **VMware Workstation Pro**, gratis para uso personal: https://support.broadcom.com (pide crear una cuenta) → *My Downloads* → *Free Downloads* → *VMware Workstation Pro* → *Windows*.
- **ISO de Windows 10**: https://www.microsoft.com/software-download/windows10ISO → *Media Creation Tool* → *Crear medios de instalación* → *Archivo ISO*. No necesita clave de producto.
- **ISO de Windows 11** (para probar también en Windows 11): https://www.microsoft.com/software-download/windows11 → *Descargar imagen de disco (ISO) de Windows 11 para dispositivos x64*.

Si el instalador de VMware ofrece agregar *Windows Hypervisor Platform (WHP)*, aceptarlo y reiniciar.

## Parte A. Crear la máquina virtual (una sola vez)
1. *Crear una nueva máquina virtual* → *Típica* → **Instalaré el sistema operativo más tarde**.
2. *Microsoft Windows* → *Windows 10 x64*.
3. Nombre `CAP-Windows10` y ubicación `C:\VMs\CAP-Windows10`. **No usar una carpeta de OneDrive**: intentaría subir todo el disco virtual.
4. Disco de 60 GB, dividido en varios archivos.
5. *Personalizar hardware*: 4096 MB de memoria, 2 procesadores y, en *CD/DVD*, el archivo ISO con *Conectar al encender* tildado.
6. *Editar configuración* → *Opciones* → *Avanzado* → **destildar** *Habilitar mitigaciones de canal lateral para hosts con Hyper-V habilitado* (mejora la velocidad).

## Parte B. Instalar Windows (una sola vez)
1. Encender la máquina. Ante *Press any key to boot from CD or DVD*, hacer clic adentro y apretar una tecla. **Solo la primera vez**: en los reinicios siguientes no hay que tocar nada, porque la instalación volvería a empezar.
   - Si aparece `Shell>`, escribir `exit`, elegir el *CDROM* en el menú y apretar una tecla cuando lo pida.
2. *Instalar ahora* → *No tengo clave de producto* → *Windows 10 Pro* → *Personalizada* → *Unidad 0*.
3. Configuración inicial: región Argentina, **Cuenta sin conexión** → *Experiencia limitada*, usuario `cap` sin contraseña, y *No* a todo lo opcional.
4. Revisar que la zona horaria sea **Buenos Aires**. Si no, en PowerShell: `Set-TimeZone -Id "Argentina Standard Time"`.
5. *Máquina virtual* → *Instalar VMware Tools* → abrir la unidad de DVD → `setup64` → *Típica* → reiniciar. Permite copiar y pegar archivos.
6. Apagar Windows y sacar una instantánea llamada `Windows limpio`: *Máquina virtual* → *Instantánea* → *Tomar instantánea*.

## Diferencias para Windows 11
Las partes A y B son iguales, con estos cambios:
- En A.2 elegir **Windows 11 x64**, y en A.3 el nombre `CAP-Windows11`.
- Windows 11 exige TPM: VMware lo agrega cifrando la máquina virtual. Elegir la opción que cifra **solo los archivos necesarios para el TPM** y que recuerde la contraseña en este equipo.
- Disco de **64 GB** (el mínimo de Windows 11).
- En B.2 elegir **Windows 11 Pro**. Si ofrece *Actualizar ahora*, elegir *Actualizar más tarde*.
- Windows 11 pide una cuenta de Microsoft y ya no permite saltearla. Se puede usar cualquiera, incluso una creada para la prueba: no afecta lo que se prueba. Elegir **Configurar como un equipo nuevo**, nunca *Restaurar desde un equipo*.

## Parte C. Preparar los archivos (en la PC de desarrollo)
En Git Bash, desde la raíz del proyecto:

```bash
mkdir -p /c/CAP-VM
npm run dist
npm run config:exportar
cp "release/CAP Setup 1.0.0.exe" cap-config.json /c/CAP-VM/
```

Mientras los usuarios no lleguen por sincronización, hace falta una base con usuarios de prueba. Se crea en un archivo aparte, sin tocar `dev.db`:

```bash
cd backend
DATABASE_URL="file:./prueba-vm.db" npm run prisma:migrate-deploy
DATABASE_URL="file:./prueba-vm.db" npm run prisma:seed
cp prueba-vm.db /c/CAP-VM/production.db
rm prueba-vm.db
```

## Parte D. Instalar CAP (en la máquina virtual)
1. Restaurar la instantánea `Windows limpio` y encender.
2. Copiar la carpeta `C:\CAP-VM` de la PC y pegarla en el escritorio de la máquina virtual.
3. Ejecutar `CAP Setup 1.0.0.exe`. Si aparece *Windows protegió su PC*: *Más información* → *Ejecutar de todas formas* (el instalador no está firmado). El aviso solo aparece cuando el `.exe` se descargó de internet: copiado desde la PC a la máquina virtual no aparece.
4. CAP se abre y pide configurar el equipo. La máquina virtual no llega al servidor de prueba de la PC, así que se usa el archivo: *Usar un archivo de configuración* → `cap-config.json`. Tiene que aparecer el login.
5. Cargar la base de prueba:
   1. Cerrar CAP.
   2. Escribir `%APPDATA%\sistema-clasificacion-cap` en la barra de direcciones del Explorador.
   3. Si existen `production.db-wal` y `production.db-shm`, borrarlos.
   4. Pegar `production.db` y reemplazar el existente.
6. Abrir CAP e ingresar con `admin@cap.test` / `Admin1234`.

## Parte E. Qué comprobar
- [ ] La primera vez pide la configuración y después no vuelve a pedirla.
- [ ] Con un archivo equivocado muestra el error y deja elegir otro; con *Salir* se cierra sin quedar a medio configurar.
- [ ] Inicia sesión y se ven los datos del seed.
- [ ] En Administración se ven las claves de respaldo de un clasificador.
- [ ] Al cerrar y volver a abrir, los datos siguen.
- [ ] Al abrirla dos veces, la segunda trae la ventana al frente.
- [ ] Exporta PDF y Excel.
- [ ] Funciona sin red (*Configuración* → *Adaptador de red* → destildar *Conectado*).
- [ ] Al iniciar una carrera, los respaldos se guardan en `Documentos\CAP\backups`.
- [ ] Al cerrar, no queda ningún proceso `CAP` en el Administrador de tareas. Con la app abierta es normal ver cuatro.
- [ ] Al volver a ejecutar el instalador con la app cerrada, no pide la configuración y los datos siguen.
- [ ] Al desinstalar, la carpeta `%APPDATA%\sistema-clasificacion-cap` queda; al instalar de nuevo, no pide la configuración y los datos siguen.

## Si algo falla
| Síntoma | Qué hacer |
|---|---|
| La ventana dice que el archivo no se puede leer o que falta `CLAVES_RESPALDO_SECRET` | Volver a generar `cap-config.json` con `npm run config:exportar` |
| `config:exportar` rechaza el secreto | `CLAVES_RESPALDO_SECRET` de `backend/.env` tiene que tener 64 caracteres hexadecimales |
| El login rechaza las credenciales | `production.db` no es la base de prueba: repetir D.5 |
| Las claves de respaldo no se pueden ver | La base se generó con otro `CLAVES_RESPALDO_SECRET`: repetir la parte C completa |
| Cualquier otro error | Ver el final de `%APPDATA%\sistema-clasificacion-cap\logs\cap.log` |
| La instalación de Windows dice que el equipo se reinició inesperadamente | Quedó dañada: borrar la máquina virtual y crearla de nuevo |

Para repetir la prueba desde cero, volver a la parte D.