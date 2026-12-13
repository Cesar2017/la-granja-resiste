# DECISIONS — Registro de decisiones de arquitectura (ADR)

Formato: **Contexto → Decisión → Alternativas → Consecuencias**. Estado: `Aceptada`, `Provisional` (pendiente del usuario) o `Sustituida por ADR-xxx`. Para cambiar una decisión se añade un ADR nuevo; no se edita el antiguo.

---

### ADR-001 — Simulación en TypeScript puro, separada de Phaser · Aceptada
- **Contexto:** la misión pide que la lógica esté desacoplada de las escenas, y el juego necesita pruebas de simulación, de balance y de repetición.
- **Decisión:** `src/engine` y `src/game` no importan Phaser. Phaser solo dibuja, reproduce sonido y captura la entrada.
- **Alternativas:** lógica dentro de `GameObject`s de Phaser (más rápido al principio, pero imposible de probar en Node y acoplado al render); Arcade Physics para los contactos (innecesario en un juego por carriles).
- **Consecuencias:** hace falta una capa de vistas que sincronice los sprites (`ViewRegistry`) y una proyección explícita. A cambio: pruebas headless, balance ×100 y repeticiones.

### ADR-002 — Paso fijo de 60 Hz y determinismo con semilla · Aceptada
- **Contexto:** independencia de FPS, repeticiones, pruebas reproducibles y balance por lotes.
- **Decisión:** acumulador con `fixedDt = 1/60`, máximo de 5 ticks por frame, `Rng` con semilla y sub-streams por sistema, prohibidos `Math.random` y los temporizadores del navegador en la simulación.
- **Alternativas:** `delta` variable (no es determinista); 30 Hz (movimiento menos fino con zoom de cámara).
- **Consecuencias:** las vistas interpolan con `alpha`. Hay que vigilar el orden de iteración (siempre por id).

### ADR-003 — Mini-ECS propio (almacenes de componentes + sistemas) · Aceptada
- **Contexto:** 9 hormigas y 12 objetos con combinaciones de capacidades (escudo, capa aérea, productor, aura…).
- **Decisión:** entidades como id numérico + componentes tipados en almacenes por tipo + sistemas en orden fijo. Sin herencia de clases de entidad.
- **Alternativas:** jerarquía de clases (`Ant → FlyingAnt → …`, explota en combinaciones); librería ECS (bitecs, miniplex: dependencia y curva de aprendizaje para una escala de < 500 entidades).
- **Consecuencias:** código de sistemas explícito y fácil de probar. Las consultas se cachean por firma.

### ADR-004 — Feromonas como rejilla de canales direccionales · Aceptada
- **Contexto:** la mecánica central exige decisiones rápidas, borrado por área (tiza, aspersor, humo) y visualización como mapa de calor.
- **Decisión:** `Float32Array` de `filas × columnas × 3` (W, NW, SW) con evaporación exponencial, sin difusión. Los rastros con identidad solo existen para la autoría (nivel, avalancha, Reina) y la visualización.
- **Alternativas:** grafo de segmentos de rastro (borrar por área y resolver intersecciones es más complejo); campo continuo con difusión (menos legible: el jugador no sabría por dónde girará la columna).
- **Consecuencias:** decisión O(1); los cambios de carril son siempre a carriles adyacentes y en el centro de la casilla. La difusión queda como parámetro futuro (`diffusion: 0`).

### ADR-005 — HFSM común + hooks por tipo; árbol de comportamiento solo para la Reina · Aceptada
- **Contexto:** comportamientos distintos sin duplicar la navegación.
- **Decisión:** una máquina de estados común (Walking, Attacking, Stuck…) con hooks (`onCellCenter`, `onBlocked`, `specialStates`) y una estrategia de navegación por id. Un BT mínimo solo donde hay prioridades simultáneas (la Reina).
- **Alternativas:** BT para todo (excesivo para obreras); FSM por tipo (duplicación).
- **Consecuencias:** las hormigas nuevas suelen ser datos + un hook.

### ADR-006 — Patrón comando para toda acción del jugador · Aceptada
- **Contexto:** la entrada no debe mutar el estado directamente. Hace falta grabar y reproducir, y validar en el tick.
- **Decisión:** `GameCommand` en cola, aplicado al inicio del tick con revalidación.
- **Consecuencias:** las repeticiones son una lista de `(tick, command)`. La depuración usa el mismo canal.

### ADR-007 — Zod para validar datos e inferir tipos · Aceptada
- **Contexto:** contenido por JSON con validación y valores por defecto, sin duplicar tipos TS.
- **Decisión:** esquemas zod; tipos con `z.infer`; validación en CI (`validate:data`) y al arrancar.
- **Alternativas:** JSON Schema + Ajv (más verboso, tipos aparte); validador propio (mantenimiento).
- **Consecuencias:** una dependencia de ejecución pequeña y justificada.

### ADR-008 — Vitest para pruebas y Playwright para E2E · Aceptada
- **Contexto:** pruebas rápidas integradas con Vite y pruebas reales en navegador para la entrada.
- **Decisión:** Vitest (unit, integración, simulación, balance, bench) y Playwright (E2E multi-navegador, emulación táctil).
- **Consecuencias:** solo son dependencias de desarrollo.

### ADR-009 — Pipeline de sprites como herramienta Node (sharp) con manifiesto · Aceptada
- **Contexto:** hojas no uniformes, alfa sucio o JPG sin alfa; los originales deben conservarse.
- **Decisión:** `tools/sprites` en TS con `sharp` (dev). Manifiesto por hoja, salida a atlas + JSON y SHA-256 del original.
- **Alternativas:** script de Python + PIL (otra cadena de herramientas en el repo); edición manual (no es reproducible).
- **Consecuencias:** regenerable con `npm run sprites`. El análisis queda en SPRITE_ANALYSIS.

### ADR-010 — Sin motor de física · Aceptada
- **Contexto:** contactos por carril y `x`, sin rebotes ni gravedad.
- **Decisión:** índice ordenado por carril y consultas de rango. La parábola de la catapulta es analítica.
- **Consecuencias:** coste O(n) por carril, determinista y probado en Node.

### ADR-011 — Capa táctica en otra zona del mundo, con su propia cámara · Aceptada
- **Contexto:** la hoja pide que todo sea "la misma escena de Phaser con varias cámaras" (`cameras.add`, `setZoom`, `centerOn`, `ignore`). Pero las cámaras 2D de Phaser no cambian de proyección (lateral 2.5D frente a cenital).
- **Decisión:** el mundo lateral se dibuja en su zona. La representación cenital (cuadrícula, mapa de calor, iconos) se dibuja en otra zona del mismo espacio de mundo. Cada cámara la enfoca e `ignore` las otras capas. Igual para la maqueta del nido (minimapa).
- **Alternativas:** dos escenas (rompe "una escena"); reproyectar los sprites al cambiar de cámara (caro y complejo).
- **Consecuencias:** las vistas tácticas son representaciones simplificadas, alimentadas por los mismos eventos.

### ADR-012 — Foto de la victoria "isométrica" aproximada · Aceptada
- **Contexto:** Phaser 3 no tiene cámaras 3D.
- **Decisión:** paneo lento + zoom + rotación leve de la cámara principal sobre la vista 2.5D, con la familia celebrando.
- **Consecuencias:** sin coste de arte adicional. Se puede sustituir por una ilustración dedicada en el futuro.

### ADR-013 — Núcleo de entrada universal independiente del motor · Aceptada
- **Contexto:** requisito del sistema de controles: reutilizable entre géneros y motores, con Phaser como primer adaptador.
- **Decisión:** `engine/input` en TS puro (acciones, contextos, perfiles, gestos, conflictos). Los adaptadores de Phaser viven en `presentation/input`.
- **Consecuencias:** el mapeo y los gestos se prueban en Node. Otros motores solo necesitarían adaptadores nuevos (sin añadir dependencias ahora).

### ADR-014 — UI en el lienzo de Phaser; DOM solo para la reasignación de controles · Aceptada (ADR-025)
- **Contexto:** coherencia visual frente a la accesibilidad de los formularios.
- **Decisión:** toda la UI en Phaser, salvo la pantalla de reasignación (DOM con `dom.createContainer`), que necesita foco y lectores de pantalla.
- **Consecuencias:** hay que activar `dom: { createContainer: true }` en la configuración.

### ADR-015 — LocalStorage para el guardado; IndexedDB para los datos grandes · Aceptada
- **Contexto:** el guardado ocupa < 100 KB; las repeticiones y el historial pueden crecer.
- **Decisión:** `StorageAdapter` con dos implementaciones. Guardado con versión, checksum, copia de seguridad y migraciones.
- **Consecuencias:** IndexedDB solo se introduce en la Fase 12.

