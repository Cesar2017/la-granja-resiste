# TESTING_STRATEGY — La Granja Resiste

## 1. Pirámide y herramientas

| Nivel | Herramienta | Dónde | Qué cubre | Cuándo se ejecuta |
|---|---|---|---|---|
| Unitarias | Vitest (Node) | `tests/unit/**` | Funciones y clases de `engine/` y `game/` sin Phaser | Siempre (pre-commit y CI) |
| Arquitectura | Vitest | `tests/architecture/**` | Fronteras de import (engine ⟂ phaser, game ⟂ presentation) | Siempre |
| Datos | `tools/data/validate-data.ts` | — | Esquemas, referencias cruzadas, canon, provisionales | Siempre |
| Integración | Vitest | `tests/integration/**` | Varios sistemas reales juntos (MatchSession con el pipeline completo, input → comandos) | Siempre |
| Simulación | Vitest (headless) | `tests/sim/**` | Escenarios de juego deterministas con semilla y aserciones sobre el estado | Siempre |
| Balance | Vitest + bot, por lotes | `tests/balance/**` | Miles de partidas simuladas → estadísticas | Bajo demanda y nocturno (`npm run test:balance`) |
| Rendimiento | Vitest bench + navegador | `tests/perf/**` | Coste por tick, pools, frame time en escenario de estrés | Fases 3, 5, 9 y 12 + antes de publicar |
| E2E | Playwright | `tests/e2e/**` | El juego real en el navegador: perfiles de entrada, resoluciones, flujo de escenas | Desde la Fase 11 en CI |

Comandos: `npm test` (unit + architecture + integration + sim), `npm run test:balance`, `npm run test:perf`, `npm run test:e2e`, `npm run validate:data`.

## 2. Determinismo (base de todo)

- La simulación solo usa `Rng` con semilla, el paso fijo y los comandos en cola.
- `MatchSession.stateHash()` → hash estable (FNV-1a) de las entidades ordenadas por id + el campo de feromonas + el monedero + el reloj.
- **Prueba de oro:** misma semilla + mismos comandos → mismo hash tras N ticks. Se ejecuta para cada nivel.
- **Independencia de FPS:** se alimenta `advance()` con secuencias de `delta` de 30, 60 y 144 Hz y con jitter → el hash por tick es idéntico.

## 3. Utilidades de prueba

```ts
// tests/helpers/simHarness.ts
const sim = createSim({ level: 'huerto_manana', seed: 42, content: testContent() });
sim.place('gallina', { row: 2, col: 3 });
sim.spawn('obrera', { lane: 2, x: 8.9 });
sim.runFor(10);                         // segundos de simulación (600 ticks)
expect(sim.antsAlive()).toBe(0);
expect(sim.events('ant/died')).toHaveLength(1);
```

- `testContent()` carga el JSON real y permite sobrescrituras (`override('ants.obrera.health', 1)`).
- `FakeAdapter` para la entrada: inyecta `RawInput` con un tiempo controlado.
- `BotPlayer` (balance): estrategias configurables (`economica`, `muros`, `tiza_agresiva`, `aleatoria`) y un tiempo de reacción configurable.

## 4. Matriz por sistema

| Sistema | Casos clave |
|---|---|
| GameClock | Paso fijo, máximo de 5 ticks por frame, pausa (`timeScale 0`), clamp de 0.25 s |
| EventBus | Orden de entrega, cola vaciada en `flush`, desuscripción durante una emisión |
| World | Reciclado con generación, consultas tras destruir, destrucción diferida |
| Grid / Placement | Cada `PlacementFailure` · surco con y sin tag `cultivo` · revalidación en el tick |
| LaneSpace | `firstAhead` con capas · el cambio de carril cuenta en el destino desde t ≥ 0.5 · contacto con el offset |
| Pheromones | Semivida · umbral · `straightBias` · depósito solo en la dirección tomada · tiza (borrado + desvío + bloqueo de depósito) · aspersor 3×3 por pulsos · humo · reescritura de la Reina · rastro de avalancha que no se evapora durante la avalancha · los límites del tablero (no hay NW en el carril 0) |
| AI | Prioridades de transición · cada estado especial · sin decisión de carril durante una transición |
| Combat | Tabla de casos (aire, bajo tierra, frontal frente a arco, armadura mínima 1, vulnerabilidad, crítico con semilla, curación con límite) |
| Status | Cada regla de apilado · inmunidades · aura global para las hormigas que aparecen después |
| Projectiles | Cada trayectoria · pierce · aoe con falloff · retarget · pool estable |
| Economy | Producción independiente de los FPS · Cosecha · migas con TTL · robo limitado al saldo · nunca saldo negativo |
| Abilities | Recargas [canon] · validación de objetivo · efectos con duración |
| Waves | Composición con semilla · presupuesto · avalancha 3–4× y el caso canónico del nivel 1 (30) · aviso a −5 s · calma de 15 s · el director adaptativo nunca modifica vida ni velocidad · victoria solo con nido vacío y 0 vivas |
| Rules | Daño al granero por tipo · derrota en 0 · estrellas |
| Save | Ida y vuelta · migraciones · corrupción → copia de seguridad · deltas de controles |
| Input | Ver INPUT_SYSTEM §12 |
| Data | Un JSON inválido por cada regla de validación (fixtures en `tests/fixtures/data-invalid/`) |

