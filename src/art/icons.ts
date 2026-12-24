// Code-drawn UI icons (inline SVG, no image files).
// Atlantis-tech steampunk pass: Vale brass/teal-crystal/gold-ley on iron/slate
// hulls, Gloam copper/rust/ember spikes, parchment highlights. Violet: none
// here (drain elites only, in overlay). Shape-first, readable at phone size.
// Same keys, same 24x24 viewBox (brand 36x36), inline SVG only.
// Drop-in replacement for src/ui/icons.ts — same iconSvg()/BRAND_MARK exports,
// all 42 previous icons redrawn (extractor2 included), the previously missing
// IconKind 'move' added (43 total), plus WARDEN_ICONS, TIER_PIPS, ICON_META.
const INK = '#12241c';
const HULL = '#333b42';       /* iron */
const HULL2 = '#46545a';      /* slate */
const STEEL = '#c9c2a8';      /* stoneLight */
const STEEL_DARK = '#46545a'; /* slate */
const TEAL = '#147d78';       /* crystalDeep (Vale band) */
const TEAL_LIGHT = '#e6c56a'; /* brassBright */
const AMBER = '#e8b84b';      /* gold ley */
const AMBER_LIGHT = '#ffd97a';
const CYAN = '#39d5c0';       /* crystal */
const CYAN_LIGHT = '#e8dcc0'; /* parchment */
const RED = '#c93b2a';
const RED_LIGHT = '#e06a2c';
const GREEN = '#57b368';
const BRASS = '#b08a3e';
const COPPER = '#9a5a34';
const CRYSTAL = '#39d5c0';

const OPEN = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">`;
const CLOSE = `</svg>`;