### ADR-016 — "Barro" del tablero = variante visual de charco · Aceptada (ADR-025)
- **Contexto:** la ilustración muestra una casilla "Barro" y el texto solo define `charco`.
- **Decisión:** mismo efecto que el charco (frena), con otra apariencia. Distinto del objeto `charco_barro` (trampa, 50).
- **Consecuencias:** se puede separar después con un ADR nuevo si el diseño lo pide.

### ADR-017 — JSON importado estáticamente (empaquetado por Vite) · Aceptada
- **Contexto:** validación y tipado en la build frente a contenido descargable.
- **Decisión:** `import` estático desde `src/data`. Un futuro sistema de mods o de niveles descargables añadiría un cargador `fetch` que reutilice los mismos esquemas.
- **Consecuencias:** cambiar contenido exige una build (aceptable en v1).

### ADR-018 — Una `GameScene` para el mundo + `HudScene` en paralelo · Aceptada
- **Contexto:** varias cámaras sobre el mundo, y una UI que no debe heredar zoom ni shake.
- **Decisión:** todas las cámaras del mundo en `GameScene`; la UI en `HudScene` lanzada en paralelo; Pause/Victory/Defeat como superposiciones.
- **Consecuencias:** la HUD se comunica por eventos, nunca por referencias directas a sprites.

### ADR-019 — Guardia automática de los valores canónicos · Aceptada
- **Contexto:** "No cambiar arbitrariamente las reglas ni los costes".
- **Decisión:** `validate:data` compara costes y recargas con tablas `CANON_*`. Un cambio exige `canonOverride: "ADR-xxx"`.
- **Consecuencias:** el balance solo toca valores provisionales, salvo una decisión documentada.

### ADR-020 — Sin variantes teñidas para fingir hormigas que faltan · Aceptada
- **Contexto:** "No sustituyas los personajes originales por hormigas genéricas".
- **Decisión:** si falta el sprite de un tipo, se usa `debug_placeholder` (marcador evidente) y se registra en PROJECT_STATUS. No se recolorea la hoja de otro tipo.
- **Consecuencias:** el juego es jugable en desarrollo; la falta de arte queda visible y no se oculta.

### ADR-021 — Contenido del MVP primero; los comportamientos genéricos completos desde la Fase 5 · Aceptada
- **Contexto:** la "Primera versión jugable" de la hoja define un subconjunto, pero la misión pide una base que no haya que reescribir.
- **Decisión:** los sistemas (combate, estados, proyectiles, 10 behaviors de defensa) se implementan completos en su fase; el **contenido** expuesto en el M1 es el subconjunto de la hoja.
- **Consecuencias:** la Fase 8 debería ser solo datos + behaviors de hormigas. Cualquier cambio en `engine/` durante la Fase 8 necesita un ADR.

### ADR-022 — Decisiones provisionales de diseño Q1–Q6 · Aceptada (ADR-025)
- **Contexto:** huecos de la hoja de diseño (GAME_DESIGN §12).
- **Decisión:** granero con 100 puntos de salud; surco solo para el tag `cultivo` (vacío por ahora); abejas frontales; perro pastor que empuja a la cola del nido; retirar sin devolución; poderes con la mitad de la recarga al empezar.
- **Consecuencias:** se pueden cambiar sin tocar código (todo es dato o parámetro), salvo Q5, que cambia el efecto `lane_sweep` (parámetro `mode: 'push_to_nest' | 'kill'`).

### ADR-023 — Hoja base oficial: `imagenes base de juego de la granja.jpeg` · Aceptada
- **Contexto:** el usuario confirmó el 10-12-2026 que la imagen base del juego es ese JPG (1600×533, 31 sprites estáticos con el estilo de la hoja de diseño). La hoja PNG del "guerrero hormiga" tiene un estilo agresivo, contrario al canon "nada de miedo".
- **Decisión:** el JPG es la fuente de **todos** los sprites v1 (12 objetos, 9 hormigas, 6 botones de poder, granero, nido, grano y familia). La hoja del guerrero no se usa en el juego; solo sirvió para diseñar el soporte de clips de fotogramas.
- **Consecuencias:** no hacen falta marcadores de depuración para ninguna hormiga. El pipeline debe resolver el recorte de un JPG sin alfa sobre un fondo plano oscuro (SPRITE_ANALYSIS §4).

### ADR-024 — Animación procedural de títere sobre sprites estáticos · Aceptada
- **Contexto:** la hoja oficial tiene un solo dibujo por elemento. La misión prohíbe inventar animaciones que no existen.
- **Decisión:** las animaciones son **transformaciones** (balanceo, inclinación, embestida, squash, temblor, vuelco, flotación, tinte) aplicadas con tweens por un `ProceduralAnimator` y declaradas en `animations.json` (`type: "procedural"`). No se pintan ni se generan poses nuevas. El esquema también admite `type: "frames"` para hojas animadas futuras, con prioridad sobre el procedural.
- **Alternativas:** generar fotogramas con IA (inventa animaciones y rompe la coherencia del estilo); sprites totalmente estáticos (poca vida; no se distinguen los estados).
- **Consecuencias:** 0 coste de arte extra. Los estados se distinguen por el movimiento y los FX. El rendimiento depende del número de tweens: se usa un único `update` por vista en vez de un tween por propiedad cuando hay > 150 hormigas.

### ADR-025 — Preguntas de diseño Q1–Q10 resueltas con el criterio del arquitecto · Aceptada
- **Contexto:** el usuario delegó las decisiones abiertas ("para lo demás usa tus propios criterios").
- **Decisión:** se aceptan como definitivas las soluciones de GAME_DESIGN §12 (Q1–Q10) y los ADR-014, ADR-016 y ADR-022. Los **valores numéricos** marcados [prov] siguen siendo provisionales **solo** a efectos de balance (Fase 12).
- **Consecuencias:** no quedan bloqueos de diseño. Cualquier cambio posterior pasa por un ADR nuevo.

### ADR-026 — Adaptadores de entrada sobre el DOM (Pointer Events y teclado), no sobre los plugins de escena de Phaser · Aceptada
- **Contexto:** INPUT_SYSTEM §3 preveía adaptadores sobre `input.keyboard` y `input` de Phaser. Esos plugins pertenecen a cada escena: una escena en pausa deja de procesar sus eventos, y la pausa se resuelve justamente con una entrada (Esc, P). Además el orden en que Phaser reparte eventos entre escenas superpuestas es frágil (se comprobó que el primer `pointermove` tras pulsar un botón de otra escena se descarta).
- **Decisión:** `KeyboardAdapter` (eventos `keydown`/`keyup` de `window`, con `KeyboardEvent.code`) y `PointerAdapter` (Pointer Events sobre el lienzo; coordenadas convertidas con `game.scale.transformX/Y`) viven en `presentation/input`, no dependen de ninguna escena y se reparten una vez por frame en el evento `POST_STEP` del juego. El núcleo `engine/input` sigue sin conocer Phaser ni el DOM.
- **Consecuencias:** la entrada funciona igual con cualquier escena activa o en pausa. Los botones de Phaser (`Button`) siguen usando sus propios eventos interactivos; el tablero consulta `UiBlocker` para saber si un puntero empezó sobre la UI. El adaptador de gamepad (Fase 11) usará `navigator.getGamepads()` con `poll(now)`.

### ADR-027 — Celda de atlas de 144 px y margen de recorte de 8 px (ajuste medido de SPRITE_ANALYSIS §4) · Aceptada
- **Contexto:** al extraer, las puntas de las antenas de las hormigas sobresalen hasta ~6 px de las cajas medidas con L1 > 40 (son casi del color del fondo). Con margen 4 se cortaban, y el sprite más alto medía 133 px, que no cabe en una celda de 128.
- **Decisión:** celda de **144 × 144** y margen de recorte de **8 px** (los huecos mínimos entre cajas son de 11 px, así que no entra ningún vecino). Filas `0–4` excluidas por el ruido oscuro de JPEG bajo la línea clara del borde. `sharp` se añade como `devDependency` (ADR-009); la herramienta no forma parte del bundle.
- **Alternativas:** recortar las antenas (rompe la identidad de las hormigas); escalar los sprites para que quepan en 128 (pierde nitidez).
- **Consecuencias:** atlas de 864 × 864 (≈ 0.6 MB en memoria de GPU, despreciable). El pivote va normalizado, así que el tamaño de celda no afecta al código de las vistas. La escala del tablero (0.6) se aplica en ejecución.

