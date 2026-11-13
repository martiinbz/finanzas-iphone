# Finanzas

App nativa de finanzas personales para iPhone, en español, con usuarios privados, datos locales y sincronización con Supabase. Permite gestionar cuentas bancarias, efectivo e inversiones manualmente; registrar ingresos y gastos desde el botón central; transferir entre cuentas; guardar valoraciones y consultar el patrimonio histórico y el resumen mensual por categorías.

La versión 1.1 añade acceso por correo y contraseña, recuperación, cachés separadas por usuario, guardado remoto con revisiones, reintentos y resolución explícita de conflictos. [Uso de usuarios y recuperación](docs/uso-usuarios.md).

La versión 1.2 incorpora presupuestos recurrentes por categoría, iconos seleccionables, formulario rápido con teclado decimal y categoría desplegable, importes en rojo/verde y resumen visual. [Novedades y cambio del atajo](docs/novedades-1.2.md).

La **1.2.1** corrige la acción existente **Registrar movimiento** de Atajos: importe numérico, categoría por identificador, concepto y fecha de día. [Corrección de Registrar movimiento](docs/novedades-1.2.1.md).

La **1.3.0** amplía los rangos de patrimonio, añade columnas de gasto mensual a Inicio y amplía Resumen con ingresos y gastos, variación por categoría, ahorro y reparto entre disponible e invertido. Registrar movimiento se configura para ejecutarse en segundo plano.

## Uso personal

El proyecto genera un IPA sin firmar para firmar e instalar con SideStore. No se publica en la App Store ni necesita credenciales bancarias. Consulta la [guía de instalación desde Windows](docs/instalacion.md).

El registro rápido se integra con Atajos. La automatización de pagos con Wallet es experimental y debe probarse en el dispositivo; no se ofrece sincronización bancaria.

## Desarrollo

La lógica financiera está en `Sources/FinanceCore`, la sincronización portable en `Sources/FinanceSync` y las pantallas en `App`. Los importes se guardan en céntimos enteros. El libro y sus metadatos de sincronización se escriben juntos en un archivo atómico separado por usuario. La zona horaria del libro se conserva para que un viaje no invalide los registros.

`App/Cloud` integra el SDK oficial de Supabase, con sesión en Keychain, PKCE y transporte autenticado. `supabase/migrations` contiene el esquema aplicado y `supabase/tests` las pruebas de aislamiento con rollback. La configuración de cliente solo contiene la URL y la clave publicable; no hay claves administrativas en la app.

Con Swift instalado:

```sh
swift test
```

Con Xcode y XcodeGen en macOS:

```sh
xcodegen generate
xcodebuild -project Finanzas.xcodeproj -scheme Finanzas -configuration Debug -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build
```

Las pruebas de interfaz necesitan un simulador de iPhone disponible:

```sh
xcodebuild -project Finanzas.xcodeproj -scheme Finanzas -destination 'platform=iOS Simulator,name=Finanzas-iPhone14' CODE_SIGNING_ALLOWED=NO test
```

Puedes sustituir el nombre por uno de los dispositivos que muestre `xcrun simctl list devices available`. El flujo de GitHub Actions crea un simulador de iPhone 14 con un runtime iOS disponible y compila también para dispositivo real.

## Datos y copias

Cada usuario comienza con su propio libro o descarga el que tenga guardado en Supabase. Los cambios offline se conservan para ese usuario y se reintentan. Las copias JSON exportadas contienen el libro activo y pueden restaurarse con confirmación; el CSV permite consultar movimientos. Antes de desinstalar comprueba que el estado sea Sincronizado y exporta una copia adicional si quieres conservarla.

## Estado

La versión 1.2.1 tiene 41 pruebas de lógica/persistencia y nueve de interfaz aprobadas: [verificación 1.2.1 y límites de las pruebas de Atajos](docs/verificacion-1.2.1.md). La evidencia anterior de usuarios y servidor está en [verificacion-sincronizacion.md](docs/verificacion-sincronizacion.md); la de 1.0 permanece en [verificacion.md](docs/verificacion.md). Una compilación satisfactoria no sustituye la instalación, el registro por correo, la renovación de firma ni Atajos en el iPhone del usuario.

El usuario ha elegido probar primero con el correo de su equipo de Supabase. No se ha conectado SMTP externo: antes de admitir otros correos debe configurarse ese servicio. No se han desactivado la confirmación de correo ni los controles de acceso.

Alcance aprobado y decisiones de cálculo: [especificación](docs/especificacion.md).