const ICONS: Record<string, string> = {
  mass: `${OPEN}
    <path d="M8.6 3.2 13.4 8.6 11 20.4H6.2L3.8 8.6z" fill="${AMBER}" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M8.6 3.2v17.2M3.8 8.6h9.6M8.6 8.6 6.2 20.4M8.6 8.6 11 20.4" stroke="${AMBER_LIGHT}" stroke-width="1.1"/>
    <path d="m16.4 7.4 4 3.4-1.6 9.6h-4.2l-1.8-9.6z" fill="${COPPER}" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M16.4 7.4v13M12.8 10.8h7.6" stroke="${AMBER_LIGHT}" stroke-width="1"/>
    <path d="m19.6 2.4 1.4 1.8-1.4 1.8-1.4-1.8z" fill="${CRYSTAL}"/><circle cx="3.4" cy="4.6" r=".9" fill="${AMBER}"/>
  ${CLOSE}`,
  energy: `${OPEN}
    <circle cx="12" cy="12" r="8.6" fill="${INK}" stroke="${CYAN}" stroke-width="1.7"/>
    <circle cx="12" cy="12" r="6.4" fill="none" stroke="${CYAN}" stroke-width="1" opacity=".45"/>
    <path d="M13.4 4.8 7.6 13h3.6l-1.8 6.2 6.4-8.8h-3.8z" fill="${CYAN_LIGHT}" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="M12 1.6v2.4M12 20v2.4M1.6 12H4M20 12h2.4" stroke="${CYAN}" stroke-width="1.8" stroke-linecap="round"/>
  ${CLOSE}`,
  extractor: `${OPEN}
    <path d="M3.4 20.2 5 13.4h14l1.6 6.8z" fill="${HULL}" stroke="${STEEL}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M9.4 13.4V5.2h5.2v8.2" fill="${HULL2}" stroke="${STEEL}" stroke-width="1.6"/>
    <path d="M7.6 5.2h8.8l-1.8-2.6H9.4z" fill="${STEEL_DARK}" stroke="${STEEL}" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="M12 5.2v6.4" stroke="${AMBER}" stroke-width="2.2"/>
    <path d="m12 11.6 2.2 3-2.2 4.6-2.2-4.6z" fill="${AMBER}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M5.8 16.8h3M15.2 16.8h3" stroke="${TEAL}" stroke-width="1.8" stroke-linecap="round"/>
  ${CLOSE}`,
  extractor2: `${OPEN}
    <path d="M2.8 20.6 4.2 13h15.6l1.4 7.6z" fill="${HULL}" stroke="${STEEL}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M5.6 13V6.4h4.2V13M14.2 13V6.4h4.2V13" fill="${HULL2}" stroke="${STEEL}" stroke-width="1.5"/>
    <path d="M4.4 6.4h6.6M13 6.4h6.6" stroke="${AMBER}" stroke-width="2" stroke-linecap="round"/>
    <path d="M7.7 6.4v4.4M16.3 6.4v4.4" stroke="${BRASS}" stroke-width="2"/>
    <path d="m12 9.8 2.8 3.6L12 19l-2.8-5.6z" fill="${AMBER}" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="m8.8 3.4 3.2-1.8 3.2 1.8M8.8 6.2 12 4.4l3.2 1.8" fill="none" stroke="${AMBER_LIGHT}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
  ${CLOSE}`,
  generator: `${OPEN}
    <path d="m5.4 5.4-2-2M18.6 5.4l2-2M5.4 18.6l-2 2M18.6 18.6l2 2" stroke="${STEEL}" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="12" cy="12" r="7.6" fill="${HULL}" stroke="${STEEL}" stroke-width="1.7"/>
    <circle cx="12" cy="12" r="5.6" fill="${INK}" stroke="${CYAN}" stroke-width="1.6"/>
    <path d="M13 7.2 9.4 12.4h2.6l-1.2 4.4 4.2-5.8h-2.8z" fill="${CYAN_LIGHT}" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/>
    <path d="M12 4.4v2M12 17.6v2M4.4 12h2M17.6 12h2" stroke="${TEAL}" stroke-width="1.6" stroke-linecap="round"/>
  ${CLOSE}`,
  energyStorage: `${OPEN}
    <rect x="3.4" y="4.6" width="17.2" height="14.8" rx="2.2" fill="${HULL}" stroke="${STEEL}" stroke-width="1.7"/>
    <rect x="5.8" y="7" width="3.6" height="10" rx="1" fill="${INK}" stroke="${CYAN}" stroke-width="1.3"/>
    <rect x="10.2" y="7" width="3.6" height="10" rx="1" fill="${INK}" stroke="${CYAN}" stroke-width="1.3"/>
    <rect x="14.6" y="7" width="3.6" height="10" rx="1" fill="${INK}" stroke="${CYAN}" stroke-width="1.3"/>
    <path d="M5.8 13.6h3.6M10.2 11h3.6M14.6 14.8h3.6" stroke="${CYAN_LIGHT}" stroke-width="2.4"/>
    <path d="M7.6 2.8v1.8M12 2.8v1.8M16.4 2.8v1.8" stroke="${STEEL}" stroke-width="1.8" stroke-linecap="round"/>
  ${CLOSE}`,
  massStorage: `${OPEN}
    <path d="M12 2.8 20 7.4v9.2L12 21.2 4 16.6V7.4z" fill="${HULL}" stroke="${STEEL}" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M12 6 16.8 8.8v6.4L12 18l-4.8-2.8V8.8z" fill="${INK}" stroke="${AMBER}" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M9.2 10.2h5.6l1 3.6H8.2z" fill="${AMBER}" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/>
    <circle cx="12" cy="12" r="1" fill="${INK}"/>
    <path d="M4 7.4 12 11l8-3.6M12 18v3.2" stroke="${AMBER}" stroke-width="1.2" opacity=".7"/>
  ${CLOSE}`,
  factory: `${OPEN}
    <path d="M2.6 20.4V10.6l5 2.8v-2.8l5 2.8V8.2l8.8 4v8.2z" fill="${HULL}" stroke="${STEEL}" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M14.8 13.4h4.6v7h-4.6z" fill="${INK}" stroke="${TEAL}" stroke-width="1.4"/>
    <path d="M16.3 15h1.6v5.4h-1.6z" fill="${TEAL}"/>
    <path d="M4.8 14h2.6v2.4H4.8zM8.8 14.6h2.6V17H8.8z" fill="${TEAL_LIGHT}" opacity=".85"/>
    <path d="M18.6 8.6V3.4h2.6v6.4" fill="none" stroke="${STEEL}" stroke-width="1.6"/>
    <rect x="18.2" y="2.4" width="3.4" height="1.8" fill="${AMBER}" stroke="${INK}" stroke-width="1"/>
    <path d="M2.6 20.4h18.8" stroke="${AMBER}" stroke-width="1.6"/>
  ${CLOSE}`,
  radar: `${OPEN}
    <path d="M3.6 20.4h16.8l-1.6-4H5.2z" fill="${HULL}" stroke="${STEEL}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M12 16.4V12" stroke="${STEEL}" stroke-width="2.2"/>
    <path d="M4.8 11.6a7.4 7.4 0 0 1 14.4 0z" fill="${HULL2}" stroke="${TEAL}" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M7.6 11.4a4.6 4.6 0 0 1 8.8 0" fill="none" stroke="${TEAL_LIGHT}" stroke-width="1.4"/>
    <path d="M12 11.6 16.8 5.4" stroke="${AMBER}" stroke-width="2" stroke-linecap="round"/>
    <circle cx="17.6" cy="4.6" r="1.7" fill="${AMBER}" stroke="${INK}" stroke-width="1"/>
    <circle cx="12" cy="11.6" r="1.4" fill="${TEAL_LIGHT}" stroke="${INK}" stroke-width=".9"/>
    <path d="M2.4 8.6a11 11 0 0 1 2.4-4M21.6 8.6a11 11 0 0 0-2.4-4" fill="none" stroke="${TEAL}" stroke-width="1.4" opacity=".6"/>
  ${CLOSE}`,
  repair: `${OPEN}
    <path d="M7.4 2.8h9.2l4.6 4.6v9.2l-4.6 4.6H7.4L2.8 16.6V7.4z" fill="${HULL}" stroke="${STEEL}" stroke-width="1.7" stroke-linejoin="round"/>
    <circle cx="12" cy="12" r="6" fill="${INK}" stroke="${GREEN}" stroke-width="1.5"/>
    <path d="M10.2 7.6h3.6v2.6h2.6v3.6h-2.6v2.6h-3.6v-2.6H7.6v-3.6h2.6z" fill="${GREEN}" stroke="${INK}" stroke-width="1" stroke-linejoin="round"/>
    <circle cx="5.4" cy="5.4" r="1" fill="${AMBER}"/><circle cx="18.6" cy="5.4" r="1" fill="${AMBER}"/><circle cx="5.4" cy="18.6" r="1" fill="${AMBER}"/><circle cx="18.6" cy="18.6" r="1" fill="${AMBER}"/>
  ${CLOSE}`,
  turret: `${OPEN}
    <path d="M5 20.6 7.4 11h9.2L19 20.6z" fill="${HULL}" stroke="${STEEL}" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M6.4 16.6h11.2" stroke="${TEAL}" stroke-width="2"/>
    <path d="M8.2 11V7.8h7.6V11z" fill="${HULL2}" stroke="${TEAL}" stroke-width="1.5"/>
    <path d="M13.4 8.2 21.4 4.6l1 2-7.6 3.6z" fill="${STEEL}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>
    <circle cx="11" cy="9.4" r="1.5" fill="${AMBER}" stroke="${INK}" stroke-width="1"/>
    <path d="M3.4 20.6h17.2" stroke="${STEEL}" stroke-width="1.8" stroke-linecap="round"/>
  ${CLOSE}`,
  pdd: `${OPEN}
    <path d="M4.4 20.6 5.6 15.4h12.8l1.2 5.2z" fill="${HULL}" stroke="${STEEL}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M6.2 15.4a5.8 5.8 0 0 1 11.6 0z" fill="${HULL2}" stroke="${CYAN}" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M12 9.8V4.2M8.6 10.8 5.6 6.2M15.4 10.8l3-4.6" stroke="${STEEL}" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="12" cy="13.4" r="2.1" fill="${CYAN_LIGHT}" stroke="${INK}" stroke-width="1.1"/>
    <path d="M19.4 8.4a6.4 6.4 0 0 1 1.8 4.6M3 13a6.4 6.4 0 0 1 1.6-4.4" fill="none" stroke="${CYAN}" stroke-width="1.5" opacity=".8"/>
    <path d="M7 18h10" stroke="${CYAN}" stroke-width="1.8" stroke-linecap="round"/>
  ${CLOSE}`,
  scout: `${OPEN}
    <path d="M22 12 12.6 6.2 7 8.4 3 12l4 3.6 5.6 2.2z" fill="${HULL}" stroke="${STEEL}" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M20.4 12 12.4 8.4 8.4 10 6.6 12l1.8 2 4 1.6z" fill="${TEAL}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="m12.8 12-2.6-1.6L7.8 12l2.4 1.6z" fill="${CYAN_LIGHT}" stroke="${INK}" stroke-width=".9"/>
    <path d="M5.4 8.6 2.4 5.8M5.4 15.4l-3 2.8" stroke="${STEEL}" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M1.4 12h2.6" stroke="${AMBER}" stroke-width="2" stroke-linecap="round"/>
  ${CLOSE}`,
  raider: `${OPEN}
    <path d="M9 9.4 4.6 3.6l6.4 1.6zM9 14.6l-4.4 5.8 6.4-1.6z" fill="${TEAL}" opacity=".55" stroke="${TEAL_LIGHT}" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M21.6 12 15 8.4H8.6L4.4 12l4.2 3.6H15z" fill="${HULL}" stroke="${STEEL}" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M9.6 9.8h4.6l3 2.2-3 2.2H9.6L7.8 12z" fill="${TEAL}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M11 9.8v4.4M13.2 9.8v4.4" stroke="${INK}" stroke-width="1.2" opacity=".55"/>
    <path d="M19.4 10h3.4M19.4 14h3.4" stroke="${STEEL}" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="12.4" cy="12" r="1" fill="${AMBER}"/>
  ${CLOSE}`,
  tank: `${OPEN}
    <rect x="2.8" y="5.6" width="16.4" height="3" rx="1.5" fill="${INK}" stroke="${STEEL}" stroke-width="1.3"/>
    <rect x="2.8" y="15.4" width="16.4" height="3" rx="1.5" fill="${INK}" stroke="${STEEL}" stroke-width="1.3"/>
    <path d="M6.4 7.1h.1M10.4 7.1h.1M14.4 7.1h.1M6.4 16.9h.1M10.4 16.9h.1M14.4 16.9h.1" stroke="${STEEL}" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M3.8 9.6h12l3.6 2.4-3.6 2.4h-12L2.2 12z" fill="${HULL2}" stroke="${STEEL}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M10.6 9h5.4l1.6 1.6-1.6 1.4h-5.4L9.4 10.6z" fill="${TEAL}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M17 10h5v1.4h-5z" fill="${STEEL}" stroke="${INK}" stroke-width="1.1"/>
    <circle cx="11.4" cy="10.6" r="1" fill="${CYAN_LIGHT}"/>
  ${CLOSE}`,
  rocket: `${OPEN}
    <path d="M15.8 2.8c2.4-.2 4.6.4 5.6 1.6.8 1.2.6 3.4-.4 5.6l-6.4 6.6-4.2.4-2-2 .4-4.2z" fill="${HULL}" stroke="${STEEL}" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="m16.8 5.4 3.4.6-.6 3.4-5.2 5.2-2-2z" fill="${TEAL}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>
    <circle cx="17.8" cy="7.4" r="1.5" fill="${CYAN_LIGHT}" stroke="${INK}" stroke-width="1"/>
    <path d="m9.6 12.6-3-.6-2.2 3 3.6-.4M12.2 15.2l.6 3-3 2.2.4-3.6" fill="${AMBER}" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/>
    <path d="M7.8 16.8 3.4 21.2M6 15.2 2.6 18.6" stroke="${AMBER_LIGHT}" stroke-width="2" stroke-linecap="round"/>
    <path d="m5.4 17.4-2.2 2.2" stroke="${RED}" stroke-width="2.4" stroke-linecap="round"/>
  ${CLOSE}`,
  heavy: `${OPEN}
    <rect x="1.4" y="4.2" width="17.6" height="3.6" rx="1.8" fill="${INK}" stroke="${STEEL}" stroke-width="1.3"/>
    <rect x="1.4" y="16.2" width="17.6" height="3.6" rx="1.8" fill="${INK}" stroke="${STEEL}" stroke-width="1.3"/>
    <path d="M2.6 8.8h13.8l4.2 3.2-4.2 3.2H2.6L.8 12z" fill="${HULL2}" stroke="${STEEL}" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M9.6 8.2h7.8l2.2 2-2.2 1.8H9.6L8 10.2z" fill="${TEAL}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M17 8.8h5.6v2.2H17zM17 13h5.6v2.2H17z" fill="${STEEL}" stroke="${INK}" stroke-width="1.2"/>
    <path d="M5.4 9.4v5.2" stroke="${AMBER}" stroke-width="2" stroke-linecap="round"/>
    <path d="M11.6 9.6v4.8M13.8 9.6v4.8" stroke="${INK}" stroke-width="1.2" opacity=".5"/>
  ${CLOSE}`,
  artillery: `${OPEN}
    <circle cx="6" cy="7.6" r="2.3" fill="${INK}" stroke="${STEEL}" stroke-width="1.3"/>
    <circle cx="6" cy="16.4" r="2.3" fill="${INK}" stroke="${STEEL}" stroke-width="1.3"/>
    <circle cx="12.4" cy="7.6" r="2" fill="${INK}" stroke="${STEEL}" stroke-width="1.2"/>
    <circle cx="12.4" cy="16.4" r="2" fill="${INK}" stroke="${STEEL}" stroke-width="1.2"/>
    <path d="M3.2 12 6 8.8h8.2l3.4 2.2.8 1-.8 1-3.4 2.2H6z" fill="${HULL2}" stroke="${STEEL}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M11.4 11.2 20.8 5.2l1.2 1.8-8.8 5.6z" fill="${STEEL}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>
    <rect x="18.8" y="3.6" width="3.6" height="3.4" rx=".8" transform="rotate(32 20.6 5.3)" fill="${HULL}" stroke="${AMBER}" stroke-width="1.3"/>
    <path d="M8 10.4h3.6v3.2H8z" fill="${TEAL}" stroke="${INK}" stroke-width="1.1"/>
    <path d="M14 3.4a9 9 0 0 1 5.4 1" fill="none" stroke="${AMBER_LIGHT}" stroke-width="1.3" stroke-dasharray="1.6 2.2" stroke-linecap="round"/>
  ${CLOSE}`,
  builder: `${OPEN}
    <rect x="3" y="5.8" width="14.6" height="2.4" rx="1.2" fill="${INK}" stroke="${STEEL}" stroke-width="1.2"/>
    <rect x="3" y="15.8" width="14.6" height="2.4" rx="1.2" fill="${INK}" stroke="${STEEL}" stroke-width="1.2"/>
    <path d="M4.4 9h9.2l3.2 3-3.2 3H4.4L2.8 12z" fill="${HULL2}" stroke="${STEEL}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="m9.4 9.8 2.2 2.2-2.2 2.2-2.2-2.2z" fill="${AMBER}" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/>
    <path d="M14.6 12h3.4l3.4-4M18 12l3.4 4" fill="none" stroke="${STEEL}" stroke-width="2" stroke-linecap="round"/>
    <path d="m20.8 6.6 1.8-.8v2.6zM20.8 17.4l1.8.8v-2.6z" fill="${AMBER_LIGHT}" stroke="${INK}" stroke-width="1" stroke-linejoin="round"/>
    <path d="M4.4 12h1.6" stroke="${TEAL_LIGHT}" stroke-width="1.8" stroke-linecap="round"/>
  ${CLOSE}`,
  airscout: `${OPEN}
    <circle cx="12" cy="12" r="9.6" fill="none" stroke="${TEAL}" stroke-width="1.2" stroke-dasharray="2.6 3" opacity=".8"/>
    <path d="M12 2.8 14.6 9.4 21.2 12l-6.6 2.6L12 21.2 9.4 14.6 2.8 12l6.6-2.6z" fill="${HULL}" stroke="${STEEL}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M12 6 13.8 10.2 18 12l-4.2 1.8L12 18l-1.8-4.2L6 12l4.2-1.8z" fill="${TEAL}" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/>
    <circle cx="12" cy="12" r="2.3" fill="${CYAN_LIGHT}" stroke="${INK}" stroke-width="1.1"/>
    <circle cx="12" cy="12" r=".9" fill="${INK}"/>
    <path d="M4 4l1.8 1.8M20 4l-1.8 1.8M4 20l1.8-1.8M20 20l-1.8-1.8" stroke="${AMBER}" stroke-width="1.6" stroke-linecap="round"/>
  ${CLOSE}`,
  swarm: `${OPEN}
    <path d="M21.4 7.4 15.8 4.6l-2.6 1.6 2.6 1.6z" fill="${TEAL}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M21.4 16.6l-5.6-2.8-2.6 1.6 2.6 1.6z" fill="${TEAL}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M14.6 12 7.4 8.6 4 10.8 2.2 12 4 13.2l3.4 2.2z" fill="${HULL}" stroke="${STEEL}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M12.8 12 8 10.2 6 12l2 1.8z" fill="${TEAL}" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/>
    <circle cx="9.2" cy="12" r="1.1" fill="${AMBER}"/>
    <path d="M17 7.4h2M17 16.6h2M1.2 8.8h2M1.2 15.2h2" stroke="${AMBER_LIGHT}" stroke-width="1.5" stroke-linecap="round"/>
  ${CLOSE}`,
  missile: `${OPEN}
    <circle cx="5.4" cy="8" r="2.1" fill="${INK}" stroke="${STEEL}" stroke-width="1.2"/>
    <circle cx="5.4" cy="16" r="2.1" fill="${INK}" stroke="${STEEL}" stroke-width="1.2"/>
    <circle cx="11.6" cy="8" r="1.9" fill="${INK}" stroke="${STEEL}" stroke-width="1.2"/>
    <circle cx="11.6" cy="16" r="1.9" fill="${INK}" stroke="${STEEL}" stroke-width="1.2"/>
    <path d="M2.4 12 4.6 8.6h9.6l4.2 2.2 1 1.2-1 1.2-4.2 2.2H4.6z" fill="${HULL2}" stroke="${STEEL}" stroke-width="1.6" stroke-linejoin="round"/>
    <g transform="rotate(-14 15 8.6)"><rect x="9.2" y="6.2" width="11.6" height="4.8" rx="1.4" fill="${STEEL_DARK}" stroke="${AMBER}" stroke-width="1.3"/><path d="m16.8 7.4 4.6 1.2-4.6 1.2z" fill="${TEAL_LIGHT}" stroke="${INK}" stroke-width=".9"/></g>
    <g transform="rotate(-14 15 15.4)"><rect x="9.2" y="13" width="11.6" height="4.8" rx="1.4" fill="${STEEL_DARK}" stroke="${AMBER}" stroke-width="1.3"/><path d="m16.8 14.2 4.6 1.2-4.6 1.2z" fill="${TEAL_LIGHT}" stroke="${INK}" stroke-width=".9"/></g>
    <circle cx="6.6" cy="12" r="1.3" fill="${TEAL}" stroke="${INK}" stroke-width=".9"/>
  ${CLOSE}`,
  siege: `${OPEN}
    <rect x="2.2" y="4.6" width="15.8" height="3.2" rx="1.6" fill="${INK}" stroke="${STEEL}" stroke-width="1.3"/>
    <rect x="2.2" y="16.2" width="15.8" height="3.2" rx="1.6" fill="${INK}" stroke="${STEEL}" stroke-width="1.3"/>
    <path d="M3 9.2h12.4l3.8 2.8-3.8 2.8H3L1.4 12z" fill="${HULL2}" stroke="${STEEL}" stroke-width="1.6" stroke-linejoin="round"/>
    <circle cx="10.8" cy="12" r="4.6" fill="${HULL}" stroke="${AMBER}" stroke-width="1.6"/>
    <path d="M13 10.4 19.6 5.4l2 2.4-6 5.2z" fill="${STEEL_DARK}" stroke="${STEEL}" stroke-width="1.3" stroke-linejoin="round"/>
    <ellipse cx="20.8" cy="6.4" rx="1.7" ry="2.3" transform="rotate(38 20.8 6.4)" fill="${INK}" stroke="${AMBER}" stroke-width="1.4"/>
    <circle cx="10.8" cy="12" r="1.8" fill="${TEAL}" stroke="${INK}" stroke-width=".9"/>
    <path d="M4.6 10v4" stroke="${AMBER}" stroke-width="1.8" stroke-linecap="round"/>
  ${CLOSE}`,
  commander: `${OPEN}
    <path d="m6.2 5.6 2.6-2.8 2.4 1.4.8 2.6.8-2.6 2.4-1.4 2.6 2.8-1.2 3.2 2.4 2.4-2 5.6-5 4.4-5-4.4-2-5.6 2.4-2.4z" fill="${HULL}" stroke="${STEEL}" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M8.2 10.4h7.6v4.8H8.2z" fill="${INK}" stroke="${TEAL}" stroke-width="1.5"/>
    <circle cx="12" cy="12.8" r="2.4" fill="${TEAL}" stroke="${INK}" stroke-width="1.2"/>
    <circle cx="12" cy="12.8" r="1" fill="${TEAL_LIGHT}"/>
    <path d="M12 6.8V4.4M4.4 12H1.8M22.2 12h-2.6M8 19.6 6.2 21.4M16 19.6l1.8 1.8" stroke="${AMBER}" stroke-width="1.8" stroke-linecap="round"/>
    <path d="m12 1.8 1.2 1.8H10.8z" fill="${AMBER}"/>
  ${CLOSE}`,
  enemy: `${OPEN}
    <path d="M12 2.4 20 7v10l-8 4.6L4 17V7z" fill="#2a1f1c" stroke="${RED}" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="m7 8.6 3-1.8 2 1.6 2-1.6 3 1.8 1 5.2-2.6 4.2L12 19.6 8.6 18 6 13.8z" fill="${INK}" stroke="${RED_LIGHT}" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="m8.2 11 2.8 1.4-2.4 1zM15.8 11 13 12.4l2.4 1z" fill="${RED_LIGHT}"/>
    <path d="M9.2 16.2h5.6" stroke="${RED}" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M12 4v2.2M12 17.8V20" stroke="${COPPER}" stroke-width="1.8" stroke-linecap="round"/>
    <path d="m12 13.8 1.6 2.2L12 18.2l-1.6-2.2z" fill="${RED_LIGHT}"/>
  ${CLOSE}`,
  move: `${OPEN}
    <ellipse cx="13.4" cy="18.6" rx="6.4" ry="2" fill="none" stroke="${TEAL}" stroke-width="1.5" opacity=".65"/>
    <circle cx="13.4" cy="11.6" r="6.2" fill="${HULL}" stroke="${TEAL}" stroke-width="1.8"/>
    <circle cx="13.4" cy="11.6" r="2.2" fill="${TEAL_LIGHT}" stroke="${INK}" stroke-width="1.1"/>
    <path d="M2.6 4.2 9.8 8.6" stroke="${TEAL_LIGHT}" stroke-width="2.2" stroke-linecap="round"/>
    <path d="m6.2 3.4 4.4 4.4-5.8.8z" fill="${TEAL}" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/>
    <path d="M1.8 9.4h3M2.6 13.4h2.4" stroke="${AMBER}" stroke-width="1.7" stroke-linecap="round"/>
  ${CLOSE}`,
  attackMove: `${OPEN}
    <circle cx="11.4" cy="12.6" r="6.8" fill="${HULL}" stroke="${AMBER}" stroke-width="1.9"/>
    <circle cx="11.4" cy="12.6" r="2.1" fill="${AMBER}" stroke="${INK}" stroke-width="1.1"/>
    <path d="M11.4 2.6v4.6M11.4 18v4.6M1.4 12.6H6M16.8 12.6h4.6" stroke="${AMBER_LIGHT}" stroke-width="2" stroke-linecap="round"/>
    <path d="m17.8 6.4 4.6-4-1 5.4z" fill="${RED}" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/>
  ${CLOSE}`,
  stop: `${OPEN}
    <path d="M7.6 2.6h8.8l4.8 4.8v8.8l-4.8 4.8H7.6L2.8 16.2V7.4z" fill="${HULL}" stroke="${STEEL}" stroke-width="1.7" stroke-linejoin="round"/>
    <rect x="7.8" y="7.8" width="8.4" height="8.4" rx="1.4" fill="${RED}" stroke="${INK}" stroke-width="1.3"/>
    <path d="M7.6 5h8.8" stroke="${AMBER}" stroke-width="1.4" stroke-linecap="round" opacity=".8"/>
  ${CLOSE}`,
  select: `${OPEN}
    <path d="M3.4 8V4.8A1.4 1.4 0 0 1 4.8 3.4H8M16 3.4h3.2a1.4 1.4 0 0 1 1.4 1.4V8M20.6 16v3.2a1.4 1.4 0 0 1-1.4 1.4H16M8 20.6H4.8a1.4 1.4 0 0 1-1.4-1.4V16" fill="none" stroke="${TEAL}" stroke-width="2.2" stroke-linecap="round"/>
    <rect x="8" y="8" width="8" height="8" rx="1.2" fill="${TEAL}" opacity=".22" stroke="${TEAL_LIGHT}" stroke-width="1.5" stroke-dasharray="2.4 2.2"/>
    <circle cx="12" cy="12" r="1.4" fill="${TEAL_LIGHT}"/>
  ${CLOSE}`,
  command: `${OPEN}
    <circle cx="12" cy="12" r="7.8" fill="${HULL}" stroke="${STEEL}" stroke-width="1.6" stroke-dasharray="3.2 2.4"/>
    <circle cx="12" cy="12" r="3.4" fill="${TEAL}" stroke="${INK}" stroke-width="1.3"/>
    <circle cx="12" cy="12" r="1.2" fill="${TEAL_LIGHT}"/>
    <path d="M12 1.6v4M12 18.4v4M1.6 12h4M18.4 12h4" stroke="${TEAL_LIGHT}" stroke-width="1.9" stroke-linecap="round"/>
  ${CLOSE}`,
  rally: `${OPEN}
    <path d="M6 21.4V3" stroke="${STEEL}" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M6.8 3.8 19.6 7.8 6.8 12.2z" fill="${TEAL}" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M6.8 6.2 14 8.2 6.8 10.4" fill="none" stroke="${TEAL_LIGHT}" stroke-width="1.2"/>
    <ellipse cx="6" cy="21" rx="3.6" ry="1.2" fill="none" stroke="${AMBER}" stroke-width="1.5"/>
  ${CLOSE}`,
  queue: `${OPEN}
    <path d="m3.6 7.6 8.4-4 8.4 4-8.4 4z" fill="${TEAL}" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="m3.6 12.4 8.4 4 8.4-4M3.6 16.8l8.4 4 8.4-4" fill="none" stroke="${STEEL}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
  ${CLOSE}`,
  reclaim: `${OPEN}
    <path d="M6.2 9A6.8 6.8 0 0 1 18.2 8.4M17.8 15a6.8 6.8 0 0 1-12 .6" fill="none" stroke="${AMBER}" stroke-width="2" stroke-linecap="round"/>
    <path d="M18.8 4.8v4h-4M5.2 19.2v-4h4" fill="none" stroke="${AMBER_LIGHT}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="m12 8.8 3 3.2-3 3.2-3-3.2z" fill="${AMBER}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M12 10.2v3.6M10.6 12h2.8" stroke="${AMBER_LIGHT}" stroke-width="1.1"/>
  ${CLOSE}`,
  target: `${OPEN}
    <circle cx="12" cy="12" r="7.6" fill="none" stroke="${TEAL}" stroke-width="1.7"/>
    <circle cx="12" cy="12" r="3.4" fill="${TEAL}" opacity=".3" stroke="${TEAL_LIGHT}" stroke-width="1.4"/>
    <circle cx="12" cy="12" r="1.1" fill="${TEAL_LIGHT}"/>
    <path d="M12 1.8v4.2M12 18v4.2M1.8 12H6M18 12h4.2" stroke="${TEAL_LIGHT}" stroke-width="1.9" stroke-linecap="round"/>
    <path d="M4.6 4.6l1.8 1.8M19.4 4.6l-1.8 1.8M4.6 19.4l1.8-1.8M19.4 19.4l-1.8-1.8" stroke="${AMBER}" stroke-width="1.5" stroke-linecap="round"/>
  ${CLOSE}`,
  pause: `${OPEN}
    <rect x="5.8" y="4.2" width="4.4" height="15.6" rx="1.4" fill="currentColor"/>
    <rect x="13.8" y="4.2" width="4.4" height="15.6" rx="1.4" fill="currentColor"/>
  ${CLOSE}`,
  help: `${OPEN}
    <circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" stroke-width="1.9"/>
    <path d="M9.2 9.2a2.9 2.9 0 1 1 4.7 2.3c-.9.6-1.7 1.2-1.7 2.5" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>
    <circle cx="12.1" cy="17" r="1.2" fill="currentColor"/>
  ${CLOSE}`,
  close: `${OPEN}
    <path d="M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>
  ${CLOSE}`,
  arrowRight: `${OPEN}
    <path d="M3.6 12h15.2M13.4 5.6 19.8 12l-6.4 6.4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
  ${CLOSE}`,
  sound: `${OPEN}
    <path d="M3.6 9.2h3.6L12.4 5v14l-5.2-4.2H3.6z" fill="${HULL}" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M15.4 8.8a4.6 4.6 0 0 1 0 6.4M18.2 6.2a8.2 8.2 0 0 1 0 11.6" fill="none" stroke="${TEAL}" stroke-width="1.9" stroke-linecap="round"/>
  ${CLOSE}`,
  soundMute: `${OPEN}
    <path d="M3.6 9.2h3.6L12.4 5v14l-5.2-4.2H3.6z" fill="${HULL}" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="m15.6 9.2 5.4 5.6M21 9.2l-5.4 5.6" stroke="${RED}" stroke-width="2.2" stroke-linecap="round"/>
  ${CLOSE}`,
  alert: `${OPEN}
    <path d="M12 2.8 21.6 20H2.4z" fill="#2a1f1c" stroke="${RED}" stroke-width="1.9" stroke-linejoin="round"/>
    <path d="M12 8.8v5" stroke="${RED_LIGHT}" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="12" cy="16.8" r="1.3" fill="${RED_LIGHT}"/>
  ${CLOSE}`,
  skull: `${OPEN}
    <path d="M12 2.8c-4.8 0-8.2 3.4-8.2 7.9 0 2.4 1.1 4.3 2.9 5.6v3.5h3.2l.6-2h3l.6 2h3.2v-3.5c1.8-1.3 2.9-3.2 2.9-5.6 0-4.5-3.4-7.9-8.2-7.9z" fill="#2a1f1c" stroke="${RED}" stroke-width="1.7" stroke-linejoin="round"/>
    <circle cx="8.8" cy="11" r="1.9" fill="${RED_LIGHT}"/><circle cx="15.2" cy="11" r="1.9" fill="${RED_LIGHT}"/>
    <path d="m12 13.2 1.1 2.2h-2.2z" fill="${RED_LIGHT}"/>
    <path d="M10 19.4v1.8M12 19.8v1.8M14 19.4v1.8" stroke="${RED}" stroke-width="1.5" stroke-linecap="round"/>
  ${CLOSE}`,
  crown: `${OPEN}
    <path d="M3.2 18.2 2 6.6l5.8 4.4L12 3.8l4.2 7.2L22 6.6l-1.2 11.6z" fill="${AMBER}" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M3.8 15.4h16.4" stroke="${AMBER_LIGHT}" stroke-width="1.3"/>
    <path d="m12 10.4 1.8 2.2L12 14.8l-1.8-2.2z" fill="${CRYSTAL}" stroke="${INK}" stroke-width="1"/>
    <circle cx="2.6" cy="5" r="1.2" fill="${AMBER_LIGHT}"/><circle cx="12" cy="2.8" r="1.2" fill="${AMBER_LIGHT}"/><circle cx="21.4" cy="5" r="1.2" fill="${AMBER_LIGHT}"/>
  ${CLOSE}`,
};