### ADR-028 — Ciclos de caminata de `ants-sprints-tipos.png` como clips de fotogramas opcionales; reproductor de fotogramas propio · Aceptada
- **Contexto:** el usuario aportó una hoja con 8 hormigas × 6 fotogramas de caminata (SPRITE_ANALYSIS §9). ADR-024 fijó la animación procedural porque no había fotogramas; ADR-023 declaró oficial la hoja base de sprites estáticos.
- **Decisión:** (1) la hoja nueva se extrae a un segundo atlas, `ants_walk`, con su propio manifiesto y herramienta (`sprites:extract-walk`); (2) en `animations.json` cada hormiga con ciclo tiene un clip `walk_frames` (`type: "frames"`, `atlas: "ants_walk"`); (3) el estado `walking` **sigue** apuntando al sprite oficial + `bob_tilt` hasta que el usuario decida; (4) los clips de fotogramas los reproduce el propio `AnimationController` (índice según tiempo local × fps, con bucle, `yoyo` y `repeat`) y el `ProceduralAnimator` avisa a la vista con `onFrame`, en vez de crear `this.anims` de Phaser por hormiga. El esquema de clips `frames` gana el campo opcional `atlas`.
- **Alternativas:** sustituir ya los sprites oficiales (mezcla estilos y deja sin ciclo a la `puente`, sin que el usuario lo haya pedido); `this.anims` de Phaser (un `Sprite` y un temporizador por hormiga, peor con más de 150 unidades y sin ritmo variable por velocidad).
- **Consecuencias:** coexisten dos atlas de hormigas; la galería permite compararlos. Cambiar el aspecto del tablero es una edición de datos. `ants_walk` está a 0.72 de la resolución original; para usarlo a escala 1.0 en la UI habrá que re-extraer con `scale: 1`.

### ADR-029 — Ciclos de caminata por defecto en el tablero; versión «fiera» como atlas alternativo; extracción por componentes · Aceptada
- **Contexto:** el usuario decidió (11-12-2026) usar los ciclos de `ants_walk` en lugar del sprite oficial + `bob_tilt` (ADR-028, punto 3) y aportó una segunda hoja con las mismas hormigas de aspecto más agresivo (`ants-sprints-tipos-feroses.png`, SPRITE_ANALYSIS §10), cuyas filas se tocan y no admiten ventanas de rejilla fija.
- **Decisión:** (1) en `animations.json`, `walking`, `slowed` y `changingLane` apuntan a `walk_frames` en las 7 hormigas con ciclo salvo la alada (conserva `fly`: vuela con sombra); `puente` (sin ciclo) y los estados `fleeing`/`attacking`/etc. no cambian; los clips procedurales `walk`/`lane_change` se conservan y se pueden forzar con `?walk=procedural`; (2) la hoja fiera se extrae a un tercer atlas, `ants_walk_fiero`, con clips `walk_fiero`; se elige con `?walk=fiero`, **no** es el aspecto por defecto por el tono del juego; (3) el manifiesto de extracción gana `layout: "components"` (aislamiento por componentes conexos y reparto del resplandor al más cercano), `framePrefix` y `components{threshold,minArea,margin,glowReach}`; `sprites:extract-walk` procesa ambos manifiestos; (4) `AntView.setWalkStyle('frames' | 'fiero' | 'procedural')` es el único punto que cambia el aspecto.
- **Alternativas:** fiera por defecto (contrario a «nada de miedo»); ventanas de rejilla con el margen que sea (recortan patas y antenas); un segundo manifiesto con un esquema distinto (duplica el código de empaquetado).
- **Consecuencias:** tres atlas cargados en el grupo `core` (≈ 0.9 MB más de textura); cada hormiga con ciclo tiene dos aspectos intercambiables por dato. Mientras la alada vuele con `fly` y la ladrona huya con `flee`, esos estados no usan los ciclos (se revisa en las Fases 8–9).

### ADR-030 — Colocación dirigida por `PlacementController`; Mayús+clic como acción propia; arrastre en la capa de UI · Aceptada
- **Contexto:** la Fase 4 exige colocar con ratón, táctil y teclado sin que ningún sistema lea teclas, y sin duplicar acciones.
- **Decisión:** (1) un `PlacementController` en `src/game/input` (sin Phaser) concentra el estado (objeto en mano, cursor, inspección) y es el único que envía `place`/`remove`; (2) `ObjectPlacement` es un contexto **no modal** que reinterpreta `SELECT`/`CONFIRM` → `PLACE_OBJECT`; (3) Mayús+clic es `PLACE_OBJECT_MULTI` (colocación continua), no un modificador leído por el código; el número de ranura se deriva de `source.control` de `SELECT_OBJECT` (teclas 1–8); (4) el arrastre desde la tarjeta lo gestiona `Toolbar` (umbral 8 px, desplazamiento de 60 px del dedo en táctil) y al soltar llama al controlador; (5) clic derecho = `CANCEL` y se suprime el menú contextual.
- **Alternativas:** que la escena lea modificadores y teclas (rompe «Entrada → Acción → Comando»); una acción por ranura (8 acciones casi iguales).
- **Consecuencias:** la lógica de colocación se prueba sin navegador; añadir ranuras no toca el mapeo; la validación final sigue siendo la de la simulación en el tick.

### ADR-031 — Todo el daño pasa por `DamageResolver`; los multiplicadores por etiqueta los aplica el atacante · Aceptada
- **Contexto:** la Fase 5 pide un orden de resolución único y probable en tabla, sin atajos (SYSTEMS_SPECIFICATION §8).
- **Decisión:** (1) `engine/combat/DamageResolver` encola `DamagePacket`s y los resuelve juntos en `CombatSystem`, después de que ataquen defensas y hormigas y antes de la muerte, así que el daño y la muerte ocurren en el mismo tick; (2) `armor.vulnerability` y `resist` van **por tipo de daño**, y los multiplicadores por etiqueta del objetivo (`bite.multipliersVsTags`) los calcula el atacante al crear el paquete; (3) una defensa destruida por daño pasa por `DefenseService.remove` (libera la casilla) y emite además `defense/destroyed`; (4) la hormiga detenida sondea 0,01 casillas más allá del punto de contacto, porque se queda parada justo en el borde de la casilla; (5) las migas son entidades `pickup` con vida limitada, aún sin recogida.
- **Alternativas:** daño directo en cada sistema (orden y reglas duplicados); vulnerabilidad por etiqueta en el defensor (mezcla dos ejes en una tabla).
- **Consecuencias:** el combate se prueba sin Phaser; añadir un tipo de ataque nuevo es construir un paquete. Los valores de mordisco y picotazo siguen siendo provisionales.

### ADR-032 — Proyectiles fuera del ECS con pools por definición; estados por instancia con acumulación declarativa · Aceptada
- **Contexto:** la Fase 5 exige pools sin fugas (10 000 proyectiles) y la regla `max` del slow (lluvia 50 % + aspersor 40 % = 50 %).
- **Decisión:** (1) los proyectiles son objetos planos reutilizados por un `Pool` por definición (`ProjectileSim`), no entidades del ECS (la destrucción diferida del ECS no se lleva bien con el reciclado); la presentación los lee de `ctx.projectiles.active` con `prevX/prevLane` para interpolar y `u` para la parábola; (2) la parábola fija su destino al disparar y no colisiona: pasa por encima de muros; (3) `StatusEffects` guarda instancias `{id, remaining, stacks, value}`; `max` mantiene una instancia por valor y manda la más fuerte mientras viva; `value` es el `speedMul` de esa aplicación; (4) el `StatusSystem` fija `mover.speedMul` antes del movimiento, así que un estado aplicado este tick actúa en el siguiente; (5) cada trampa atrapa a cada hormiga una vez (si no, un `root` que se renueva la dejaría atrapada para siempre); (6) los proyectiles se dibujan como círculos de color hasta que haya sprite oficial.
- **Alternativas:** proyectiles como entidades ECS (más simples, pero no se reciclan); sumar slows (contradice la especificación).
- **Consecuencias:** `fireProjectile` es el único punto de disparo; añadir un proyectil nuevo es un objeto en `projectiles.json`. La velocidad en casillas/s se interpreta igual que la de las hormigas.

### ADR-033 — Granos en `Wallet` del motor; poderes como `AbilityRuntime` genérico con efectos registrados; estados globales por refresco · Aceptada
- **Contexto:** la Fase 6 pide costes, migas y 6 poderes con esperas canónicas sin tocar el núcleo al añadir poderes.
- **Decisión:** (1) `Wallet` vive en `engine/economy` y avisa por callback; la sesión lo convierte en `economy/changed`; (2) `no_funds` forma parte de `DefenseService.canPlace` (así el fantasma lo ve) y el cobro ocurre en `place`, dentro del tick; (3) `AbilityRuntime<Ctx, Target>` en el motor gestiona esperas y efectos activos; los efectos (`global_status`, `pheromone_clear`, `producer_multiplier`, `lane_sweep`, `move_defense`) se registran por id en `game/abilities/effects.ts`; (4) los estados globales (lluvia, gallo) se **renuevan cada 0,25 s** sobre todas las hormigas en vez de guardarse una vez: cubre a las que nacen durante el efecto y se corta solo al terminar; (5) la lluvia usa `value = 1 − magnitude` como `speedMul` y levanta la marca `wet` en `ctx.flags` (los charcos llenos se dibujan en la Fase 9); (6) el perro pastor devuelve a las hormigas a `x = cols` (Q5), sin eliminarlas; (7) la Mano de la abuela mueve borrando y recreando la defensa en la casilla nueva con la salud actual (cambia de id; las vistas la reciben como `removed` + `placed`); (8) granos iniciales = 100 y la mitad de la espera cumplida son **provisionales**; las pruebas de navegador usan `?grains=N`.
- **Alternativas:** guardar el estado global una vez con duración (no cubre a las recién nacidas sin un gancho de aparición); mover conservando la entidad (obliga a rehacer el índice de casilla y los comportamientos).
- **Consecuencias:** añadir un poder es una entrada en `abilities.json` (más un efecto solo si es nuevo); las esperas canónicas las vigila `validate:data`.

