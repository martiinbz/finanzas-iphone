# Verificación de Finanzas 1.1

30 de octubre de 2026 · código probado: `bf6b21bed1a83d84fcec2576345fbd335a133d97`.

## Compilación y pruebas

[GitHub Actions 41088838389](https://github.com/martiinbz/finanzas-iphone/actions/runs/41088838389): resultado correcto.

- 17 pruebas financieras existentes: 0 fallos.
- 15 pruebas de sincronización: 0 fallos. Incluyen primera descarga obligatoria, cachés por usuario, cambios durante subida, respuesta de una sesión anterior, reintentos con identificador estable, conflictos, archivo de ambas versiones, copias inválidas, fallo de escritura, migración con propietario y preservación de cachés dañadas.
- Compilaciones de simulador e iPhone Release: correctas.
- 2 pruebas de interfaz en simulador: 0 fallos. Acceso obligatorio, creación de cuenta financiera, ingreso/gasto y resumen en español; cierre de sesión y usuario B sin los datos de A.
- Capturas nativas revisadas visualmente. Los usuarios de esas pruebas son ficticios; no prueban la entrega real de correos.

Los casos de APIs ausentes y los defectos de primer conflicto y caché dañada se observaron fallando antes de implementar/corregir los comportamientos.

## Servidor real

Proyecto Supabase FINANZAS: `oflerogsjjpjputcspcc`, región West EU (Ireland), plan Free visible en su organización. El proyecto ya estaba creado por el usuario al terminar su acceso; no se contrató ni se amplió ningún plan.

Se aplicó `supabase/migrations/202610300001_private_ledgers.sql` mediante el editor SQL del proyecto. La tabla `finance_snapshots` tiene RLS, lectura solo del propietario y escrituras únicamente por la operación autenticada con comprobación de revisión e identidad.

Las pruebas del archivo `supabase/tests/isolation_and_revisions.sql` se ejecutaron en el proyecto y devolvieron PASS para lectura del propietario, aislamiento entre usuarios, rechazo anónimo, reintentos idempotentes, revisión antigua, suplantación de identificador y escritura directa fuera de la operación CAS. Los usuarios y registros sintéticos se crearon dentro de la transacción y se deshicieron con rollback.

`python scripts/verify_public_boundary.py` pasó contra el servicio real, usando solo la clave pública: correo habilitado, confirmación obligatoria y lectura/escritura REST anónimas rechazadas con permisos insuficientes.

Se comprobaron en el panel: registro habilitado, correo habilitado, confirmación habilitada y sesiones anónimas deshabilitadas. Se guardaron Site URL `misfinanzas://auth/callback` y los dos retornos exactos `misfinanzas://auth/callback` y `misfinanzas://auth/recovery`.

Por elección del usuario, el correo se limita de momento al envío predeterminado para miembros del equipo de Supabase. No hay SMTP externo configurado.

## Revisión de código

Revisión independiente de cumplimiento seguida de calidad/seguridad: sin bloqueos confirmados en el código revisado. Se revisaron separación local por usuario, persistencia atómica, guardas de sesión, confirmaciones de subida, CAS, migración, Keychain, rutas de autenticación, cierre de sesión y Atajos.

## IPA

Versión 1.1.0, build 2, identificador `com.martiinbz.finanzas.personal`, iOS mínimo 17.0. IPA sin firmar destinado a SideStore. Integridad ZIP, Info.plist y ejecutable Mach-O arm64 comprobados localmente. Se comprobó además que el ejecutable Release no contiene el selector de pruebas `FINANZAS_UI_TESTING`, el usuario ficticio de interfaz ni bundles XCTest.

SHA-256:

```text
c0ef80ccb7bd12de78fe0f09c5004d8141f30bf57da696446468dbed91b8c760
```

## Comprobaciones pendientes en el teléfono

Instalación/firma real, alta y verificación del correo del usuario, recepción de recuperación, callbacks desde Mail, sesión Keychain en el dispositivo, subida autenticada de un libro real y recuperación después de reinstalar. Atajos, doble toque, renovación de firma, Wallet y las combinaciones de accesibilidad requieren también el teléfono.

No se afirma que la recepción de correos ni una reinstalación física se hayan probado. El servidor de permisos sí se ha probado; los recorridos visuales automáticos utilizan un servidor de prueba Debug que no se distribuye en Release.
