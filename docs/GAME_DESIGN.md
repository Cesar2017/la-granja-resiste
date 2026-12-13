# GAME_DESIGN — La Granja Resiste

> Fuente canónica: la hoja de diseño "La Granja Resiste" (imagen de referencia). Todo lo marcado **[canon]** viene literalmente de esa hoja y no se cambia sin un ADR. Lo marcado **[prov]** es un valor provisional que propone este documento para rellenar huecos del diseño. Se ajusta en la fase de balance.

## 1. Ficha

| Campo | Valor |
|---|---|
| Género | Defensa de carriles por casillas **[canon]** |
| Motor | Phaser 3, 2D con varias cámaras **[canon]** |
| Duración de partida | 4 a 6 min por nivel **[canon]** |
| Plataformas de entrada | Teclado, ratón y pantalla táctil **[canon]**. Gamepad como extra (ver `INPUT_SYSTEM.md`). |
| Público | Todas las edades: estilo caricatura, nada de miedo **[canon]** |

**La idea en una línea [canon]:** las hormigas no avanzan en línea recta: **siguen rastros de feromona** que cambian de carril. Defender no es solo poner obstáculos fuertes: también es **leer y borrar los rastros** para llevar la columna de hormigas a donde te conviene.

### 1.1 Qué tomamos del género y qué cambiamos

| Convención del género | Adaptación original |
|---|---|
| Cuadrícula por carriles y enemigos fijos en su fila | Rastros de feromona que **mueven columnas entre carriles**. La ruta es un recurso estratégico. |
| Productor de moneda + recogida activa | Molino (granos cada 8 s) + migas que sueltan las hormigas (5 granos al tocarlas) |
| Muros, tiradores, trampas, área | Fardo/Espantapájaros, Gallina/Panal/Catapulta, Charco/Miel, Aspersor/Ventilador |
| Enemigos con contraestrategia | Cortadora (escudo frontal), Alada (solo gato y abejas), Excavadora (pasa bajo el primer obstáculo), etc. |
| Oleadas con "oleada grande" | Avalanchas: columna de 3–4× hormigas que siguen **un rastro que cruza varios carriles** |
| Habilidades globales con recarga | Poderes de la familia (lluvia, gallo, perro…) |

## 2. Tablero

- **5 carriles × 9 columnas [canon].** Columna 0 junto al granero (izquierda), columna 8 junto al nido (derecha).
- El **granero** queda fuera de la cuadrícula, a la izquierda. El **nido** queda fuera, a la derecha. Las hormigas aparecen en `x = 9.0` (borde del nido) y pierden al cruzar `x < 0` (entran al granero).

### 2.1 Tipos de casilla [canon]

| Casilla | Regla |
|---|---|
| `pasto` (normal) | Construible y transitable. |
| `piedra` | **No se construye.** Las hormigas sí la cruzan **[prov]**. |
| `charco` (natural) | **Frena** a las hormigas. La **lluvia llena los charcos** (los agranda o refuerza; ver §6). Las **Puente** lo cruzan sin frenar. |
| `surco` | **Solo cultivos.** Ver la pregunta abierta Q3. |
| `rastro` | Feromona visible que cruza de un carril a otro. No es un tipo de suelo: es una capa encima de cualquier casilla (ver §4). |

En la ilustración también aparece `Barro` como casilla. Se trata como **variante visual de charco** (mismo efecto: frena) **[prov]**. Ver ADR-016.

## 3. Economía

| Recurso | Origen | Uso |
|---|---|---|
| **Granos** | Molino de viento cada 8 s **[canon]**; recoger migas (+5 granos **[canon]**); granos iniciales del nivel **[prov]** | Comprar objetos |
| **Migas** | Las sueltan las hormigas derrotadas **[canon]** | No son moneda: son un **recolectable** que se convierte en 5 granos al tocarlo. "La defensa activa también paga" **[canon]**. |

- Granos iniciales **[prov]**: 75 (nivel 1), 100 (niveles 2–5).
- Cantidad del molino por ciclo **[prov]**: 25 granos. La hoja solo fija el intervalo (8 s).
- Migas **[prov]**: duran 8 s en el suelo y parpadean los últimos 2 s. Se recogen con tap/clic o pasando el cursor (opción de accesibilidad "recogida automática al pasar").
- **Cosecha** duplica la producción de los molinos durante 15 s **[canon]**.