### ADR-034 — Poderes con `AbilityController` y contexto `AbilitySelection`; teclas Q–Y; migas recogidas por el puntero · Aceptada
- **Contexto:** la Fase 6 necesita lanzar poderes con distinto objetivo (ninguno, carril, objeto+casilla) con ratón, táctil y teclado, y recoger migas de forma accesible.
- **Decisión:** (1) `AbilityController` (sin Phaser) concentra la selección de objetivo y solo emite `castAbility`; la validación final sigue siendo la del tick; (2) `AbilitySelection` es un contexto **no modal** que reinterpreta `SELECT`/`CONFIRM` → `ABILITY_TARGET`, igual que `ObjectPlacement` con `PLACE_OBJECT`; (3) una sola acción `SELECT_ABILITY` con la ranura derivada de la tecla (Q W E R T Y, ya que 1–8 son de los objetos); (4) un poder en espera no entra en selección (falla al momento, con motivo); (5) apuntar un poder y colocar un objeto se excluyen: cada uno suelta al otro; (6) las migas se recogen con `collectPickup` cuando el puntero pasa por encima (ratón), con clic o con toque, sin pulsar nada extra; (7) el MVP expone solo la lluvia y el resto detrás de `?powers=`; (8) `?grains=N` y `?ready=1` solo existen con depuración activa.
- **Alternativas:** una acción por poder (6 casi idénticas); recoger solo con clic (peor accesibilidad); mostrar los 6 poderes ya (el diseño dice que el MVP solo expone la lluvia).
- **Consecuencias:** añadir un poder a la barra es añadirlo a la lista expuesta; las ranuras Q–Y admiten hasta 6; la ayuda con las descripciones llega en la Fase 11.

### ADR-035 — Guion de oleadas por segmentos, reglas de partida opcionales y balance con bot · Aceptada
- **Contexto:** la Fase 7 necesita oleadas, avalanchas con aviso, victoria y derrota, sin romper el modo libre usado por las pruebas y la depuración.
- **Decisión:** el nivel es una lista ordenada de segmentos (`calm`, `wave`, `avalanche`, `boss`) que `WaveDirector` recorre uno a uno. La avalancha pinta su rastro al avisar (5 s) y lo renueva cada 4 s mientras salen hormigas. `waves.*`, `rules.*` y `director.*` viven en `balance.json`. `MatchSession` acepta un `level` opcional: sin él, `GameRules` queda desactivada (modo libre). El soldado resuelve su «×2 a muros» con `multipliersVsTags`. El director adaptativo solo retrasa oleadas (tope total) o suma una Alada/Ladrona. El balance provisional se valida con un bot de simulación (`tests/sim`) que debe ganar el nivel 1 en 4–6 min.
- **Alternativas:** guion con temporizadores absolutos (frágil al retrasar oleadas); reglas siempre activas (rompe las pruebas de combate y el panel de depuración); balancear a mano sin bot.
- **Consecuencias:** añadir un nivel es añadir un JSON; cambiar valores de oleadas obliga a que el bot siga ganando en el rango. La gallina no alcanza sobre un fardo: el diseño de objetos de apoyo se revisa en la Fase 8.

### ADR-036 — Plano del granjero como segunda cámara sobre una capa táctica en otra zona del mundo · Aceptada
- **Contexto:** el hito M1 pide dos cámaras (lateral y plano del granjero con mapa de calor). Las cámaras 2D de Phaser no cambian de proyección (ADR-011).
- **Decisión:** la capa táctica (fondo, mapa de calor, flechas, defensas, hormigas) se dibuja con `TopDownProjection` en `x ≥ 4000` de la misma `GameScene`; `CameraDirector` añade una segunda cámara que la enfoca y se muestra u oculta con Tab (`CAMERA_SWITCH`) o el botón «Plano». Cada cámara solo ve su zona, por lo que no se usa `ignore`. Con el plano abierto se desactiva la entrada de la cámara principal y se bloquea el tablero; el tiempo de simulación sigue corriendo. La capa solo lee la simulación.
- **Alternativas:** escena aparte (duplica vistas y estado); pausar al abrir (quita la utilidad de decidir en pleno aviso de avalancha); `ignore` por objeto (frágil).
- **Consecuencias:** abrir el plano en el aviso de 5 s es una decisión con coste real. El audio queda documentado pero sin implementar (`docs/AUDIO.md`).

### ADR-037 — Espantapájaros con estado marca `scared`; miel con rescate; barra por nivel · Aceptada
- **Contexto:** la Fase 8 pide los 12 objetos solo con datos y comportamientos, sin tocar `src/engine/`. El espantapájaros necesita una recarga **por hormiga** y la miel necesita «hasta que otra la rescate».
- **Decisión:** nuevo comportamiento de defensa `scare`; la recarga por hormiga se guarda como un estado sin efecto (`scared`, `refresh`, duración = recarga) en la propia hormiga, en lugar de añadir un componente al motor. La trampa `trap` acepta `holdUntilRescue`. Los objetos con vida bloquean. La barra de objetos sale de la lista `defenses` del nivel (modo libre: la del nivel 1) y no de todo el catálogo.
- **Alternativas:** componente nuevo en `engine/world` (rompe el criterio de la fase); recarga global por espantapájaros (no cumple «por hormiga»); mostrar los 12 objetos siempre (no caben ni lo pide el MVP).
- **Consecuencias:** un estado marca es visible en depuración y se limpia solo. Dos espantapájaros comparten la recarga de una misma hormiga. Cada nivel nuevo debe listar sus objetos.


### ADR-038 — Cultivos con etiqueta `cultivo`, bono de surco, `boardScale` y vuelo de semillas al HUD · Aceptada (valores provisionales)
- **Contexto:** el usuario aportó la hoja `plantas-sprite-cultivos-semillas.png` (5 plantas + semilla dorada en 6 posiciones). Q3 seguía abierta: el surco es «solo cultivos» pero ningún objeto tenía la etiqueta.
- **Decisión:** (1) 5 objetos nuevos con etiqueta `cultivo` (trigo, cebada, margarita, maíz con `producer`; frijol con `lane_shooter`), todos `provisional`; (2) `producer` acepta `furrowBonus` (×1,5 sobre `surco`); (3) los personajes de animación aceptan `boardScale` opcional para que sprites grandes no obliguen a tocar `BOARD_SCALE`; (4) `defense/produced` y `projectile/spawned` (con `source` opcional) activan el clip `produce`; (5) `SeedFlight` (solo presentación) lanza la semilla `fx_semilla` hasta el contador de granos, con tope de 24 simultáneas; (6) la hoja se extrae con `tools/sprites/plantSheet.ts` (fondo oscuro con tolerancia + resplandor dorado translúcido) a `plantas_cultivos`; (7) el nivel 1 ofrece 9 objetos y la barra de objetos se encoge y reserva sitio a la de poderes; tecla `9`.
- **Alternativas:** bono de surco global a todos los objetos (rompe «solo cultivos»); semilla que vuela al granero del tablero (queda tapada por las plantas del carril); recortar con rejilla fija sin keying (deja el fondo oscuro).
- **Consecuencias:** los cultivos son economía extra y compiten con el molino canónico; el balance se confirma con el bot. No se tocó `src/engine/`. Las propuestas abiertas están en `docs/PROPUESTAS_DISENO.md`.

