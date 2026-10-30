# Finanzas

App nativa de finanzas personales para iPhone, en español y con datos locales. Permite gestionar cuentas bancarias, efectivo e inversiones manualmente; registrar ingresos y gastos desde el botón central; transferir entre cuentas; guardar valoraciones y consultar el patrimonio histórico y el resumen mensual por categorías.

## Uso personal

El proyecto genera un IPA sin firmar para firmar e instalar con SideStore. No se publica en la App Store ni necesita credenciales bancarias. Consulta la [guía de instalación desde Windows](docs/instalacion.md).

El registro rápido se integra con Atajos. La automatización de pagos con Wallet es experimental y debe probarse en el dispositivo; no se ofrece sincronización bancaria.

## Desarrollo

La lógica portable está en `Sources/FinanceCore`, las pruebas en `Tests/FinanceCoreTests` y las pantallas en `App`. Los importes se guardan en céntimos enteros. La persistencia es un archivo JSON versionado que se sustituye de forma atómica después de validar el conjunto de datos. La zona horaria del libro se conserva para que un viaje no invalide los registros.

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
xcodebuild -project Finanzas.xcodeproj -scheme Finanzas -destination 'platform=iOS Simulator,name=iPhone 16' CODE_SIGNING_ALLOWED=NO test
```

Puedes sustituir el nombre por uno de los dispositivos que muestre `xcrun simctl list devices available`. El flujo de GitHub Actions selecciona un iPhone disponible automáticamente y compila también para dispositivo real.

## Datos y copias

La app comienza vacía. Las copias JSON exportadas contienen todos los datos y pueden restaurarse con confirmación. El CSV permite consultar movimientos en otras herramientas. Los archivos exportados son legibles y deben guardarse en una ubicación privada. Antes de desinstalar o cambiar el método de instalación, exporta una copia completa.

## Estado

El estado comprobado de pruebas, compilación, IPA e instalación se documenta en [verificacion.md](docs/verificacion.md). Una compilación satisfactoria no sustituye las comprobaciones de firma, instalación, renovación y Atajos en el iPhone del usuario.

Alcance aprobado y decisiones de cálculo: [especificación](docs/especificacion.md).
