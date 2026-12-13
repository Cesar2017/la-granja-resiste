# SPRITE_ANALYSIS — Imágenes base del juego

## 0. Recursos y estado

| Recurso | Ruta | Estado |
|---|---|---|
| **Hoja base oficial** | `C:/Users/HP/Downloads/imagenes base de juego de la granja.jpeg` | ✅ **Oficial** (confirmado por el usuario el 10-12-2026). Se copiará a `assets-src/originals/base/granja_base.jpeg` en la Fase 2 y no se modificará. |
| Hoja "guerrero hormiga" | `C:/Users/HP/Downloads/Hoja de sprites del guerrero hormiga animado.png` | ❌ **Descartada para el reparto** (estilo agresivo, contrario a "nada de miedo"). Se conserva solo como referencia para el soporte futuro de hojas animadas (`type: "frames"`, §6). Su análisis anterior (1536×1024 RGBA, 7 animaciones × 8 fotogramas, alfa sucio) queda en el historial de DECISIONS (ADR-023). No se usa en el juego. |
| **Ciclos de caminata (fiera)** | `assets-src/originals/base/ants-sprints-tipos-feroses.png` | ✅ **Aportada por el usuario (11-12-2026).** Misma estructura (8 × 6) con mirada más agresiva; atlas `ants_walk_fiero` (§10). Aspecto alternativo, no es el de por defecto. |
| **Ciclos de caminata** | `assets-src/originals/base/ants-sprints-tipos.png` | ✅ **Aportada por el usuario (11-12-2026).** PNG RGBA 1536×1024, 8 hormigas × 6 fotogramas (§9). Complementa la hoja base; no la sustituye. |

Todas las cifras de este documento se **midieron** con PIL sobre el archivo. Ningún fotograma se ha inventado.

## 1. Hoja base: datos generales

| Propiedad | Valor medido |
|---|---|
| Formato | JPEG, RGB, sin canal alfa |
| Dimensiones | **1600 × 533 px** |
| Tamaño | 163 551 bytes |
| Fondo | **Plano `#171A21` (23, 26, 33)**. Varianza 0 en la zona vacía (mín = máx en los tres canales) |
| Artefacto de borde | Las filas `y = 0–1` son una línea clara (223, 225, 224 → 99, 101, 100). Hay que excluirlas |
| Organización | Rejilla de **4 filas**. Paso vertical de ≈ 134 px y paso horizontal de ≈ 134–135 px. Celdas útiles de ≈ 124 × 124 px |
| Personajes y elementos | **31 sprites estáticos** (12 objetos, 9 hormigas, 6 poderes, 4 elementos de escenario y familia) |
| Animación | **Ninguna.** Un solo dibujo por elemento; no hay fotogramas de movimiento |
| Estilo | Caricatura cálida, contorno negro grueso, ojos grandes. **Coincide con la dirección de arte de la hoja de diseño** |

## 2. Inventario con cajas medidas

Caja = `(x, y, ancho, alto)` de los píxeles que difieren del fondo (distancia L1 > 40), con huecos < 6 px fusionados.

### Fila 0 — Obstáculos de granja (bandas `y 7–130`)

| # | Id | Caja | Orientación y notas |
|---|---|---|---|
| 0 | `molino_viento` | (23, 7, 86, 124) | Incluye un saco al pie y pasto |
| 1 | `fardo_paja` | (140, 20, 122, 97) | |
| 2 | `espantapajaros` | (286, 7, 98, 124) | Frontal |
| 3 | `gallina` | (415, 7, 110, 123) | Mira a la **derecha** (hacia el nido) ✔ |
| 4 | `panal_abejas` | (551, 13, 116, 109) | Colmena de madera con dos abejas pequeñas incluidas |
| 5 | `aspersor` | (686, 7, 105, 123) | Chorro hacia la derecha |
| 6 | `charco_barro` | (812, 36, 122, 65) | Plano (objeto de suelo) |
| 7 | `trampa_miel` | (946, 21, 123, 95) | Tarro volcado con miel |
| 8 | `catapulta_calabazas` | (1080, 14, 123, 108) | Calabaza cargada |
| 9 | `linea_tiza` | (1214, 37, 124, 64) | Tiza + línea blanca en el suelo |
| 10 | `gato_granero` | (1349, 28, 123, 82) | Agazapado, mira a la derecha ✔ |
| 11 | `ventilador_establo` | (1486, 7, 78, 123) | Mira a la derecha ✔ |