### ADR-039 — 14 plantas por familias (distancia, en el sitio, muros), armadura de datos, componente `fuse` y selección de 7 · Aceptada (valores provisionales)
- **Contexto:** el usuario aportó tres hojas (`semillas-ataque-distacia.jpeg`, `semillas-ataque-insitu-.jpeg`, `semillas-defenza.jpeg`): plantas que disparan, plantas que actúan cuando llega la hormiga (explotan o comen y se recuperan) y plantas muro que se desgastan, con fotogramas de desgaste. Pidió un valor de defensa por muro y que el jugador lleve solo 7 plantas.
- **Decisión:** (1) **Datos:** 14 objetos nuevos, todos `cultivo` y `provisional`: 5 a distancia (`lane_shooter` y `catapult` con proyectiles propios: guisante, bellota, chile con estado `burn`, cereza en parábola, miel que ralentiza), 5 en el sitio (carnívora = `pouncer` con `digest`; cactus = `thorns`; tomate, patata y diente de león = `explode`) y 4 muros (`wall` con `armor`). (2) **Defensa de los muros:** se usa el campo `armor` que el esquema ya tenía y que nadie aplicaba; `DefenseService` lo convierte en el componente `armor` (reducción plana por golpe, mínimo 1). (3) **Componente nuevo `fuse`** en `engine/world/components.ts` (fase y reloj de las plantas de un solo uso): es la única modificación de `src/engine/` de la fase, con 3 líneas; el motor ya admitía añadir componentes por fase. (4) **Evento `defense/acted`** (acción, segundos y encadenado) para que la vista muestre morder, pinchar, mecha y explosión sin leer estado de la simulación. (5) **Desgaste visual:** `wear` por personaje en `animations.json` (fracción de vida → estado de reposo) y estado `remains` para dejar restos al caer o explotar. (6) **Proyectiles con sprite** (`visual` opcional en `projectiles.json`) con una reserva de imágenes en `CombatLayer`. (7) **Selección de 7:** `loadoutSize` en el nivel; `LoadoutScene` entre el menú y la partida; el orden elegido es el de las teclas 1–7; se guarda en los ajustes (`loadouts`, con `default({})` para no invalidar guardados antiguos); `?loadout=` en depuración/pruebas y `&pick=1` para ver la pantalla en pruebas. (8) Las hojas son JPEG: la herramienta quita el fondo `#15181d` con tolerancia 14 y `holeMin` para huecos cerrados.
- **Alternativas:** estado de las plantas de un solo uso en etiquetas o en `trapped.ids` (frágil y poco legible); porcentaje de defensa en lugar de armadura plana (el sistema de daño ya trae armadura plana); barra con 23 tarjetas (no cabe y no es decisión de juego); quitar `frijol` por solaparse con `guisante` (el usuario lo pidió; se propone en PROPUESTAS_DISENO).
- **Consecuencias:** una planta nueva es una entrada en `defenses.json` + `animations.json` + textos. La armadura plana favorece a los muros contra obreras (10 de daño) y menos contra el soldado (20). El balance de las 19 plantas es provisional y se cierra con el bot en la Fase 10. Los muros también llevan `muro`, así que el soldado les pega ×2.

### ADR-040 — Armadura porcentual, frijol de disparo doble fuera del nivel 1 y hojas PNG con alfa nativo · Aceptada (valores provisionales)
- **Contexto:** el usuario revisó las propuestas P5/P7: quiere la armadura según porcentaje, el frijol como disparo doble en otro nivel y que las hojas de plantas usen los PNG (mismo nombre, con transparencia real) que sustituyen a los JPEG.
- **Decisión:** (1) `armor` de `defenses.json` pasa a ser una **fracción de daño absorbido** (0–0,9; 0,3 = −30 %). `DefenseService` la convierte en `resist[tipo] = 1 − armor` para todos los tipos salvo `pure` y `heal`; **no se toca `src/engine/`**. Valores: calabaza 0,3 · batata 0,4 · yuca 0,5 · repollo 0,6 · cactus 0,2 (equivalen a la armadura plana anterior frente a una obrera y ahora escalan con el golpe del soldado). (2) `lane_shooter` admite `burst` (nº de proyectiles por ráfaga, separados 0,4 casillas). `planta_frijol`: coste 175, `burst: 2`, cadencia 1,5 s; se **retira del nivel 1** (queda en el catálogo para otro nivel). (3) Los tres manifiestos apuntan a los PNG (`semillas-ataque-distacia.png`, `semillas-ataque-insitu-.png`, `semillas-defenza.png`, 1344×756 RGBA) con `background.native: true`: se usa su alfa tal cual, sin quitar el fondo. Los JPEG quedan en `originals` sin uso.
- **Consecuencias:** nivel 1 con 22 objetos. Un muro de 0,5 de armadura dura el doble ante cualquier atacante. Sin el suelo de 1 de daño de la armadura plana, una armadura alta con daño muy bajo puede dejar golpes casi nulos (se vigila al equilibrar).

## ADR-041 — Hojas de plantas v2: una hoja por planta, detección de dibujos y atlas por planta en WebP · Aceptada
- **Contexto:** las hojas v1 (10 columnas fijas) cortaban dibujos que cruzaban la celda. El usuario generó hojas nuevas por planta (`assets-src/originals/plantas/**`, PNG con alfa real, 6 columnas, tamaños distintos) con estados sana/dañada/muy dañada, ataque en cada uno, derrota, explosiones aparte, balanceo y producción, muros con desgaste y una hoja de proyectiles.
- **Decisión:** (1) nuevo extractor `tools/sprites/plantSheetV2.ts` (`npm run sprites:extract-plants-v2`): **detecta cada dibujo** (componentes conectados del alfa, con radio de unión decreciente 8→1) y lo asigna a su celda por el centro de su caja; lo recorta ajustado, lo reescala (el reposo de cada planta mide `refHeight` = 150 px; los efectos `fxMax`; los proyectiles `projMax`) y empaqueta. La distribución de cada hoja (`disparo1/2`, `cactus1/2`, `insitu1`, `efecto`, `muro`, `semilla`, `proyectiles`) vive en el código; el manifiesto `plantas-v2.json` solo dice qué archivo es de qué planta. (2) **Un atlas por planta** (`pl_<planta>`, más `pl_proyectiles`) en **WebP** (calidad 90, alfa 95): 26 MB → 6,7 MB. (3) Los fotogramas recortados llevan `sourceSize` = celda virtual y `pivot` por los pies (mediana de la hoja) o por el centro (efectos y proyectiles). (4) Presentación: acciones con versión gastada `<estado>@<desgaste>` en `stateClips` (disparar sana/dañada/muy dañada); explosiones con el clip `explosion_fx` a la escala del radio (evento `defense/acted` gana `radius`); proyectiles con `visual.frames/fps/impact/rotate/artAngle`. (5) Los atlas v1 de cultivos, en el sitio y defensa dejan de generarse y cargarse; `plantas_distancia` se queda solo para la flor de miel (aún sin hoja nueva).
- **Consecuencias:** la precarga tarda ~1,5 s en el navegador sin cabeza (los smokes esperan 2,5 s). Las productoras ya no se marchitan (sin estados de desgaste ni derrota). El cactus aún usa el clip de disparo para `thorns`: falta su disparo antiaéreo (decisión de juego pendiente). Cargar solo los atlas del loadout queda como mejora.

## ADR-042 — El cactus pasa de púas de contacto a tirador antiaéreo · Aceptada (valores provisionales)
- **Contexto:** las hojas nuevas del cactus lo muestran escupiendo la púa por la boca, al frente y hacia arriba. El usuario pidió que ataque a distancia contra terrestres (al frente) y contra aladas (hacia arriba).
- **Decisión:** `planta_cactus` usa `lane_shooter` con `projectile: "pua"` (terrestres) y `airProjectile: "pua_alta"` (aladas); dispara a la más cercana de las dos. Proyectil nuevo `onlyAir` (solo golpea aladas; `pua` no toca aladas). Cooldown 1,4 s, púas de 12 y 14 de daño (provisional); conserva 450 de vida y 20 % de armadura. El gesto de disparo propio se elige con `producing:<proyectil>` en `stateClips` (con versiones `@wear1/@wear2`). El proyectil admite `visual.rise/riseCells` (asciende en pantalla) y gira hacia donde avanza (`rotate`, `artAngle`).
- **Consecuencias:** el comportamiento `thorns` sigue registrado pero ningún dato lo usa ahora. Aún no existe ninguna hormiga alada en `ants.json` (Fase 8, tarea 2): la púa al aire se prueba con una hormiga forzada a la capa aérea. La altura real de las aladas en pantalla se ajustará cuando haya arte.

## ADR-043 — Hormigas avanzadas (Fase 8, tarea 2): ganchos de comportamiento y terreno lento · Aceptada (valores provisionales)
- **Contexto:** hacían falta cortadora, alada, excavadora, ácida y puente con sus contraestrategias, sin tocar `src/engine/`.
- **Decisión:** (1) `AntBehavior` gana `onCreate` y `update` (nuevo `AntBehaviorSystem`, antes del movimiento); la memoria por hormiga vive en `SimContext.antMemory`. (2) **Cortadora:** componente `shield` frontal al crearse (bloquea `frontal` y `melee`; `arc` y `area` entran, así la catapulta la daña y la gallina y las abejas no). (3) **Alada:** capa `air` por dato (no la frenan los bloqueos ni las trampas, que miran solo la capa `ground`); solo la golpea lo que tiene `canHitAir` (gato, abejas, púa al aire del cactus). (4) **Excavadora:** justo antes del contacto con su primer bloqueo pasa a la capa `under` (nada la apunta: `hittable` y `isColony` la ignoran), cruza esa casilla y reaparece con el punto de contacto en la siguiente; una sola vez. (5) **Ácida:** se detiene (`root` renovado) a 2 casillas de la defensa viva más cercana de su carril y cada 2 s lanza el proyectil `acido` (`targetsDefenses`, hacia el granero, 15 de daño `acid`, `multipliersVsTags: inflamable ×3`). (6) **Puente:** etiqueta `puente`; ignora el barro (la trampa ya filtra `ignoresTags`) y el terreno lento, y `BRIDGE_SIZE` = 3 puentes en la misma casilla forman una pasarela que deja pasar a todas. (7) **Terreno lento:** hasta ahora `slow` del terreno no se aplicaba a nadie; `applyTerrainSlow` (tras `StatusSystem`) frena a las terrestres a `1 − magnitud`. `wetVariant` (lluvia) sigue sin aplicarse (`TerrainDef` del motor no lo expone).
- **Consecuencias:** ningún archivo de `src/engine/` modificado. El charco ya frena de verdad en todos los modos (también a la obrera). La excavadora enterrada se ve tenue y la alada vuela 34 px por encima. Cifras de ants.json de la tabla del diseño (provisionales): ácida con 2 casillas/2 s, puente con pasarela de 3.

