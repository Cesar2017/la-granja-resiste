---
name: la-granja-resiste
description: Guía principal para desarrollar "La Granja Resiste" (defensa por carriles 5×9 con hormigas que siguen rastros de feromona) en Phaser 3 + TypeScript estricto + Vite. Úsala en cualquier tarea de este repositorio: implementar una fase, añadir contenido (hormigas, objetos, poderes, niveles), tocar el motor, los sprites, los controles, las pruebas o la documentación.
---

# La Granja Resiste — Skill del proyecto

## 1. Identidad (no negociable)

- Defensa estratégica por casillas: **5 carriles × 9 columnas**. Nido a la **derecha**, granero a la **izquierda**.
- La familia del campo coloca **objetos de granja** para frenar a las **hormigas**.
- **Mecánica diferencial:** las hormigas **siguen rastros de feromona que pueden cambiar de carril**. Defender también es **leer, borrar y redirigir rastros**.
- Moneda: **granos** (molino, cada 8 s). Las hormigas derrotadas sueltan **migas**: tocarlas da **5 granos**.
- Ritmo de nivel: **calma → oleadas → avalancha**. Media avalancha a mitad y avalancha final. Partida de 4 a 6 min.
- Estilo: caricatura cálida, simpática y traviesa, **nada de miedo**.
- Género con referencia en los clásicos de defensa por carriles, pero **todo es original**. Nunca copiar nombres, personajes, arte, sonidos ni niveles de otros juegos.

Los costes, tiempos de espera y reglas de la hoja de diseño son **canónicos**: no se cambian sin pasar por `docs/DECISIONS.md`.

## 2. Stack

Phaser 3 · TypeScript `strict` · Vite · Vitest (pruebas) · Zod (validación de datos) · JSON · LocalStorage → IndexedDB.
No añadas dependencias de ejecución sin crear un ADR en `docs/DECISIONS.md`. Prohibidos en el runtime: Three.js, p5.js, React y ECS de terceros.

## 3. Principios de arquitectura

1. **La simulación es TypeScript puro.** `src/engine/**` y `src/game/**` **no importan Phaser**. Phaser solo vive en `src/presentation/**` y en `src/main.ts`.
2. **Paso fijo y determinista.** La simulación avanza a 60 ticks/s con acumulador y un RNG con semilla. La misma semilla y los mismos comandos dan la misma partida.
3. **Entrada → Acción → Comando.** Ningún sistema lee teclas ni punteros. La entrada produce `GameCommand`s que se encolan y se aplican al inicio del tick.
4. **Datos antes que código.** Hormigas, objetos, poderes, niveles, oleadas, animaciones y controles se definen en JSON validado. El código registra **comportamientos** por id (`"behavior": "thief"`).
5. **Sim → vista por eventos.** La simulación emite eventos tipados (`EventBus`). Las vistas de Phaser se suscriben y nunca mutan el estado.
6. **Coordenadas lógicas ≠ visuales.** La lógica usa `(lane, x)` en unidades de casilla. Solo `BoardProjection` traduce a píxeles.
7. **Motor frente a juego.** `src/engine` no sabe nada de granjas. `src/game` contiene las reglas y comportamientos del universo.
8. **Sin abstracciones especulativas.** Generaliza solo cuando un segundo caso real lo pida.

## 4. Mapa de la documentación (lee solo lo que necesites)

| Si la tarea trata de… | Lee |
|---|---|
| Reglas, unidades, costes, niveles, economía | `docs/GAME_DESIGN.md` |
| Módulos, carpetas, eventos, flujo, diagramas | `docs/ARCHITECTURE.md` |
| Detalle e interfaces de un sistema concreto | `docs/SYSTEMS_SPECIFICATION.md` (solo la sección del sistema) |
| Controles, acciones, perfiles, táctil, gamepad | `docs/INPUT_SYSTEM.md` |
| Esquemas JSON y validación | `docs/DATA_CONFIGURATION.md` |
| Sprites de hormigas y pipeline de recorte | `docs/SPRITE_ANALYSIS.md` |
| Qué hacer en cada fase y cuándo está terminada | `docs/DEVELOPMENT_PLAN.md` (solo la fase actual) |
| Cómo probar | `docs/TESTING_STRATEGY.md` |
| Por qué se decidió algo | `docs/DECISIONS.md` |
| Qué está hecho y qué falta | `docs/PROJECT_STATUS.md` (**léelo siempre primero**) |

## 5. Metodología de trabajo

