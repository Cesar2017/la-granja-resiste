import terrain from '../../data/terrain.json';
import balance from '../../data/balance.json';
import inputActions from '../../data/input/input-actions.json';
import inputContexts from '../../data/input/input-contexts.json';
import inputMapping from '../../data/input/keyboard-mapping.json';
import inputPadMapping from '../../data/input/gamepad-mapping.json';
import ants from '../../data/ants.json';
import defenses from '../../data/defenses.json';
import statusEffects from '../../data/status-effects.json';
import projectiles from '../../data/projectiles.json';
import huertoManana from '../../data/levels/huerto_manana.json';
import progression from '../../data/progression.json';
import maizal from '../../data/levels/maizal_mediodia.json';
import tarde from '../../data/levels/tarde_lluvia.json';
import establo from '../../data/levels/establo_noche.json';
import frente from '../../data/levels/frente_nido.json';
import tutorial from '../../data/tutorial.json';
import difficulty from '../../data/difficulty.json';
import achievements from '../../data/achievements.json';
import scenarios from '../../data/scenarios.json';
import abilities from '../../data/abilities.json';
import animations from '../../data/animations.json';
import assetsManifest from '../../data/assets-manifest.json';
import type { RawContent } from './loadContent';

/** JSON empaquetado por Vite (ADR-017). Para el navegador; la herramienta Node lee los archivos con fs. */
export const rawContent: RawContent = { terrain, balance, inputActions, inputContexts, inputMapping, inputPadMapping, ants, defenses, statusEffects, projectiles, abilities, levels: [huertoManana, maizal, tarde, establo, frente], scenarios, progression, tutorial, difficulty, achievements, animations, assetsManifest };