## 4. Feromonas (mecánica central)

**[canon]** Las hormigas siguen rastros de feromona que cambian de carril. El jugador lee y borra rastros para llevar la columna a donde quiere.

Reglas de diseño (la especificación técnica está en `SYSTEMS_SPECIFICATION.md §7`):

1. Un **rastro** es una secuencia de casillas desde el nido hacia el granero, con **dirección** (hacia el oeste, noroeste o suroeste) e **intensidad** (0–1).
2. Las **obreras dejan rastro** al caminar ("va en fila y deja rastro" **[canon]**). El resto de hormigas lo **sigue**.
3. Los rastros **se evaporan** con el tiempo si nadie los refresca **[prov]**: semivida de 12 s.
4. Al llegar al centro de una casilla, una hormiga mira el rastro de esa casilla. Si el rastro más fuerte apunta a un carril vecino, **cambia de carril** en diagonal al avanzar a la siguiente columna.
5. Sin rastro, la hormiga sigue recta por su carril.
6. Formas de **borrar o modificar** rastros:
   - **Línea de tiza** (objeto, 40): borra la feromona y **desvía la columna al carril vecino** **[canon]**.
   - **Aspersor** (objeto, 100): borra los rastros en su área 3×3 **[canon]**.
   - **Humo del fogón** (poder): borra **todos** los rastros del tablero **[canon]**.
   - **Reina**: **cambia los rastros** (nivel 5, cada 20 s) **[canon]**.
   - **Avalancha**: el director crea un rastro brillante que **cruza varios carriles** **[canon]**.
7. **Visibilidad [canon]:** la feromona es un rastro brillante y punteado, "la pieza más importante de la interfaz". El **Plano del granjero** la muestra como un mapa de calor.

## 5. Obstáculos de granja (defensas)

Costes **[canon]**. Estadísticas numéricas **[prov]** (ver §11).

| Id | Objeto | Coste | Qué hace [canon] | Interpretación técnica |
|---|---|---|---|---|
| `molino_viento` | Molino de viento | 50 | Produce granos cada 8 s: la moneda del juego | Productor. Objetivo prioritario de la Ladrona. |
| `fardo_paja` | Fardo de paja | 25 | Muro barato. Aguanta poco y se quema con el ácido | Muro con tag `inflamable`. |
| `espantapajaros` | Espantapájaros | 75 | Muro fuerte. Asusta a las obreras: retroceden una casilla | Muro + empuje de 1 casilla solo a `obrera` al contacto (recarga por hormiga). |
| `gallina` | Gallina | 100 | Picotea a la hormiga de enfrente. Se come una obrera entera | Cuerpo a cuerpo, alcance 1 hacia el este. El daño mata a una obrera de un picotazo. |
| `panal_abejas` | Panal de abejas | 125 | Dispara abejas por todo su carril | Proyectil teledirigido de carril, alcance infinito. Puede golpear a las Aladas. Tag `inflamable`. |
| `aspersor` | Aspersor | 100 | Moja 3×3 casillas: frena un 40 % y borra rastros | Aura 3×3 centrada: ralentización del 40 % + borrado de feromona por pulsos. |
| `charco_barro` | Charco de barro | 50 | Trampa: las hormigas se atascan 3 s | Trampa de suelo: inmoviliza 3 s a cada hormiga una vez. Las Puente y las Aladas no la activan. |
| `trampa_miel` | Trampa de miel | 75 | Pega a la primera hormiga hasta que otra la rescate | Atrapa a una. Otra hormiga que llega la rescata; entonces la trampa se consume. |
| `catapulta_calabazas` | Catapulta de calabazas | 175 | Tiro en arco, daño en área. Pasa por encima de muros | Proyectil parabólico con área. Ignora el escudo de la Cortadora. |
| `linea_tiza` | Línea de tiza | 40 | Borra la feromona: desvía la columna al carril vecino | Modificador de navegación (ver §4). No bloquea ni recibe daño. |
| `gato_granero` | Gato del granero | 150 | Salta a las hormigas aladas, que esquivan lo demás | Cuerpo a cuerpo con salto, alcance 3 casillas, prioriza Aladas. |
| `ventilador_establo` | Ventilador de establo | 125 | Empuja hacia atrás a todo su carril cada 10 s | Pulso cada 10 s: empuja hacia el este a todas las hormigas del carril. |

