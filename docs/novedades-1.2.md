# Finanzas 1.2

La versión **1.2.1** corrige la propia acción Registrar movimiento. Consulta [la corrección del atajo](novedades-1.2.1.md); las instrucciones de sustitución de este documento describen únicamente la versión 1.2 original.

## Actualizar

Instala `Finanzas-1.2.0.ipa` sobre la aplicación existente con el mismo método y cuenta de firma. Conserva el identificador de la aplicación. No hace falta borrar tus datos ni crear otro usuario; el libro privado existente se lee con las categorías y movimientos anteriores.

## Cambiar el atajo del doble toque

En el atajo que ya tienes asignado, sustituye las preguntas y la acción «Registrar movimiento» por la acción de Finanzas **Abrir nuevo gasto**. También sirve una única acción Abrir URL con `misfinanzas://new-expense`.

El formulario rápido pide, en este orden, **importe → concepto → categoría → fecha**. El importe usa teclado decimal, la categoría se elige de tus categorías de gasto y la fecha se inicializa en el día de hoy cada vez que abres un formulario nuevo. Se selecciona inicialmente la primera cuenta activa; aparece arriba y puedes cambiarla. Pulsa Guardar para registrar; cerrar sin guardar no crea ningún movimiento.

Si hay otro formulario abierto, el gasto rápido queda pendiente y aparece un aviso para que guardes o canceles lo que estabas haciendo. Se abre al cerrar el último formulario. Repetir el doble toque mientras escribes un gasto rápido conserva los datos de ese gasto.

La acción «Registrar movimiento» anterior permanece disponible para automatizaciones ya configuradas. No convierte por sí sola las preguntas que habías añadido en Atajos: para utilizar el nuevo formulario cambia el atajo como se explica arriba. El botón + sigue permitiendo tanto ingresos como gastos.

## Presupuestos

La pestaña Presupuestos muestra tus categorías de gasto con el importe usado en el mes, el límite y el porcentaje. Al tocar una categoría, ves sus gastos y puedes editar el presupuesto. Sin límite se muestra «Sin presupuesto».

Los límites se repiten en los meses siguientes. Cambiar el límite se aplica desde el mes que tengas seleccionado; los meses anteriores conservan el suyo. Quitar el límite también tiene vigencia desde ese mes. No se arrastra dinero sobrante entre meses. Un gasto de 100 € con límite de 50 € muestra **200 %**, barra roja y **50 € de exceso**.

Los ingresos, las transferencias entre cuentas propias y las valoraciones no consumen presupuesto. El listado completo de movimientos sigue disponible desde Inicio, en «Ver todos».

## Iconos y resumen

En Ajustes → Gestionar categorías puedes elegir iconos simples para tus categorías. Las categorías anteriores sin icono usan el símbolo de etiqueta. Los gastos se muestran en rojo y los ingresos en verde. Resumen conserva la selección por mes y las variaciones, con ingresos destacados, gastos, balance y desglose visual por categoría.

Los iconos y presupuestos se incluyen en la copia JSON y en la sincronización privada de tu usuario. Utiliza la nueva versión en todos tus dispositivos: las versiones antiguas no conocen esos campos.
