// Code-drawn UI icons (inline SVG, no image files).
const INK = '#041015';
const STEEL = '#9bc0c2';
const STEEL_DARK = '#2c545c';
const TEAL = '#2fe3c0';
const TEAL_LIGHT = '#98ffe4';
const AMBER = '#ffc35c';
const AMBER_LIGHT = '#ffe7b2';
const CYAN = '#64dcff';
const CYAN_LIGHT = '#c9f5ff';
const RED = '#ff6a58';
const RED_LIGHT = '#ffb4a4';

const OPEN = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">`;
const CLOSE = `</svg>`;

const ICONS: Record<string, string> = {
  mass: `${OPEN}
    <path d="M5.2 15.5 6 10.2l3.2-2.4 3.2 2.4.8 5.3-3.3 3.2z" fill="${AMBER}" stroke="${INK}" stroke-width="1.4"/>
    <path d="M9.2 7.8v10.8M6 10.2l3.2 2.4 3.2-2.4M6.8 15.9l2.4-3.3 3.5 2.9" stroke="${AMBER_LIGHT}" stroke-width="1" opacity=".85"/>
    <path d="M13 14.2 13.5 9.8l2.4-1.8 2.5 1.8.6 4.4-2.6 2.5z" fill="${AMBER}" stroke="${INK}" stroke-width="1.4"/>
    <path d="M15.9 8v10.7M13.5 9.8l2.4 1.8 2.5-1.8" stroke="${AMBER_LIGHT}" stroke-width="1" opacity=".8"/>
    <circle cx="18.5" cy="4.7" r="1" fill="${AMBER_LIGHT}"/>
    <circle cx="4.6" cy="5.8" r=".8" fill="${AMBER}" opacity=".7"/>
  ${CLOSE}`,
  energy: `${OPEN}
    <circle cx="12" cy="12" r="8.3" stroke="${CYAN}" stroke-width="1.6" opacity=".55"/>
    <circle cx="12" cy="12" r="6.2" fill="#0a3a50" stroke="${CYAN}" stroke-width="1.4"/>
    <path d="M12.8 5.6 8.7 12.5h3.1L10.6 18.4l5-7.4h-3.2z" fill="${CYAN_LIGHT}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M4.2 12h1.9M17.9 12h1.9M12 4.2v1.9M12 17.9v1.9" stroke="${CYAN}" stroke-width="1.5"/>
  ${CLOSE}`,
  extractor: `${OPEN}
    <path d="M4.2 17.3 5.6 9.6l6.4-3.4 6.4 3.4 1.4 7.7-3.6 3-8.4 0z" fill="#15343d" stroke="${STEEL}" stroke-width="1.6"/>
    <path d="M8 16.1 8.6 11l3.4-2.2 3.4 2.2.6 5.1-3.2 2.7z" fill="#0a1d23" stroke="${AMBER}" stroke-width="1.4"/>
    <path d="M12 6.5 14 10.9l-2 8.3-2-8.3z" fill="${AMBER}" stroke="${INK}" stroke-width="1.2"/>
    <path d="M12 6.5v12.7M10 10.9h4" stroke="${AMBER_LIGHT}" stroke-width="1"/>
    <circle cx="12" cy="19.9" r="1.1" fill="${AMBER_LIGHT}"/>
  ${CLOSE}`,
  generator: `${OPEN}
    <path d="M6.7 3.6 8.9 2.8 10.7 6 8.6 7zM17.3 3.6 15.1 2.8 13.3 6l2.1 1zM6.7 20.4l2.2.8 1.8-3.2-2.1-1zM17.3 20.4l-2.2.8-1.8-3.2 2.1-1z" fill="${STEEL_DARK}" stroke="${STEEL}" stroke-width="1.2"/>
    <circle cx="12" cy="12" r="7.1" fill="#0c2a31" stroke="${STEEL}" stroke-width="1.7"/>
    <circle cx="12" cy="12" r="5.5" fill="#062431" stroke="${CYAN}" stroke-width="1.6"/>
    <path d="M9 8.4v4.2h2.2l-.8 3 3.7-4.6h-2.4l.8-2.6z" fill="${CYAN_LIGHT}" stroke="${INK}" stroke-width="1"/>
    <circle cx="12" cy="12" r="2.2" fill="none" stroke="${CYAN}" stroke-width="1" opacity=".45"/>
  ${CLOSE}`,
  factory: `${OPEN}
    <path d="M3.2 19.2V9.4l5.2 2.8V9.4l5.2 2.8V7l7.2 3.4v8.8z" fill="#15343d" stroke="${STEEL}" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M3.2 19.2h17.6" stroke="${INK}" stroke-width="2.2"/>
    <path d="M14.6 12.5h4.2v6.7h-4.2z" fill="#082029" stroke="${TEAL}" stroke-width="1.3"/>
    <path d="M15.9 14.1h1.6v3.6h-1.6z" fill="${TEAL}" opacity=".9"/>
    <path d="M5.4 12.7h2.3v2.1H5.4zM9.1 13.1h2.3v2.1H9.1z" fill="${TEAL_LIGHT}" opacity=".76"/>
    <path d="M19.8 7V3.8h2.3v5.5" stroke="${STEEL}" stroke-width="1.6"/>
    <path d="M19.8 3.8h2.3v1.4h-2.3z" fill="${AMBER}" stroke="${INK}" stroke-width="1"/>
    <path d="M2.8 16.2h.9M2.8 17.6h.9" stroke="${AMBER}" stroke-width="1.5"/>
  ${CLOSE}`,
  turret: `${OPEN}
    <path d="M5.2 20.1 4.1 16.7l2.2-3.9 11.4 0 2.2 3.9-1.1 3.4z" fill="#15343d" stroke="${STEEL}" stroke-width="1.7"/>
    <path d="M4.6 16.4h14.8" stroke="${STEEL}" stroke-width="1.1" opacity=".5"/>
    <path d="M9 12.4V9.9h6v2.5z" fill="#0c252d" stroke="${TEAL}" stroke-width="1.6"/>
    <path d="M10.2 9.8V5.5h1.7v4.3zM13.1 9.8V5.5h1.7v4.3z" fill="${STEEL}" stroke="${INK}" stroke-width="1.4"/>
    <path d="M12 2.4v2M12 3.4l0 0M6.1 3.6l1.2 1.2M17.9 3.6l-1.2 1.2" stroke="${TEAL_LIGHT}" stroke-width="1.4"/>
  ${CLOSE}`,
  scout: `${OPEN}
    <path d="M21.1 12 12.2 5.9 6.4 8.2 2.8 12l3.6 3.8 5.8 2.3z" fill="#15343d" stroke="${STEEL}" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M20 12 11.6 8.2 7.6 9.7 5.9 12l1.7 2.3 4 1.5z" fill="${TEAL}" stroke="${INK}" stroke-width="1.3"/>
    <path d="M12.7 12 10 10.3l-2.5 1.7 2.5 1.7z" fill="${CYAN_LIGHT}" stroke="${INK}" stroke-width="1"/>
    <path d="M1.4 8.7h3M1.2 15.3h3.2" stroke="${TEAL_LIGHT}" stroke-width="1.5" opacity=".8"/>
    <path d="M17 12.1 21 12" stroke="${AMBER}" stroke-width="1.8"/>
  ${CLOSE}`,
  tank: `${OPEN}
    <rect x="3.3" y="6.2" width="16.4" height="2.6" rx="1.3" fill="${INK}" stroke="${STEEL}" stroke-width="1.2"/>
    <rect x="3.3" y="15.2" width="16.4" height="2.6" rx="1.3" fill="${INK}" stroke="${STEEL}" stroke-width="1.2"/>
    <path d="M4.2 10h12.2l3.3 2-3.3 2H4.2l-1.5-2z" fill="#1a4049" stroke="${STEEL}" stroke-width="1.6"/>
    <path d="M11.4 9.1h5.6l1.3 1.5-1.3 1.4h-5.6l-1-1.4z" fill="${TEAL}" stroke="${INK}" stroke-width="1.3"/>
    <path d="M17 10.4h4.9v1.2H17z" fill="${STEEL}" stroke="${INK}" stroke-width="1.2"/>
    <circle cx="11.3" cy="10.9" r="1" fill="${CYAN_LIGHT}"/>
  ${CLOSE}`,
  rocket: `${OPEN}
    <path d="M15.3 3.2c2.2-.4 4.5-.6 5.5.4 1 1 .8 3.3.4 5.5l-6.7 7.7-4.4.8-2.2-2.2.8-4.4z" fill="#15343d" stroke="${STEEL}" stroke-width="1.7"/>
    <path d="M16.5 5.5c1.3-.2 2.6-.3 3.2.3.6.6.5 1.9.3 3.2l-5.6 6.4-2.1-2.1z" fill="${TEAL}" stroke="${INK}" stroke-width="1.3"/>
    <circle cx="17.4" cy="7.8" r="1.4" fill="${CYAN_LIGHT}" stroke="${INK}" stroke-width="1"/>
    <path d="M9.9 12.9l-1.7-.3-2 2.1 3.2.4M12.3 15.4l.3 1.7-2.1 2-.4-3.2" fill="${AMBER}" stroke="${INK}" stroke-width="1.2"/>
    <path d="M8.2 17.2 4 21.3M6.9 15.9l-3.1 3.2" stroke="${AMBER_LIGHT}" stroke-width="1.9"/>
    <path d="M5.8 17.2l-2 2" stroke="${RED}" stroke-width="2.2"/>
  ${CLOSE}`,
  heavy: `${OPEN}
    <rect x="1.6" y="4.7" width="18.2" height="3.4" rx="1.7" fill="${INK}" stroke="${STEEL}" stroke-width="1.3"/>
    <rect x="1.6" y="15.9" width="18.2" height="3.4" rx="1.7" fill="${INK}" stroke="${STEEL}" stroke-width="1.3"/>
    <path d="M2.8 9h14l4 3-4 3h-14L1 12z" fill="#1a4049" stroke="${STEEL}" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M10.1 8h8l2 1.8-2 1.6h-8L8.7 9.8z" fill="${TEAL}" stroke="${INK}" stroke-width="1.3"/>
    <path d="M17.2 8.9h5.3v2.2h-5.3zM17.2 12.9h5.3v2.2h-5.3z" fill="${STEEL}" stroke="${INK}" stroke-width="1.3"/>
    <path d="M11.6 9.8v4.4M13.8 9.8v4.4" stroke="${INK}" stroke-width="1.2" opacity=".5"/>
    <path d="M5.7 9.6v4.8" stroke="${AMBER}" stroke-width="1.6"/>
  ${CLOSE}`,
  commander: `${OPEN}
    <path d="M6.4 5.5 8.9 3l2.4 1.1L12 7l.7-2.9L15.1 3l2.5 2.5-1.1 3.3 2.3 2.5-1.8 5.3L12 21l-5-4.4-1.8-5.3 2.3-2.5z" fill="#15343d" stroke="${STEEL}" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M8.4 10.5h7.2v4.4H8.4z" fill="#0a2027" stroke="${TEAL}" stroke-width="1.5"/>
    <circle cx="12" cy="12.7" r="2.3" fill="${TEAL}" stroke="${INK}" stroke-width="1.2"/>
    <circle cx="12" cy="12.7" r=".9" fill="${TEAL_LIGHT}"/>
    <path d="M12 7V4.9M4.5 12H2.2M21.8 12h-2.3M8.2 19.5 6.5 21M15.8 19.5 17.5 21" stroke="${AMBER}" stroke-width="1.7"/>
    <path d="M3.7 8.9 2.2 8l.6 2.4zM20.3 8.9l1.5-.9-.6 2.4z" fill="${TEAL_LIGHT}"/>
  ${CLOSE}`,
  enemy: `${OPEN}
    <path d="M12 2.6 19.7 7v10L12 21.4 4.3 17V7z" fill="#3a1615" stroke="${RED}" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M7.2 8.8 10 7l2 1.5L14 7l2.8 1.8 1 5-2.4 4-3.4 1.6-3.4-1.6-2.4-4z" fill="#1b0d0d" stroke="${RED_LIGHT}" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M8.5 11.2 11 12.4l-2.2.8zM15.5 11.2 13 12.4l2.2.8z" fill="${RED_LIGHT}"/>
    <path d="M9.5 16h5" stroke="${RED}" stroke-width="1.5"/>
    <path d="M12 4.2v2M12 18.2v2" stroke="${RED_LIGHT}" stroke-width="1.4"/>
  ${CLOSE}`,
  attackMove: `${OPEN}
    <circle cx="12" cy="12" r="6.7" stroke="${AMBER}" stroke-width="1.8"/>
    <circle cx="12" cy="12" r="2" fill="${AMBER}" stroke="${INK}" stroke-width="1"/>
    <path d="M12 2.7v5M12 16.3v5M2.7 12h5M16.3 12h5" stroke="${AMBER_LIGHT}" stroke-width="1.9"/>
    <path d="M18.4 4.8 21.5 2.5l-1 4z" fill="${AMBER}" stroke="${INK}" stroke-width="1"/>
  ${CLOSE}`,
  stop: `${OPEN}
    <path d="M7.6 2.8h8.8l4.8 4.8v8.8l-4.8 4.8H7.6L2.8 16.4V7.6z" fill="#15343d" stroke="${STEEL}" stroke-width="1.7" stroke-linejoin="round"/>
    <rect x="8" y="8" width="8" height="8" rx="1.4" fill="${RED}" stroke="${INK}" stroke-width="1.3"/>
  ${CLOSE}`,
  select: `${OPEN}
    <path d="M3.5 7.5V4.8a1.3 1.3 0 0 1 1.3-1.3h2.7M16.5 3.5h2.7a1.3 1.3 0 0 1 1.3 1.3v2.7M20.5 16.5v2.7a1.3 1.3 0 0 1-1.3 1.3h-2.7M7.5 20.5H4.8a1.3 1.3 0 0 1-1.3-1.3v-2.7" stroke="${TEAL}" stroke-width="2"/>
    <rect x="8.2" y="8.2" width="7.6" height="7.6" rx="1.2" fill="${TEAL}" opacity=".25" stroke="${TEAL_LIGHT}" stroke-width="1.5" stroke-dasharray="2.2 2.2"/>
  ${CLOSE}`,
  command: `${OPEN}
    <circle cx="12" cy="12" r="7.8" stroke="${STEEL}" stroke-width="1.5" stroke-dasharray="3 2.4"/>
    <circle cx="12" cy="12" r="3.2" fill="${TEAL}" stroke="${INK}" stroke-width="1.3"/>
    <path d="M12 1.8v4M12 18.2v4M1.8 12h4M18.2 12h4" stroke="${TEAL_LIGHT}" stroke-width="1.8"/>
  ${CLOSE}`,
  rally: `${OPEN}
    <path d="M6.2 21V3.8" stroke="${STEEL}" stroke-width="2"/>
    <path d="M7 4.6 19 8.3 7 12.4z" fill="${TEAL}" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M4 21h4.6" stroke="${STEEL}" stroke-width="2"/>
  ${CLOSE}`,
  queue: `${OPEN}
    <path d="M4 7.5 8.2 4l4.2 3.5L16.6 4 20 7M4 13l4.2-3.5L12.4 13l4.2-3.5L20 13M4 18.5l4.2-3.5 4.2 3.5 4.2-3.5 3.4 3" stroke="${STEEL}" stroke-width="1.7"/>
  ${CLOSE}`,
  pause: `${OPEN}
    <rect x="6.2" y="4.5" width="4" height="15" rx="1.2" fill="currentColor"/>
    <rect x="13.8" y="4.5" width="4" height="15" rx="1.2" fill="currentColor"/>
  ${CLOSE}`,
  help: `${OPEN}
    <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.8"/>
    <path d="M9.4 9.4a2.7 2.7 0 1 1 4.4 2.1c-.8.6-1.6 1.1-1.6 2.3" stroke="currentColor" stroke-width="2"/>
    <circle cx="12.1" cy="16.8" r="1.1" fill="currentColor"/>
  ${CLOSE}`,
  close: `${OPEN}
    <path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2.2"/>
  ${CLOSE}`,
  arrowRight: `${OPEN}
    <path d="M4 12h15M13 6l6 6-6 6" stroke="currentColor" stroke-width="2"/>
  ${CLOSE}`,
  skull: `${OPEN}
    <path d="M12 3.2c-4.6 0-7.8 3.2-7.8 7.5 0 2.3 1 4.1 2.7 5.3v3.3h3l.6-1.8h3l.6 1.8h3V16c1.7-1.2 2.7-3 2.7-5.3 0-4.3-3.2-7.5-7.8-7.5z" fill="#3a1615" stroke="${RED}" stroke-width="1.7" stroke-linejoin="round"/>
    <circle cx="8.9" cy="11.1" r="1.7" fill="${RED_LIGHT}"/>
    <circle cx="15.1" cy="11.1" r="1.7" fill="${RED_LIGHT}"/>
    <path d="M12 13.2v2.2M10.2 18.6v1.6M13.8 18.6v1.6" stroke="${RED}" stroke-width="1.5"/>
  ${CLOSE}`,
  crown: `${OPEN}
    <path d="M3.5 17.6 2.4 7.2l5.3 4.2L12 4.4l4.3 7 5.3-4.2-1.1 10.4z" fill="${AMBER}" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M4.3 15.1h15.4" stroke="${AMBER_LIGHT}" stroke-width="1.2"/>
  ${CLOSE}`,
  target: `${OPEN}
    <circle cx="12" cy="12" r="8" stroke="${TEAL}" stroke-width="1.6" opacity=".8"/>
    <circle cx="12" cy="12" r="3.6" fill="${TEAL}" opacity=".35" stroke="${TEAL_LIGHT}" stroke-width="1.4"/>
    <path d="M12 2v4M12 18v4M2 12h4M18 12h4" stroke="${TEAL_LIGHT}" stroke-width="1.7"/>
  ${CLOSE}`,
  extractor2: `${OPEN}
    <path d="M3.8 18 4.9 9.4l5-2.8h4.2l5 2.8 1.1 8.6-2.7 3.2H6.5z" fill="#15343d" stroke="${STEEL}" stroke-width="1.6"/>
    <circle cx="8.4" cy="12.9" r="2.7" fill="#0a1d23" stroke="${AMBER}" stroke-width="1.4"/>
    <circle cx="15.6" cy="12.9" r="2.7" fill="#0a1d23" stroke="${AMBER}" stroke-width="1.4"/>
    <path d="M8.4 10.2v5.4M15.6 10.2v5.4M6.5 12.9h3.8M13.7 12.9h3.8" stroke="${AMBER_LIGHT}" stroke-width="1.1"/>
    <path d="M12 3.6 14.3 7l-2.3 3.2L9.7 7z" fill="${AMBER}" stroke="${INK}" stroke-width="1.2"/>
    <path d="M17.8 4.2 19 5.4 17.8 6.6M19.8 4.2l1.2 1.2-1.2 1.2" stroke="${AMBER_LIGHT}" stroke-width="1.5"/>
    <path d="M6.5 19.4h11" stroke="${AMBER}" stroke-width="1.6"/>
  ${CLOSE}`,
  energyStorage: `${OPEN}
    <rect x="4.2" y="5.4" width="15.6" height="13.8" rx="2.4" fill="#102b34" stroke="${STEEL}" stroke-width="1.7"/>
    <rect x="6.5" y="7.8" width="3.4" height="9" rx="1" fill="#07222f" stroke="${CYAN}" stroke-width="1.3"/>
    <rect x="10.3" y="7.8" width="3.4" height="9" rx="1" fill="#07222f" stroke="${CYAN}" stroke-width="1.3"/>
    <rect x="14.1" y="7.8" width="3.4" height="9" rx="1" fill="#07222f" stroke="${CYAN}" stroke-width="1.3"/>
    <path d="M6.5 12.2h3.4M10.3 10.4h3.4M14.1 13.6h3.4" stroke="${CYAN_LIGHT}" stroke-width="2.2"/>
    <path d="M7 3.6h2.2M14.8 3.6H17M7 20.4h2.2M14.8 20.4H17" stroke="${STEEL}" stroke-width="1.7"/>
    <path d="M12.7 14.6 11.2 16.9h1.7l-.6 2.1 2.3-3.1h-1.6z" fill="${CYAN_LIGHT}"/>
  ${CLOSE}`,
  massStorage: `${OPEN}
    <path d="M5 7.2 12 3.4l7 3.8v9.6L12 20.6 5 16.8z" fill="#15343d" stroke="${STEEL}" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M7.5 8.6 12 6.1l4.5 2.5v6.8L12 17.9l-4.5-2.5z" fill="#0a1d23" stroke="${AMBER}" stroke-width="1.4"/>
    <path d="M12 6.1v11.8M7.5 8.6 12 11.1l4.5-2.5M7.5 15.4 12 12.9l4.5 2.5" stroke="${AMBER_LIGHT}" stroke-width="1.1"/>
    <rect x="9.8" y="11.3" width="4.4" height="3.8" rx=".9" fill="${AMBER}" stroke="${INK}" stroke-width="1.1"/>
    <circle cx="12" cy="13.3" r=".8" fill="${INK}"/>
    <path d="M3.4 9.2 5 7.2M20.6 9.2 19 7.2M3.4 14.8 5 16.8M20.6 14.8 19 16.8" stroke="${AMBER}" stroke-width="1.6"/>
  ${CLOSE}`,
  radar: `${OPEN}
    <path d="M4.4 19.8h15.2l-1.3-4.2H5.7z" fill="#15343d" stroke="${STEEL}" stroke-width="1.6"/>
    <path d="M12 15.6V11" stroke="${STEEL}" stroke-width="2"/>
    <path d="M5.6 10.4a6.4 6.4 0 0 1 12.8 0" fill="#0d2a34" stroke="${TEAL}" stroke-width="1.7"/>
    <path d="M7.8 10.2a4.2 4.2 0 0 1 8.4 0" stroke="${TEAL_LIGHT}" stroke-width="1.5"/>
    <path d="M12 10.4 15.8 6" stroke="${AMBER_LIGHT}" stroke-width="1.8"/>
    <circle cx="16.2" cy="5.5" r="1.5" fill="${AMBER}" stroke="${INK}" stroke-width="1"/>
    <path d="M2.8 13.8a10 10 0 0 1 2.2-6.4M21.2 13.8a10 10 0 0 0-2.2-6.4" stroke="${TEAL}" stroke-width="1.4" opacity=".65"/>
    <circle cx="12" cy="11.2" r="1.3" fill="${TEAL_LIGHT}"/>
  ${CLOSE}`,
  repair: `${OPEN}
    <path d="M6.2 4.2h11.6l2.4 3.2v9.2l-2.4 3.2H6.2l-2.4-3.2V7.4z" fill="#123039" stroke="${STEEL}" stroke-width="1.7" stroke-linejoin="round"/>
    <circle cx="12" cy="12" r="5.6" fill="#0a2027" stroke="#72f0b4" stroke-width="1.5"/>
    <path d="M10.4 8.8h3.2v3.2h3.2v3.2h-3.2v3.2h-3.2v-3.2H7.2v-3.2h3.2z" fill="#72f0b4" stroke="${INK}" stroke-width="1"/>
    <path d="M3.8 8.6 6.2 5.4M20.2 8.6 17.8 5.4M3.8 15.4l2.4 3.2M20.2 15.4l-2.4 3.2" stroke="${AMBER}" stroke-width="1.5"/>
  ${CLOSE}`,
  pdd: `${OPEN}
    <path d="M5 19.6 4 16.4l2-3.2h12l2 3.2-1 3.2z" fill="#15343d" stroke="${STEEL}" stroke-width="1.7"/>
    <circle cx="12" cy="12.2" r="5.2" fill="#0c252d" stroke="${CYAN}" stroke-width="1.7"/>
    <path d="M12 5.4V2.4M8.4 6.2 6.6 3.8M15.6 6.2l1.8-2.4" stroke="${STEEL}" stroke-width="1.7"/>
    <circle cx="12" cy="12.2" r="2" fill="${CYAN_LIGHT}" stroke="${INK}" stroke-width="1"/>
    <path d="M17.8 6.4a5.2 5.2 0 0 1 1.6 4.2M20.8 5.2a8.2 8.2 0 0 1 1.2 6.6M2.6 13.6a8 8 0 0 1 .9-4" stroke="${CYAN}" stroke-width="1.5" opacity=".8"/>
  ${CLOSE}`,
  raider: `${OPEN}
    <circle cx="7" cy="6.4" r="2" fill="${INK}" stroke="${STEEL}" stroke-width="1.2"/>
    <circle cx="7" cy="17.6" r="2" fill="${INK}" stroke="${STEEL}" stroke-width="1.2"/>
    <circle cx="17.6" cy="6.4" r="2" fill="${INK}" stroke="${STEEL}" stroke-width="1.2"/>
    <circle cx="17.6" cy="17.6" r="2" fill="${INK}" stroke="${STEEL}" stroke-width="1.2"/>
    <path d="M4.4 12 8 8.2h6.6l4.2 2.4.8 1.4-.8 1.4-4.2 2.4H8L4.4 12z" fill="#1a4049" stroke="${STEEL}" stroke-width="1.7"/>
    <path d="M10 10.2h4.8l2.4 1.8-2.4 1.8H10L8.4 12z" fill="${TEAL}" stroke="${INK}" stroke-width="1.2"/>
    <path d="M19.2 10.2h4.4M19.2 13.8h4.4" stroke="${STEEL}" stroke-width="1.7"/>
    <path d="M5 12 2.4 10.6M5 12 2.4 13.4" stroke="${AMBER}" stroke-width="1.6"/>
    <circle cx="12.2" cy="12" r=".9" fill="${CYAN_LIGHT}"/>
  ${CLOSE}`,
  artillery: `${OPEN}
    <circle cx="6.4" cy="8" r="2.2" fill="${INK}" stroke="${STEEL}" stroke-width="1.2"/>
    <circle cx="6.4" cy="16" r="2.2" fill="${INK}" stroke="${STEEL}" stroke-width="1.2"/>
    <circle cx="12.4" cy="8" r="2" fill="${INK}" stroke="${STEEL}" stroke-width="1.2"/>
    <circle cx="12.4" cy="16" r="2" fill="${INK}" stroke="${STEEL}" stroke-width="1.2"/>
    <path d="M3.6 12 6 8.6h8.8l3.2 2.2.8 1.2-.8 1.2-3.2 2.2H6L3.6 12z" fill="#1a4049" stroke="${STEEL}" stroke-width="1.6"/>
    <path d="M12 10.8h7.4v2.4H12z" fill="${STEEL}" stroke="${INK}" stroke-width="1.2"/>
    <path d="M18.2 9.4h4.4v5.2h-4.4z" fill="#0c252d" stroke="${AMBER}" stroke-width="1.3"/>
    <path d="M8 10.6h3.4v2.8H8z" fill="${TEAL}" stroke="${INK}" stroke-width="1.1"/>
    <path d="M2 9.2 1 7.4M2 14.8 1 16.6" stroke="${AMBER}" stroke-width="1.6"/>
    <path d="M20.4 8.4 22 6.8M20.4 15.6 22 17.2" stroke="${AMBER_LIGHT}" stroke-width="1.2" opacity=".7"/>
  ${CLOSE}`,
  builder: `${OPEN}
    <rect x="3.6" y="6.2" width="15" height="2.2" rx="1.1" fill="${INK}" stroke="${STEEL}" stroke-width="1.1"/>
    <rect x="3.6" y="15.6" width="15" height="2.2" rx="1.1" fill="${INK}" stroke="${STEEL}" stroke-width="1.1"/>
    <path d="M5 9.2h9.4l3 2.8-3 2.8H5L3.6 12z" fill="#1a4049" stroke="${STEEL}" stroke-width="1.6"/>
    <path d="M8 10.4h4l1.6 1.6L12 13.6H8L6.6 12z" fill="${AMBER}" stroke="${INK}" stroke-width="1.1"/>
    <path d="M14.4 12h3.2l3.2-3.6M17.6 12l3.2 3.6" stroke="${STEEL}" stroke-width="1.8"/>
    <path d="M20.4 7.4 22 6.4v2.4zM20.4 16.6 22 17.6v-2.4z" fill="${AMBER_LIGHT}" stroke="${INK}" stroke-width="1"/>
    <path d="M4.6 12h1.4" stroke="${TEAL_LIGHT}" stroke-width="1.6"/>
  ${CLOSE}`,
  airscout: `${OPEN}
    <path d="M12 2.6 14.4 9.4 21.6 12 14.4 14.6 12 21.4 9.6 14.6 2.4 12 9.6 9.4z" fill="#15343d" stroke="${STEEL}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M12 5.8 13.6 10.4 18.2 12 13.6 13.6 12 18.2 10.4 13.6 5.8 12 10.4 10.4z" fill="${TEAL}" stroke="${INK}" stroke-width="1.2"/>
    <circle cx="12" cy="12" r="2.2" fill="${CYAN_LIGHT}" stroke="${INK}" stroke-width="1"/>
    <circle cx="12" cy="12" r="9.4" stroke="${TEAL_LIGHT}" stroke-width="1.1" stroke-dasharray="2.4 3.2" opacity=".75"/>
    <path d="M4.2 4.6 6 6.4M19.8 4.6 18 6.4" stroke="${AMBER}" stroke-width="1.5"/>
  ${CLOSE}`,
  sound: `${OPEN}
    <path d="M4 9.4h3.3L12 5.6v12.8l-4.7-3.8H4z" fill="#15343d" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M15.2 9.1a4.2 4.2 0 0 1 0 5.8M18 6.6a7.8 7.8 0 0 1 0 10.8" stroke="${TEAL}" stroke-width="1.8" stroke-linecap="round"/>
  ${CLOSE}`,
  soundMute: `${OPEN}
    <path d="M4 9.4h3.3L12 5.6v12.8l-4.7-3.8H4z" fill="#15343d" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M15.4 9.4l5.2 5.2M20.6 9.4l-5.2 5.2" stroke="${RED}" stroke-width="2" stroke-linecap="round"/>
  ${CLOSE}`,
  alert: `${OPEN}
    <path d="M12 3.2 21.2 19.4H2.8z" fill="#3a1615" stroke="${RED}" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M12 9v4.6" stroke="${RED_LIGHT}" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="12" cy="16.4" r="1.2" fill="${RED_LIGHT}"/>
  ${CLOSE}`,
  swarm: `${OPEN}
    <circle cx="6.6" cy="7" r="1.9" fill="${INK}" stroke="${STEEL}" stroke-width="1.2"/>
    <circle cx="6.6" cy="17" r="1.9" fill="${INK}" stroke="${STEEL}" stroke-width="1.2"/>
    <circle cx="16" cy="7" r="1.9" fill="${INK}" stroke="${STEEL}" stroke-width="1.2"/>
    <circle cx="16" cy="17" r="1.9" fill="${INK}" stroke="${STEEL}" stroke-width="1.2"/>
    <path d="M2.8 12 5.6 8.8h8l5.2 2.4 1.6.8-1.6.8-5.2 2.4h-8L2.8 12z" fill="#1a4049" stroke="${STEEL}" stroke-width="1.6"/>
    <path d="M8.4 10.4h4.4l2.4 1.6-2.4 1.6H8.4L7 12z" fill="${TEAL}" stroke="${INK}" stroke-width="1.1"/>
    <path d="M17.4 9.6h4.2M17.4 14.4h4.2" stroke="${STEEL}" stroke-width="1.5"/>
    <path d="M3.8 12 1.6 10.8M3.8 12l-2.2 1.2" stroke="${AMBER}" stroke-width="1.5"/>
    <circle cx="10.6" cy="12" r=".8" fill="${CYAN_LIGHT}"/>
  ${CLOSE}`,
  missile: `${OPEN}
    <circle cx="5.6" cy="8" r="2" fill="${INK}" stroke="${STEEL}" stroke-width="1.2"/>
    <circle cx="5.6" cy="16" r="2" fill="${INK}" stroke="${STEEL}" stroke-width="1.2"/>
    <circle cx="12" cy="8" r="1.9" fill="${INK}" stroke="${STEEL}" stroke-width="1.2"/>
    <circle cx="12" cy="16" r="1.9" fill="${INK}" stroke="${STEEL}" stroke-width="1.2"/>
    <path d="M2.6 12 4.8 8.6h9.8l4 2.2 1 1.2-1 1.2-4 2.2H4.8L2.6 12z" fill="#1a4049" stroke="${STEEL}" stroke-width="1.6"/>
    <rect x="9" y="6.2" width="11.2" height="4.6" rx="1.4" fill="${STEEL_DARK}" stroke="${AMBER}" stroke-width="1.3"/>
    <rect x="9" y="13.2" width="11.2" height="4.6" rx="1.4" fill="${STEEL_DARK}" stroke="${AMBER}" stroke-width="1.3"/>
    <path d="M16.6 7.3 21.4 8.5l-4.8 1.2zM16.6 14.3 21.4 15.5l-4.8 1.2z" fill="${TEAL_LIGHT}" stroke="${INK}" stroke-width=".9"/>
    <circle cx="6.8" cy="12" r="1.2" fill="${TEAL}" stroke="${INK}" stroke-width=".8"/>
  ${CLOSE}`,
  siege: `${OPEN}
    <rect x="2.6" y="5" width="16.4" height="3" rx="1.5" fill="${INK}" stroke="${STEEL}" stroke-width="1.2"/>
    <rect x="2.6" y="16" width="16.4" height="3" rx="1.5" fill="${INK}" stroke="${STEEL}" stroke-width="1.2"/>
    <path d="M3.4 9.4h12.8l3.6 2.6-3.6 2.6H3.4L1.8 12z" fill="#1a4049" stroke="${STEEL}" stroke-width="1.6"/>
    <circle cx="11.6" cy="12" r="4.8" fill="#0c252d" stroke="${AMBER}" stroke-width="1.6"/>
    <path d="M13.6 8.8h5.6l1.8 1.2-1.8 1.2h-5.6z" fill="${STEEL_DARK}" stroke="${STEEL}" stroke-width="1.2"/>
    <path d="M20.4 8.2 22.6 7v3.2zM18.8 14.2h4.2v1.4h-4.2z" fill="${AMBER}" stroke="${INK}" stroke-width=".9"/>
    <circle cx="11.6" cy="12" r="1.8" fill="${TEAL}" stroke="${INK}" stroke-width=".9"/>
    <path d="M2 9.8 1 8.2M2 14.2 1 15.8" stroke="${AMBER}" stroke-width="1.5"/>
  ${CLOSE}`,
  reclaim: `${OPEN}
    <path d="M6.4 9.2A6.6 6.6 0 0 1 18 8.6M17.6 14.8A6.6 6.6 0 0 1 6 15.4" stroke="${AMBER}" stroke-width="1.9" stroke-linecap="round"/>
    <path d="M18.6 5.4v3.8h-3.8M5.4 18.6v-3.8h3.8" stroke="${AMBER_LIGHT}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M12 9.2 14.4 12 12 14.8 9.6 12z" fill="${AMBER}" stroke="${INK}" stroke-width="1.2"/>
    <path d="M12 10.5v3M10.7 12h2.6" stroke="${AMBER_LIGHT}" stroke-width="1"/>
  ${CLOSE}`,
};

export function iconSvg(name: string): string {
  return ICONS[name] ?? ICONS.target;
}

export const BRAND_MARK = `<svg viewBox="0 0 36 36" fill="none" aria-hidden="true">
  <path d="M18 2.5 31.5 10v16L18 33.5 4.5 26V10z" fill="#0b242b" stroke="#2fe3c0" stroke-width="1.8"/>
  <path d="M18 7 27 12.2v11.6L18 29l-9-5.2V12.2z" fill="#10343a" stroke="#1b6a66" stroke-width="1.2"/>
  <path d="M20.8 10.2 12 19h5.3l-2.6 7 9-9.4h-5.4z" fill="#93ffe2" stroke="#041015" stroke-width="1.2" stroke-linejoin="round"/>
  <circle cx="18" cy="18" r="13.2" stroke="#ffc35c" stroke-width="1.6" stroke-dasharray="3.5 5" opacity=".75"/>
</svg>`;