### Fila 1 — Hormigas (`y 141–264`)

| # | Id | Caja | Rasgo distintivo [canon de estilo] |
|---|---|---|---|
| 0 | `obrera` | (7, 141, 121, 123) | Carga una bola de miga ("mochila de migas") |
| 1 | `soldado` | (140, 142, 123, 122) | Casco marrón, mandíbulas |
| 2 | `cortadora` | (280, 141, 112, 123) | Hoja verde como escudo, delante |
| 3 | `alada` | (408, 143, 124, 121) | Alas grandes translúcidas, **gris azulado claro** (atención en la limpieza) |
| 4 | `excavadora` | (543, 157, 122, 91) | Casco de minero, pala, montón de tierra |
| 5 | `acida` | (676, 150, 124, 105) | Gota verde y abdomen verde |
| 6 | `puente` | (812, 170, 122, 68) | **Dos** hormigas enganchadas (un solo sprite) |
| 7 | `ladrona` | (947, 142, 121, 122) | Antifaz y saco de granos |
| 8 | `reina` | (1084, 141, 116, 123) | Corona dorada |

Las hormigas tienen la **cabeza a la izquierda**: ya miran hacia el granero. **No necesitan `flipX`** al avanzar. Sí lo necesitan al huir (la ladrona con el botín) y al ser empujadas, si se quiere girarlas.

### Fila 2 — Poderes (`y 275–398`), botones ya enmarcados

| # | Id | Caja | Marco y contenido |
|---|---|---|---|
| 0 | `lluvia` | (4, 275, 124, 123) | Celeste: nube con gotas |
| 1 | `gallo_amanecer` | (140, 276, 119, 122) | Naranja: gallo cantando |
| 2 | `perro_pastor` | (273, 275, 124, 123) | Verde: animal blanco corriendo. **Parece una oveja** (aviso de legibilidad, §6) |
| 3 | `humo_fogon` | (409, 276, 121, 123) | Marrón: fogata con humo |
| 4 | `cosecha` | (544, 277, 119, 121) | Dorado: cesta de maíz |
| 5 | `mano_abuela` | (678, 275, 121, 124) | Rojo: mano con fardo |

Ya tienen marco, esquinas redondeadas y sombra: se usan **tal cual** como botones de la AbilityBar. El estado de recarga se dibuja encima (máscara radial).

### Fila 3 — Escenario y familia (`y 409–532`)

| # | Id | Caja | Uso |
|---|---|---|---|
| 0 | `granero` | (5, 419, 123, 106) | Extremo izquierdo del tablero |
| 1 | `nido` | (139, 429, 123, 85) | Extremo derecho del tablero (montículo con boca) |
| 2 | `grano` | (291, 410, 88, 123) | Icono de moneda (GrainCounter) y base visual de las migas |
| 3 | `familia` | (415, 409, 109, 124) | Abuela + niño: menús, victoria, tutorial |

⚠ Los sprites `grano` y `familia` llegan hasta `y = 532`, la **última fila de la imagen**. Es posible que estén **recortados 1 px por abajo**. Al extraerlos se rellena el borde inferior (no se inventa contenido; se marca `edgeClipped: true` en el manifiesto).

## 3. Calidad de bordes y fondo (mediciones)

