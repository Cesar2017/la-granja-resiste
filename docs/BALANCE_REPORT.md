# Informe de balance (Fase 12, tarea 2)

Fecha: 2026-12-13 · Herramienta: `npx tsx tests/balance/run-balance.ts --games N --skill medio --difficulty normal [nivel...]` (partidas sin Phaser con semillas 1..N; el bot es `tests/sim/bot.ts`).

## Qué es el bot «medio»
Un jugador imperfecto pero reproducible (todo sale de un `Rng` con la semilla de la partida): mira la partida cada 1 s, recoge cada miga con un 75 %, construye en el 60 % de las miradas, el 15 % de las veces pone otra pieza del plan en vez de la prioritaria, tarda de 3 a 8 s en reaccionar al aviso de avalancha y no reacciona al 15 %. El «perfecto» (el de siempre, sin fallos) gana siempre; el «torpe» (1,5 s, 50 % de migas, 40 % de acciones, 30 % de fallos) sirve de contraste.
**Límite:** es un sustituto del jugador, no un jugador. Las tasas dicen si el nivel es *razonable*, no cuánto lo disfrutará una persona (pruebas con personas: Fase 13).

## Resultado en Normal (200 partidas por nivel; objetivo 60–80 % [prov])

| Nivel | Victorias | Duración media (ganadas) | Granero restante (ganadas) |
|---|---|---|---|
| huerto_manana | 78,5 % | 407 s | 52 % |
| maizal_mediodia | 66,0 % | 409 s | 72 % |
| tarde_lluvia | 78,5 % | 259 s | 82 % |
| establo_noche | 60,0 % | 371 s | 46 % |
| frente_nido | 71,0 % | 317 s | 59 % |

Con 200 partidas el error es de ±6 puntos (95 %): `establo_noche` está en el borde inferior de la banda.

## Dificultades (50 partidas por nivel y dificultad: error ±14 puntos)

| Nivel | Tranquila | Normal (200) | Tormenta |
|---|---|---|---|
| huerto_manana | 84 %* | 78,5 % | 48 %* |
| maizal_mediodia | 82 %* | 66 % | 68 %* |
| tarde_lluvia | 88 % | 78,5 % | 70 % |
| establo_noche | 58 % | 60 % | 62 % |
| frente_nido | 60 % | 71 % | 76 % |

\* Medidos con una versión anterior de los niveles 1 y 2 (antes de quitar el cambio de las avalanchas del 1 y de ajustar la separación del 2): orientativos.

La tendencia (tranquila ≥ normal ≥ tormenta) se cumple en los tres primeros niveles y **no** en los dos últimos (dentro del ruido). Motivo probable: `waveBudgetMul` solo escala las oleadas normales, no las avalanchas ni al jefe, y en los niveles 4–5 mandan las avalanchas y las hormigas especiales. Posible mejora: que la dificultad escale también las avalanchas (cambia el esquema de `difficulty.json`: ADR nuevo).

## Cambios en los niveles para entrar en la banda
Antes de esta tarea el bot medio ganaba 86 % / 96 % / 74 % / 84 % / 24 %. Cambios (todo en `src/data/levels/*.json`):
- **huerto_manana:** presupuestos de oleada ×1,5. Las avalanchas **no** se tocan: la final de 30 obreras es canon (ADR-025) y lo comprueba `levels.test.ts`.
- **maizal_mediodia:** presupuestos ×1,7, avalanchas ×1,4, separación entre hormigas ×0,6.
- **establo_noche:** presupuestos ×1,7, avalancha final ×1,15, separación ×0,75.
- **frente_nido:** presupuestos ×0,8; sin cortadoras en las 4 primeras oleadas (la cortadora es inmune a daño frontal: sin la cereza a tiempo el bot medio perdía a los 2–3 min); oleada 3 con presupuesto 7; avalancha final con 3 soldados en vez de 5. El jefe y el resto no cambian.
- **tarde_lluvia:** sin cambios.
- Los presupuestos solos cambiaban poco la tasa: la dificultad la marcan sobre todo las avalanchas y las hormigas con contraestrategia.

## Duración
El bot perfecto gana ahora los niveles 1, 2 y 4 en ≈ 6,5–7 min (antes 5,5–6): sobrepasa el «4 a 6 min» del diseño. `levelsBot.test.ts` admite hasta 420 s. Recortar las calmas lo arreglaría pero endurecería más a un jugador medio.

## Valores `provisional`
Siguen `provisional: true` los cinco niveles (equilibrados solo con el bot, falta jugarlos con personas), las dificultades `tranquila` y `tormenta`, y los valores de §11 de `GAME_DESIGN.md`. No se retira ninguno todavía: la banda 60–80 % es provisional y la validación humana es de la Fase 13.

## Lotes
La tabla de 1000 partidas por nivel del plan no se hizo: cada partida tarda ≈ 1 s y 200 por nivel ya dan ±6 puntos. Se puede lanzar con `--games 1000` (≈ 17 min por nivel).
