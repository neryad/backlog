# Plan de mejoras UI/UX de Playlogged

## Objetivo

Hacer más fácil entender y usar las pantallas principales de Playlogged, mejorar la recuperación ante problemas de conexión y reducir barreras de accesibilidad sin cambiar las reglas de negocio de la biblioteca, sincronización o ranking.

## Alcance

- Biblioteca (Home), Discover, Friends, Top y pantallas de detalle relacionadas.
- Textos, estados de carga/error/vacío, descubribilidad de acciones y accesibilidad.
- No incluye rediseño visual completo ni cambios de esquema o datos en Supabase.

## Fase 1 — Claridad y estados de interfaz

### 1. Alinear el texto del ranking comunitario

- Revisar el encabezado, estado vacío y mensajes relacionados con el mínimo de valoraciones.
- Explicar la regla vigente de elegibilidad sin afirmar que solo cuentan valoraciones públicas si el cálculo usa una población distinta.
- Mantener el promedio visible y el número de valoraciones separados del puntaje ponderado que determina la posición.

**Criterio de aceptación:** los textos del Top y detalle describen la misma regla y no contradicen qué valoraciones participan.

### 2. Dar una salida clara ante errores de carga

- En Top, Discover y Friends, mostrar un mensaje contextual cuando falle una consulta.
- Incluir una acción visible de «Reintentar» que vuelva a ejecutar la consulta.
- Evitar que un error de red se presente como una lista vacía.
- Mantener el contenido existente visible durante una actualización cuando sea posible, indicando que se está refrescando.

**Criterio de aceptación:** cada error de carga puede distinguirse de un estado vacío y ofrece una forma directa de reintentar.

### 3. Aclarar carga inicial y biblioteca vacía

- Verificar los estados de arranque con sesión iniciada, sesión cerrada, offline y biblioteca realmente vacía.
- Evitar mostrar el mensaje de biblioteca vacía antes de terminar la restauración local y la carga de nube correspondiente.
- Usar mensajes y acciones distintos para «cargando», «sin conexión» y «todavía no agregaste juegos».

**Criterio de aceptación:** al iniciar la app no aparece un vacío engañoso antes de que termine la carga disponible.

## Fase 2 — Descubribilidad y organización

### 4. Explicar los gestos de las tarjetas

- Mostrar una pista corta y descartable la primera vez que se presenta la biblioteca con juegos.
- Indicar qué gesto cambia el estado y qué estado asigna.
- Asegurar que las mismas acciones se puedan ejecutar desde el detalle o un menú visible, sin depender exclusivamente del gesto.
- No volver a mostrar la pista después de que la persona la descarte o complete la acción.

**Criterio de aceptación:** las acciones principales se pueden descubrir y ejecutar sin conocer gestos ocultos.

### 5. Revisar jerarquía y densidad de Home

- Evaluar Home en teléfonos compactos, teléfonos grandes y tabletas.
- Mantener filtros y orden accesibles sin quitar demasiado espacio a la biblioteca.
- Revisar posición y solapamiento visual de tarjetas de recap/Top y botones flotantes.
- Comprobar que el desplazamiento no oculte contenido detrás de la barra inferior.

**Criterio de aceptación:** en tamaños soportados, los controles y tarjetas tienen jerarquía clara, no se superponen y la lista sigue siendo fácil de recorrer.

## Fase 3 — Accesibilidad y localización

### 6. Completar etiquetas accesibles

- Añadir `accessibilityRole`, `accessibilityLabel` y, cuando ayude, `accessibilityHint` a controles con icono, pestañas, filtros, botones flotantes y acciones de tarjetas.
- Exponer el estado seleccionado de filtros y pestañas.
- Comprobar áreas táctiles, orden de lectura y escalado de texto.
- Revisar contraste de texto secundario y estados que actualmente dependan solo del color.

**Criterio de aceptación:** VoiceOver y TalkBack identifican controles, propósito y estado; el contenido sigue usable con texto ampliado.

### 7. Definir y aplicar el idioma de interfaz

- Confirmar los idiomas objetivo del producto.
- Si se mantiene inglés y español, centralizar cadenas en recursos de traducción y evitar traducir solo algunas pantallas.
- Cubrir títulos, botones, errores, estados vacíos, filtros, notificaciones y textos compartidos.

**Criterio de aceptación:** cada pantalla muestra un solo idioma de forma consistente según la configuración elegida.

## Orden sugerido de entrega

1. Fase 1, puntos 1 y 2: consistencia del ranking y recuperación ante fallos.
2. Fase 1, punto 3: carga inicial y vacíos correctos.
3. Fase 2, punto 4: pista para gestos y alternativas visibles.
4. Fase 3, punto 6: accesibilidad.
5. Fase 2, punto 5: revisión de densidad y responsive.
6. Fase 3, punto 7: localización, una vez confirmado el alcance de idiomas.

## Verificación

- Revisar manualmente estados de éxito, carga, vacío, error y reintento en cada pantalla incluida.
- Recorrer los flujos principales en iOS y Android, incluyendo tamaños compactos y texto ampliado.
- Probar controles con VoiceOver/TalkBack.
- Confirmar que las mejoras de presentación no cambian sincronización, privacidad ni cálculo del ranking.

## Estado en la rama `ui-ux-fix`

- Implementado: textos del Top sin la afirmación incorrecta de que solo cuentan valoraciones públicas.
- Implementado: acciones de reintento para errores de carga en Top, detalle del juego, Discover y Friends.
- Implementado: pista de gestos descartable y persistente en Home.
- Implementado: etiquetas/estados accesibles en filtros, tarjetas, navegación de tablet y acciones principales; filtros y botones de solicitudes tienen áreas táctiles mayores.
- Implementado: en tablet, la tarjeta Top 3 se separa del grid de dos columnas para ocupar el ancho completo; el orden móvil se conserva.
- Implementado: los accesos de información, el selector de orden y el botón de compartir alcanzan un área táctil mínima de 44 px.
- Pendiente de revisión en dispositivo: jerarquía y solapamientos en tamaños compactos, tabletas y texto ampliado.
- Pendiente de decisión de producto: idiomas que debe soportar la app antes de iniciar localización.

## Fuera de alcance

- Cambios en políticas de privacidad o visibilidad de valoraciones.
- Cambios a la fórmula ponderada o a los datos almacenados.
- Rediseño general del sistema visual.
