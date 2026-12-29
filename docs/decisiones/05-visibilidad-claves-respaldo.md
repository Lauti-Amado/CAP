# [05] - Visibilidad y distribución de las claves de respaldo

- **Afecta:** backend, frontend y sistema web
- **Estado:** aplicado en parte: la visibilidad por rol está implementada; las mitigaciones de "Riesgos a evaluar" están decididas pero sin implementar, y requieren coordinarse con el sistema web

## Contexto y problemática
Las claves de respaldo permiten a un Clasificador ingresar con su email cuando no puede usar su contraseña, por ejemplo sin conexión. Se generan en la web al asignar el rol, y el sistema local repone hasta 8 cuando quedan menos de 2 en las 48 horas previas a una carrera (`claveRespaldo.job.ts`).

Se guardan de dos formas (`claveRespaldo.util.ts`): `claveHash` (HMAC-SHA256, para validar sin descifrar) y `claveCifrada` (AES-256-GCM, para que el Administrador pueda volver a verlas).

Hay que cumplir dos cosas a la vez:
- Un Clasificador sin internet **tiene que poder ingresar** con cualquiera de sus claves, en cualquier equipo.
- Ningún Clasificador debe poder **ver** las claves.

## Decisión
- **Solo el Administrador ve el valor de las claves**, en el sistema local (`ClavesRespaldoModal`) y donde la web lo ofrezca. Ningún Clasificador las ve.
- **`claveCifrada` solo se descarga al equipo del Administrador.** Los equipos de Clasificador nunca la reciben.
- **Todos los equipos descargan el `claveHash`** de las claves de las cuentas de Clasificador, junto con esos usuarios (email, estado, rol), para validar sin conexión el ingreso de contingencia de cualquier Clasificador en cualquier equipo.
- **Las claves se almacenan en la web** (decisión [04]). Las generadas en local se suben con `claveCifrada` incluido.
- El flujo de ingreso de contingencia no cambia: email y clave; la clave se normaliza, se hashea y se compara contra `claveHash`.

## Consecuencias
- `sync-rules.md` descarga distinto según el rol (ver `claves_respaldo` y `usuarios_personal`).
- El Clasificador pasa a descargar los usuarios de otros Clasificadores (email, estado, rol), necesarios para identificar el email al ingresar por contingencia.
- No hay cambios de código en el backend ni en el frontend: la lógica actual ya funciona así.

## Riesgos a evaluar
No bloquean la decisión.
- **Un solo secreto para dos usos.** `CLAVES_RESPALDO_SECRET` firma el HMAC y cifra con AES, y está en todos los equipos. Convendría usar un secreto distinto para cada uso.
  **Decisión: Utilizar secretos independientes para HMAC-SHA256 y AES-256-GCM mientras ambos mecanismos sigan utilizandose.**

    **Justificación:** ambos mecanismos cumplen funciones diferentes: HMAC permite validar las claves sin recuperar su valor original, mientras que AES permite descifrarlas para su consulta por parte del Administrador. Compartir el mismo secreto hace que su compromiso afecte ambas operaciones. Separarlos limita el impacto de una eventual exposición y permite administrarlos independientemente.
    Esta separación se mantendrá durante la transición al cifrado asimétrico. Una vez migradas las claves existentes, el secreto AES dejará de ser necesario para las nuevas claves de respaldo.

- **Fuerza bruta sin conexión.** Una clave tiene 32⁸ ≈ 1,1 × 10¹² combinaciones. Quien obtenga el secreto y los hashes de un equipo puede probar combinaciones, porque HMAC-SHA256 es muy rápido. Una mitigación posible es reemplazarlo por un hash lento con sal (scrypt o Argon2id).
  **Decisión: mantener HMAC-SHA256 para la validación de las claves de respaldo, sin incorporar Argon2id ni scrypt en esta etapa.**

    **Justificación:** se prioriza mantener el mecanismo actual de validación, evitando incorporar una mayor complejidad y un costo computacional adicional en los equipos locales. La protección del mecanismo se apoyará en el resguardo del secreto utilizado para generar los HMAC.
    Se acepta el riesgo residual de fuerza bruta si alguien obtiene tanto los hashes como el secreto HMAC. Esta decisión prioriza la velocidad de validación y mantiene el mecanismo actual de uso único de las claves, con un máximo de 8 claves disponibles por cuenta.

