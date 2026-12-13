# INPUT_SYSTEM — Sistema universal de controles

> Objetivo: un núcleo de entrada **independiente de Phaser y de la granja**, con Phaser como primer adaptador de ejecución. La prioridad es el **control real de La Granja Resiste**: ratón y táctil primero, teclado con atajos y gamepad por casillas. Otros géneros quedan documentados como extensiones; no se implementan.

## 1. Capas y flujo

```mermaid
flowchart LR
  subgraph Devices["Dispositivos (navegador vía Phaser)"]
    K[Teclado]
    M[Ratón]
    T[Táctil]
    G[Gamepad]
  end
  subgraph Adapters["presentation/input (dependen de Phaser)"]
    KA[KeyboardAdapter]
    MA[MouseAdapter]
    TA[TouchAdapter]
    GA[GamepadAdapter]
  end
  subgraph Core["engine/input (TS puro)"]
    GR[GestureRecognizer]
    UIM[UniversalInputManager]
    CPM[ControlProfileManager]
    ICS[InputContextStack]
    AM[ActionMapper]
    ICR[InputConflictResolver]
    AD[ActionDispatcher]
    REC[InputRecorder]
    ACC[AccessibilityManager]
    CLG[ControlLayoutGenerator]
  end
  subgraph Farm["game/input"]
    FH[Manejadores de acciones de la granja]
  end
  K-->KA
  M-->MA
  T-->TA
  G-->GA
  TA-->GR
  MA-->GR
  KA & MA & GA & GR --> UIM
  UIM --> AM
  CPM --> AM
  ICS --> AM
  ACC --> AM
  AM --> ICR --> AD --> FH --> CMD[GameCommand a MatchSession]
  UIM --> REC
  CPM --> CLG --> TouchUI[Botones táctiles generados]
```

**Regla de oro:** los adaptadores traducen eventos del dispositivo a `RawInput` normalizado. Solo el `ActionMapper` conoce las asignaciones. Solo los manejadores de `game/input` conocen la granja.

## 2. Tipos centrales

```ts
type DeviceKind = 'keyboard' | 'mouse' | 'touch' | 'gamepad' | 'virtual';
type ActionKind = 'button' | 'axis1d' | 'axis2d' | 'pointer';   // discreta, continua, analógica, posicional
type ActionPhase = 'started' | 'held' | 'ended' | 'canceled';

interface RawInput {
  device: DeviceKind; deviceId: string;
  control: string;              // 'Key:KeyQ', 'Mouse:Left', 'Pad:A', 'Pad:LeftStickX', 'Gesture:LongPress'
  value: number;                // 0/1 para botones, -1..1 para ejes
  pos?: { x: number; y: number };   // coordenadas de pantalla normalizadas por el adaptador (px CSS → px del juego)
  time: number;                 // performance.now() del evento
}

interface ActionEvent<A extends string = string> {
  action: A;
  phase: ActionPhase;
  value: number;                // intensidad 0..1 o eje -1..1
  vector?: { x: number; y: number };
  pointer?: { x: number; y: number; worldHint?: unknown };
  source: { device: DeviceKind; deviceId: string; control: string };
  context: string;              // contexto que la consumió
  heldTime: number;             // segundos desde started
  time: number;
}
```

- **Discretas** (`button`): `started → held* → ended`. `held` se emite como mucho una vez por frame lógico de entrada (no por FPS de render; ver §10).
- **Continuas** (`axis1d`): rueda del ratón (zoom), gatillos.
- **Analógicas** (`axis2d`): sticks (paneo, cursor de casillas) con zona muerta y curva.
- **Posicionales** (`pointer`): clic o tap con posición.

## 3. Módulos