| Medición | Resultado | Implicación |
|---|---|---|
| Color del contorno | Casi negro: la suma RGB mínima del primer plano va de **0 a 15** en casi todos los sprites (el fondo suma 82) | El contorno es **más oscuro que el fondo** |
| Píxeles de "anillo" (distancia L1 1–40 al fondo) alrededor de cada sprite | 1 700 – 5 600 por sprite | Antialias + ruido JPEG. Esa franja **mezcla contorno negro con el fondo**: si se elimina por umbral, desaparecen el borde suave y **las antenas** (trazos finos negros) |
| Píxeles oscuros de primer plano (L1 41–90) | 370 – 2 100 por sprite | Partes de contorno y antena difíciles de distinguir del fondo |
| Muestra en las antenas de la obrera (y = 150) | Valores como (25,26,21), (39,20,24), (37,18,1) junto a fondo (23,26,33) | **Antenas a 1–20 de distancia del fondo**: caso crítico |
| Alas de la alada | Gris azulado claro, semitransparente en el dibujo | No hay riesgo de confundirlas con el fondo oscuro, pero el fondo **se ve a través** en el JPG: hay que desmezclarlo (ver §4, paso 4) |
| Poderes | Marcos con sombra exterior oscura | La sombra se conserva como alfa parcial |

**Conclusión:** un croma por umbral global **no sirve** (se come los contornos y las antenas). La técnica correcta aprovecha que el fondo es **perfectamente plano y está conectado al borde de cada celda**.

## 4. Pipeline de extracción (Fase 2)

Herramienta: `tools/sprites/extract-sheet.ts` (Node + sharp, ADR-009). Manifiesto: `assets-src/manifests/sprite-sources.json`.

1. **Recorte por caja medida** (§2) + margen de 4 px (sin salir de la celda de la rejilla). Se excluyen las filas `y 0–1`.
2. **Relleno por inundación desde el borde de la caja** con tolerancia estricta (L1 ≤ 12 respecto a `#171A21`) → **fondo seguro** (alfa 0). Solo se elimina el fondo **conectado** con el exterior. Así los huecos interiores (entre las patas, dentro del asa de la miel) se quitan solo si conectan con el exterior; los demás se revisan con el paso 3.
3. **Huecos interiores** del color exacto del fondo y área > 20 px → también alfa 0 (son fondo encerrado, p. ej. entre las patas).
4. **Franja de transición** (píxeles a ≤ 3 px del fondo seguro y que no son fondo): **desmezclado** con el fondo conocido. Para cada píxel `C` se toma el color de primer plano `F` del vecino interior más cercano (normalmente el contorno negro) y se resuelve `C = α·F + (1-α)·BG` → `α = |C − BG| / |F − BG|` (limitado a 0..1). Después se corrige el color: `F' = (C − (1−α)·BG) / α`. Así se conservan las antenas finas con un alfa parcial correcto y **sin halo azulado**.
5. **Protección de estructuras finas:** los componentes conexos alargados (relación de aspecto > 4, grosor ≤ 3 px) unidos al cuerpo nunca bajan de α = 0.35. Esto cubre antenas, patas y la línea de tiza.
6. **Limpieza de ruido JPEG** solo en la máscara alfa (mediana 3×3 en la franja de transición), nunca en el color.
7. **Sangrado de color** bajo α = 0 (el color del borde más cercano) para evitar halos al escalar.
8. **Control de calidad automático** por sprite: (a) recuento de píxeles con α > 0.5 dentro del 20 % superior de cada hormiga (las antenas) frente a la estimación por contorno → error si se pierde > 10 %; (b) ningún píxel con α > 0 de color ≈ fondo puro; (c) vista previa sobre pasto verde y sobre blanco en `reports/sprites/`.
9. **Normalización:** cada sprite se centra en una celda de **128 × 128** con **pivote en la base** (`pivotY` = fila opaca más baja / 128, ajustado por tipo: suelo para hormigas y objetos, centro para los botones de poder). Escalas de salida: 1.0 (UI) y 0.6 (tablero).
10. **Atlas:** `public/assets/atlases/granja_base.png` + `.json` (formato JSON Hash de Phaser), con fotogramas `obj/<id>`, `ant/<id>`, `ui/power/<id>`, `scene/<id>`.

Manifiesto (extracto):

