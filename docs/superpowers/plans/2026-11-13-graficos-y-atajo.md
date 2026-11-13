# Gráficos y atajo en segundo plano

El boceto aprobado fija Inicio con patrimonio y seis meses de gastos, y Resumen con A, B, C y D. El selector nativo del atajo conserva todas las categorías del tipo.

1. En `Sources/FinanceCore/FinanceAnalytics.swift`, agrupar ingresos y gastos en el calendario del libro, con filtro opcional por cuenta. Las columnas usan meses completos; el porcentaje del mes actual compara ventanas equivalentes y omite el porcentaje si la base es cero. Ahorro es ingresos menos gastos; el porcentaje solo se calcula con ingresos positivos. Las transferencias y valoraciones no son ingresos ni gastos.
2. En `App/DashboardViews.swift` y `App/SummaryView.swift`, conectar esos datos a Swift Charts. Añadir semana y todo al patrimonio, filtro de cuenta, días/semanas/meses y detalle al tocar categorías. D muestra saldos actuales por tipo, incluidas las cuentas archivadas, con texto legible para saldos negativos.
3. En `App/Intents/MovementIntents.swift` y `App/AppModel.swift`, permitir ejecutar Registrar movimiento sin solicitar primer plano, esperar a la restauración inicial de la sesión y conservar los controles de identidad y el guardado local atómico. Abrir nuevo gasto conserva su comportamiento. Verificar ambos modos en los metadatos de la IPA.
4. Ejecutar `swift test` y el flujo `build-ios.yml` en macOS. Revisar capturas, comprobar la IPA arm64 y documentar la validación pendiente con el doble toque desde otra app real.
