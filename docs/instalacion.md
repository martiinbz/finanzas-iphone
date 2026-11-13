# Instalar Finanzas en tu iPhone desde Windows

Esta app es para uso personal. No necesita publicarse en la App Store. El IPA generado por el proyecto está **sin firmar**: SideStore lo firma con tu cuenta al instalarlo. Un archivo compilado no demuestra por sí solo que la firma y los atajos funcionen en el teléfono; esa comprobación se hace en el iPhone.

## Descargar una compilación

1. Abre el [repositorio privado](https://github.com/martiinbz/finanzas-iphone) con tu cuenta de GitHub.
2. Entra en **Actions → Build and verify iPhone app**.
3. Abre una ejecución verde que incluya las compilaciones de simulador y dispositivo. Una ejecución con `core_only` solo comprueba los cálculos y no produce IPA.
4. Descarga el artefacto **Finanzas-iPhone** y descomprime el ZIP. Dentro estará `Finanzas-unsigned.ipa` y el informe del commit compilado.
5. Para crear otra compilación, usa **Run workflow** con `core_only` desactivado. Mantén activadas las pruebas de interfaz. La disponibilidad y las cuotas de GitHub Actions dependen de tu cuenta; este proyecto no cambia límites de gasto ni activa facturación.

## Configurar SideStore

Sigue los [requisitos](https://docs.sidestore.io/docs/installation/prerequisites) y la [guía oficial vigente de instalación](https://docs.sidestore.io/docs/installation/install), que pueden cambiar con iOS.

La guía consultada el 30 de octubre de 2026 utiliza iloader desde el PC con el iPhone conectado por USB. En el iPhone se confía en la app del desarrollador, se activa el modo desarrollador cuando corresponda y se conecta LocalDevVPN antes de abrir SideStore. Las credenciales de Apple se introducen directamente en estas herramientas; no se guardan en el código ni se envían al chat.

Una vez configurado SideStore, lleva el IPA a Archivos en tu iPhone, abre SideStore y utiliza su acción de añadir/importar IPA para instalarlo. Si SideStore ofrece eliminar extensiones, esta app no incluye extensiones adicionales; las acciones de Atajos están dentro del ejecutable principal.

Con una cuenta gratuita la firma caduca normalmente a los siete días. Renueva tanto SideStore como Finanzas antes de que caduquen siguiendo la guía de SideStore. Si una renovación falla, resuélvelo antes de borrar la app: al desinstalarla se pueden eliminar sus datos locales.

## Primer uso

1. Abre Finanzas y pulsa **Crear cuenta** en la pantalla de acceso. Para la prueba actual utiliza el correo de tu equipo de Supabase, como acordaste. El registro financiero de otros correos requiere configurar SMTP externo antes de invitar a esas personas.
2. Verifica el correo e inicia sesión. Abre el enlace en el mismo iPhone; nunca envíes tu contraseña por el chat.
3. Espera a que se descargue y valide tu libro. Si usabas la versión 1.0, exporta una copia antes de actualizar y utiliza **Ajustes → Importar libro local anterior** para asociar los datos existentes a tu usuario. También puedes restaurar el JSON exportado con confirmación.
4. Crea tu primera cuenta financiera con nombre, tipo, fecha inicial y saldo; añade las demás cuentas, efectivo e inversiones. La valoración de inversión es su valor total manual.
5. Usa **+ → Gasto / Ingreso** para registrar movimientos con categoría y cuenta. Usa una transferencia para mover dinero entre cuentas propias, en lugar de gasto más ingreso.
6. Para corregir un saldo o actualizar una inversión, registra una valoración en la fecha correspondiente. Es el saldo al cierre del día, después de sus movimientos. Solo se admite una por cuenta y día; puedes editarla.
7. Comprueba **Ajustes → Estado: Sincronizado** y la fecha del último guardado en el servidor antes de desinstalar. Los cambios pendientes todavía no están protegidos frente a la desinstalación.

La [guía de usuarios](uso-usuarios.md) explica cambio de sesión, recuperación, conflictos y migración. Actualiza sobre la app existente con el mismo método de firma; no la borres para actualizar sin conservar antes una copia.

El patrimonio incluye los saldos de cuentas archivadas: archivar retira una cuenta de las opciones habituales, sin fingir que ese dinero ha desaparecido. Si ya no te pertenece ese saldo, registra antes el movimiento o ajuste que corresponda.

## Doble toque para añadir gastos

1. Actualiza Finanzas y ábrela una vez para actualizar sus acciones de Atajos.
2. Utiliza **Registrar movimiento**. Desde la versión 1.3.0 la acción se configura para guardar en segundo plano. **Abrir nuevo gasto** abre el formulario de Finanzas.
3. Configura tipo y cuenta. Para un registro interactivo deja sin fijar los cuatro campos: **importe numérico → categoría de las existentes → concepto → fecha de calendario**. La categoría se guarda por su identificador y al solicitar la fecha se prepara el día actual.
4. Ejecuta el atajo manualmente para comprobarlo. La lista de categorías muestra todas las del tipo seleccionado y su altura depende de iOS.
5. En **Ajustes → Accesibilidad → Tocar → Tocar atrás → Doble toque**, elige ese atajo. Pruébalo desde otra app para comprobar que sigues en ella tras guardar. Consulta también la [guía de Apple](https://support.apple.com/en-ie/guide/shortcuts/apd897693606/ios).

La acción requiere una sesión de Finanzas y autenticación del dispositivo. El doble toque no conoce el importe de una compra. Abrir nuevo gasto y la URL `misfinanzas://new-expense` siguen disponibles como alternativas que abren un formulario dentro de la app.

## Wallet / Apple Pay: prueba experimental

La app no lee el historial general de Wallet ni se conecta a tu banco. Apple documenta un [disparador de transacción en Atajos](https://support.apple.com/en-ie/guide/shortcuts/apd65c67538a/ios). Su disponibilidad, los datos recibidos y el comportamiento al pagar deben comprobarse en tu versión de iOS y con tu tarjeta.

Si aparece esa automatización en Atajos, puedes probar a enviar el importe y el comercio a **Registrar movimiento**, con una cuenta y categoría concretas. Comprueba los datos antes de confiar en el registro. No combines dos automatizaciones para el mismo pago: la acción manual no conoce un identificador del banco y no elimina duplicados automáticamente. El comportamiento con el iPhone bloqueado o pagos desde Apple Watch tampoco se da por verificado.

## Copias de seguridad

En los ajustes de Finanzas, exporta la **copia completa JSON** a Archivos. Esa copia contiene cuentas, categorías con sus iconos, presupuestos, movimientos, transferencias, valoraciones y la zona horaria del libro. El CSV es para consultar movimientos en una hoja de cálculo; no sustituye la copia completa.

La copia es legible y contiene información financiera. Guárdala en una ubicación que controles. Desde la versión 1.1 el libro también se sincroniza bajo tu usuario en Supabase, y puede recuperarse al volver a autenticarte. Cada usuario tiene sus propios datos.

Antes de desinstalar, cambiar el método de firma o restaurar una copia, exporta una copia completa y comprueba el último guardado confirmado. La importación valida el archivo y pide confirmación porque **reemplaza** el libro del usuario activo y se sincronizará con su cuenta. Si el archivo no es válido, los datos existentes se conservan. Si la caché local estuviera dañada, la app bloquea su reemplazo automático para no perder cambios pendientes; no interpreta ese fallo como un libro vacío.

## Verificación pendiente en dispositivo

La verificación actual está en [verificacion-1.2.1.md](verificacion-1.2.1.md); las evidencias anteriores se conservan. El usuario ha confirmado la instalación y el doble toque de la versión anterior. Las cuatro preguntas nativas y la fecha preseleccionada de 1.2.1 deben comprobarse en el teléfono; las pruebas de simulador no sustituyen la firma de SideStore, el correo real, la recuperación tras reinstalar, la renovación ni Wallet. Si iOS conserva parámetros antiguos, consulta la indicación de actualización de la misma acción en el documento de verificación.
