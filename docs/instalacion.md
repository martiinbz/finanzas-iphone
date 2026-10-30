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

1. Abre Finanzas y crea tu primera cuenta, con nombre, tipo, fecha inicial y saldo.
2. Añade otras cuentas bancarias, efectivo e inversión. El saldo de inversión es su valoración total manual.
3. Usa **+ → Gasto / Ingreso** para registrar movimientos con categoría y cuenta.
4. Usa una transferencia para mover dinero entre cuentas propias. No lo registres como gasto más ingreso.
5. Si quieres corregir el saldo o actualizar una inversión, registra una valoración en la fecha correspondiente. Se interpreta como el saldo de cierre de ese día, después de sus movimientos. Solo se admite una valoración por cuenta y día; puedes editar la existente.

El patrimonio incluye los saldos de cuentas archivadas: archivar retira una cuenta de las opciones habituales, sin fingir que ese dinero ha desaparecido. Si ya no te pertenece ese saldo, registra antes el movimiento o ajuste que corresponda.

## Doble toque para añadir gastos

1. Abre Atajos y crea un atajo nuevo.
2. Busca la acción de Finanzas **Abrir nuevo gasto** para abrir el formulario; o **Registrar movimiento** para un registro con campos de entrada. Si aún no aparecen, abre Finanzas una vez y vuelve a buscar.
3. En Registrar movimiento, fija el tipo Gasto y tu cuenta habitual. Puedes usar las acciones Pedir entrada para introducir importe, concepto y categoría, o fijar una categoría como Otros. La categoría debe existir para el tipo elegido; si falta un campo obligatorio, Atajos lo solicita antes de registrar el movimiento.
4. Ejecuta el atajo manualmente para comprobarlo.
5. En **Ajustes → Accesibilidad → Tocar → Tocar atrás → Doble toque**, elige ese atajo. Consulta también la [guía de Apple](https://support.apple.com/en-ie/guide/shortcuts/apd897693606/ios).

La acción abre la app y requiere autenticación del dispositivo. El doble toque no conoce el importe de una compra. Como alternativa para abrir el formulario, un atajo puede abrir la URL `misfinanzas://new-expense`.

## Wallet / Apple Pay: prueba experimental

La app no lee el historial general de Wallet ni se conecta a tu banco. Apple documenta un [disparador de transacción en Atajos](https://support.apple.com/en-ie/guide/shortcuts/apd65c67538a/ios). Su disponibilidad, los datos recibidos y el comportamiento al pagar deben comprobarse en tu versión de iOS y con tu tarjeta.

Si aparece esa automatización en Atajos, puedes probar a enviar el importe y el comercio a **Registrar movimiento**, con una cuenta y categoría concretas. Comprueba los datos antes de confiar en el registro. No combines dos automatizaciones para el mismo pago: la acción manual no conoce un identificador del banco y no elimina duplicados automáticamente. El comportamiento con el iPhone bloqueado o pagos desde Apple Watch tampoco se da por verificado.

## Copias de seguridad

En los ajustes de Finanzas, exporta la **copia completa JSON** a Archivos. Esa copia contiene cuentas, categorías, movimientos, transferencias, valoraciones y la zona horaria del libro. El CSV es para consultar movimientos en una hoja de cálculo; no sustituye la copia completa.

La copia es legible y contiene información financiera. Guárdala en una ubicación que controles. La app no proporciona una cuenta en la nube ni sincronización entre dispositivos.

Antes de desinstalar, cambiar de método de instalación o restaurar una copia, exporta una copia completa. La importación valida el archivo y pide confirmación porque **reemplaza** los datos actuales. Si un archivo importado no es válido, se conservan los datos existentes. Si el archivo local estuviera dañado, la recuperación conserva el original en el directorio de la app antes de sustituirlo con una copia válida.

## Verificación pendiente en dispositivo

La compilación, las pruebas de cálculos y las pruebas de simulador se registran por separado en `verificacion.md`. Hasta probar el teléfono no se consideran verificadas la firma e instalación con SideStore, la renovación semanal, el gesto de doble toque ni la automatización de Wallet.