| Módulo | Responsabilidad | Interfaz principal | Depende de |
|---|---|---|---|
| **UniversalInputManager** | Fachada. Recibe `RawInput` de los adaptadores, mantiene el estado de cada control y entrega lotes al mapper una vez por frame. Detecta el **dispositivo activo** (último usado) y emite `input/deviceChanged`. | `attach(adapter)`, `pump(now)`, `get activeDevice` | adaptadores (inyectados) |
| **KeyboardAdapter** | Teclas → `Key:<code>` (usa `KeyboardEvent.code`, independiente de la distribución del teclado). Ignora la repetición del SO: la repetición la decide el perfil. | `IInputAdapter` | Phaser `input.keyboard` |
| **MouseAdapter** | Botones, movimiento, rueda. Convierte a coordenadas del juego (`Scale` de Phaser). | `IInputAdapter` | Phaser `input` |
| **TouchAdapter** | Punteros táctiles (multitouch, hasta 2 para pinch) → `GestureRecognizer`. | `IInputAdapter` | Phaser `input.addPointer` |
| **GamepadAdapter** | Botones y ejes estándar (`Pad:A`, `Pad:DpadUp`, `Pad:LeftStickX`…), conexión y desconexión. | `IInputAdapter` | Phaser `input.gamepad` |
| **GestureRecognizer** | Tap, DoubleTap, LongPress, Drag (start/move/end), Pinch, Swipe, a partir de los punteros. Umbrales configurables desde el perfil y la accesibilidad. | `feed(pointerEvt)`, emite `Gesture:*` | — |
| **ActionMapper** | `RawInput` + perfil + contexto activo → `ActionEvent`. Aplica zonas muertas, sensibilidad, inversión, repetición, combos de modificador (`Shift+Click`). | `map(batch): ActionEvent[]` | ControlProfileManager, InputContextStack, AccessibilityManager |
| **ActionDispatcher** | Entrega cada acción al primer manejador del contexto superior que la **consuma**. Mantiene la tabla de suscriptores por contexto. | `on(ctx, action, handler): Unsub` | — |
| **ControlProfileManager** | Carga, valida, combina y guarda perfiles (por defecto, del usuario, de accesibilidad). Reasignación en vivo. | `active`, `rebind(action, binding)`, `reset()` | SaveService, JSON |
| **InputContextStack** | Pila de contextos. Cada uno declara las acciones que acepta, si **bloquea** a los inferiores (`modal`) y cuáles deja pasar (`passthrough`). | `push(id)`, `pop(id)`, `top`, `isActive(id)` | input-contexts.json |
| **InputConflictResolver** | Evita las acciones duplicadas en un mismo frame: un clic que ya consumió la UI no llega al tablero; un drag no produce `SELECT`; un pinch cancela los taps de sus dedos. Detecta asignaciones repetidas al reasignar. | `resolve(events): ActionEvent[]`, `validateProfile(p): Conflict[]` | — |
| **InputRecorder** | Graba `RawInput` con su tiempo (o, en modo partida, `GameCommand`s con su tick) para reproducir errores y pruebas. | `start()`, `stop(): Recording`, `play(rec)` | — |
| **AccessibilityManager** | Escala de botones táctiles, modo zurdo, alternativas a gestos (sin pinch, sin long press), mantener frente a pulsar (toggle), vibración on/off, sensibilidad, tiempo de long press. | `settings`, `transform(profile)` | accessibility.json, SaveService |
| **ControlLayoutGenerator** | Genera la distribución de botones táctiles desde la UI declarada (`touch-layout.json`) y el estado (zurdo, escala, zonas seguras). **No** genera joysticks virtuales en este juego. | `generate(viewport, uiSlots): TouchButtonLayout[]` | ControlProfileManager, AccessibilityManager |

```ts
interface IInputAdapter {
  readonly kind: DeviceKind;
  connect(sink: (e: RawInput) => void): void;
  disconnect(): void;
  /** Para gamepad: los ejes se leen en pump, no por evento. */
  poll?(now: number): void;
}
```

El núcleo (`engine/input`) **no** importa Phaser. Un futuro adaptador para otro motor solo implementa `IInputAdapter` (sin añadir esas dependencias ahora).

## 4. Acciones abstractas

`input-actions.json` declara las acciones con su tipo. Las genéricas viven en el motor y las de la granja se añaden por datos.

