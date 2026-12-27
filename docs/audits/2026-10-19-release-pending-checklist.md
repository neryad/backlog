# Playlogged — pendientes para la nueva versión

Fecha de revisión: 19 de octubre de 2026

Esta lista contiene únicamente trabajo pendiente o mejoras posteriores. Los
cambios de base de datos ya aplicados fueron diseñados para conservar los datos
existentes. No ejecutar correcciones forzadas ni cambios destructivos sin una
copia verificada.

## P0 — Antes de publicar

- [ ] Cambiar el **Site URL** de Supabase Auth de
  `http://localhost:3000` a `https://playlogged.neryad.dev`. El dominio HTTPS
  responde correctamente. Este valor funciona como destino de respaldo cuando
  un correo de autenticación no incluye un redirect válido.
- [ ] Confirmar que existe un entorno EAS llamado `staging` con las variables
  correctas. El perfil staging ya no debe reutilizar variables de producción.
- [ ] Crear una compilación EAS de staging y realizar un smoke test completo.
- [ ] Crear la candidata de producción solamente después de aprobar staging.
- [ ] Revisar todos los cambios pendientes en Git y crear un commit de release.
  Actualmente el trabajo está en el árbol local y no se ha confirmado ni
  publicado en el repositorio.
- [ ] Copiar el backup verificado
  `.supabase-backups/20261019-before-hardening-final/` a almacenamiento cifrado
  fuera del equipo. El plan Free no ofrece recuperación administrada a un punto
  en el tiempo.

## P0 — Pruebas de datos y autenticación

- [x] Probar el deep link de recuperación en Android.
- [x] Probar el flujo completo de recuperación por correo en Android.
- [ ] Probar recuperación de contraseña en un iPhone físico o TestFlight.
- [ ] Probar registro nuevo con confirmación de correo en Android e iOS.
- [ ] Probar inicio y cierre de sesión con una cuenta existente.
- [ ] Probar cambio entre dos cuentas en el mismo dispositivo y confirmar que
  ninguna puede ver ni sincronizar la biblioteca local de la otra.
- [ ] Con una cuenta de prueba, crear, editar y eliminar un juego sin conexión;
  reconectar y comprobar que la sincronización conserva la última versión.
- [ ] Eliminar un juego sin conexión, reconectar y confirmar que no reaparece.
- [ ] Restaurar una cuenta con más de 500 entradas y comprobar que no se trunca.
- [ ] Verificar que puntuaciones, notas, resumen, año y fechas de inicio/final
  sobreviven un ciclo de backup/restauración.
- [ ] Probar eliminación de cuenta con una cuenta de prueba y verificar que solo
  se elimina su partición local y su información remota.

> Nota sobre recuperación de contraseña: un build de desarrollo conectado a
> Metro enviaba `playlogged://<ip-lan>:8081/auth/reset-password` como destino.
> Supabase Auth descarta las redirecciones cuyo host es una IP no loopback y
> cae al Site URL, por lo que el enlace abría la web. Los builds de release no
> llevan `hostUri` y sí funcionaban, así que el fallo solo aparecía al probar
> en desarrollo. `src/lib/authRedirect.ts` ahora construye
> `playlogged://auth/reset-password` en nativo y el comportamiento es el mismo
> en desarrollo y en producción. Con el código anterior la prueba no era válida.

- [x] La plantilla de recuperación en producción incluye ahora `{{ .Token }}`
  (el código que llega en el correo) además del enlace, así que el reset se
  puede completar
  dentro de la app sin abrir ningún deep link.

## P1 — Configuración y servicios

- [x] Verificar las Edge Functions `delete-account` y `weekly-snapshot`. Ambas
  están activas en producción y coinciden con los archivos locales.
- [x] Verificar el snapshot semanal. El job `weekly-community-snapshot` está
  activo y se ejecuta directamente dentro de Postgres, sin `CRON_SECRET`.
- [ ] Confirmar que el proxy de IGDB de producción responde y aplica límites de
  uso, timeout y validación de entrada.
- [ ] Revisar en EAS que las variables de development, preview, staging y
  production apunten a los servicios correctos.
- [ ] Confirmar el número de versión/build remoto de EAS antes de enviar a las
  tiendas; el proyecto usa `appVersionSource: remote`.

## P1 — Seguridad

- [ ] Mantener la longitud mínima de Supabase en 6 por ahora para no introducir
  sorpresas a usuarios antiguos. La app ya exige 8 caracteres para cuentas y
  contraseñas nuevas. Evaluar subir el servidor a 8 después de medir el flujo
  de usuarios existentes.
- [ ] Activar protección contra contraseñas filtradas cuando el proyecto se
  actualice a Supabase Pro; no está disponible en Free.
- [ ] Sustituir las vistas públicas `community_ranking` y
  `community_reviews` con un modelo público de lectura mantenido explícitamente.
  No convertirlas directamente a `security_invoker` sin preservar el producto
  público esperado.
- [ ] Retirar la política antigua que permite insertar amistades directamente
  después de que la versión con el RPC atómico tenga adopción suficiente.
- [ ] Confirmar que ningún servicio externo usa `wprofiles` y eliminarla si
  realmente está obsoleta. Actualmente está vacía y cerrada por RLS.
- [ ] Revisar los avisos de `npm audit` con cada actualización de Expo. Hay 38
  avisos transitivos actuales, concentrados en el toolchain Expo/React Native.
  **No ejecutar `npm audit fix --force`**: propone cambios incompatibles como
  Expo 44, Expo Router 58 o React Native 0.88.

## P1 — Compatibilidad y calidad

- [ ] Reemplazar `react-native-version-check` o verificarlo exhaustivamente con
  New Architecture en Android e iOS. Es el único aviso de Expo Doctor; pasan
  19 de 20 comprobaciones.
- [ ] Añadir una suite mínima de pruebas automatizadas para:
  - aislamiento local entre cuentas;
  - tombstones de eliminación;
  - reconciliación de escrituras antiguas;
  - paginación de restauración;
  - parsing y normalización de deep links;
  - visibilidad pública/privada de reseñas.
- [ ] Configurar ESLint y un formateador, y ejecutarlos en CI junto con
  `npx tsc --noEmit`.
- [ ] Añadir una compilación Android/iOS de verificación en CI.

## P2 — Experiencia y observabilidad

- [ ] Mostrar mensajes de recuperación más específicos para enlaces expirados,
  utilizados o abiertos en un dispositivo sin Playlogged instalado.
- [ ] Añadir telemetría sin datos sensibles para fallos de sincronización,
  restauración, deep links y eliminación de cuenta.
- [ ] Añadir una pantalla de diagnóstico/exportación de logs que nunca incluya
  tokens, claves, contraseñas ni datos privados.
- [ ] Revisar accesibilidad: lectores de pantalla, tamaño de fuente, contraste,
  áreas táctiles y navegación por teclado/web.
- [ ] Probar modo offline, red lenta, interrupción durante sincronización y poco
  espacio disponible en el dispositivo.

## Evidencia disponible

- TypeScript: aprobado con `npx tsc --noEmit`.
- Whitespace/diff: aprobado con `git diff --check`.
- Android debug: `app:assembleDebug` aprobado con Java 17.
- Expo Doctor: 19/20; único aviso en `react-native-version-check`.
- Recuperación de contraseña Android: aprobada de extremo a extremo.
- Migración de producción `20261019144030_sync_and_friend_safety`: aplicada y
  verificada sin cambios en los conteos de usuarios o datos.

