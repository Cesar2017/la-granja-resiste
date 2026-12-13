/**
 * Margen tras el borde de una casilla donde está una hormiga que la muerde: `lanes.contactOffset` (0,35) más una holgura.
 * Las defensas que reaccionan al contacto (espantapájaros) miran de `col + 1` a `col + 1 + CONTACT_PROBE_REACH`.
 */
export const CONTACT_PROBE_REACH = 0.5;