| Acción | Tipo | Uso en La Granja Resiste |
|---|---|---|
| `SELECT` | pointer | Seleccionar casilla, hormiga o defensa bajo el puntero |
| `CONFIRM` | button | Aceptar en menús; colocar en el cursor de casillas |
| `CANCEL` | button | Cancelar la colocación, cerrar el panel, atrás |
| `INTERACT` | pointer/button | Recoger migas; inspeccionar |
| `MOVE_X` / `MOVE_Y` | axis1d | Mover el cursor de casillas o el paneo (gamepad) |
| `GRID_UP/DOWN/LEFT/RIGHT` | button (con repetición) | Cursor de casillas |
| `SELECT_OBJECT` | button (+ índice) | Elegir objeto de la toolbar (`value` = ranura 1..8) |
| `PLACE_OBJECT` | pointer/button | Colocar en la casilla |
| `REMOVE_OBJECT` | pointer/button | Retirar un objeto (en inspección) |
| `MOVE_OBJECT` | pointer (drag) | Arrastrar un objeto (solo con Mano de la abuela) |
| `ACTIVATE_ABILITY` | button (+ índice) | Poder 1..3 |
| `CAMERA_SWITCH` | button | Lateral ↔ Plano del granjero. **Hecha (Fase 7):** tecla Tab y botón «Plano» del HUD; aceptada en los 4 contextos no modales |
| `CAMERA_ZOOM` | axis1d | Rueda, pinch, gatillos |
| `CAMERA_PAN` | axis2d | Arrastrar con el botón central, dos dedos o el stick derecho |
| `PAUSE` | button | Pausa |
| `INVENTORY` | button | Abrir el selector de objetos (gamepad/teclado) |
| `MENU` | button | Menú de ajustes rápidos |

## 5. Contextos

`input-contexts.json`:

| Contexto | Modal | Acepta | Notas |
|---|---|---|---|
| `MainMenu` | sí | SELECT, CONFIRM, CANCEL, GRID_* (navegar), MENU | |
| `Gameplay` | no | SELECT, INTERACT, SELECT_OBJECT, ACTIVATE_ABILITY, CAMERA_*, PAUSE, INVENTORY | Base durante la partida |
| `ObjectSelection` | sí | GRID_* (en la toolbar), CONFIRM, CANCEL, SELECT_OBJECT | Gamepad/teclado: navegar por la toolbar |
| `ObjectPlacement` | no (passthrough: CAMERA_ZOOM, PAUSE, ACTIVATE_ABILITY) | SELECT→**PLACE_OBJECT**, CONFIRM→PLACE_OBJECT, CANCEL, GRID_* | **SELECT se reinterpreta como colocar** y CAMERA_PAN por arrastre con el botón izquierdo queda bloqueado |
| `ObjectInspection` | no | CANCEL, REMOVE_OBJECT, SELECT (cambiar objetivo) | Panel de información |
| `AbilitySelection` | sí | SELECT/CONFIRM→objetivo (carril o casilla), CANCEL, GRID_* | Para perro (carril) y mano de la abuela (objeto → casilla) |
| `Pause` | sí | CONFIRM, CANCEL, GRID_*, PAUSE (reanudar) | Bloquea todo lo demás |
| `Dialogue` | sí | CONFIRM, CANCEL | Tutorial y mensajes |
| `Settings` | sí | Navegación + captura de reasignación | Durante la captura, toda entrada va al capturador |

**Reglas anticonflicto:**

1. La UI de Phaser (toolbar, botones) recibe el puntero **antes** que el tablero. Si un `GameObject` interactivo consume el `pointerdown`, el `InputConflictResolver` marca ese puntero como consumido hasta `pointerup`.
2. En `ObjectPlacement` el arrastre con un dedo o el botón izquierdo es **colocación por arrastre** (drag & drop desde la toolbar), nunca paneo de cámara.
3. Un `Drag` que supera el umbral (8 px, ajustable) anula el `Tap`/`SELECT` de ese puntero.
4. Un `Pinch` cancela cualquier tap o drag en curso de los dos punteros.
5. Al apilar un contexto modal, las acciones `held` de los inferiores reciben `canceled` (así no quedan teclas "pegadas").
6. Si la ventana pierde el foco (`blur`), todo lo que esté pulsado pasa a `canceled` y se limpia el estado.

## 6. Perfiles