**Reglas generales de colocación:**

- Un objeto por casilla. No se construye en `piedra`. En `surco`, ver Q3.
- Las hormigas que tienen delante una defensa con salud se detienen y la **muerden**.
- Retirar un objeto **[prov]**: permitido, sin devolución, mediante la acción `REMOVE_OBJECT` en modo inspección. Ver Q6.
- Mover un objeto ya colocado solo es posible con el poder **Mano de la abuela** **[canon]**.

## 6. Las villanas (hormigas)

Estilo **[canon]**: caricatura, simpáticas y traviesas, nada de miedo. Ojos grandes, mochilas de migas y casco de hoja.

| Id | Hormiga | Cómo juega [canon] | Interpretación técnica |
|---|---|---|---|
| `obrera` | Obrera | La básica. Va en fila y deja rastro | Deposita feromona. Sigue los rastros. Muerde muros. |
| `soldado` | Soldado | Mandíbulas grandes: muerde los muros el doble de rápido | Velocidad de ataque ×2 contra defensas con tag `muro`. |
| `cortadora` | Cortadora | Lleva una hoja como escudo: el daño de frente no le entra; el de arco sí | Inmune a daño con `delivery: frontal`. Recibe `arc` y `area`. |
| `alada` | Alada | Vuela por encima de muros y trampas. Solo la atrapan el gato y las abejas | Capa `air`: ignora bloqueos y trampas. Solo la tocan los ataques con `canHitAir`. |
| `excavadora` | Excavadora | Cava por debajo del primer obstáculo y sale detrás | Al encontrar su **primer** obstáculo, se entierra, avanza bajo él y sale en la casilla siguiente. Después se comporta como una obrera. |
| `acida` | Ácida | Escupe de lejos y quema fardos y panales | Atacante a distancia (alcance 2 casillas **[prov]**). Daño ×3 a tag `inflamable` **[prov]**. |
| `puente` | Puente | Se enganchan unas con otras y cruzan el barro y el agua | Inmune a la ralentización de `charco` y de `charco_barro`. Con 3 o más juntas forman un puente que deja cruzar a las que vienen detrás **[prov]**. |
| `ladrona` | Ladrona | No ataca: corre al molino más cercano y roba granos | Navega por la cuadrícula (puede cambiar de carril sin rastro) hasta el `molino_viento` más cercano. Roba 25 granos **[prov]** y huye hacia el nido. Si muere, suelta lo robado como migas. |
| `reina` | Reina | Jefa del nivel final. Pone obreras y cambia los rastros | Jefe: cada N s pone obreras **[prov]**. **Cada 20 s reescribe los rastros [canon]**. |

## 7. Poderes de la familia

Tiempos de espera **[canon]**.

| Id | Poder | Efecto [canon] | Espera | Interpretación técnica |
|---|---|---|---|---|
| `lluvia` | Lluvia | Todo el tablero un 50 % más lento durante 8 s; llena los charcos | 60 s | Ralentización global del 50 % a las hormigas durante 8 s. Los charcos naturales quedan "llenos" (efecto reforzado) durante la lluvia **[prov]**. |
| `gallo_amanecer` | Gallo al amanecer | Canto que aturde 2 s a todas las hormigas | 45 s | Aturdimiento global de 2 s. |
| `perro_pastor` | Perro pastor | Corre un carril entero y lo despeja | 90 s | Se elige carril. Un barrido de este a oeste empuja hasta el nido o elimina **[prov]** a todas las hormigas que no sean jefas. Ver Q5. |
| `humo_fogon` | Humo del fogón | Borra todos los rastros del tablero | 50 s | Pone toda la feromona a 0. |
| `cosecha` | Cosecha | Los molinos producen el doble durante 15 s | 70 s | Multiplicador ×2 en la producción. |
| `mano_abuela` | Mano de la abuela | Mueve un objeto ya puesto a otra casilla | 30 s | Arrastrar un objeto a una casilla válida y libre. Conserva su salud. |

