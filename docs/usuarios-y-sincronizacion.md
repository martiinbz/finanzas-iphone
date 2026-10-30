# Usuarios privados y sincronización

Propuesta para la siguiente versión · 30 de octubre de 2026

## Objetivo confirmado

Cada usuario tendrá sus propias cuentas, categorías, movimientos y valoraciones. No se compartirán finanzas entre usuarios. Tras desinstalar y reinstalar, podrá iniciar sesión y recuperar los datos que hayan llegado al servidor.

Se mantiene la interfaz y el motor financiero ya verificados. La primera versión, exclusivamente local, sigue disponible mientras se prepara y comprueba esta ampliación.

## Elección propuesta

Supabase Auth para registro, verificación de correo, inicio de sesión y recuperación de contraseña; PostgreSQL para conservar los libros financieros. La biblioteca oficial de Swift permite integrar ambos servicios.

Se han considerado Firebase, con persistencia offline integrada, y un servidor propio, con más mantenimiento de autenticación y despliegue. Supabase permite conservar el motor local y guardar el libro completo de forma coherente con políticas de acceso por usuario. No se propone montar un servidor de contraseñas propio.

Para activarlo se necesita un proyecto de Supabase bajo el control del usuario y configurar el envío de correos de autenticación. No se contratarán planes de pago ni se cambiarán límites de gasto como parte de decisiones técnicas rutinarias. Las cuotas se comprobarán antes de poner el servicio en uso.

## Experiencia de uso

- Pantallas de registro, verificación de correo, inicio de sesión, recuperación y cambio de contraseña, con el estilo actual.
- El correo identifica la cuenta; las contraseñas se gestionan mediante Supabase Auth. Los enlaces de verificación y recuperación devuelven a la app con una ruta distinta del acceso rápido de gastos.
- Se inicia sesión por internet la primera vez y después de reinstalar. Una sesión previamente establecida puede seguir usando su copia local sin conexión. Una sesión cerrada no permite entrar a la copia anterior sin volver a autenticarse.
- Ajustes muestra la cuenta activa, el estado de sincronización, la fecha del último guardado confirmado en el servidor y la acción de cerrar sesión.
- Estados visibles: Sincronizado, Cambios pendientes, Sin conexión, Error al sincronizar y Conflicto entre dispositivos. Nunca se muestra Sincronizado solo porque el guardado local haya funcionado.
- El botón «+», los cálculos, las copias JSON y los informes se mantienen. Las acciones de Atajos operan sobre el usuario activo; si falta sesión se pide iniciar sesión, sin escribir en otro libro.

## Separación de usuarios

Cada usuario tiene un directorio local identificado por su UUID. El cierre o cambio de sesión limpia las pantallas y sus selecciones, descarta referencias al libro anterior y cancela las operaciones de sincronización de esa sesión. Las respuestas de red antiguas no pueden modificar la siguiente cuenta.

Los tokens de sesión se conservan en el llavero del dispositivo a través de una configuración verificada del cliente. No se guardan contraseñas en JSON ni en el repositorio. Una renovación fallida por falta de internet no borra los datos pendientes.

El cierre de sesión con cambios pendientes requiere sincronizarlos primero o confirmar que se conserva la copia pendiente en ese dispositivo. Cerrar sesión no equivale a borrar la cuenta ni sus datos remotos.

## Base de datos y permisos

Una tabla de libros guarda una fila por usuario: identificador de usuario, contenido del libro, versión de formato, revisión y fecha del servidor. El contenido conserva los identificadores y el formato de los registros actuales. Se valida tanto su estructura como los límites antes de cargarlo localmente.

Guardar el libro como una unidad mantiene juntas ambas cuentas de una transferencia y evita descargar una colección de referencias parcialmente actualizadas. No se incorporan consultas analíticas remotas ni tablas compartidas en esta fase.

Las políticas Row Level Security limitan lectura y escritura a la identidad autenticada. Las escrituras comprueban el propietario del registro y no aceptan un identificador enviado por otro usuario. Se bloquea el acceso anónimo a los libros. La app solo incorpora la URL y la clave pública de cliente; las claves administrativas no se distribuyen con el IPA.

La privacidad entre usuarios se verifica en la base de datos, además de en la interfaz. No se presenta este diseño como cifrado de extremo a extremo: el servicio almacena el contenido y sus administradores tienen los privilegios propios de ese servicio.

## Guardado, recuperación y conflictos

1. Cada cambio se guarda primero en una unidad local atómica que contiene el libro, su revisión local y el estado pendiente. Un cierre inesperado no puede dejar un libro modificado marcado como ya sincronizado.
2. Cuando existe sesión válida y conexión, se envía una copia coherente indicando la revisión del servidor sobre la que se editó. La primera creación y las actualizaciones se realizan de forma atómica y autenticada.
3. El servidor solo acepta una actualización si coincide la revisión esperada; no se sobrescribe silenciosamente una edición más reciente hecha desde otro dispositivo.
4. La confirmación solo limpia los cambios de la revisión local enviada. Si hubo nuevos movimientos mientras se subía, permanecen pendientes. Las peticiones repetidas no crean movimientos duplicados.
5. Ante un conflicto se conservan ambas versiones y se pide elegir cuál recuperar o conservar, con confirmación antes de reemplazar. No se intenta una fusión automática de ajustes financieros en esta primera ampliación.
6. Tras reinstalar se descarga y valida el libro del usuario antes de habilitar sus pantallas. Un error de descarga no se interpreta como una cuenta vacía y no provoca subir un libro vacío sobre el remoto.

Los datos que aún no se hayan sincronizado pueden perderse al desinstalar. El estado y la fecha de sincronización permiten comprobarlo; las copias JSON siguen disponibles como mecanismo independiente.

## Migración desde la versión local

Antes de migrar se conserva una copia del archivo actual. Tras el primer inicio de sesión se ofrece importar el libro local a esa cuenta, con confirmación explícita y una asociación persistente de propietario para que no se ofrezca después a otro usuario.

Si la cuenta ya tiene datos remotos, se muestran las dos opciones sin reemplazar ninguna automáticamente. Los cambios de usuario, los reintentos y una importación incompleta no deben duplicar ni asignar datos a otra persona.

## Pruebas y entrega

Se mantienen las 17 pruebas financieras existentes y se añaden pruebas de sincronización: pérdida de conexión, reintento, modificación durante subida, cierre de sesión, respuesta tardía, reinstalación y conflicto de revisiones. Se comprueba que no haya pérdida silenciosa al migrar.

Las pruebas con dos usuarios distintos y una petición anónima deben demostrar que no pueden leer ni modificar el libro ajeno, incluso cambiando los identificadores enviados directamente al servidor. Estas pruebas se realizan con la configuración real de permisos del proyecto.

Se comprueban también registro, correo de verificación, recuperación de contraseña, retorno a la app y sesión después de reiniciar. Se compila un nuevo IPA y se entrega con instrucciones actualizadas. No se afirmará que existe sincronización operativa hasta verificar el servidor real y su configuración de correo.

Fuera de esta ampliación: cuentas compartidas, roles de administrador en la app, conexión bancaria, inicio de sesión social, edición colaborativa y fusión automática de conflictos.

## Referencias de configuración

- [Cliente Swift y gestión de usuarios](https://supabase.com/docs/guides/getting-started/tutorials/with-swift).
- [Permisos por usuario con Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security).
- [Autenticación](https://supabase.com/docs/guides/auth).
- [Configuración de correo SMTP](https://supabase.com/docs/guides/auth/auth-smtp). El servicio de correo predeterminado tiene restricciones y no sustituye la configuración de correo para usuarios generales.