## ADR-044 — Ladrona y reina (Fase 8, tarea 3): `BehaviorTree` mínimo y navegación `seek_target` · Aceptada (valores provisionales)
- **Contexto:** la ladrona debe ir al molino más cercano y robar; la reina debe reescribir los rastros cada 20 s exactos y poner obreras.
- **Decisión:** (1) Nuevo `src/engine/ai/BehaviorTree.ts` (único archivo nuevo del motor): `condition`, `action`, `selector` y `sequence`, sin estado y reactivo (se reevalúa cada tick). (2) **Ladrona:** navegación `seek_target` (BFS por casillas hacia la casilla al este de cada `molino_viento`; las defensas que bloquean son muros salvo el objetivo; recalcula si el molino desaparece). Al llegar roba `steal` (25) con `Wallet.take` tras `stealTime` (1,5 s) sin dañar el molino, huye al nido (`dir = 1`) y desaparece en el borde; si muere con el botín lo suelta como migas (`floor(botín / valor de miga)` extra). El movimiento solo se frena ante bloqueos cuando avanza hacia el granero, y mientras cambia de carril comprueba el bloqueo en el carril de destino (si no, se quedaba pegada al muro). (3) **Reina:** árbol (selector: reescribir rastro cada 20 s → poner `layCount` obreras cada 12 s → nada). Los periodos se cuentan en ticks (`round(s/dt)`) para evitar deriva; inmune a `stun` y al ventilador (etiqueta `jefe`). (4) `AntSnapshot.dir` para voltear el sprite al huir.
- **Consecuencias:** ningún otro archivo de `src/engine/` modificado. Sin arte ni clips propios para huida y eventos de la reina; ninguna oleada usa aún estas hormigas (Fase 10); la cámara que sigue a la reina es de la Fase 9. Cifras provisionales.

## ADR-045 — Cámaras (Fase 9, tarea 1): tomas con prioridad, cámara fija para la interfaz y entrada con la cámara deshecha · Aceptada (valores provisionales)
- **Contexto:** hacían falta el ojo de hormiga, la foto de la victoria, la sacudida y el zoom/paneo, sin bloquear la entrada ni romper los clics.
- **Decisión:** (1) `cameras/shots.ts` es puro: `ShotQueue` (una toma activa; entra solo si su prioridad es mayor: victoria > ojo de hormiga; el plano y la lateral son modos), curvas por toma (`shotEnvelope`, `shotView`), `clampView` (zoom 0,8–1,6 y límites del mundo) y los filtros de accesibilidad. `CameraDirector` solo aplica el resultado a `cameras.main`. (2) **Ojo de hormiga:** solo con el aviso de la avalancha **final** (el de media avalancha no), 2 s [canon], zoom 1,3 hacia el nido del carril; se descarta con el plano abierto. **Victoria:** zoom 1,22 + giro de 0,035 rad en 2,5 s y los resultados esperan 2,8 s. (3) **Accesibilidad:** `reduceCameraMotion` quita ojo, foto y sacudida; nuevo ajuste `accessibility.antEyeCamera` (por defecto activo) quita solo el ojo (Q8). (4) **Sacudida** al dañarse el granero (`granary/damaged`, intensidad según el daño). (5) **Zoom del jugador:** rueda del ratón; paneo con botón central. (6) **Entrada:** todo clic pasa por `cameras.main.getWorldPoint` (`GameScene.screenCell`, migas), así el zoom y el giro no desajustan nada. (7) **Interfaz:** la barra de objetos, la de poderes y el panel de inspección viven en la escena; una cámara fija `ui` (encima, sin zoom) los dibuja y la principal los ignora; `addedtoscene` hace que la fija ignore todo lo que se cree después. Se oculta con el plano abierto (como antes, el plano la tapaba).
- **Consecuencias:** ningún archivo de `src/engine/` modificado. Sin teclas ni gesto táctil para el zoom/paneo (solo ratón). Quedan para tareas siguientes: minimapa del nido, cámara de seguimiento de la reina, escenarios y entorno.

## ADR-046 — Escenarios y entorno (Fase 9, tarea 2): `scenarios.json`, lluvia como marca `wet` y ambiente solo de vista · Aceptada (valores provisionales)
- **Contexto:** hacían falta los 5 escenarios (mañana, mediodía, tarde de lluvia, noche con faroles, frente al nido), día/noche, lluvia y faroles, y que la lluvia llenara los charcos (`wetVariant`, pendiente desde ADR-043). No hay fondos de arte ni audio.
- **Decisión:** (1) Nuevo `src/data/scenarios.json` (esquema `schemas/scenarios.ts`, validado y con referencia cruzada: cada nivel tiene un `scenario` que existe). Cada escenario lleva momento del día, clima, tinte global con opacidad, faroles (en casillas) y una paleta del tablero (pasto de dos tonos, fondo, granero, nido) en `#rrggbb`. Sin música ni ambiente de audio. (2) **Simulación:** `MatchOptions.scenario`; el clima `lluvia` fija la marca `wet` durante toda la partida y `permanentFlags` evita que el poder lluvia la apague al acabar. `applyTerrainSlow` usa `wetVariant.slowMagnitude` (charco y barro frenan 0,5 en vez de 0,35) con la marca `wet`, tanto por el escenario como por el poder, buscándolo en el contenido (cacheado) sin tocar `TerrainDef` del motor. (3) **Presentación:** `environment/Environment.ts` (tinte, faroles aditivos con parpadeo, gotas dibujadas con `Graphics`, sin texturas de arte) y `look.ts` (funciones puras y deterministas sin `Math.random`); `BoardView` recibe la paleta y repinta los charcos con la marca `wet`. La lluvia se enciende y apaga con fundido y también sale con el poder. (4) Escenario activo: el del nivel; en depuración, `?scenario=<id>` fuerza otro. (5) Los nombres van en `i18n` (`scenario.<id>.name`).
- **Consecuencias:** `src/engine/` sin cambios. El ambiente se dibuja sobre el mundo y no sobre la interfaz (cámara fija, ADR-045). La única textura generada (disco de luz del farol) se libera al cerrar la escena: 163 texturas estables tras 5 reinicios. Los colores son provisionales hasta tener fondos de arte; la niebla y el viento siguen como «Futuro».

## ADR-047 — Cámaras pequeñas (Fase 9, tarea 3): minimapa del nido y seguimiento de la Reina · Aceptada (valores provisionales)
- **Contexto:** faltaban la cámara 3 (minimapa del nido, «siempre») y la 4 (seguimiento de la Reina) de SYSTEMS_SPECIFICATION §16, sin arte de túnel.
- **Decisión:** (1) `cameras/nestMap.ts` (puro): una cámara del túnel por segmento del guion (pasada, actual, próxima), puntos-hormiga deterministas y cuándo se ve cada cámara. (2) `cameras/MiniCameras.ts`: dos `cameras.add` de 200×108 en las esquinas inferiores. El **minimapa** apunta a una maqueta dibujada en otra zona del mundo (x = 8000, fuera de la principal 0.. y del plano 4000..) y se redibuja 10 veces por segundo; solo en un nivel (en modo libre no hay guion que mostrar). La **cámara de la Reina** usa `startFollow` con suavizado sobre un objeto invisible que va a la casilla de la Reina, con zoom 1,7 y solo mientras hay una Reina viva (hoy ningún guion la saca: el nivel 5 es de la Fase 10, se prueba con `debug spawnAnt`). Con el plano abierto se ocultan las dos. (3) Los marcos y títulos los dibuja la cámara fija de la interfaz (`CameraDirector.addUi`); los títulos van sobre el marco porque una cámara más alta tapa lo que haya dentro de su recuadro. (4) Se lee la simulación cada 0,1 s (una sola `snapshot`), nunca se modifica. (5) Los botones del panel de depuración se estrechan (190 → 160 px) para dejar libres las esquinas.
- **Consecuencias:** `src/engine/` sin cambios. La maqueta es un dibujo provisional (sin arte de túnel). El minimapa no muestra todavía qué hormigas traerá cada oleada (el guion solo da el tipo de segmento).