Los poderes empiezan **[prov]** con la mitad del tiempo de espera ya cumplido.

## 8. Oleadas y avalanchas [canon]

Cada nivel tiene un ritmo de **calma → oleadas → avalancha**. La avalancha es la oleada grande: entre 3 y 4 veces más hormigas, **en columna, siguiendo un rastro que cruza varios carriles**.

- **Aviso:** 5 s antes, la tierra vibra, suena un tambor y el rastro brilla en rojo. Así hay tiempo para usar la tiza o el humo.
- **Media avalancha** a la mitad del nivel y **avalancha final** al cierre. **Se gana cuando el nido queda vacío.**
- **Ritmo justo:** después de cada avalancha vienen 15 s de calma para reconstruir.
- **Director de oleadas:** si el jugador va sobrado, suma alguna Alada o Ladrona. Si va mal, retrasa la siguiente oleada. **No cambia las reglas ni la vida de las hormigas.**

Estructura temporal tipo **[prov]** (nivel de unos 5 min):

```
0:00  Calma inicial (25 s)
0:25  Oleadas 1..k (pequeñas, cada 15–25 s)
~2:30 Aviso (5 s) → Media avalancha → Calma (15 s)
      Oleadas k+1..n (más densas)
~4:40 Aviso (5 s) → Avalancha final
      Nido vacío y sin hormigas vivas → Victoria
```

## 9. Niveles [canon]

| # | Id | Escenario | Avalancha final [canon] | Hormigas nuevas [prov] |
|---|---|---|---|---|
| 1 | `huerto_manana` | Huerto de mañana | 30 obreras en un carril | obrera, soldado |
| 2 | `maizal_mediodia` | Maizal al mediodía | Obreras + soldados; el rastro cruza 2 carriles | cortadora |
| 3 | `tarde_lluvia` | Tarde de lluvia | Puentes sobre los charcos + cortadoras | puente, acida |
| 4 | `establo_noche` | Establo de noche | Aladas + excavadoras; luz de faroles | alada, excavadora, ladrona |
| 5 | `frente_nido` | Frente al nido | La Reina, que cambia los rastros cada 20 s | reina |

Desbloqueo de objetos por nivel **[prov]**:

| Al empezar | Objetos disponibles |
|---|---|
| Nivel 1 | molino, fardo, gallina, línea de tiza · poder: lluvia |
| Nivel 2 | + espantapájaros, panal, charco de barro · poder: gallo |
| Nivel 3 | + aspersor, catapulta · poderes: humo, cosecha |
| Nivel 4 | + gato, trampa de miel, ventilador · poder: perro pastor |
| Nivel 5 | todos · poder: mano de la abuela |

El jugador elige un máximo de **[prov]** 8 objetos y 3 poderes antes de cada nivel (pantalla de selección).

## 10. Victoria, derrota y progresión

- **Victoria [canon]:** el nido queda vacío y no quedan hormigas vivas.
- **Derrota [prov]:** la **salud del granero** llega a 0. El granero tiene 100 puntos. Cada hormiga que entra resta su `granaryDamage` (obrera 10, soldado 15, reina 100). La HUD muestra "salud del granero", por eso se usa salud en vez de derrota instantánea. Ver Q1.
- **Estrellas [prov]:** ★ ganar · ★★ granero por encima del 50 % · ★★★ granero intacto.
- **Récords:** tiempo, granos recogidos, hormigas derrotadas y rastros borrados.
- **Logros [prov]:** p. ej. "Sin muros" (ganar sin fardos ni espantapájaros), "Desvío maestro" (100 hormigas desviadas con tiza) y "Nada se pierde" (recoger todas las migas de un nivel).
- **Dificultades [prov]:** Tranquila / Normal / Tormenta. Cambian el presupuesto de las oleadas y los granos iniciales, **nunca la vida de las hormigas** (coherente con la regla del director).

## 11. Valores provisionales [prov]