```json
{
  "id": "granja_base",
  "source": "assets-src/originals/base/granja_base.jpeg",
  "sha256": "<Fase 2>",
  "background": { "mode": "flat-flood", "color": "#171A21", "tolerance": 12, "unmixBand": 3, "protectThin": true },
  "excludeRows": [0, 1],
  "sprites": [
    { "frame": "obj/molino_viento", "box": [23, 7, 86, 124], "pivot": "ground" },
    { "frame": "ant/obrera",        "box": [7, 141, 121, 123], "pivot": "ground", "facing": "left" },
    { "frame": "ui/power/lluvia",   "box": [4, 275, 124, 123], "pivot": "center" },
    { "frame": "scene/familia",     "box": [415, 409, 109, 124], "pivot": "ground", "edgeClipped": true }
  ]
}
```

## 5. Animación: procedural sobre sprites estáticos (ADR-024)

La hoja **no tiene fotogramas**. No se inventan. Se anima con **transformaciones de títere** (tweens de Phaser sobre posición, escala, rotación y tinte) definidas en `animations.json`. No se pintan poses nuevas.

| Estado lógico | Animación procedural |
|---|---|
| `walking` | Balanceo vertical de 2–3 px a 4–6 Hz + inclinación de ±3° (bob & tilt), velocidad proporcional a la de movimiento |
| `changingLane` | El mismo balanceo + rotación de ±8° hacia el carril destino |
| `attacking` | Embestida corta: avance de 6 px y retorno + aplastar y estirar (squash 0.9/1.1) al ritmo del mordisco |
| `stunned` | Balanceo lento de rotación + icono de estrellas |
| `stuck` | Temblor horizontal de 1 px + partículas de barro o miel |
| `slowed` | Ritmo de balanceo × `speedMul` + tinte azulado (agua) |
| `flying` (alada) | Desfase vertical de 18 px + flotación senoidal + sombra en el suelo |
| `burrowing` (excavadora) | Sprite hundido (máscara por debajo del suelo) + montículo de tierra (FX) |
| `fleeing` (ladrona) | `flipX` + balanceo rápido |
| `dying` | Vuelco de 90°, fundido y salto a una **miga** (grano pequeño) |
| `hit` | Destello blanco de 80 ms |
| Defensas en reposo | Molino: aspas como sub-sprite **solo si** se separan en una versión futura; mientras tanto, un balanceo suave. Gallina: picoteo = inclinación de 15°. Ventilador: vibración en el pulso. Catapulta: retroceso al disparar |
| Poderes | Pulso de escala al estar listos; máscara radial durante la recarga |

Ventajas: cuesta 0 de arte adicional, es coherente con el estilo plano y es barato (tweens, sin texturas extra).
Futuro: si llegan hojas animadas por tipo, `animations.json` admite clips de fotogramas (§6) **y** el `AnimationController` escoge el clip de fotogramas antes que el procedural.

## 6. Sistema de animación extensible

```json
{
  "characters": {
    "ant_obrera": { "atlas": "granja_base", "frame": "ant/obrera", "facing": "left", "pivot": [0.5, 0.95],
      "clips": {
        "walk":   { "type": "procedural", "preset": "bob_tilt", "params": { "amp": 2.5, "hz": 5, "tilt": 3 } },
        "attack": { "type": "procedural", "preset": "lunge", "params": { "dist": 6, "squash": 0.9 } },
        "idle":   { "type": "procedural", "preset": "breathe", "params": { "amp": 0.03, "hz": 1 } }
      },
      "fallback": "idle" }
  },
  "stateClips": { "obrera": { "character": "ant_obrera",
    "stateClips": { "walking": "walk", "attacking": "attack", "stunned": "idle" } } }
}
```

- `type: "procedural"` → `ProceduralAnimator` (presets registrados por id: `bob_tilt`, `lunge`, `breathe`, `shake`, `float`, `topple`, `peck`, `recoil`).
- `type: "frames"` → `this.anims` de Phaser (para hojas animadas futuras: prefijo, inicio, fin y fps).
- Añadir un personaje = recorte en el manifiesto + entrada en `animations.json`. **No se toca código.**

## 7. Elementos que la hoja no incluye (a producir en el código o en arte futuro)