export const ICONS_FULL: Record<string, string> = ICONS;

export const WARDEN_ICONS: Record<string, string> = {
  knight: `${OPEN}
    <ellipse cx="12" cy="4.6" rx="6.4" ry="2.2" fill="none" stroke="${BRASS}" stroke-width="1.9"/>
    <path d="M12 2.4c2.8 1.4 4.4 3.6 4.6 6.4L12 7.6 7.4 8.8C7.6 6 9.2 3.8 12 2.4z" fill="${TEAL}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M6.8 8.6h10.4l1 4.4-2.6 2H8.4l-2.6-2z" fill="${HULL}" stroke="${STEEL}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M8.6 11.2h6.8" stroke="${AMBER_LIGHT}" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M4.6 14.6h6.4v4.2c0 2-1.4 3.4-3.2 4.4-1.8-1-3.2-2.4-3.2-4.4z" fill="${TEAL}" stroke="${AMBER}" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M11.8 15.4h7l-1.2 6h-5z" fill="${HULL2}" stroke="${STEEL}" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="m15.2 15.8 2 2.2-2 2.2-2-2.2z" fill="${AMBER}" stroke="${INK}" stroke-width="1"/>
  ${CLOSE}`,
  seer: `${OPEN}
    <ellipse cx="12" cy="4.4" rx="6.4" ry="2.2" fill="none" stroke="${BRASS}" stroke-width="1.9"/>
    <path d="M12 2.6c3.6 0 6 2.8 6.2 7l-2.4 3.4H8.2L5.8 9.6C6 5.4 8.4 2.6 12 2.6z" fill="${HULL}" stroke="${STEEL}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M8.4 9.4h7.2l-.8 3.6H9.2z" fill="${INK}" stroke="${TEAL}" stroke-width="1.3"/>
    <path d="M9.8 11.2h4.4" stroke="${AMBER_LIGHT}" stroke-width="2" stroke-linecap="round"/>
    <path d="M6.4 21.4 7.6 14h8.8l1.2 7.4z" fill="${HULL2}" stroke="${STEEL}" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M19.6 21.4V10.4" stroke="${AMBER}" stroke-width="1.9" stroke-linecap="round"/>
    <circle cx="19.6" cy="7.2" r="2.9" fill="${CRYSTAL}" stroke="${INK}" stroke-width="1.2"/>
    <circle cx="19.6" cy="7.2" r="1.2" fill="${AMBER_LIGHT}"/>
    <circle cx="12" cy="17.4" r="1.7" fill="${TEAL}" stroke="${INK}" stroke-width="1"/>
  ${CLOSE}`,
  warden: `${OPEN}
    <ellipse cx="11" cy="4.2" rx="6.8" ry="2.3" fill="none" stroke="${BRASS}" stroke-width="2"/>
    <path d="M11 2.8c3.4 0 5.8 2.6 6 6.6l-2.2 3.2H7.2L5 9.4C5.2 5.4 7.6 2.8 11 2.8z" fill="${HULL}" stroke="${STEEL}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M7.6 8.6 11 7.2l3.4 1.4" fill="none" stroke="${AMBER}" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M8.8 10.6h4.4" stroke="${AMBER_LIGHT}" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M5.2 15h11l1.4 6.4H6.6z" fill="${HULL2}" stroke="${STEEL}" stroke-width="1.5" stroke-linejoin="round"/>
    <circle cx="11" cy="18" r="2" fill="${AMBER}" stroke="${INK}" stroke-width="1.1"/>
    <path d="M20 21.4V10.8" stroke="${AMBER}" stroke-width="1.9" stroke-linecap="round"/>
    <circle cx="20" cy="7.6" r="2.9" fill="${CRYSTAL}" stroke="${INK}" stroke-width="1.2"/>
    <circle cx="20" cy="7.6" r="1.2" fill="${AMBER_LIGHT}"/>
  ${CLOSE}`,
};

