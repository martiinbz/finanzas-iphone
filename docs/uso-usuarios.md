# Usuarios y recuperación · Finanzas 1.1

## Antes de actualizar

Si ya tienes datos en la versión 1.0, exporta una copia JSON a Archivos. Instala la actualización con el mismo método de firma y sin borrar la app.

## Crear tu usuario

Abre la app, elige Crear cuenta e introduce correo y contraseña. Verifica el correo antes del primer acceso. La configuración actual conserva la confirmación por correo y no permite sesiones anónimas.

Para esta primera prueba elegiste usar el correo de tu equipo de Supabase. El servicio de envío predeterminado solo admite esos destinatarios; el alta y la recuperación de otros correos requieren configurar SMTP externo en el proyecto. No se ha contratado ni activado un proveedor de pago. [Restricciones documentadas por Supabase](https://supabase.com/docs/guides/auth/auth-smtp).

La app no conoce las contraseñas de otros usuarios ni las guarda en los archivos financieros. Los tokens de sesión se conservan mediante Keychain, usando el cliente oficial de Supabase.

## Qué se recupera al reinstalar

Se recupera el último libro que el servidor haya confirmado para tu usuario: cuentas, categorías, movimientos, transferencias, valoraciones y zona horaria. Necesitas conexión para descargarlo la primera vez tras reinstalar.

En Ajustes se muestra el estado y la fecha del último guardado confirmado. **Cambios pendientes** o **Sin conexión · cambios pendientes** significa que hay información solo en ese dispositivo. No desinstales todavía: conecta el teléfono y pulsa Sincronizar ahora. Una copia JSON adicional sigue siendo útil.

Si la descarga falla, se muestra el error y no se crea ni se sube un libro vacío sobre el remoto.

## Sin conexión

Una sesión ya establecida puede seguir usando su copia local. Los movimientos se guardan localmente con su estado pendiente y se reintentan al recuperar conexión: después de una edición, al volver a la app y periódicamente mientras está abierta. La app no promete ejecutar una sincronización en segundo plano si iOS la ha cerrado.

## Cambiar de usuario

Cada usuario tiene un libro independiente. Al cerrar sesión se limpian las pantallas. Si quedan cambios pendientes, puedes cancelar para sincronizar primero o confirmar que se conservan en ese dispositivo para ese usuario. No se envían a la siguiente cuenta que inicie sesión.

## Datos de la versión anterior

Después de iniciar sesión, Ajustes puede ofrecer Importar libro local anterior. La confirmación indica el correo de destino. La importación reemplaza el libro actual de esa cuenta y se sincroniza; no fusiona movimientos automáticamente. Exporta primero cualquier libro que quieras conservar.

El archivo anterior se conserva y la migración queda asociada a ese usuario, evitando que se ofrezca a otra cuenta después de importarlo.

## Cambios desde dos dispositivos

Si ambos editaron el mismo libro, aparece un conflicto en lugar de sobrescribir silenciosamente. Puedes conservar la versión del dispositivo o la del servidor, con confirmación. Antes de resolver se guardan copias privadas de ambas versiones en el almacenamiento del usuario. No existe en esta versión una pantalla para navegar por esas copias históricas; exporta el libro local desde Ajustes antes de reemplazarlo si quieres una copia accesible en Archivos.

## Recuperar contraseña

Usa Recuperar contraseña e introduce tu correo. Abre el enlace en el mismo iPhone donde lo solicitaste para completar el flujo seguro. Elige y confirma la contraseña nueva en la app. No la envíes al chat.

## Servicio y privacidad

Proyecto: FINANZAS, bajo tu cuenta de Supabase, región West EU (Ireland). Las políticas del servidor aíslan los libros por usuario; los accesos anónimos y las escrituras que intentan suplantar a otro usuario se rechazan. Los administradores del servicio conservan los privilegios propios del proyecto: no es un sistema de cifrado de extremo a extremo.

En este trabajo se han verificado permisos reales de la base de datos y sus revisiones, así como el transporte público rechazando peticiones anónimas. El registro de tu correo, la recepción de mensajes, el inicio de sesión real desde tu iPhone y una reinstalación física quedan por comprobar contigo. Las pruebas automáticas de interfaz usan usuarios ficticios y un servidor de prueba integrado únicamente en compilaciones Debug; no están presentes en el IPA Release entregado.