## 5. Pruebas de contenido (canon)

Una prueba automatizada por cada regla de la hoja de diseño, con el nombre de la regla:

- `canon: el molino produce cada 8 s`
- `canon: tocar una miga da 5 granos`
- `canon: la gallina se come una obrera entera`
- `canon: el espantapájaros hace retroceder a las obreras una casilla`
- `canon: el aspersor frena un 40 % en 3×3 y borra rastros`
- `canon: el charco atasca 3 s`
- `canon: la miel retiene hasta el rescate`
- `canon: la catapulta pasa por encima de los muros`
- `canon: la tiza desvía la columna al carril vecino`
- `canon: solo el gato y las abejas alcanzan a la alada`
- `canon: el ventilador empuja su carril cada 10 s`
- `canon: el soldado muerde los muros el doble de rápido`
- `canon: la cortadora bloquea el frente y no el arco`
- `canon: la excavadora pasa bajo el primer obstáculo`
- `canon: la ácida quema fardos y panales`
- `canon: la puente cruza barro y agua`
- `canon: la ladrona roba al molino más cercano`
- `canon: la reina cambia los rastros cada 20 s`
- `canon: los 6 poderes con su efecto y su recarga`
- `canon: aviso 5 s · calma de 15 s · victoria con nido vacío`
- `canon: los costes de los 12 objetos`

## 6. Balance

- **Métricas por nivel y dificultad** (lotes de 1000 partidas con semillas distintas): tasa de victoria por estrategia de bot, duración (objetivo de 4–6 min), salud final del granero, granos sin gastar, uso de cada objeto, hormigas que llegan por tipo e intervenciones del director.
- **Objetivos [prov]:** bot "medio" 60–80 % de victorias en Normal; bot "aleatorio" < 20 %; ningún objeto con un uso < 5 % en los niveles donde está disponible (señal de objeto inútil); ninguna estrategia dominante > 95 % en todos los niveles.
- **Salida:** `reports/balance-<fecha>.json` + un resumen en Markdown. Los cambios de valores vienen con el informe que los justifica.

## 7. Rendimiento

| Escenario | Presupuesto |
|---|---|
| Tick de simulación con 200 hormigas, 45 defensas y 100 proyectiles | ≤ 4 ms (Node, portátil medio) |
| Frame en el navegador, mismo escenario + 4 cámaras | p95 ≤ 16.6 ms |
| Memoria tras 5 niveles seguidos | Crecimiento < 10 % (sin fugas de texturas ni de pools) |
| Asignaciones en los bucles calientes | 0 por frame (perfil de asignación de Chrome) |
| Primera carga (4G simulada) | < 5 s |

## 8. E2E (Playwright)

- `window.__LGR_TEST__` (solo con `?test=1`) expone `snapshot()`, `stateHash()`, `cellToScreen()` y `setSeed()`. Así las pruebas apuntan a casillas y verifican el estado sin leer píxeles.
- Recorridos: menú → nivel 1 → colocar, cancelar, poder, pausa, victoria (con el debug de oleadas acelerado). Con ratón y teclado, táctil (dispositivo emulado), teclado solo y gamepad (mock de `navigator.getGamepads`).
- Resoluciones: 1280×720, 1920×1080, 844×390 y 390×844 (debe mostrar "gira el dispositivo").
- Navegadores: Chromium, Firefox y WebKit.

## 9. Criterio general

Ninguna fase se marca como terminada en `PROJECT_STATUS.md` sin: pruebas de la fase en verde, `validate:data` en verde y la prueba de arquitectura en verde. Cuando una prueba falla, se informa con su salida, no se oculta ni se desactiva.