- **Equipos compartidos.** Una notebook sincronizada por un Administrador conserva `claveCifrada` en disco. Si después la usa un Clasificador, esos datos siguen ahí.
    **Alternativas posibles**
    | Alternativa | Funcionamiento | Limitación |
    |---|---|---|
    | `safeStorage` de Electron | Protege el material criptográfico utilizando el almacenamiento seguro del sistema operativo. | Si todos utilizan la misma cuenta del sistema operativo, no distingue entre el Administrador y el Clasificador. |
    | Credencial independiente del Administrador | El Administrador introduce una contraseña o clave de desbloqueo para habilitar el descifrado. | Requiere gestionar una credencial adicional y protegerla frente a intentos de fuerza bruta. |
    | Cuentas separadas del sistema operativo | Cada usuario del equipo utiliza su propia cuenta del sistema operativo y su almacenamiento seguro. | Depende de que efectivamente se utilicen cuentas separadas. |
    | Descifrado exclusivamente online | Las claves se descifran mediante un servicio remoto cuando el Administrador las necesita. | No permite consultar las claves sin conexión. |

    **Decisión:** proteger la clave privada utilizada para descifrar las claves de respaldo mediante `safeStorage` de Electron en los equipos locales, complementándolo con una credencial independiente del Administrador.
    El acceso al descifrado deberá habilitarse explícitamente y bloquearse al cerrar sesión o cambiar de usuario. Además, la aplicación deberá verificar el rol antes de permitir la consulta y evitar que los valores descifrados permanezcan disponibles en memoria o caché después del bloqueo.
    La implementación deberá contemplar las diferencias de protección entre Windows, macOS y Linux.

- **Claves repuestas en un equipo de Clasificador.** El job puede ejecutarse en cualquier equipo, así que una clave repuesta existe con `claveCifrada` en ese equipo hasta que se sube y vuelve a descargarse sin esa columna (verificación 8 del spike [03]).
    **Alternativas evaluadas:**

    | Alternativa | Funcionamiento | Limitación |
    |---|---|---|
    | Restringir la generación de claves | El job solamente se ejecuta en equipos de Administrador. | Los equipos de Clasificador no podrían reponer claves cuando trabajan sin conexión. |
    | Generar las claves en el servidor | La web genera las claves y las distribuye a los equipos mediante sincronización. | Requiere conexión a Internet para reponerlas. |
    | Generar localmente y no conservar `claveCifrada` | El equipo genera la clave, conserva el hash para validarla y elimina el valor original. | No permite recuperar posteriormente el valor para subirlo a la web. |
    | Utilizar cifrado asimétrico | Todos los equipos disponen de una clave pública para cifrar las claves generadas. Solamente los equipos autorizados de Administrador disponen de la clave privada necesaria para descifrarlas. | Requiere gestionar la distribución, protección y recuperación de la clave privada. |

    **Decisión:** utilizar cifrado asimétrico para las claves de respaldo generadas localmente. De esta manera, los equipos de Clasificador podrán generar y almacenar claves cifradas sin disponer de la capacidad de descifrarlas.

    **Gestión de claves criptográficas:**

    Se utilizará un único par de claves pública y privada para el backend y todos los equipos locales autorizados de Administrador.

    - La clave **pública** se distribuirá a los equipos que necesiten generar claves de respaldo. También estará disponible en el backend. Se utilizará para cifrar las claves generadas, tanto en la web como localmente.
    - La clave **privada** estará disponible en el backend y en los equipos locales autorizados de Administrador. Será la única que permita recuperar el valor original de las claves.
    - En el backend, la clave privada se almacenará mediante un mencanismo seguro de gestión de secretos del servidor. El backend la utilizará para descifrar las claves cuando un Administrador autenticado y autorizado las consulte desde la web.
    - En los equipos locales de Administrador, la clave privada se almacenará protegida mediante `safeStorage` de Electron. Su utilización requerirá un desbloqueo explícito del Administrador. 
    - En los equipos de Clasificador, solamente estará disponible la clave pública. No recibirán ni podrán utilizar la clave privada. 
    - El acceso a la clave privada en los equipos locales deberá bloquearse al cerrar sesión o cambiar de usuario, siguiendo el criterio establecido para los equipos compartidos.
    - Deberá existir un mecanismo seguro de recuperación para incorporar la misma clave privada a un nuevo equipo autorizado de Administrador, sin generar un par diferente.

**Transición desde el cifrado actual:** las claves que ya se encuentran cifradas mediante AES-256-GCM deberán seguir pudiendo consultarse durante la migración. Para ello, se conservará temporalmente la capacidad de descifrado AES y se migrarán los registros existentes al nuevo mecanismo. Una vez completada la migración, podrá retirarse el secreto AES.

**Consideraciones:** la rotación del par de claves deberá contemplar los registros cifrados con versiones anteriores, de manera que sigan siendo consultables. También deberá protegerse la clave privada de recuperación y evitar que quede almacenada en texto plano o se distribuya a equipos no autorizados.

## Aspectos pendientes de implementación

- Separar los secretos utilizados para HMAC y AES durante la transición.
- Implementar el cifrado asimétrico y su integración con la generación de claves en la web y en los equipos locales.
- Definir el mecanismo de aprovisionamiento, protección y recuperación de la clave privada.
- Implementar el desbloqueo explícito y el bloqueo automático del acceso a la clave privada en los equipos locales.
- Adaptar la consulta de claves del backend para utilizar el mismo par de claves.
- Definir y ejecutar la migración de las claves existentes desde AES-256-GCM al nuevo mecanismo.
- La clave privada nunca se guarda en la base de datos ni en `cap-config.json` (que se copia a todos los equipos), así que la sincronización no puede distribuirla. Se provisiona aparte, solo en los equipos de Administrador.