export const TIER_PIPS: Record<string, string> = {
  t1: `${OPEN}
    <path d="m4.6 15.4 7.4-6.4 7.4 6.4" fill="none" stroke="${STEEL}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="m12 16.8 1.8 1.8-1.8 1.8-1.8-1.8z" fill="${BRASS}"/>
  ${CLOSE}`,
  t2: `${OPEN}
    <path d="m4.6 11.6 7.4-6.4 7.4 6.4M4.6 17l7.4-6.4 7.4 6.4" fill="none" stroke="${BRASS}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M6.4 20.6h11.2" stroke="${AMBER}" stroke-width="2.2" stroke-linecap="round"/>
  ${CLOSE}`,
  t3: `${OPEN}
    <path d="M6 5.4 7.4 2.6 9 5.4M10.6 5.4 12 2.6l1.4 2.8M15 5.4l1.6-2.8L18 5.4" fill="none" stroke="${AMBER_LIGHT}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="m4.6 11 7.4-5.6 7.4 5.6M4.6 15.6l7.4-5.6 7.4 5.6M4.6 20.2l7.4-5.6 7.4 5.6" fill="none" stroke="${TEAL_LIGHT}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
  ${CLOSE}`,
};

export interface IconMeta { name: string; label: string; group: string; silhouette: string; }

