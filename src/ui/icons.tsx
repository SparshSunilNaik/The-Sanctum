import type { SVGProps } from 'react';

/** Minimal line icons drawn for Sanctum (24×24, stroke-based). */
const base = (props: SVGProps<SVGSVGElement>) => ({
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  ...props,
});

type P = SVGProps<SVGSVGElement>;

export const IconPlan = (p: P) => (
  <svg {...base(p)}>
    <rect x="3" y="4" width="18" height="16" rx="1.5" />
    <path d="M3 12h7M14 12h7M10 4v5M14 15v5" />
  </svg>
);
export const IconSun = (p: P) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
  </svg>
);
export const IconSunrise = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 17h16M7 17a5 5 0 0 1 10 0M12 4v4M5.6 10.6l1.4 1.4M18.4 10.6 17 12M2.5 20.5h19" />
  </svg>
);
export const IconSunset = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 15h16M7 15a5 5 0 0 1 10 0M3 19h18M9 7l3 3 3-3" />
  </svg>
);
export const IconMoon = (p: P) => (
  <svg {...base(p)}>
    <path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z" />
  </svg>
);
export const IconRain = (p: P) => (
  <svg {...base(p)}>
    <path d="M7 15a4 4 0 0 1-.6-7.95A6 6 0 0 1 18 8.5 3.5 3.5 0 0 1 17.5 15" />
    <path d="M9 17l-1 3M13 17l-1 3M17 17l-1 3" />
  </svg>
);
export const IconSnow = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5 12 6l2.5-1.5M9.5 19.5 12 18l2.5 1.5" />
  </svg>
);
export const IconWind = (p: P) => (
  <svg {...base(p)}>
    <path d="M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h7" />
  </svg>
);
export const IconFog = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 9h16M2.5 13h19M5 17h14M8 5h8" />
  </svg>
);
export const IconSound = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
    <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
  </svg>
);
export const IconMute = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
    <path d="M16 9.5l5 5M21 9.5l-5 5" />
  </svg>
);
export const IconSettings = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
    <circle cx="16" cy="7" r="2" />
    <circle cx="10" cy="17" r="2" />
  </svg>
);
export const IconClose = (p: P) => (
  <svg {...base(p)}>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);
