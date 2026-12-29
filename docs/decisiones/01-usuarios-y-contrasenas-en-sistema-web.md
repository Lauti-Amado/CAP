# [01] - Los usuarios y sus contraseñas se gestionan solo en el sistema web

- **Afecta:** frontend y backend
- **Estado:** aplicado

## Contexto y problemática
El personal del sistema (Administradores y Clasificadores) se crea originalmente en el sistema web, y sus datos se sincronizan a la base local. La contraseña (`passwordHash`) es un dato del sistema web.

Si el sistema local pudiera crear usuarios o cambiar contraseñas, habría dos fuentes de verdad y conflictos al sincronizar. Además, durante una carrera no hay internet, por lo que no se puede recuperar una contraseña por correo.

## Decisión
- El sistema de clasificaciones **no crea usuarios ni cambia contraseñas**. Crear un usuario y restablecer o cambiar una contraseña se hace siempre en el sistema web. Por eso no existe el botón "Nuevo usuario".
- Sí gestiona los **roles** de usuarios existentes (tabla `UsuarioRol`, un usuario puede tener varios), y solo un Administrador puede hacerlo. Los roles que no administra este sistema (por ejemplo, Tesorero) se respetan sin cambios. Un Administrador no puede quitarse a sí mismo ese rol.
- También gestiona el **estado** (`Activo` o `Inactivo`) de esos usuarios, solo desde un Administrador (`PATCH /api/usuarios/{id}/estado`). Un usuario inactivo no puede iniciar sesión, ni con contraseña ni con clave de respaldo, y si tenía la sesión abierta la pierde en su próximo pedido. Al desactivarlo se anulan sus claves disponibles (las usadas quedan como historial) y, al reactivarlo, si es Clasificador sin rol Administrador recibe un juego nuevo de 8. Nadie puede desactivarse a sí mismo, así que siempre queda al menos un Administrador activo. El cambio se sube a la web como modificación de `Usuario.estado`.
- Para el caso sin conexión, existen las **claves de respaldo** de uso único. Cada cuenta de clasificador tiene 8, que se generan automáticamente al asignarle el rol: las genera el sistema web o, si el rol se asigna desde una notebook, el sistema local, y se sincronizan. Si la cuenta deja de poder usarlas (pasa a ser Administrador o pierde el rol Clasificador), se anulan las disponibles. Cada clave solo permite ingresar a la cuenta a la que pertenece, y los administradores no las usan: ingresan siempre con su contraseña. Si en las 48 horas previas a una carrera una cuenta tiene menos de 2 claves disponibles, el sistema local repone hasta 8. El administrador puede consultarlas y regenerarlas (`PUT /api/claves-respaldo`, decisión [05]). Quien la usa ingresa desde "Acceso de contingencia" con su email y una clave disponible, y obtiene una sesión igual a la de un ingreso normal (12 horas, la misma duración para el JWT y la cookie). Se guardan cifradas (AES-256-GCM) y el `CLAVES_RESPALDO_SECRET` debe ser el mismo en todos los equipos y en la web.

Esta decisión reemplaza lo planteado en el Informe 2 sobre un "Administrador Maestro" con PIN que cambia contraseñas en la base local.

## Consecuencias
Si alguien olvida su contraseña el día de la carrera, puede entrar con una clave de respaldo, pero la contraseña en sí se restablece después en el sistema web.