1. Lee `docs/PROJECT_STATUS.md` para saber la fase actual y las tareas pendientes.
2. Lee la sección de la fase en `DEVELOPMENT_PLAN.md` y solo las secciones de especificación que cite.
3. Trabaja **una fase (o una tarea de fase) por ejecución**. Nunca implementes el juego entero de una vez.
4. Antes de crear un archivo, busca si ya existe algo equivalente. No dupliques código.
5. No reescribas un sistema que funciona salvo que lo justifique un ADR.
6. Escribe o actualiza las pruebas de la fase y ejecútalas: `npm run typecheck && npm test && npm run validate:data`.
7. Al terminar, actualiza `PROJECT_STATUS.md` (hecho, pendiente, riesgos) y, si tomaste una decisión importante, añade un ADR.
8. No repitas análisis que ya estén documentados (por ejemplo, el análisis de sprites). Cítalos.

## 6. Convenciones

- Archivos: `PascalCase.ts` para clases y `camelCase.ts` para módulos de funciones. JSON en `kebab-case.json`.
- Ids de contenido en `snake_case` y en español sin tildes: `obrera`, `molino_viento`, `huerto_manana`.
- Eventos: `dominio/accion` en pasado (`ant/died`, `wave/warning`, `defense/placed`).
- Tiempo de simulación en **segundos** (`number`), distancias en **casillas**. Nunca milisegundos dentro de la simulación.
- Sin `any`. Sin `!` de no-nulo salvo con un comentario que lo justifique. Usa `readonly` en los datos de contenido.
- Nada de `Math.random()` en la simulación: usa `Rng`.
- Nada de `setTimeout` ni `setInterval` en la simulación: usa `Timers` del `GameClock`.
- Todo texto visible al jugador va en `src/data/i18n/es.json`.

## 7. Restricciones

- Los **recursos originales** (`assets-src/originals/**`) son de solo lectura. Las herramientas escriben en `public/assets/**`.
- **Arte oficial:** `assets-src/originals/base/granja_base.jpeg` (copia de `Downloads/imagenes base de juego de la granja.jpeg`): 31 sprites estáticos. Las cajas de recorte ya están medidas en `SPRITE_ANALYSIS.md §2`; no repitas el análisis.
- **Ciclos de caminata (arte adicional del usuario):** `assets-src/originals/base/ants-sprints-tipos.png` (PNG RGBA 1536×1024, solo lectura) trae **8 hormigas × 6 fotogramas** de caminata (obrera, soldado, cortadora, alada, excavadora, ácida, ladrona, reina; **no** hay de `puente`). `npm run sprites:extract-walk` los convierte en el atlas `ants_walk` (fotogramas `antwalk/<id>/00..05`, manifiesto `assets-src/manifests/walk-sheet-sources.json`). Se usan como clips `type: "frames"` (`walk_frames` en `animations.json`) y **son el aspecto por defecto en el tablero** (decisión del usuario, ADR-029); la `puente` (sin ciclo) y la alada (`fly`) conservan su clip procedural. Hay una segunda hoja con las mismas hormigas de **mirada más agresiva**, `assets-src/originals/base/ants-sprints-tipos-feroses.png` (atlas `ants_walk_fiero`, clips `walk_fiero`, manifiesto `walk-sheet-fiero.json` con `layout: "components"`): es un aspecto alternativo (`?walk=fiero`), no el de por defecto (el tono del juego es «nada de miedo»); úsala también como referencia de poses. Úsala como referencia de estilo y de poses si necesitas más ejemplos de hormigas. Los sprites estáticos oficiales se extraen con `npm run sprites:extract`.
- No sustituyas a las hormigas originales por hormigas genéricas. Si en el futuro falta el sprite de una unidad nueva, usa el marcador de depuración (`debug_placeholder`), que es visible y obvio, y regístralo en `PROJECT_STATUS.md`.
- No inventes fotogramas ni poses. La animación v1 es **procedural** (presets de títere en `animations.json`, ADR-024), más efectos (tinte, partículas, icono).
- Los valores sin definir en el diseño se marcan `"provisional": true` en el JSON y aparecen en la tabla de provisionales de `GAME_DESIGN.md`.

## 8. Reglas de calidad (definición de terminado)

- `tsc --noEmit` limpio y las pruebas verdes.
- Los datos pasan `validate:data` (esquemas y referencias cruzadas).
- La simulación de la fase tiene prueba headless (sin Phaser).
- 60 FPS estables en el escenario de estrés de la fase (ver `TESTING_STRATEGY.md`).
- Sin objetos creados por frame en los bucles calientes: usa pools.
- `PROJECT_STATUS.md` está actualizado.