export const IconFlame = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 21c3.9 0 6-2.6 6-6 0-4.5-4.5-6.5-4.5-11-2.5 1.5-4 4-3.8 6.5C8.5 10 8 8.5 8 7.5 6.6 9 6 11 6 13c0 4.5 2.1 8 6 8Z" />
  </svg>
);
export const IconPencil = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z" />
    <path d="M14.5 6.5l3 3" />
  </svg>
);
export const IconInk = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 3l4 8-4 10-4-10z" />
    <path d="M12 11v4" />
  </svg>
);
export const IconBrush = (p: P) => (
  <svg {...base(p)}>
    <path d="M19 3 9.5 12.5M8 14c-2.5 0-3.5 2-3.5 3.5S3.5 20 3 20c4 1 7-.5 7-3.5 0-1-.8-2.5-2-2.5Z" />
  </svg>
);
export const IconEraser = (p: P) => (
  <svg {...base(p)}>
    <path d="M8 20h12M5.5 15.5l9-9a2 2 0 0 1 2.8 0l1.2 1.2a2 2 0 0 1 0 2.8L11 18H8z" />
  </svg>
);
export const IconUndo = (p: P) => (
  <svg {...base(p)}>
    <path d="M9 14 4 9l5-5" />
    <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
  </svg>
);
export const IconRedo = (p: P) => (
  <svg {...base(p)}>
    <path d="m15 14 5-5-5-5" />
    <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
  </svg>
);
export const IconTrash = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13" />
  </svg>
);
export const IconPlus = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);
export const IconChevronLeft = (p: P) => (
  <svg {...base(p)}>
    <path d="m15 5-7 7 7 7" />
  </svg>
);
export const IconChevronRight = (p: P) => (
  <svg {...base(p)}>
    <path d="m9 5 7 7-7 7" />
  </svg>
);
export const IconDownload = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 4v11M7 10l5 5 5-5M4 20h16" />
  </svg>
);
export const IconPlay = (p: P) => (
  <svg {...base(p)}>
    <path d="M8 5v14l11-7z" />
  </svg>
);
export const IconPause = (p: P) => (
  <svg {...base(p)}>
    <path d="M8 5v14M16 5v14" />
  </svg>
);
export const IconHand = (p: P) => (
  <svg {...base(p)}>
    <path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 10V4a1.5 1.5 0 0 1 3 0v6M14 10V5.5a1.5 1.5 0 0 1 3 0V14c0 4-2.5 7-6 7-2.6 0-4-1.3-5.5-3.5L3.8 14.8a1.5 1.5 0 0 1 2.4-1.8L8 15" />
  </svg>
);
export const IconStand = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 19V5M6 11l6-6 6 6" />
  </svg>
);
export const IconRest = (p: P) => (
  <svg {...base(p)}>
    <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
  </svg>
);
export const IconExpand = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
  </svg>
);
export const IconBack = (p: P) => (
  <svg {...base(p)}>
    <path d="M15 5l-7 7 7 7" />
  </svg>
);
export const IconSearch = (p: P) => (
  <svg {...base(p)}>
    <circle cx="11" cy="11" r="6" />
    <path d="M20 20l-4.5-4.5" />
  </svg>
);
export const IconImage = (p: P) => (
  <svg {...base(p)}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <circle cx="9" cy="10" r="1.6" />
    <path d="M21 16l-5-5-8 8" />
  </svg>
);
export const IconBookmark = (p: P) => (
  <svg {...base(p)}>
    <path d="M7 4h10v16l-5-4-5 4z" />
  </svg>
);
export const IconLayers = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 3l9 5-9 5-9-5z" />
    <path d="M3 13l9 5 9-5" />
  </svg>
);
export const IconEdit = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 20h4L19 9l-4-4L4 16z" />
  </svg>
);
export const IconCalendar = (p: P) => (
  <svg {...base(p)}>
    <rect x="3.5" y="5" width="17" height="15" rx="2" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
  </svg>
);
export const IconLink = (p: P) => (
  <svg {...base(p)}>
    <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
    <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
  </svg>
);
export const IconSelect = (p: P) => (
  <svg {...base(p)}>
    <path d="M5 4l13 6-5.5 1.8L10 18z" />
  </svg>
);
export const IconMarker = (p: P) => (
  <svg {...base(p)}>
    <path d="M14 4l6 6-8 8H6v-6z" />
    <path d="M4 21h8" />
  </svg>
);
export const IconHighlighter = (p: P) => (
  <svg {...base(p)}>
    <path d="M9 15l-3 3h5l1-1M9 15l7-10 4 3-7 10z" />
    <path d="M4 21h16" opacity=".5" />
  </svg>
);
export const IconEraseObject = (p: P) => (
  <svg {...base(p)}>
    <path d="M5 8c3-3 8-3 11 1s-2 9-8 7" />
    <path d="M15 15l5 5M20 15l-5 5" />
  </svg>
);
export const IconShapes = (p: P) => (
  <svg {...base(p)}>
    <rect x="3.5" y="10" width="9" height="9" rx="1.5" />
    <circle cx="15.5" cy="8.5" r="5" />
  </svg>
);
export const IconConnector = (p: P) => (
  <svg {...base(p)}>
    <rect x="2.5" y="3.5" width="7" height="5" rx="1" />
    <rect x="14.5" y="15.5" width="7" height="5" rx="1" />
    <path d="M6 8.5c0 6 6 1 12 7" />
  </svg>
);
export const IconText = (p: P) => (
  <svg {...base(p)}>
    <path d="M5 6V4.5h14V6M12 4.5V20M9 20h6" />
  </svg>
);
export const IconRect = (p: P) => (
  <svg {...base(p)}>
    <rect x="4" y="6" width="16" height="12" rx="1.5" />
  </svg>
);
export const IconEllipse = (p: P) => (
  <svg {...base(p)}>
    <ellipse cx="12" cy="12" rx="8.5" ry="6.5" />
  </svg>
);
export const IconLine = (p: P) => (
  <svg {...base(p)}>
    <path d="M5 19L19 5" />
  </svg>
);
export const IconArrow = (p: P) => (
  <svg {...base(p)}>
    <path d="M5 19L19 5M10 5h9v9" />
  </svg>
);
export const IconCopy = (p: P) => (
  <svg {...base(p)}>
    <rect x="8" y="8" width="12" height="12" rx="2" />
    <path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8" />
  </svg>
);
export const IconFit = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
    <rect x="8.5" y="8.5" width="7" height="7" rx="1" />
  </svg>
);
export const IconEye = (p: P) => (
  <svg {...base(p)}>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
    <circle cx="12" cy="12" r="2.8" />
  </svg>
);
export const IconLock = (p: P) => (
  <svg {...base(p)}>
    <rect x="5" y="10.5" width="14" height="10" rx="2" />
    <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
  </svg>
);
export const IconUp = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 19V5M6 11l6-6 6 6" />
  </svg>
);