| Perfil | Asignaciones principales |
|---|---|
| **PC Mouse + Keyboard** | Clic izquierdo: SELECT/PLACE · Clic derecho / Esc: CANCEL · Arrastrar desde la toolbar: colocar · Rueda: CAMERA_ZOOM · Botón central + arrastrar, o WASD/flechas: CAMERA_PAN · 1–8: SELECT_OBJECT · Q/W/E: ACTIVATE_ABILITY 1–3 · Tab: CAMERA_SWITCH · P / Esc (sin colocación activa): PAUSE · Supr: REMOVE_OBJECT · Mayús+clic: colocación continua |
| **Mobile Touch** | Tap: SELECT/PLACE/recoger miga · Drag desde la tarjeta: colocar · Long press sobre un objeto o una hormiga: inspeccionar · Double tap: CAMERA_SWITCH (opcional) · Pinch: zoom · Dos dedos: paneo · Swipe sobre la toolbar: desplazar tarjetas · Botones de poderes generados · **Sin joystick virtual** |
| **Gamepad** | Stick izquierdo/Cruceta: GRID_* (cursor de casillas con repetición) · A: CONFIRM/PLACE · B: CANCEL · X: INVENTORY (toolbar) · LB/RB: objeto anterior/siguiente · Y: inspeccionar · LT/RT: CAMERA_ZOOM · Stick derecho: CAMERA_PAN · Select/View: CAMERA_SWITCH · Start: PAUSE · Cruceta en la toolbar · RB+X/Y/B: poderes 1–3 |
| **Accessibility** | Hereda de un perfil base y aplica: toggle en vez de mantener, sin pinch (botones +/−), sin long press (botón "inspeccionar"), sin double tap, objetivos táctiles ×1.5, recogida automática de migas al pasar el cursor, cursor de casillas también con ratón, vibración desactivada, repetición más lenta |

Cada perfil configura: `bindings`, `sensitivity` (paneo, zoom, cursor), `repeat` (`delay`, `rate`), `gestures` (umbrales), `layout` (id de distribución táctil) y `shortcuts`.

**Cambio de dispositivo durante la partida:** el manager cambia el `activeDevice` con el primer `RawInput` significativo (filtra el ruido del stick con la zona muerta). La UI cambia los iconos de ayuda (teclas, botones del pad o nada en táctil) y el cursor de casillas se muestra solo con teclado o gamepad. No hay que cambiar de perfil a mano: **todos los perfiles de dispositivo están activos a la vez**. El perfil "Accessibility" es una capa encima.

## 7. Táctil

- `GestureRecognizer` con umbrales (por defecto): tap ≤ 250 ms y ≤ 8 px · double tap ≤ 300 ms entre taps · long press ≥ 450 ms · swipe ≥ 60 px en ≤ 300 ms · pinch = 2 punteros con cambio de distancia ≥ 4 %.
- **Selección de casillas:** `BoardProjection.screenToCell(x, y, camera)` vive en presentación. El manejador de la granja recibe `pointer` y pide la casilla a un servicio inyectado (así el núcleo no conoce la proyección).
- **Drag & drop:** el fantasma sigue al dedo **desplazado hacia arriba** (offset de 60 px, configurable) para que el dedo no tape la casilla. Se suelta en una casilla válida → `PLACE_OBJECT`; fuera → `CANCEL`.
- **Botones de poderes:** generados por `ControlLayoutGenerator` desde `touch-layout.json` (tamaño mínimo de 48 dp × escala de accesibilidad).

## 8. Integración con La Granja Resiste (`game/input`)

| Intención del jugador | Acción y contexto | Resultado |
|---|---|---|
| Elegir objeto | SELECT_OBJECT(i) / tap en la tarjeta | `push(ObjectPlacement)` con `defId` |
| Colocar | PLACE_OBJECT(casilla) | `GameCommand{place}` (si `canPlace`) o feedback del motivo |
| Cancelar la colocación | CANCEL | `pop(ObjectPlacement)` |
| Seleccionar o inspeccionar una hormiga | SELECT en Gameplay sobre una hormiga / long press | `push(ObjectInspection)` + panel |
| Consultar una defensa | SELECT sobre una defensa | Panel |
| Retirar | REMOVE_OBJECT en inspección | `GameCommand{remove}` |
| Mover un objeto | ACTIVATE_ABILITY(mano_abuela) → AbilitySelection → MOVE_OBJECT (drag) | `GameCommand{castAbility, target:{from,to}}` |
| Poder con objetivo | ACTIVATE_ABILITY(perro) → AbilitySelection(lane) | `castAbility` con carril |
| Poder sin objetivo | ACTIVATE_ABILITY(lluvia) | `castAbility` directo |
| Recoger migas | INTERACT/SELECT sobre una miga (prioridad sobre la casilla) | `collectPickup` |
| Cámaras | CAMERA_SWITCH / ZOOM / PAN | `CameraDirector` (no es GameCommand: es presentación) |
| Pausa | PAUSE | `push(Pause)` + `GameCommand{pause}` |

**Prioridad del puntero en Gameplay:** UI > migas > hormiga > defensa > casilla.

## 9. Archivos de configuración (`src/data/input/`)

Esquemas en `DATA_CONFIGURATION.md §12`. Todos se validan con zod al arrancar. Los errores impiden arrancar en desarrollo; en producción se usa el valor por defecto y se registra un aviso.

