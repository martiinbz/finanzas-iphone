# Finanzas 1.2.1: corrección de Registrar movimiento

Esta actualización modifica la propia acción **Registrar movimiento**. Conserva su nombre e identificador; no la sustituye por Abrir nuevo gasto ni abre el formulario rápido para simular el flujo de Atajos.

Cuando los campos no están fijados, la acción solicita:

1. **Importe:** parámetro numérico decimal, positivo, con máximo dos decimales.
2. **Categoría:** selección entre las categorías existentes del usuario y del tipo de movimiento. Se guarda su identificador, no una coincidencia de nombre escrito.
3. **Concepto:** entrada de texto.
4. **Fecha:** parámetro nativo de día, sin hora. Al pedirlo se prepara el día actual.

Cuenta y tipo (gasto/ingreso) siguen siendo configuración del atajo; sin cuenta configurada se utiliza la primera cuenta activa. No se registra nada hasta terminar y validar los cuatro campos. Si cambia la sesión durante las preguntas, el registro se interrumpe para evitar escribir en el libro de otro usuario.

Instala la nueva IPA sobre la aplicación actual con el mismo método de firma. Abre Finanzas una vez para que iOS pueda actualizar sus acciones. Sigue utilizando **Registrar movimiento**. La evidencia de esta versión distingue los metadatos publicados, la ejecución probada y lo que aún deba comprobarse en el teléfono.