| Hormiga | Vida | Velocidad (casillas/s) | Mordisco (daño / s) | Daño al granero | Amenaza (presupuesto) |
|---|---|---|---|---|---|
| obrera | 100 | 0.25 | 10 / 1.0 | 10 | 1 |
| soldado | 180 | 0.22 | 10 / 0.5 contra `muro` | 15 | 2 |
| cortadora | 140 | 0.22 | 10 / 1.0 | 10 | 2 |
| alada | 80 | 0.35 | 8 / 1.0 | 10 | 2 |
| excavadora | 150 | 0.20 | 10 / 1.0 | 10 | 3 |
| acida | 90 | 0.22 | 15 a distancia / 2.0 | 10 | 3 |
| puente | 110 | 0.24 | 10 / 1.0 | 10 | 2 |
| ladrona | 90 | 0.45 | — | 0 | 3 |
| reina | 3000 | 0.08 | 40 / 1.5 | 100 | 40 |

| Defensa | Vida | Ataque | Cadencia |
|---|---|---|---|
| molino_viento | 300 | — (25 granos) | 8 s **[canon]** |
| fardo_paja | 600 | — | — |
| espantapajaros | 2000 | empuje 1 casilla a obreras | 3 s por hormiga |
| gallina | 300 | 100 cuerpo a cuerpo | 2.0 s |
| panal_abejas | 300 | 20 por abeja | 1.5 s |
| aspersor | 300 | −40 % velocidad, borra rastros | pulso 1.0 s |
| charco_barro | — | atasco 3 s **[canon]** | 1 vez por hormiga |
| trampa_miel | — | atrapa a 1 | se consume al rescatarla |
| catapulta_calabazas | 300 | 60 en área (radio 0.6) | 3.0 s |
| linea_tiza | — | borra y desvía | permanente |
| gato_granero | 400 | 80, alcance 3 | 2.5 s |
| ventilador_establo | 400 | empuje de 1.5 casillas | 10 s **[canon]** |

## 12. Contradicciones y preguntas abiertas

El 10-12-2026 el usuario delegó estas decisiones en el criterio del arquitecto: **todas quedan aceptadas** (ADR-025). Siguen siendo datos o parámetros, así que se pueden revisar con un ADR nuevo.

| # | Tema | Problema | Decisión (aceptada) |
|---|---|---|---|
| Q1 | Derrota | La hoja no define qué pasa cuando llega una hormiga, pero la UI pide "salud del granero". | Salud de 100 puntos (§10). |
| Q2 | Charco | Hay un `charco` natural (casilla) y un `charco_barro` (objeto). | Son dos cosas distintas: una es terreno, la otra un objeto trampa. La Puente ignora las dos. |
| Q3 | Surco | "Solo cultivos", pero ningún objeto está marcado como cultivo. | **Resuelta (ADR-038, provisional):** los 5 cultivos nuevos (`planta_*`) llevan la etiqueta `cultivo` y producen ×1,5 en surco. Los objetos canónicos siguen sin poder construirse ahí. |
| Q4 | Abejas y Cortadora | No se sabe si las abejas atacan de frente o en arco. | Frontales: la Cortadora las bloquea. Así la catapulta tiene un papel propio. |
| Q5 | Perro pastor | "Lo despeja" es ambiguo: ¿elimina o empuja? | Empuja hasta el nido a todas las hormigas no jefas del carril (las devuelve a la cola de aparición). Así no se rompe la regla de "nido vacío". |
| Q6 | Retirar objetos | No aparece en el diseño. | Se permite, sin devolución. |
| Q7 | Sprites | La hoja base oficial (`imagenes base de juego de la granja.jpeg`) tiene un dibujo **estático** por elemento, sin fotogramas. | Se usa esa hoja para todo. Animación **procedural** (títere) sin inventar poses (ADR-024). La hoja del "guerrero" queda descartada (ADR-023). |
| Q8 | Ojo de hormiga | Un zoom "desde el nido" durante 2 s quita el control al jugador justo en el aviso. | El aviso dura 5 s y la cámara 2 s. La entrada no se bloquea y se puede desactivar en Ajustes. |
| Q9 | Foto de la victoria | Pide un "plano isométrico", pero las cámaras de Phaser 3 no proyectan en 3D. | Se aproxima con paneo + zoom + rotación leve sobre la vista 2.5D (ADR-012). |
| Q10 | Ejemplo `futbol-camaras-phaser` | La hoja lo cita, pero no está en el repositorio. | La arquitectura de cámaras no depende de él. |