| Elemento | Solución en v1 |
|---|---|
| Losetas de terreno (pasto, piedra, charco, surco, barro) | Dibujadas con `Graphics` o texturas generadas en `Preload` (paleta de la dirección de arte) |
| Fondos de los 5 escenarios | Degradados + formas simples por escenario en v1; ilustraciones en el futuro |
| Rastro de feromona | `PheromoneView` procedural (punteado brillante) [canon: la pieza más importante de la UI] |
| Proyectiles (abeja, calabaza, ácido) | Abeja: recorte pequeño de las abejas del panal (están dentro de su caja, ≈ 10 px) o un círculo amarillo con alas dibujado. Calabaza: recorte escalado de la catapulta. Ácido: gota verde procedural |
| Miga | Sprite `grano` a escala 0.25 con tono más oscuro |
| Efectos (estrellas, barro, agua, humo) | Partículas de Phaser con texturas generadas |
| Perro pastor en el tablero | Recorte del icono del poder (sin marco) para el barrido |

## 8. Observaciones de legibilidad (para arte futuro)

1. El icono de **perro pastor** parece una **oveja**. Funciona como botón, pero conviene un perro reconocible en una versión futura.
2. **Puente** es un único sprite de dos hormigas. En juego representa a **una** unidad; el puente formado por varias (`Bridging`) se compone visualmente con varias instancias.
3. Las abejas del panal miden unos 10 px: no sirven como proyectil a escala 1. Se usa una versión dibujada.
4. Los sprites son de ≈ 124 px. En el tablero (casillas de ≈ 120 px en la vista lateral) se usan a escala 0.6 para que quepan varias hormigas por casilla.

## 9. Hoja de ciclos de caminata (`ants-sprints-tipos.png`)

Medido sobre el archivo (sha256 `2cbb2177…c3c06`): PNG RGBA **1536 × 1024**, rejilla de **8 filas × 6 columnas** (cabida de 7: la séptima está vacía). Cada fila es una hormiga y cada columna un fotograma de caminata; las hormigas miran a la **izquierda**, igual que en la hoja base.

Filas, de arriba abajo: `obrera`, `soldado` (casco marrón), `cortadora` (hoja), `alada` (alas), `excavadora` (casco con linterna), `acida` (abdomen verde), `ladrona` (antifaz y saco), `reina` (corona). **No hay `puente`.**

- Columnas (borde izquierdo del dibujo, α ≥ 128): `77, 300, 522, 751, 977, 1201`. Filas (borde superior): `6, 138, 266, 383, 522, 649, 774, 897`.
- Alfa "sucio": el PNG tiene un **resplandor de alfa bajo** (halo rojizo y, en la alada, blanco-azulado) alrededor de los dibujos; ≈ 1 M de píxeles transparentes con color. Se corta con `alphaCutoff = 40` y se reescala la rampa `(α − 40)/215`. Cada ventana también ignora las filas de la hormiga siguiente (`yLimit`): las puntas de las alas de la alada invaden la fila de arriba.
- Estilo: contorno negro grueso, **ojos más grandes y sin sonrisa** que la hoja base (otra mano o versión); cuerpo ≈ 168 px, 1.4× el de la hoja base. Se escala **0.72** al extraer para igualar el tamaño.
- Resultado: atlas `public/assets/atlases/ants_walk.{png,json}` (828 × 832, celda 138 × 104, pivote común por hormiga que conserva el registro entre fotogramas). Clips `walk_frames` (10 fps, en bucle) en `animations.json`.
- **Decisión del usuario (11-12-2026):** el tablero usa estos ciclos (`walking`, `slowed` y `changingLane` → `walk_frames`, salvo la alada, que sigue con `fly`). La `puente` no tiene ciclo y conserva el sprite oficial + `bob_tilt` (ADR-029).

## 10. Hoja de ciclos «fiera» (`ants-sprints-tipos-feroses.png`)

Medido sobre el archivo (sha256 `0a888ac8…d44f1`): PNG RGBA **1536 × 1024**, también **8 filas × 6 columnas** en el mismo orden que §9 (obrera, soldado, cortadora, alada, excavadora, ácida, ladrona, reina; **sin `puente`**). Cejas fruncidas y boca abierta (mirada agresiva); la cortadora lleva sombrero **y** hoja, la ácida un caparazón con púas y la reina una capa real. Mismo alfa «sucio» (resplandor de α bajo).