## ADR-048 — Progresión por desbloqueos (Fase 10, tarea 1): `progression.json`, motor genérico y avance guardado · Aceptada (valores provisionales)
- **Contexto:** el usuario quiere la progresión de los clásicos de plantas: al ganar un nivel se desbloquean plantas nuevas. La tabla canónica de GAME_DESIGN §9 solo cubría los 12 objetos originales y hoy hay 31 objetos y 6 poderes.
- **Decisión:** (1) `src/data/progression.json` (esquema `schemas/progression.ts`): orden de niveles, desbloqueos iniciales (6 objetos: molino, fardo, gallina, tiza, trigo, margarita; poder lluvia; nivel 1) y un bloque `onComplete` por nivel. Reparto (provisional): nivel 1 → guisante, cebada, calabaza + gallo; 2 → frijol, bellota, charco, espantapájaros, catapulta + humo; 3 → cactus, aspersor, batata, chile + cosecha (la catapulta pasó al nivel 2, ver ADR-049); 4 → cereza, carnívora, gato, ventilador, repollo, trampa de miel + perro pastor; 5 → tomate bomba, patata mina, diente de león, yuca, maíz, flor de miel, panal + mano de la abuela. (2) **Validación cruzada:** ids existentes, niveles = archivos de `levels/`, ningún objeto o poder se desbloquea dos veces y **todo lo que existe es alcanzable** ganando los niveles en orden. (3) `src/engine/progression` (nuevo, genérico, sin saber de granjas): `initialProgress`, `complete` (estrellas = la mejor, récords de tiempo y granero, devuelve lo desbloqueado *ahora*), `reconcile` (pone al día un guardado antiguo con las reglas actuales), `filterUnlocked`, `nextLevel`. Todo inmutable. (4) `game/progression/ProgressService` guarda el avance con el `SettingsStore` versionado (clave `lgr:progress`: copia de seguridad y verificación incluidas); en las pruebas de navegador el almacén es memoria. (5) `GameScene` registra la victoria al terminar un nivel (no el modo libre ni las derrotas) y conserva `lastUnlock` para la pantalla de resultados. (6) Cuatro niveles **borrador** (`maizal_mediodia`, `tarde_lluvia`, `establo_noche`, `frente_nido`) con el escenario y las avalanchas finales de la tabla del diseño; la cartera de cada nivel es el catálogo completo y el desbloqueo hace de filtro.
- **Consecuencias:** `src/engine/` gana solo la carpeta nueva `progression/`. El juego todavía **no filtra** la selección de objetos por lo desbloqueado ni deja elegir nivel (tareas 2 y 3), así que la partida actual no cambia de aspecto. Los guiones de los niveles 2–5 no están equilibrados con el bot (tarea 2). El perfil guarda estrellas y dos récords; logros, estadísticas y dificultad quedan para tareas siguientes.

## ADR-049 — Niveles 2–5 equilibrados con el bot y filtro por lo desbloqueado (Fase 10, tarea 2) · Aceptada (valores provisionales)
- **Contexto:** los niveles 2–5 eran borradores; hacía falta que fueran ganables en 4–6 min y que la barra respetara lo desbloqueado.
- **Decisión:** (1) El bot (`tests/sim/bot.ts`) se generaliza con una estrategia por nivel (plan de tiradores, muros y refuerzos de aviso; primero economía: molinos y trigo). Reglas aprendidas: la cortadora solo recibe daño de arco o área, así que la catapulta se desbloquea con el nivel 2 y el bot planta una cereza junto a cualquier cortadora atascada; no se reconstruye detrás de una hormiga colada (ningún tirador la alcanza). (2) Guiones reescritos: nivel 2 solo obrera y soldado; la cortadora debuta en el nivel 3 (desvío de la tabla de GAME_DESIGN §9, que la ponía en el 2); alada, excavadora y ladrona entran por fases en el 4; el 5 acaba con la Reina. Todos ganan con las semillas 1–3 en 250–347 s (`levelsBot.test.ts`). (3) `currentLevel` devuelve el nivel con objetos y poderes filtrados por `ProgressService`; las pruebas de navegador y `?unlockAll=1` (depuración) usan el nivel completo. `?level=<id>` elige nivel en depuración y pruebas.
- **Consecuencias:** `src/engine/` sin cambios. Con 6 objetos el nivel 1 no abre la pantalla de selección. La selección real de nivel y los candados llegan en la tarea 3. El bot es un jugador medio, no una garantía de dificultad humana.

## ADR-050 — Pantalla de niveles, logros y dificultades (Fase 10, tarea 3) · Aceptada (valores provisionales)
- **Contexto:** faltaba elegir nivel con candados, mostrar lo desbloqueado al ganar, y los logros y dificultades de la Fase 10.
- **Decisión:** (1) Escena `LevelSelection` entre el menú y el loadout; el nivel elegido vive en `scene.registry` (`chooseLevel`/`selectedLevelId`). En pruebas de navegador «Jugar» entra directo al nivel salvo con `&select=1`. (2) `ResultsScene` recibe `{ result, levelId, progress }` de la partida (sin carreras con el guardado) y muestra objetos y poderes nuevos, logros y «Siguiente nivel» (`nextLevel` del motor). (3) `difficulty.json`: `strictObject` con solo `waveBudgetMul` y `startingGrainsMul` (regla del director: nunca vida ni velocidad); `applyDifficulty` devuelve una copia del nivel (normal = el mismo objeto). Valores: tranquila 0,8/1,25 · normal 1/1 · tormenta 1,3/0,9. (4) `achievements.json`: id + estadística conocida + umbral; `engine/progression/Achievements` es genérico (`addStats`, `newAchievements`). `ProgressService.recordWin` suma estadísticas (`levelsWon` se recalcula) y devuelve los logros nuevos; los datos opcionales con valor por defecto mantienen compatibles los guardados anteriores sin subir la versión. (5) `tx()` en i18n para claves calculadas y huecos `{nombre}`.
- **Consecuencias:** `src/engine/` solo gana `Achievements.ts`. La dificultad no altera la simulación (solo el nivel que recibe). Los nombres de nivel reutilizan `scenario.<id>.name`. Los logros solo miran estadísticas de victorias: los de eventos de partida (p. ej. desvíos) llegarían contando eventos en `GameScene`.

## ADR-051 — Pantalla de ajustes (Fase 11, tarea 1) · Aceptada
- **Contexto:** `antEyeCamera` y `reduceCameraMotion` existían en el esquema sin forma de cambiarlos; la Fase 11 pide ajustes y reiniciar el avance.
- **Decisión:** escena `Settings` desde el menú con interruptores de accesibilidad y «Reiniciar progreso» (doble pulsación, `ProgressService.reset`). Sin audio (decisión del usuario) y sin `autoCollectCrumbs` (ya es el comportamiento del ratón; se dejó en el esquema). Cada cambio se guarda al pulsar; `GameScene` lee los ajustes al usarlos, así que aplican a la partida siguiente sin reiniciar.
- **Consecuencias:** sin cambios en `src/engine/`. Los ajustes de la pausa, el idioma y el tamaño de texto quedan para tareas siguientes.

## ADR-052 — Tutorial guiado (Fase 11, tarea 2): pasos por datos sobre el nivel 1, sin nivel aparte · Aceptada (valores provisionales)
- **Contexto:** el plan citaba `levels/tutorial.json`. Un nivel más en `levels/` entraría en la progresión (orden, desbloqueos, alcanzabilidad) y en el bot.
- **Decisión:** el tutorial es una capa sobre el Huerto de mañana: `tutorial.json` lista los pasos (texto de `i18n` + condición `placed` o `seconds`), `TutorialFlow` (puro) los recorre y `HudScene` dibuja el globo con «Saltar». Se ve solo la primera vez (`settings.tutorial.done`, con valor por defecto para los guardados antiguos) o cuando se pide en Ajustes.
- **Consecuencias:** sin cambios en `src/engine/`. No bloquea la entrada ni resalta nada (el jugador es libre). Un tutorial con nivel propio quedaría para una tarea futura si hace falta restringir la partida.

## ADR-053 — Reasignación de controles (Fase 11, tarea 3): delta sobre el mapeo y cambio en vivo · Aceptada
- **Contexto:** INPUT_SYSTEM §10 pide guardar la reasignación como diferencia sobre los valores por defecto y rechazar conflictos.
- **Decisión:** (1) `ControlProfileManager` (puro) guarda solo las acciones cambiadas (lista completa de controles de la acción); un cambio que dejaría dos acciones con el mismo control en un contexto compartido se rechaza (reutiliza `InputConflictResolver.validateProfile`); volver al valor original borra la entrada. (2) `ActionMapper.setMapping` reconstruye el índice y cancela lo pulsado; `InputSystem.profile`/`applyProfile` también actualiza `boundControls` (los adaptadores lo leen en vivo para el `preventDefault`). (3) El delta vive en `settings.input.bindingsDelta` (campo con valor por defecto: los guardados antiguos cargan igual) y se aplica al arrancar salvo en `?test=1`. (4) La pantalla `Controls` solo reasigna teclado: la primera tecla de cada acción, las 7 ranuras de objetos y los 6 poderes; Esc y los modificadores quedan reservados.
- **Consecuencias:** `src/engine/` gana `ControlProfileManager.ts` y `setMapping`. El ratón, el gesto y el mando no se reasignan todavía. Cambiar `CANCEL` no quita `Mouse:Right`. No hay perfiles con nombre.

