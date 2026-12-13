# AUDIO — nota mínima (pendiente)

**Estado: no hay audio.** Ni música, ni efectos, ni archivos de sonido provisionales, ni dependencias de audio. El audio completo es trabajo de una fase posterior de pulido (Fase 11 o 12). Este documento solo fija **dónde se conectará** para que entonces no haga falta tocar las mecánicas.

## Reglas para cuando se haga

- Un único **`AudioManager`** en `src/presentation/audio/` (solo presentación; `engine/**` y `game/**` no conocen el sonido, igual que Phaser).
- **Dos buses con volumen y silencio independientes: Música y SFX** (más un volumen maestro opcional). Los ajustes se guardan en `Settings` (`game/settings`) y se aplican al crear el gestor; la interfaz de ajustes llega con la Fase 11.
- El gestor **solo escucha el `EventBus` de la simulación** y la entrada de la interfaz: nunca se llama desde dentro de los sistemas. Así la simulación sigue determinista y sin sonido en las pruebas headless.
- Los sonidos se declaran en `src/data/audio.json` (id de evento → clip, bus, volumen, variantes, límite de voces simultáneas), validado por Zod como el resto de datos. Un evento sin clip no hace nada (no es un error).
- Música por estados (`MusicStateMachine`): menú → calma → oleada → aviso/avalancha → victoria/derrota, con fundidos. El estado sale de `waveProgress()` y de los eventos `wave/*`.
- Límite de voces y de repeticiones por evento (por ejemplo, golpes: máximo 4 a la vez y 60 ms entre repeticiones) para que una avalancha de 30 hormigas no sature.
- El navegador exige un gesto antes de reproducir: el `AudioManager` se desbloquea con el primer clic (el del menú).
- Los clips originales irán en `assets-src/originals/audio/` (solo lectura) y las herramientas escribirán en `public/assets/audio/`. Todo audio debe ser original o con licencia libre anotada en `assets-manifest`.

## Eventos que necesitarán sonido y dónde engancharlos

| Necesidad | Evento / origen existente | Notas |
|---|---|---|
| **Aviso de avalancha** (en el nivel 1, la media avalancha avisa hacia los 144 s de partida; la hora real depende del guion y del director adaptativo) | `wave/warning` `{kind, lane, seconds, cells}` | Sirena corta al empezar y, opcional, un latido por segundo con `progress().warningLeft`. Ya hay cartel y destello en el HUD. |
| **Inicio de partida** | **No existe** `match/started` (está en `ARCHITECTURE.md §6` pero no se emite). Añadirlo al crear la `MatchSession` o usar la creación de `GameScene` | Es el único evento que habrá que **añadir**; no cambia ninguna mecánica. |
| Inicio de oleada y calma | `wave/started`, `wave/calm` | Cambios de estado de la música. |
| **Ataques y golpes** | `damage/dealt` (mordisco, picotazo, proyectil), `projectile/spawned`, `projectile/hit` | `defense/attacked` del documento de arquitectura no existe: `damage/dealt` ya trae fuente, objetivo y tipo. |
| **Eliminación de hormigas** | `ant/died` | Variante por `typeId`; la jefa con sonido propio. |
| Defensa destruida / colocada / retirada | `defense/destroyed`, `defense/placed`, `defense/removed`, `defense/moved` | |
| **Recolección de recursos** | `crumb/collected` (+5 granos), `crumb/dropped`, `economy/changed` (`reason`), `defense/produced` | Tono ascendente si se recogen migas seguidas. |
| Hormiga llega al granero | `ant/reachedGranary`, `granary/damaged` | Aviso grave; más urgente con poca vida. |
| Poderes | `ability/cast`, `ability/rejected`, `ability/ended` | |
| **Victoria y derrota** | `game/won`, `game/lost` | Jingle y paso de la música al estado final. |
| **Interacciones del menú** | **No son eventos de simulación.** Se conectan en la presentación: `createButton` (`ui/Button.ts`, `pointerover`/`pointerup`), `MainMenuScene`, `PauseScene`, `ResultsScene` | Un solo punto (`Button`) cubre casi todos los botones. |
| Rechazo de colocación | `placement/rejected` | Sonido breve de «no». |

## Dónde se conectará (sin tocar mecánicas)

1. `GameScene.create` ya recibe `session.events`: el `AudioManager` se suscribe ahí (igual que `CombatLayer` y las vistas) y se desuscribe en `shutdown`.
2. `createButton` recibirá un callback opcional o emitirá un evento de interfaz (`ui/click`, `ui/hover`) que el gestor escucha: sin importar el audio en `Button.ts`.
3. `MatchSession` no cambia, salvo la posible emisión de `match/started`.
4. Pruebas: el gestor se prueba con un `EventBus` y un reproductor falso (sin Web Audio); las pruebas de simulación no lo cargan.