export const ICON_META: IconMeta[] = [
  { name: 'mass', label: 'Mass', group: 'resource', silhouette: 'twin gold crystals' },
  { name: 'energy', label: 'Energy', group: 'resource', silhouette: 'crystal bolt in ticked ring' },
  { name: 'extractor', label: 'Mass Extractor', group: 'building', silhouette: 'single drill tower over crystal' },
  { name: 'extractor2', label: 'Deep Extractor', group: 'building', silhouette: 'twin drills, big crystal, double chevron' },
  { name: 'generator', label: 'Energy Generator', group: 'building', silhouette: 'reactor ring, bolt, four pylons' },
  { name: 'energyStorage', label: 'Energy Bank', group: 'building', silhouette: 'three crystal cells in vault frame' },
  { name: 'massStorage', label: 'Mass Vault', group: 'building', silhouette: 'hex vault, gold ingot lock' },
  { name: 'factory', label: 'Land Factory', group: 'building', silhouette: 'pointed roof hall, lit door, chimney' },
  { name: 'radar', label: 'Radar Array', group: 'building', silhouette: 'dish, gold sweep, blip' },
  { name: 'repair', label: 'Repair Bay', group: 'building', silhouette: 'green cross in bolted octagon' },
  { name: 'turret', label: 'Sentry Turret', group: 'building', silhouette: 'tapered tower, one long gun' },
  { name: 'pdd', label: 'Pulse Point-Defence', group: 'building', silhouette: 'dome, triple pulse barrels, arcs' },
  { name: 'scout', label: 'Dart Scout', group: 'unit', silhouette: 'sharp dart nose, rear fins' },
  { name: 'raider', label: 'Wasp Raider', group: 'unit', silhouette: 'wasp wings, stinger, twin guns' },
  { name: 'tank', label: 'Striker Tank', group: 'unit', silhouette: 'tracked hull, turret, single barrel' },
  { name: 'rocket', label: 'Hail Rocket', group: 'unit', silhouette: 'diagonal rocket, ember flame' },
  { name: 'heavy', label: 'Bastion Heavy', group: 'unit', silhouette: 'wide slab, double tracks, twin barrels' },
  { name: 'artillery', label: 'Longbow Artillery', group: 'unit', silhouette: 'long elevated barrel, shell arc' },
  { name: 'builder', label: 'Sapper Engineer', group: 'unit', silhouette: 'tracked hull, crane claw, gold core' },
  { name: 'airscout', label: 'Zephyr Air Scout', group: 'unit', silhouette: 'rotor diamond in dashed ring' },
  { name: 'swarm', label: 'Gnat Swarm', group: 'unit', silhouette: 'three mini darts in formation' },
  { name: 'missile', label: 'Lancer Missile Rig', group: 'unit', silhouette: 'angled twin missile tubes on wheels' },
  { name: 'siege', label: 'Titan Mortar', group: 'unit', silhouette: 'huge angled mortar, wide tracks' },
  { name: 'commander', label: 'Commander', group: 'unit', silhouette: 'crowned hex core, gold halo ticks' },
  { name: 'enemy', label: 'Enemy', group: 'status', silhouette: 'jagged copper-spiked ember hex, ember core' },
  { name: 'move', label: 'Move', group: 'order', silhouette: 'crystal destination ring, arrow in, motion lines' },
  { name: 'attackMove', label: 'Attack-Move', group: 'order', silhouette: 'gold crosshair, NE arrowhead' },
  { name: 'stop', label: 'Stop', group: 'order', silhouette: 'octagon, red block' },
  { name: 'select', label: 'Select', group: 'order', silhouette: 'corner brackets, dashed box' },
  { name: 'command', label: 'Command', group: 'order', silhouette: 'dashed ring, filled crystal core' },
  { name: 'rally', label: 'Rally Point', group: 'order', silhouette: 'brass pennant on pole' },
  { name: 'queue', label: 'Queue', group: 'order', silhouette: 'three stacked chevrons' },
  { name: 'reclaim', label: 'Reclaim', group: 'order', silhouette: 'gold cycle arrows, crystal' },
  { name: 'target', label: 'Target', group: 'order', silhouette: 'crystal reticle, corner ticks' },
  { name: 'pause', label: 'Pause', group: 'chrome', silhouette: 'twin bars, currentColor' },
  { name: 'help', label: 'Help', group: 'chrome', silhouette: 'question ring, currentColor' },
  { name: 'close', label: 'Close', group: 'chrome', silhouette: 'bold X, currentColor' },
  { name: 'arrowRight', label: 'Next', group: 'chrome', silhouette: 'bold right arrow, currentColor' },
  { name: 'sound', label: 'Sound On', group: 'chrome', silhouette: 'speaker, crystal waves' },
  { name: 'soundMute', label: 'Sound Off', group: 'chrome', silhouette: 'speaker, red X' },
  { name: 'alert', label: 'Alert', group: 'status', silhouette: 'red warning triangle' },
  { name: 'skull', label: 'Defeat', group: 'status', silhouette: 'char skull, ember eyes' },
  { name: 'crown', label: 'Victory', group: 'status', silhouette: 'gold crown, crystal gem' },
  { name: 'warden:knight', label: 'Warden Knight', group: 'warden', silhouette: 'pointed helm, shield, gold halo' },
  { name: 'warden:seer', label: 'Warden Seer', group: 'warden', silhouette: 'hood, crystal orb staff, halo' },
  { name: 'warden:warden', label: 'Warden', group: 'warden', silhouette: 'hood, crystal orb staff, halo' },
  { name: 'tier:t1', label: 'Tier 1', group: 'tier', silhouette: 'single steel chevron' },
  { name: 'tier:t2', label: 'Tier 2', group: 'tier', silhouette: 'double brass chevron, gold trim band' },
  { name: 'tier:t3', label: 'Tier 3', group: 'tier', silhouette: 'triple gold chevron, crown spikes' },
];