## ADR-054 — Mando (Fase 11, tarea 4): mapeo aparte, adaptador por sondeo y foco en los menús · Aceptada (valores provisionales)
- **Contexto:** INPUT_SYSTEM prevé gamepad por casillas con el mapeo estándar; el juego solo tenía teclado, ratón y táctil, y los menús solo respondían al puntero.
- **Decisión:** (1) `gamepad-mapping.json` separado (`CONTENT.inputPadMapping`), mezclado con el del teclado por `mergeMappings` (los controles del mando van **después** de los del teclado: no se mueven los índices que reasigna la pantalla de Controles). (2) `GamepadAdapter` sondea `navigator.getGamepads()` cada frame (`IInputAdapter.poll`), usa el primer mando conectado con `mapping === 'standard'` y delega en `GamepadTracker` (puro). (3) Sin acciones nuevas: LB/RB llegan como `SELECT_OBJECT` (paso −1/+1 con `PlacementController.stepSlot`) y X/Y/LT/RT como `SELECT_ABILITY` (ranuras 1–4). (4) Menús: `bindMenuNavigation` (lista o cuadrícula, foco en el botón, `CONFIRM` acciona) sobre los contextos `MainMenu` y `Pause`, que aceptan ahora las 4 direcciones (y `MainMenu`, `CANCEL`). Intro sigue activando el primer botón del menú (el foco empieza en «Jugar»). (5) En la selección de objetos, A marca la tarjeta enfocada y ya no empieza la partida: hay que llegar a «Comenzar».
- **Consecuencias:** `src/engine/input/` gana `GamepadTracker.ts` y `mergeMappings.ts`. Los botones del mando no se reasignan todavía. Solo mandos estándar. Zoom y paneo siguen siendo de ratón.

## ADR-055 — Cierre del mando (Fase 11, tarea 4b): stick derecho, zoom como acción y reasignación del mando · Aceptada
- **Contexto:** tras el ADR-054 quedaban sin botón los poderes 5–6 y el zoom, y no se podían reasignar los botones ni usar la pantalla de Controles con mando.
- **Decisión:** (1) El stick derecho es digital (cuatro direcciones, con la misma zona muerta): ↑/↓ = `CAMERA_ZOOM_IN/OUT` (acciones nuevas, repetibles, también en teclado con `+`/`−`) y ←/→ = poderes 5 y 6 (sin repetición, para no lanzarlos varias veces). Faltaban botones libres: con A B X Y LB RB LT RT Back Start R3 y la cruceta ya usados, solo queda L3. (2) La pestaña Mando de `Controls` busca la posición de cada `Pad:*` dentro de la lista de la acción y reutiliza `rebind`; la captura lee `navigator.getGamepads` y espera a que se suelten los botones ya pulsados (si no, la A que abre la fila se capturaría a sí misma); mientras captura, `bindMenuNavigation` se pausa (`isPaused`). Los controles del stick no se reasignan (solo botones). (3) `GamepadAdapter` avisa (`onStatus`) de conexión, desconexión y mando no estándar; `Toast` es HTML para servir desde la capa de entrada. (4) La ayuda de teclado/mando se cambia con `onDeviceChanged`.
- **Consecuencias:** `src/engine/input/GamepadTracker` gana el stick derecho y `PAD_BUTTONS`. No hay paneo con mando ni iconos gráficos de botones.

## ADR-056 — Táctil y accesibilidad (Fase 11, tarea 5): pinza reconocida por gestos, botones generados y filtros globales · Aceptada (valores provisionales)
- **Contexto:** faltaban el zoom con dos dedos, un diseño táctil con objetivos ≥ 48 px y las opciones de accesibilidad de la Fase 11 (daltonismo, tamaño de texto, zurdos).
- **Decisión:** (1) La pinza vive en `GestureRecognizer` (dos dedos pendientes → `pinching`; el segundo dedo de un arrastre no la forma). `PointerAdapter` la entrega por callback y `installInput` la publica como evento `input/pinch` del juego; no pasa por las acciones, porque es continua y de cámara (como la rueda). (2) `ControlLayoutGenerator` es una función pura de (pantalla, ids, opciones) → rectángulos: columna en el borde diestro o zurdo, tamaño ≥ 48, se encoge o recorta si no cabe. Los botones son **+, −, ✕**; no hay joystick virtual. (3) `AccessibilityManager` (puro) da factores de texto y matrices 4×5 (Machado, severidad 1); la capa de presentación envuelve `GameObjectFactory.text` una vez y añade `camera.postFX.addColorMatrix().set(...)` a cada cámara al crearse cada escena. (4) Campos nuevos `textScale`, `colorblind`, `leftHanded` en `accessibility` con `.default(...)`: sin subir la versión del guardado.
- **Consecuencias:** `src/engine/input/` gana `ControlLayoutGenerator.ts` y `AccessibilityManager.ts`. El filtro de color exige WebGL (en Canvas se ignora). El tamaño de texto se aplica al crear cada texto; las posiciones fijas de las escenas no se recalculan, así que «muy grande» puede quedar justo en cartas y tarjetas. No se reasignan los gestos.

## ADR-057 — Guardado robusto (Fase 12, tarea 1): migraciones, suma de control y copia del dañado · Aceptada
- **Contexto:** `SettingsStore` ya tenía copia `:bak` y verificación; faltaban migraciones entre versiones, detectar guardados alterados o cortados y no perder un archivo que no se sabe leer.
- **Decisión:** (1) `migrate` aplica pasos puros hasta la versión actual; una versión **posterior** no se migra ni se pisa. (2) Cada guardado lleva `_sum` (FNV-1a del JSON canónico); no coincide → se trata como corrupto. Se acepta la ausencia de `_sum` para no invalidar guardados existentes. (3) Lo ilegible se copia a `<clave>:corrupt` antes de que un guardado nuevo lo sustituya. (4) `loadStatus` alimenta avisos al jugador. Se mantiene localStorage (el guardado pesa pocos KB); IndexedDB queda para repeticiones/estadísticas, que no existen.
- **Consecuencias:** `src/engine/save/` gana `migrations.ts`. Un guardado editado a mano con `_sum` falla la comprobación (a propósito); quitar `_sum` lo permite. Las versiones reales siguen en 1.

## ADR-058 — Balance por lotes con un bot de pericia variable (Fase 12, tarea 2) · Aceptada (valores provisionales)
- **Contexto:** el bot de los niveles ganaba siempre (estrategia fija, sin fallos); no medía cuánto cuesta un nivel a un jugador normal.
- **Decisión:** (1) El bot tiene perfiles de pericia con errores sorteados por un `Rng` sembrado (reproducibles; sin `Math.random`). (2) La tasa objetivo «medio en Normal» es 60–80 % [prov]. (3) Se ajustan **datos de niveles** (presupuestos, avalanchas, separación, composición de las primeras oleadas), nunca vida ni velocidad de las hormigas. (4) 200 partidas por nivel en lugar de 1000 (≈ 4 min por nivel); el error se documenta. (5) Los niveles siguen `provisional` hasta probarlos con personas.
- **Consecuencias:** `levelsBot.test.ts` sube su tope a 420 s. El informe vive en `docs/BALANCE_REPORT.md`. Queda abierta la dificultad que no escala avalanchas.

## ADR-059 — Medición de rendimiento y efectos adaptativos (Fase 12, tarea 3) · Aceptada (valores provisionales)
- **Contexto:** la Fase 12 pide Profiler, escenario de estrés y reducción automática de efectos si el frame pasa de 20 ms (SYSTEMS_SPECIFICATION §24). No existe un sistema de partículas.
- **Decisión:** (1) `engine/perf` puro, con reloj inyectable. (2) `MatchSession` mide sistema a sistema solo si recibe un `Profiler`; sin él no hay coste. (3) El presupuesto de efectos escala el tope de textos y bocanadas flotantes (los únicos efectos que existen) con umbrales 20 ms para bajar y 15 ms para subir [prov]; `balance.fx.maxParticles` queda como tope futuro. (4) La prueba de simulación exige ≤ 4 ms por tick (medio); la de navegador, solo ≤ 50 ms de p95 porque corre sin GPU.
- **Consecuencias:** `src/engine/` gana `perf/`. El umbral de 16,6 ms debe comprobarse a mano o en CI con GPU (Fase 13).

