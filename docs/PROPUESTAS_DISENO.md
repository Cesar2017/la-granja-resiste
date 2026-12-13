# PROPUESTAS_DISENO — mejoras sobre el canon para que las decida el equipo

El canon (costes, esperas, reglas de la hoja de diseño) **no se cambia sin ADR**. Este documento recoge mejoras que se detectaron al implementar; cada una dice qué hay hoy, qué se propone y qué costaría. Estado: **✅ implementada (provisional)**, **❓ pendiente de decisión**.

## P1 · Familia de cultivos que dan semillas ✅ (ADR-038)

Hoja del usuario `assets-src/originals/base/plantas-sprite-cultivos-semillas.png` (6×6): 5 plantas (trigo, maíz, frijol, cebada, margarita) con 4 fotogramas de reposo y 2 de «producir», y una fila de la **semilla dorada** en 6 posiciones que sube hacia el granero.

| Objeto | Coste | Vida | Efecto | Estado |
|---|---|---|---|---|
| `planta_trigo` | 25 | 100 | +10 granos / 5 s | provisional |
| `planta_cebada` | 40 | 150 | +15 granos / 6 s | provisional |
| `planta_margarita` | 50 | 250 | +25 granos / 8 s | provisional |
| `planta_maiz` | 100 | 500 | +50 granos / 10 s | provisional |
| `planta_frijol` | 100 | 200 | dispara semillas (carril, cadencia 0,8 s) | provisional |

- Todas llevan la etiqueta `cultivo`, por lo que **son los únicos objetos que se pueden construir en `surco`** (responde Q3) y allí producen **×1,5** (`furrowBonus`, parámetro de datos).
- Tasa por segundo equivalente: trigo 2,0 · cebada 2,5 · margarita 3,1 · maíz 5,0 (el molino canónico da 6,25/s con 50 granos). Los cultivos son una **segunda economía más barata y frágil**; hay que balancearla con el bot (hoy el nivel 1 se gana igual).
- Cada vez que una planta produce, una semilla dorada vuela ~0,9 s hasta el contador de granos del HUD (la lógica abona los granos al producir; el vuelo es solo visual).
- **Decisión que necesita el equipo:** el nivel 1 ofrece ahora 9 objetos (los 4 canónicos + 5 cultivos) en vez de los 4 de la hoja. Opciones: (a) dejarlo así para pruebas; (b) volver a 4 en el nivel 1 y desbloquear los cultivos desde el nivel 2; (c) quitar molino y usar solo cultivos. Recomendación: **(b)**, cuando exista la selección de objetos (Fase 10).

## P2 · Alcance de la gallina ❓

Hoy la gallina (rango 1) solo alcanza a la hormiga que la **muerde**; con un fardo delante se queda sin objetivo (canon, ADR-035). Opciones:
1. **Mantener el canon** (la gallina va delante; es una decisión de colocación).
2. Medir el alcance desde el borde delantero de la casilla (llega a la casilla siguiente).
3. Rango 2 solo para la gallina. Cambia el coste efectivo y obliga a revisar el bot.
Recomendación: opción 1 y ofrecer **frijol** como defensa a distancia (ya existe).

## P3 · Mejoras visuales menores ❓

- Fotogramas de «producir» con la boca ligeramente apagada en algunos cuadros (resplandor dorado sobre fondo oscuro recortado). Se arregla repasando la hoja.
- Las plantas solo tienen pivote de suelo; falta un fotograma de «golpeada» y otro de «muerta» (hoy se usa el tinte genérico).
- Proyectil del frijol: aún sin sprite propio (usa el genérico).
- La semilla vuela al contador del HUD y no al granero del tablero (a la izquierda); se puede cambiar el destino en `SeedFlight` si se prefiere.

## P4 · Interfaz ✅ (ADR-039)

- **Resuelta:** el jugador elige **7** plantas en una pantalla previa (`LoadoutScene`, entre «Jugar» y la partida); la barra solo lleva esas 7 en el orden elegido (teclas 1–7) y la barra de poderes queda a la derecha. La selección se recuerda entre partidas.
- Mejoras posibles (no hechas): arrastrar para reordenar; botón «Sugerida»; filtros por familia (distancia / en el sitio / muros / economía); mostrar el contador de granos inicial; que `loadoutSize` suba o baje con la dificultad del nivel; teclado y mando en la pantalla de selección (hoy ratón/táctil y Enter para empezar).