export function iconSvg(name: string): string {
  return ICONS[name] ?? ICONS.target;
}

export function wardenIconSvg(look: string): string {
  return WARDEN_ICONS[look] ?? WARDEN_ICONS.warden;
}

export function tierPipSvg(tier: string): string {
  return TIER_PIPS[tier] ?? TIER_PIPS.t1;
}

export const BRAND_MARK = `<svg viewBox="0 0 36 36" fill="none" aria-hidden="true">
  <path d="M18 2.2 31.6 9.8v16.4L18 33.8 4.4 26.2V9.8z" fill="#333b42" stroke="#b08a3e" stroke-width="2" stroke-linejoin="round"/>
  <path d="M18 2.2 31.6 9.8v16.4L18 33.8z" fill="#2a1f1c" stroke="#9a5a34" stroke-width="1.5" stroke-linejoin="round" opacity=".94"/>
  <path d="M18 6.4 27 11.6v12.8L18 29.6l-9-5.2V11.6z" fill="none" stroke="#c9c2a8" stroke-width="1.1" opacity=".6" stroke-linejoin="round"/>
  <path d="M19.6 5.4 15.8 13l3.4 2.6-3 5 3.6 2.4-1.8 7.6" fill="none" stroke="#e8b84b" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="m18 12.6 3.6 5.4L18 23.4l-3.6-5.4z" fill="#39d5c0" stroke="#12241c" stroke-width="1.2" stroke-linejoin="round"/>
  <path d="m18 15.2 1.9 2.8L18 20.8l-1.9-2.8z" fill="#e8dcc0"/>
  <path d="M8.6 12.6 12 10.6M27.4 12.6 24 10.6" stroke="#e6c56a" stroke-width="1.6" stroke-linecap="round"/>
  <path d="M8.6 23.4 12 25.4M27.4 23.4 24 25.4" stroke="#e06a2c" stroke-width="1.6" stroke-linecap="round"/>
  <circle cx="18" cy="5.8" r="1.3" fill="#e6c56a"/><circle cx="18" cy="30.2" r="1.3" fill="#9a5a34"/>
</svg>`;
