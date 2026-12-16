import type { ReactNode } from 'react';

const base = { fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;

const make = (w: number, d: ReactNode, sw = 1.8) =>
  function Icon({ className }: { className?: string }) {
    return (
      <svg className={className} viewBox="0 0 24 24" width={w || undefined} height={w || undefined} strokeWidth={sw} {...base}>
        {d}
      </svg>
    );
  };

export const IconBack = make(24, <path d="m15 5-7 7 7 7" />, 2);
export const IconChev = make(0, <path d="m9 6 6 6-6 6" />, 2);
export const IconDown = make(0, <path d="m6 9 6 6 6-6" />, 2);
export const IconNet = make(0, (
  <>
    <path d="M4 8h9M19 8h1M4 16h1M11 16h9" />
    <circle cx="16" cy="8" r="2.5" />
    <circle cx="8" cy="16" r="2.5" />
  </>
));
export const IconDoc = make(0, (
  <>
    <path d="M7 3h7l4 4v14H7z" />
    <path d="M14 3v4h4M10 12h5M10 16h5" />
  </>
));
export const IconFolder = make(0, <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />);
export const IconCheck = make(0, (
  <>
    <rect x="4" y="4" width="16" height="16" rx="3" />
    <path d="m8.5 12 2.5 2.5 4.5-5" />
  </>
));
export const IconInfo = make(0, (
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5M12 8v.01" />
  </>
));
export const IconDownload = make(0, <path d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14" />);
export const IconShare = make(0, (
  <>
    <circle cx="6" cy="12" r="2.5" />
    <circle cx="17" cy="6" r="2.5" />
    <circle cx="17" cy="18" r="2.5" />
    <path d="m8.2 10.8 6.6-3.6M8.2 13.2l6.6 3.6" />
  </>
));
export const IconLink = make(0, (
  <>
    <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
    <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
  </>
));
export const IconQr = make(0, (
  <>
    <rect x="4" y="4" width="6" height="6" />
    <rect x="14" y="4" width="6" height="6" />
    <rect x="4" y="14" width="6" height="6" />
    <path d="M14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2" />
  </>
));
export const IconSend = make(0, (
  <>
    <path d="M21 3 10 14" />
    <path d="m21 3-7 18-4-7-7-4z" />
  </>
));
export const IconUpload = make(0, (
  <>
    <path d="M12 20V8" />
    <path d="m7 13 5-5 5 5" />
    <path d="M5 4h14" />
  </>
));
export const IconLock = make(0, (
  <>
    <rect x="5" y="11" width="14" height="9" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </>
));
export const IconBug = make(0, (
  <>
    <rect x="7" y="7" width="10" height="13" rx="5" />
    <path d="M12 9v11M4 12h3M17 12h3M5 18l2.5-1.5M19 18l-2.5-1.5M9 4l1.5 2.5M15 4l-1.5 2.5" />
  </>
));
export const IconCamera = make(0, (
  <>
    <path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
    <circle cx="12" cy="13" r="3.5" />
  </>
));
export const IconSearch = make(0, (
  <>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m16 16 4 4" />
  </>
));
export const IconTrash = make(0, <path d="M5 7h14M10 7V5h4v2m-8 0 1 12h8l1-12" />);
export const IconCopy = make(0, (
  <>
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M5 15V6a2 2 0 0 1 2-2h9" />
  </>
));
export const IconList = make(0, <path d="M4 6h16M4 12h16M4 18h16" />);
export const IconBolt = make(0, <path d="M13 2 5 13h6l-1 9 8-11h-6z" />);
export const IconMeter = make(0, (
  <>
    <rect x="5" y="2.5" width="14" height="19" rx="2.5" />
    <path d="M8.5 5.5h7v3.5h-7zM9.5 15.5a2.5 2.5 0 1 1 5 0M12 15.5l1.5-1.8" />
    <circle cx="9.5" cy="19" r=".6" />
    <circle cx="14.5" cy="19" r=".6" />
  </>
));
export const IconPanel = make(0, (
  <>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="M9 4v16M15 4v16" />
  </>
));

export function Brand() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M13 3 5 14h6l-1 7 8-11h-6z" />
    </svg>
  );
}
export const IconDone = make(0, <path d="m5 12.5 4.5 4.5L19 7.5" />, 2.2);
export const IconAlert = make(0, (
  <>
    <path d="M12 4 2.5 20h19z" />
    <path d="M12 10v4M12 17v.01" />
  </>
));
export const IconClose = make(0, <path d="M6 6l12 12M18 6 6 18" />, 2);
export const IconBulb = make(0, (
  <>
    <path d="M9 18h6M10 21h4" />
    <path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z" />
  </>
));
export const IconSocket = make(0, (
  <>
    <circle cx="12" cy="12" r="8.5" />
    <circle cx="9" cy="12" r="1.2" />
    <circle cx="15" cy="12" r="1.2" />
  </>
));
export const IconRooms = make(0, (
  <>
    <path d="M3 4h18v16H3z" />
    <path d="M12 4v7H3M12 15v5M16 11h5" />
  </>
));
export const IconPlan = make(0, (
  <>
    <path d="M3 4h18v16H3z" />
    <path d="M10 4v6M3 13h7v7M14 13h7M17 13v-3" />
  </>
));
export const IconWire = make(0, (
  <>
    <path d="M3 17h4c3 0 3-10 6-10s3 10 6 10h2" />
    <path d="M3 14v6M21 14v6" />
  </>
));
export const IconPrint = make(0, (
  <>
    <path d="M7 9V4h10v5" />
    <rect x="3" y="9" width="18" height="8" rx="2" />
    <path d="M7 14h10v6H7z" />
  </>
));
export const IconLan = make(0, (
  <>
    <rect x="5" y="5" width="14" height="12" rx="1.5" />
    <path d="M9 17v3h6v-3M9 9v3M12 9v3M15 9v3" />
  </>
));
export const IconHeat = make(0, (
  <>
    <path d="M4 19h16" />
    <path d="M8 15c-1.5-1.7 1.5-3.3 0-5s1.5-3.3 0-5M12 15c-1.5-1.7 1.5-3.3 0-5s1.5-3.3 0-5M16 15c-1.5-1.7 1.5-3.3 0-5s1.5-3.3 0-5" />
  </>
));
export const IconGear = make(0, (
  <>
    <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
    <circle cx="12" cy="12" r="3" />
  </>
));
export const IconUser = make(0, <path d="M12 4a4 4 0 1 0 0 8 4 4 0 1 0 0-8zM4.5 20a7.5 7.5 0 0 1 15 0" />);
export const IconTools = make(0, <path d="M14.7 6.3a4 4 0 0 0-5.4 5.1L4 16.7 7.3 20l5.3-5.3a4 4 0 0 0 5.1-5.4l-2.6 2.6-2.3-.7-.7-2.3z" />);
export const IconPlus = make(0, <path d="M12 5v14M5 12h14" />, 2);
export const IconGrid = make(0, (
  <>
    <rect x="4" y="4" width="7" height="7" rx="1.5" />
    <rect x="13" y="4" width="7" height="7" rx="1.5" />
    <rect x="4" y="13" width="7" height="7" rx="1.5" />
    <rect x="13" y="13" width="7" height="7" rx="1.5" />
  </>
));
export const IconCompare = make(0, <path d="M8 4v16M8 4 5 7M8 4l3 3M16 20V4M16 20l-3-3M16 20l3-3" />);
export const IconCart = make(0, (
  <>
    <path d="M3 4h2.5l2.2 10.5h10L20 7H7" />
    <circle cx="9" cy="19" r="1.4" />
    <circle cx="17" cy="19" r="1.4" />
  </>
));
export const IconBook = make(0, <path d="M5 4.5h9.5A2.5 2.5 0 0 1 17 7v13H7.5A2.5 2.5 0 0 1 5 17.5zM5 17.5A2.5 2.5 0 0 1 7.5 15H17M19 6v14" />);
export const IconCap = make(0, <path d="m2.5 9.5 9.5-5 9.5 5-9.5 5zM6.5 11.6v4.4c0 1.6 2.5 3 5.5 3s5.5-1.4 5.5-3v-4.4M21.5 9.5v5" />);
export const IconSpark = make(0, <path d="M12 3.5 13.9 9l5.6 2-5.6 2L12 18.5 10.1 13l-5.6-2 5.6-2zM18.5 3.5v3M17 5h3" />);
export const IconOut = make(0, <path d="M14 4.5h5.5V10M19.5 4.5 11 13M17 14v5.5H4.5V7H10" />);
export const IconSort = make(0, <path d="M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3" />);
export const IconNote = make(0, <path d="M5 4.5h14v11l-4 4H5zM15 19.5v-4h4M8.5 9h7M8.5 12.5h4" />);
export const IconKeys = make(0, <path d="M3.5 7h17v10h-17zM7 10.5h1M10.5 10.5h1M14 10.5h1M17 10.5h0M8 14h8" />);
export const IconMoon = make(0, <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />);
export const IconSun = make(0, <path d="M12 4V2M12 22v-2M4 12H2M22 12h-2M5.6 5.6 4.2 4.2M19.8 19.8l-1.4-1.4M5.6 18.4l-1.4 1.4M19.8 4.2l-1.4 1.4M12 7a5 5 0 1 0 0 10 5 5 0 1 0 0-10z" />);
export const IconStOk = make(0, <path d="M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18zM8 12l3 3 5-6" />);
export const IconStWarn = make(0, <path d="M12 4l9 16H3zM12 10v4M12 17h.01" />);
export const IconStBad = make(0, <path d="M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18zM9 9l6 6M15 9l-6 6" />);
export function IconTick({ wait }: { wait?: boolean }) {
  return (
    <svg className={'tick' + (wait ? ' wait' : '')} viewBox="0 0 22 14" width="20" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={wait ? 'M5 7l4 4 8-9' : 'M1 7l4 4 8-9M9 10l1 1 9-10'} />
    </svg>
  );
}
