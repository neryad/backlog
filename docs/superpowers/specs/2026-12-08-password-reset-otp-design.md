# Reset de contraseña por código OTP — diseño

Fecha: 8 de diciembre de 2026
Estado: aprobado por el usuario (opción A)

## Intención

Que un usuario pueda recuperar su contraseña sin depender de que el enlace del
correo abra la app nativa.

Hoy el flujo depende de `redirect_to` y del deep link:
`resetPasswordForEmail` envía a la app a `playlogged://auth/reset-password` y
`app/_layout.tsx` crea la sesión al abrir el enlace. Ese camino falla cuando el
cliente que inicia el reset no puede producir un `redirect_to` válido — builds
de desarrollo con `hostUri` de Metro, Expo Go, o la app web. En esos casos
Supabase cae al Site URL y el enlace abre `playlogged.neryad.dev`.

El síntoma solo se puede evitar del todo si el usuario nunca necesita abrir una
URL. Con un código de un solo uso el correo funciona en cualquier dispositivo,
aunque la app no esté instalada o el enlace se abra en una computadora.

## Objetivos

- Permitir completar el reset escribiendo el código del correo dentro de la app.
- Mantener el enlace actual como segundo camino, sin regresiones.
- No cambiar el número de pasos para quien hoy usa el enlace.

## No objetivos

- Universal Links / App Links (`https://playlogged.neryad.dev` abriendo la app).
- Cambiar `site_url`, la allow list o la longitud mínima de contraseña.
- Unificar el correo de confirmación de registro (sigue usando enlace).

## Restricciones

- `@supabase/supabase-js` 2.118 soporta `verifyOtp({ email, token, type: "recovery" })`.
- La plantilla del correo vive en Supabase Auth, no en el repo. Debe contener
  `{{ .Token }}` además del `{{ .ConfirmationURL }}` actual.
- El largo del código lo decide `mailer_otp_length` del proyecto (6 a 10 dígitos,
  valores que GoTrue acepta). Este proyecto usa **8**, no 6: la app debe aceptar
  cualquier largo entre 6 y 10 en vez de asumir seis.
- El código expira según `otp_expiry` del proyecto (1 hora por defecto).
- La UI de la app está en inglés; los mensajes nuevos también.

## Enfoques considerados

1. **Código + link en el mismo correo, pantalla única** — elegido. El correo
   mantiene el enlace y añade el código. La pantalla detecta si ya hay sesión de
   recuperación (llegó por deep link) y pide solo la contraseña; si no, pide
   código + contraseña.
2. **Solo código** — más simple, pero cambia el correo para todos los usuarios
   actuales y elimina el camino que ya funciona en builds de release.
3. **Dos pantallas (código, luego contraseña)** — menos campos por pantalla,
   pero añade un paso a todo el mundo.

## Decisiones

- Un único archivo `app/auth/reset-password.tsx` con dos modos según exista o no
  sesión de recuperación.
- El correo se prellena desde `login.tsx` mediante el parámetro `email` de la ruta.
- Código con el largo que emita el proyecto (6 a 10 dígitos), teclado numérico,
  sin formateo automático con guiones.
- Contraseña nueva con mínimo 8 caracteres y confirmación (regla ya usada en la app).
- Botón "Resend code" que vuelve a llamar `resetPasswordForEmail` con el mismo
  `redirectTo` ya corregido.
- La plantilla nueva se aplica a producción por la Management API, conservando
  el enlace y añadiendo el bloque del código.
- Tras `updateUser({ password })`, redirigir a `/(tabs)` como hoy.

## Riesgos

- Si la plantilla se publica antes que la app, el código aparece en el correo
  pero nadie puede usarlo todavía. No rompe nada: el enlace sigue funcionando.
- Un código corto es adivinable en teoría; Supabase limita los intentos
  por IP y el código caduca en una hora.

## Queda a criterio del implementador

- Textos exactos de los mensajes de error y del estado "código enviado".
- Estilos, siguiendo `colors`, `spacing` y `fontFamily` existentes.
- Si el enlace en la plantilla se mantiene arriba o abajo del código.