- **No cabe en una rejilla fija:** los dibujos ocupan ≈ 242 × 125 px y las filas **se tocan** (3 px entre hormigas y cajas que se solapan en vertical 4 px), así que una ventana por fila recortaría patas o antenas. La herramienta usa `layout: "components"` (ADR-029): componentes conexos con α ≥ 200 (48 de más de 1500 px²), ordenados en 8 filas × 6 columnas por centro; el resplandor (α 41–199) se reparte entre las hormigas a ≤ 4 px del cuerpo, y cada fotograma conserva su posición relativa dentro de una ventana común de la hoja (el balanceo entre fotogramas se mantiene). Margen 16 px.
- Se escala **0.53** (la obrera mide 225 px frente a los 165 px de §9; 0.72 × 165 / 225 ≈ 0.53) para que ambas versiones midan lo mismo en el tablero.
- Resultado: `public/assets/atlases/ants_walk_fiero.{png,json}` (870 × 752, celda 145 × 94), fotogramas `antwalkfiero/<id>/00..05`, clip `walk_fiero` en las 8 hormigas con ciclo. Se elige con `?walk=fiero`; en la galería (pestaña Caminata) aparece como tercera fila.
- **Por qué no es el aspecto por defecto:** el estilo del juego es «caricatura cálida, simpática y traviesa, nada de miedo» (SKILL §1). La versión fiera queda como alternativa (p. ej. para hormigas de élite, oleadas finales o un modo de dificultad) y se decide con el usuario.

## 11. Hoja de cultivos (`plantas-sprite-cultivos-semillas.png`)

PNG 1536 × 1024 con fondo oscuro `#0f141a`, rejilla **6 × 6**: filas 0–4 = trigo, maíz, frijol, cebada, margarita (4 fotogramas de reposo y 2 de «producir»); fila 5 = semilla dorada en 6 posiciones de ascenso. Manifiesto: `assets-src/manifests/plant-sheet.json`; herramienta `tools/sprites/plantSheet.ts` (relleno del fondo desde el borde, resplandor dorado a alfa translúcido solo en las zonas configuradas). Resultado: atlas `plantas_cultivos` con `planta/<id>/00..05` (pivote suelo) y `semilla/vuelo/00..05` (pivote centro). Se dibujan a `boardScale` 0,4. Límite conocido: la boca abierta de algunos fotogramas queda algo apagada.

> **Actualización:** las tres hojas se sustituyeron por PNG RGBA del mismo tamaño (`.png`); se usan con `background.native: true` (alfa tal cual, ADR-040). Lo que sigue describe el JPEG original.

## 12. Hojas de plantas JPEG (`semillas-ataque-distacia`, `semillas-ataque-insitu-`, `semillas-defenza`)

Las tres miden **1344 × 756** (JPEG RGB, fondo `#15181d` con ruido de ±8), rejilla de **10 columnas** y 5, 5 y 4 filas. Manifiestos `assets-src/manifests/plant-sheet-{distancia,insitu,defensa}.json`, herramienta `tools/sprites/plantSheet.ts` (misma que §11, con `centerCols` para anclar el proyectil por el centro y `holeMin` para quitar huecos cerrados como el que queda entre dos cerezas).

- **Distancia** (guisante, bellota, chile, cereza, miel): col. 0–1 reposo, 2–6 disparo, 7 mordida por hormigas, 8 desgastada, **9 proyectil**.
- **En el sitio:** carnívora (0–1 reposo, 2 ve la hormiga, 3–4 muerde y mastica, 5–7 digiere, 8–9 desgastada); cactus (0–1 reposo, 2–5 púas, 6–7 cansado, 8–9 desgastado); tomate, patata y diente de león (0–1 reposo, 2–6 mecha, 7–8 explosión, 9 restos).
- **Defensa** (calabaza, batata, repollo, yuca): 0–1 reposo y 2–8 desgaste progresivo; 9 restos.
- Atlas `plantas_distancia`, `plantas_insitu`, `plantas_defensa`; nombres `planta/<fila>/NN`. Limitación: el JPEG deja un halo oscuro leve alrededor de las llamas y del diente de león; se arreglaría con PNG con alfa.