| Archivo | Contenido |
|---|---|
| `controls.json` | Perfiles disponibles, perfil por defecto por plataforma, versión |
| `input-actions.json` | Catálogo de acciones (`id`, `kind`, `repeatable`, `description`) |
| `keyboard-mapping.json` | `action → ["Key:KeyQ", "Shift+Mouse:Left"]` por perfil |
| `gamepad-mapping.json` | `action → ["Pad:A"]`, zonas muertas y curvas de los ejes |
| `touch-layout.json` | Ranuras de botones (poderes, pausa, cámara, zoom alternativo), anclas, tamaños, variante zurda |
| `input-contexts.json` | Contextos, modal, acciones aceptadas, reinterpretaciones (`SELECT→PLACE_OBJECT`), passthrough |
| `accessibility.json` | Valores por defecto de accesibilidad y límites (escala 1.0–2.0, long press 300–1200 ms…) |

Las preferencias del jugador se guardan como **diferencia (delta)** sobre los valores por defecto en `SaveData.input` (así una actualización del juego puede añadir acciones nuevas sin romper la reasignación).

## 10. Independencia de los FPS y del foco

- `UniversalInputManager.pump(now)` se llama una vez por frame de render, pero la repetición (`GRID_*`) y `heldTime` usan `now` (tiempo real), no el número de frames.
- Los `GameCommand` se encolan y se aplican en el siguiente tick fijo. A 30 o a 144 FPS el resultado es idéntico.
- Gestión del foco: `blur`/`visibilitychange` → cancelar todo y pausar la partida (si el ajuste lo permite).
- Bloqueos: si un contexto modal se queda huérfano (escena destruida), `InputContextStack.sanitize()` lo retira al cambiar de escena y emite un aviso en desarrollo.

## 11. Extensibilidad (solo se documenta, no se implementa)

| Paradigma | Géneros | Qué añadiría |
|---|---|---|
| **Control directo** | Plataformas 2D, peleas, FPS, tercera persona, carreras | Acciones `axis2d` de movimiento, buffers de entrada (peleas: ventana de combos), *mouse look* con `pointer lock`, vibración háptica por evento |
| **Control por intención** | RTS, Tower Defense, RPG táctico | Selección múltiple (caja), grupos de control, órdenes en cola. **La Granja Resiste ya es de este tipo** |
| **Control espacial** | Point-and-click, puzzles, mapas | Verbos contextuales sobre los objetos (`hotspots`), cursor con estados |

Cada paradigma = acciones nuevas + contextos nuevos + perfiles nuevos en JSON y, como mucho, un reconocedor nuevo (p. ej. `ComboBuffer`). El núcleo no cambia.

## 12. Pruebas y aceptación

| Prueba | Tipo | Cómo |
|---|---|---|
| Mapeo por contexto | Unitaria | `RawInput` falsos → `ActionMapper` → acciones esperadas por contexto |
| Gestos | Unitaria | Secuencias de punteros con tiempo simulado → tap, double, long, drag, pinch, swipe |
| Sin duplicados | Unitaria | Clic sobre la UI y el tablero el mismo frame → una sola acción |
| Teclas pegadas | Unitaria | `push(Pause)` con una tecla mantenida → `canceled`. `blur` → todo `canceled` |
| Reasignación | Unitaria | `rebind` + `validateProfile` detecta conflictos. Persistencia del delta |
| Independencia de FPS | Unitaria | La misma grabación con `pump` a 30 y a 144 Hz → mismos `GameCommand` por tick |
| Cambio de dispositivo | Integración | Alternar ratón y pad en caliente → cambian los iconos y el cursor, sin acciones fantasma |
| Teclado, ratón, táctil y gamepad | E2E (Playwright) | Colocar un objeto, cancelar, usar un poder y pausar con cada perfil. Táctil con emulación móvil. Gamepad con un mock de `navigator.getGamepads` |
| Resoluciones | E2E | 1280×720, 1920×1080, 390×844 (vertical → aviso de girar), 844×390 |
| Repetición | Integración | `InputRecorder` graba una partida → reproducir → mismo resultado (estado de la simulación con hash) |

Criterios de aceptación: los 4 perfiles completan el nivel 1 en las pruebas E2E guionizadas; 0 acciones duplicadas en la batería de conflictos; las pruebas de foco y bloqueo pasan; la reasignación sobrevive a recargar la página.