## P5 · Plantas por familias (hojas de distancia, en el sitio y defensa) ✅ (ADR-039)

| Familia | Objeto | Coste | Vida | Armadura | Efecto (provisional) |
|---|---|---|---|---|---|
| Distancia | `planta_guisante` | 100 | 200 | – | guisante 18 de daño cada 1,5 s |
| Distancia | `planta_bellota` | 125 | 250 | – | bellota 45 (contundente) cada 3,5 s |
| Distancia | `planta_chile` | 150 | 160 | – | 14 + fuego 5/s durante 4 s, cada 1,8 s |
| Distancia | `planta_cereza` | 125 | 120 | – | parábola 3×3 (35) cada 3 s, no alcanza a menos de 1,5 casillas |
| Distancia | `planta_flor_miel` | 100 | 150 | – | miel: 6 de daño y ralentiza 4 s, cada 2 s |
| En el sitio | `planta_carnivora` | 125 | 250 | – | se come a la hormiga que llega (400) y tarda 20 s en digerir |
| En el sitio | `planta_cactus` | 100 | 450 | 2 | devuelve 8 de daño por segundo a quien lo muerde |
| En el sitio | `planta_tomate_bomba` | 125 | 70 | – | explota 3×3 (220 de fuego) al llegar la hormiga; se gasta |
| En el sitio | `planta_patata_mina` | 75 | – | – | se arma en 10 s, explota bajo la primera hormiga (350); no bloquea |
| En el sitio | `planta_diente_leon` | 75 | 80 | – | esporas: ralentiza el área 3×5 (8 s), borra rastros; se gasta |
| Muro | `muro_calabaza` | 50 | 700 | 3 | 7 de daño por mordida de obrera |
| Muro | `muro_batata` | 75 | 900 | 4 | 6 por mordida |
| Muro | `muro_repollo` | 75 | 500 | 6 | 4 por mordida: la más resistente a obreras |
| Muro | `muro_yuca` | 125 | 1200 | 5 | 5 por mordida: la que más aguanta |

Tiempo para que una obrera (10 de daño por mordida) se coma cada muro: fardo canónico 60 s · calabaza 100 s · repollo 125 s · batata 150 s · yuca 240 s. El soldado (20 por mordida a muros) tarda mucho menos: la armadura plana protege menos contra golpes grandes.

**Para decidir:**
- **(Decidido, ADR-040: frijol de disparo doble, fuera del nivel 1)** ~~Frijol y guisante son casi iguales~~ (lanzasemillas por el carril). Recomendación: dejar el guisante como el básico y convertir el frijol en otra cosa (p. ej. dos disparos seguidos) o retirarlo del nivel 1.
- **(Decidido, ADR-040: porcentaje)** ~~Armadura plana frente a porcentaje:~~ con plana, las hormigas que muerden fuerte (soldado, cortadora) ignoran casi toda la armadura. Alternativa: `resist` por tipo (ya soportado por el combate) en lugar de plana.
- **Carnívora:** hoy mata también a un soldado de un bocado. Con la Reina y los jefes (Fase 8, tarea 3) habrá que decir que no come jefes.
- **Patata mina sin vida:** no se puede dañar ni bloquea. Si se quiere que las hormigas la muerdan, darle vida y `blocks` (pero entonces no «sorprende»).
- **Qué hormigas se ven afectadas:** la explosión y las esporas son daño de `area` (ignoran el escudo frontal de la futura cortadora); el cactus y la carnívora son `melee` (la cortadora los ignoraría).

## P6 · Pantalla de selección ✅ (ADR-039)
Ver P4. Detalle de comportamiento: sin selección guardada se muestran 0 elegidas; si se pulsa «¡A plantar!» sin elegir se avisa. La partida de pruebas (`?test=1`) salta la pantalla salvo con `&pick=1`.

## P7 · Arte de las hojas nuevas ❓
- Halos oscuros leves en las llamas/explosiones y alrededor del diente de león sin brotar (JPEG sobre fondo oscuro). Se arreglaría con PNG con transparencia real.
- Los fotogramas 2–6 de las plantas de un solo uso se reproducen como «mecha» en bucle; con tiempos distintos por planta se vería más natural.
- Los restos (último fotograma) se ven 0,9 s y se desvanecen; el muro destruido deja el montón de hormigas comiéndolo.
- Los proyectiles usan el sprite de la última columna a escala 0,45 sin rotación ni estela animada.
