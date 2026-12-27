# Plan: recap anual de Playlogged

## Objetivo

Ofrecer una recapitulación visual, personal y compartible de cada año de juego,
con disponibilidad estacional y métricas que se puedan respaldar con los datos
que Playlogged guarda actualmente.

## Temporada inicial

- Recap: **Tu 2026 en juegos**.
- Vista previa en vivo desde el 27 de diciembre de 2026; las métricas se
  actualizan hasta cerrar el año.
- Disponible como recap final desde el 1 de enero hasta el 5 de febrero de 2027,
  inclusive.
- Oculta desde el 6 de febrero de 2027 según la hora local del dispositivo.
- Fuera de temporada no se muestra el banner ni se abre la experiencia.
- No se borra ningún dato al cerrar la temporada. La primera versión no añade
  un archivo de recaps anteriores.

## Métricas

- Entradas agregadas durante el año, según `created_at`.
- Entradas que siguen marcadas como completadas y tienen `completed_at` dentro
  del año.
- Plataforma con más entradas agregadas durante el año.
- Género IGDB más común entre los juegos únicos agregados durante el año. Los
  juegos en varias plataformas cuentan una sola vez.
- Juego con más horas acumuladas en la biblioteca actual. La tarjeta debe
  aclarar que son horas registradas en total, no horas jugadas durante ese año.
- No afirmar cuántas horas se jugaron durante el año: el esquema actual solo
  guarda un total por entrada y no el historial de incrementos.
- Si no hay actividad suficiente, mostrar una versión breve y no fabricar
  estadísticas.

## Experiencia

1. Mostrar un banner discreto en Home y una tarjeta de entrada en Stats cuando
   la temporada esté activa y haya actividad.
2. Abrir una secuencia manual de tarjetas verticales 9:16 con avance, anterior,
   siguiente y cierre.
3. Incluir portada, año, métricas y una tarjeta final “Tu año en una mirada”
   que reúne todos los resultados. El usuario comparte cualquier diapositiva
   como imagen desde la hoja de compartir del sistema.
4. No incluir notas o reseñas privadas. Los datos compartidos son agregados y
   títulos/portadas de juegos.
5. Reutilizar el flujo de exportación de imagen existente.

## Implementación

- Añadir una función de temporada pura que devuelve el año del recap solo entre
  el 1 de enero y el 6 de febrero a las 00:00 locales.
- Añadir consulta SQLite anual acotada al propietario activo.
- Crear un modal reusable de tarjetas y una tarjeta reusable de Home/Stats.
- Conectar Home y Stats con la misma disponibilidad y el mismo resultado.
- Guardar géneros de IGDB en SQLite y Supabase, y completar metadatos faltantes
  desde IGDB cuando el recap esté activo y haya conexión.
- Aplicar `supabase/migrations/20261227000002_add_game_genres.sql` antes de
  publicar para sincronizar los géneros en la nube.
- Actualizar este documento si cambia la fecha, la ventana o las métricas.

## Verificación manual

- Antes del 1 de enero y desde el 6 de febrero: no mostrar accesos ni abrir el
  recap.
- Entre el 1 de enero y el 5 de febrero: mostrar el acceso solo con actividad.
- Comprobar inicio de vista previa el 27 de diciembre, cambio a recap final en
  Año Nuevo, cierre el 5/6 de febrero y cambios de fecha local.
- Revisar bibliotecas vacías, sin completados, sin plataforma y sin horas.
- Confirmar que el compartir exporta el slide actual en 9:16 y no incluye
  notas privadas.
