# Plan: reparar la sincronización de la biblioteca

## Objetivo

La biblioteca local debe seguir disponible sin cuenta y sin conexión. Cuando la
cuenta vuelve a estar autenticada y hay conexión, los cambios locales y remotos
se combinan para que ambos dispositivos converjan sin borrar datos durante una
sincronización normal.

## Hallazgos en el código actual

- `app/_layout.tsx` solo reclama filas `__legacy__` al restaurar una sesión al
  iniciar la app. El evento `SIGNED_IN` cambia el propietario activo sin
  reclamarlas, por lo que la biblioteca local puede quedar oculta.
- `syncBacklogToSupabase` solo sube entradas pendientes. No descarga el estado
  remoto.
- `restoreFromSupabase` reemplaza las entradas locales de esa cuenta y es una
  operación manual; no es una sincronización de unión.
- El sync actual sube por lotes sin comparar primero `updated_at`. Un trigger
  SQL protege la fila remota contra escrituras antiguas, pero el cliente debe
  reconciliarse con la versión que realmente quedó en la nube.
- Los borrados locales pendientes se eliminan físicamente de la nube. No hay un
  tombstone remoto que impida que una copia vieja de otro dispositivo reaparezca.
- Las acciones reintentan al ejecutarse y al autenticarse, pero no hay un
  disparador de reintento cuando la app recupera conectividad.

## Comportamiento deseado

1. Al iniciar sesión, reclamar una sola vez los datos locales legacy para esa
   cuenta, usando una transacción.
2. Descargar las entradas de la cuenta en páginas y comparar por el ID estable
   de entrada. El mismo ID representa una entrada sincronizada entre equipos.
3. Para IDs presentes en ambos lados, conservar la fila con `updated_at` más
   reciente. Para entradas solo locales, subirlas; para entradas solo remotas,
   guardarlas localmente. Nunca borrar la biblioteca local en este flujo.
4. No colapsar automáticamente IDs distintos solo porque tengan el mismo juego
   y plataforma: la app permite crear más de una entrada de ese tipo y no hay
   una identidad compartida para saber si son duplicados o registros
   intencionales. Una identidad estable nueva requeriría una migración aparte.
5. Registrar los borrados en una tabla remota de tombstones con RLS por usuario.
   Aplicar tombstones antes de subir filas y borrar el tombstone local solo tras
   confirmar su persistencia remota.
6. Sincronizar al autenticar, al abrir/reanudar la app y periódicamente mientras
   haya sesión, para recuperar escrituras que fallaron sin conexión. Mantener
   las operaciones idempotentes para que los reintentos sean seguros.
7. Mantener “Restore from Cloud” como acción explícita de reemplazo, separada
   del sync normal.

## Trabajo de implementación

- Centralizar el inicio de sincronización para sesión restaurada y `SIGNED_IN`;
  el reclamo legacy debe ocurrir antes de sincronizar.
- Añadir lectura paginada y reconciliación bidireccional con comparación de
  `updated_at`, aprovechando el trigger remoto existente.
- Añadir migración Supabase para `game_entry_deletions`, sus índices y políticas
  de lectura/escritura/borrado limitadas al usuario autenticado.
- Enviar tombstones antes de las entradas y aplicarlos localmente antes de
  subir; protegerse contra respuestas tardías y ejecuciones concurrentes.
- Reintentar con la app activa mediante el ciclo de vida de la app y un
  intervalo moderado mientras exista una sesión.
- Recargar la biblioteca local al finalizar una sincronización que cambie
  SQLite, de modo que los juegos descargados aparezcan en pantalla.

## Criterios de aceptación

- Primer login en un dispositivo con biblioteca legacy: los juegos siguen
  visibles y se suben a la cuenta.
- 12 entradas remotas y 14 locales: se conserva la unión, sin perder cambios;
  IDs que ya coinciden no se duplican.
- Login en una instalación nueva: las entradas remotas aparecen localmente.
- Edición local sin conexión: al recuperar conexión y reanudar la app, se sube.
- Borrado offline: al sincronizar, se borra en la nube y en otros dispositivos;
  una copia anterior no resucita la entrada.
- Si dos lados editaron el mismo ID, gana el `updated_at` más reciente y el
  dispositivo converge al valor final.
- “Restore from Cloud” conserva su semántica de reemplazo explícito.

## Límites conocidos

Registros creados independientemente en dos dispositivos tienen IDs distintos.
Sin una clave de identidad compartida no se pueden deduplicar con certeza; este
fix los conserva para evitar descartar entradas legítimas. La política de
`updated_at` también depende de que los relojes de los dispositivos sean
razonablemente correctos.
