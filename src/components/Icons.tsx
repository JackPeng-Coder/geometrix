import type { SVGProps } from 'react';

export type IconName =
  | 'logo'
  | 'graph'
  | 'geometry'
  | 'cube'
  | 'sigma'
  | 'plus'
  | 'minus'
  | 'trash'
  | 'eye'
  | 'eyeOff'
  | 'settings'
  | 'help'
  | 'undo'
  | 'redo'
  | 'save'
  | 'share'
  | 'download'
  | 'sun'
  | 'moon'
  | 'command'
  | 'close'
  | 'play'
  | 'pause'
  | 'chevronDown'
  | 'chevronRight'
  | 'chevronUp'
  | 'grip'
  | 'table'
  | 'target'
  | 'zoomIn'
  | 'zoomOut'
  | 'reset'
  | 'image'
  | 'folder'
  | 'file'
  | 'check'
  | 'alert'
  | 'info'
  | 'function'
  | 'palette'
  | 'panel'
  | 'book'
  | 'external'
  | 'sparkle'
  | 'arrowUp'
  | 'arrowDown'
  | 'dots'
  | 'layers'
  | 'compass'
  | 'ruler'
  | 'angle'
  | 'circle'
  | 'square'
  | 'point'
  | 'line'
  | 'arrowRight'
  | 'grid'
  | 'camera'
  | 'maximize'
  | 'minimize'
  | 'search'
  | 'copy'
  | 'rotate'
  | 'move'
  | 'pdf'
  | 'code'
  | 'printer';

interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  name: IconName;
  size?: number;
}

export function Icon({ name, size = 18, strokeWidth = 1.7, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {content(name)}
    </svg>
  );
}

function content(name: IconName) {
  switch (name) {
    case 'logo':
      return (
        <>
          <circle cx="12" cy="12" r="7.4" />
          <path d="M12 2.6v18.8M2.6 12h18.8" />
          <path d="M5.2 5.2l13.6 13.6M18.8 5.2L5.2 18.8" opacity="0.35" />
          <circle cx="12" cy="12" r="2.1" fill="currentColor" stroke="none" />
        </>
      );
    case 'graph':
      return (
        <>
          <path d="M4 3v17h17" />
          <path d="M7 16c2.4 0 2.7-7 5-7s2.8 4.5 5 4.5" />
          <circle cx="7" cy="16" r="1.1" fill="currentColor" stroke="none" />
        </>
      );
    case 'geometry':
      return (
        <>
          <path d="M4.2 18.6L10 5.2l9.6 4.4-6 9.6z" />
          <circle cx="4.2" cy="18.6" r="1.5" fill="currentColor" stroke="none" />
          <circle cx="10" cy="5.2" r="1.5" fill="currentColor" stroke="none" />
          <circle cx="19.6" cy="9.6" r="1.5" fill="currentColor" stroke="none" />
          <circle cx="13.6" cy="19.2" r="1.5" fill="currentColor" stroke="none" />
          <circle cx="11.6" cy="12" r="2.2" />
        </>
      );
    case 'cube':
      return (
        <>
          <path d="M12 2.9l8 4.6v9l-8 4.6-8-4.6v-9z" />
          <path d="M4 7.5l8 4.6 8-4.6M12 12.1v9" />
        </>
      );
    case 'sigma':
      return <path d="M18 4H6l6 8-6 8h12" />;
    case 'plus':
      return <path d="M12 5v14M5 12h14" />;
    case 'minus':
      return <path d="M5 12h14" />;
    case 'trash':
      return (
        <>
          <path d="M4 7h16M9 7V4.6h6V7M6.5 7l.8 12.4h9.4L17.5 7" />
          <path d="M10 10.5v5.5M14 10.5v5.5" />
        </>
      );
    case 'eye':
      return (
        <>
          <path d="M2.8 12S6 5.8 12 5.8 21.2 12 21.2 12 18 18.2 12 18.2 2.8 12 2.8 12z" />
          <circle cx="12" cy="12" r="2.8" />
        </>
      );
    case 'eyeOff':
      return (
        <>
          <path d="M3 3l18 18" />
          <path d="M10.6 6.1A9.7 9.7 0 0112 6c6 0 9.2 6 9.2 6a16 16 0 01-3 3.7M6.2 7.3A15.8 15.8 0 002.8 12S6 18 12 18a9.4 9.4 0 003.8-.8" />
        </>
      );
    case 'settings':
      return (
        <>
          <circle cx="12" cy="12" r="3.1" />
          <path d="M19.4 15a1.7 1.7 0 00.3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 00-1.9-.3 1.7 1.7 0 00-1 1.5V21h-4v-.1a1.7 1.7 0 00-1-1.5 1.7 1.7 0 00-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 00.3-1.9A1.7 1.7 0 003 14H3v-4h.1a1.7 1.7 0 001.5-1 1.7 1.7 0 00-.3-1.9L4.2 7 7 4.2l.1.1A1.7 1.7 0 009 4.6a1.7 1.7 0 001-1.5V3h4v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 00-.3 1.9 1.7 1.7 0 001.5 1h.1v4h-.1a1.7 1.7 0 00-1.5 1z" />
        </>
      );
    case 'help':
      return (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M9.5 9a2.6 2.6 0 114.3 2c-.9.7-1.8 1.2-1.8 2.5" />
          <circle cx="12" cy="17.2" r="0.9" fill="currentColor" stroke="none" />
        </>
      );
    case 'undo':
      return <path d="M9 7L4 12l5 5M4 12h9.2a5.8 5.8 0 015.8 5.8" />;
    case 'redo':
      return <path d="M15 7l5 5-5 5M20 12h-9.2A5.8 5.8 0 005 17.8" />;
    case 'save':
      return (
        <>
          <path d="M5 3.8h11.5L20 7.3V20H4V4z" />
          <path d="M8 3.8v6h8v-6M8 20v-6h8v6" />
        </>
      );
    case 'share':
      return (
        <>
          <circle cx="6" cy="12" r="2.4" />
          <circle cx="18" cy="6" r="2.4" />
          <circle cx="18" cy="18" r="2.4" />
          <path d="M8.2 10.9l7.6-3.8M8.2 13.1l7.6 3.8" />
        </>
      );
    case 'download':
      return <path d="M12 3v12M7 10l5 5 5-5M4 19h16" />;
    case 'sun':
      return (
        <>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </>
      );
    case 'moon':
      return <path d="M20.5 14.2A8.7 8.7 0 019.8 3.5 8.7 8.7 0 1020.5 14.2z" />;
    case 'command':
      return (
        <>
          <path d="M9 9h6v6H9z" />
          <path d="M9 9H6.5a2.5 2.5 0 112.5-2.5V9zM15 9h2.5A2.5 2.5 0 1015 6.5V9zM9 15H6.5A2.5 2.5 0 109 17.5V15zM15 15h2.5a2.5 2.5 0 11-2.5 2.5V15z" />
        </>
      );
    case 'close':
      return <path d="M5 5l14 14M19 5L5 19" />;
    case 'play':
      return <path d="M8 5.5l11 6.5-11 6.5z" fill="currentColor" stroke="none" />;
    case 'pause':
      return (
        <>
          <rect x="7" y="5" width="3.5" height="14" rx="1" fill="currentColor" stroke="none" />
          <rect x="13.5" y="5" width="3.5" height="14" rx="1" fill="currentColor" stroke="none" />
        </>
      );
    case 'chevronDown':
      return <path d="M6 9l6 6 6-6" />;
    case 'chevronRight':
      return <path d="M9 6l6 6-6 6" />;
    case 'chevronUp':
      return <path d="M6 15l6-6 6 6" />;
    case 'grip':
      return (
        <>
          <circle cx="9" cy="6" r="1" fill="currentColor" stroke="none" />
          <circle cx="15" cy="6" r="1" fill="currentColor" stroke="none" />
          <circle cx="9" cy="12" r="1" fill="currentColor" stroke="none" />
          <circle cx="15" cy="12" r="1" fill="currentColor" stroke="none" />
          <circle cx="9" cy="18" r="1" fill="currentColor" stroke="none" />
          <circle cx="15" cy="18" r="1" fill="currentColor" stroke="none" />
        </>
      );
    case 'table':
      return (
        <>
          <rect x="3.5" y="4.5" width="17" height="15" rx="1.5" />
          <path d="M3.5 9.5h17M3.5 14.5h17M9.5 4.5v15M15 4.5v15" />
        </>
      );
    case 'target':
      return (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <circle cx="12" cy="12" r="4.2" />
          <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
        </>
      );
    case 'zoomIn':
      return (
        <>
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="M15.5 15.5L21 21M10.5 7.8v5.4M7.8 10.5h5.4" />
        </>
      );
    case 'zoomOut':
      return (
        <>
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="M15.5 15.5L21 21M7.8 10.5h5.4" />
        </>
      );
    case 'reset':
      return (
        <>
          <path d="M4.5 9A8 8 0 1112 20a8 8 0 01-7-4" />
          <path d="M4.5 4.5V9H9" />
        </>
      );
    case 'image':
      return (
        <>
          <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
          <circle cx="8.5" cy="9.5" r="1.6" />
          <path d="M3.5 16l4.8-4.6L14 17M13 14l3-2.8 4.5 4.2" />
        </>
      );
    case 'folder':
      return <path d="M3.5 6.5A2 2 0 015.5 4.5h4l2 2h7a2 2 0 012 2v9a2 2 0 01-2 2h-13a2 2 0 01-2-2z" />;
    case 'file':
      return (
        <>
          <path d="M6 3.5h8l4 4V20H6z" />
          <path d="M14 3.5v4h4" />
        </>
      );
    case 'check':
      return <path d="M4.5 12.5l4.6 4.5L19.5 6.5" />;
    case 'alert':
      return (
        <>
          <path d="M12 3.5L21 19H3z" />
          <path d="M12 9v4.5" />
          <circle cx="12" cy="16.4" r="0.9" fill="currentColor" stroke="none" />
        </>
      );
    case 'info':
      return (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 10.5V17" />
          <circle cx="12" cy="7.5" r="0.9" fill="currentColor" stroke="none" />
        </>
      );
    case 'function':
      return <path d="M15 4.5c-2 0-2.6 1.2-3 3l-1.4 9c-.3 2-1 3-3 3M7.5 10.5h8" />;
    case 'palette':
      return (
        <>
          <path d="M12 21a9 9 0 110-18c4.7 0 8 3 8 6.4 0 2.6-1.7 4.2-4 4.2h-1.2c-1.2 0-2 .8-2 1.8 0 .5.2.9.4 1.3.3.5.5 1 .5 1.5 0 1.4-1 2.8-2.7 2.8z" />
          <circle cx="7.8" cy="11" r="1" fill="currentColor" stroke="none" />
          <circle cx="10" cy="7.5" r="1" fill="currentColor" stroke="none" />
          <circle cx="14.2" cy="7.5" r="1" fill="currentColor" stroke="none" />
        </>
      );
    case 'panel':
      return (
        <>
          <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
          <path d="M9.5 4.5v15" />
          <path d="M6 8h1M6 11h1M6 14h1" />
        </>
      );
    case 'book':
      return (
        <>
          <path d="M4 5.5A2 2 0 016 3.5h5v17H6a2 2 0 01-2-2z" />
          <path d="M20 5.5a2 2 0 00-2-2h-5v17h5a2 2 0 002-2z" />
        </>
      );
    case 'external':
      return <path d="M14 4h6v6M20 4l-9 9M18 14v5H5V6h5" />;
    case 'sparkle':
      return (
        <>
          <path d="M12 3l1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7z" />
          <path d="M18.5 15.5l.7 2.3 2.3.7-2.3.7-.7 2.3-.7-2.3-2.3-.7 2.3-.7z" />
        </>
      );
    case 'arrowUp':
      return <path d="M12 19V5M6 11l6-6 6 6" />;
    case 'arrowDown':
      return <path d="M12 5v14M6 13l6 6 6-6" />;
    case 'dots':
      return (
        <>
          <circle cx="5" cy="12" r="1.3" fill="currentColor" stroke="none" />
          <circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none" />
          <circle cx="19" cy="12" r="1.3" fill="currentColor" stroke="none" />
        </>
      );
    case 'layers':
      return (
        <>
          <path d="M12 3.5l9 4.6-9 4.6-9-4.6z" />
          <path d="M3 12.2l9 4.6 9-4.6M3 16.4l9 4.6 9-4.6" />
        </>
      );
    case 'compass':
      return (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M15.5 8.5l-2 5-5 2 2-5z" />
        </>
      );
    case 'ruler':
      return (
        <>
          <path d="M4.2 15.6L15.6 4.2l4.2 4.2L8.4 19.8z" />
          <path d="M7.5 12.3l2 2M10.3 9.5l2 2M13.1 6.7l2 2" />
        </>
      );
    case 'angle':
      return (
        <>
          <path d="M4 19h16M4 19L15 5" />
          <path d="M9.6 19a5.6 5.6 0 00-.8-2.8" />
        </>
      );
    case 'circle':
      return <circle cx="12" cy="12" r="8.2" />;
    case 'square':
      return <rect x="4" y="4" width="16" height="16" rx="1" />;
    case 'point':
      return (
        <>
          <circle cx="12" cy="12" r="3.2" fill="currentColor" stroke="none" />
          <circle cx="12" cy="12" r="7.4" />
        </>
      );
    case 'line':
      return <path d="M4 19L20 5" />;
    case 'arrowRight':
      return <path d="M4 12h15M13 6l6 6-6 6" />;
    case 'grid':
      return (
        <>
          <rect x="3.5" y="3.5" width="17" height="17" rx="1.5" />
          <path d="M3.5 9.2h17M3.5 14.8h17M9.2 3.5v17M14.8 3.5v17" />
        </>
      );
    case 'camera':
      return (
        <>
          <path d="M4 7.5h4l1.4-2h5.2l1.4 2h4v11H4z" />
          <circle cx="12" cy="13" r="3.6" />
        </>
      );
    case 'maximize':
      return <path d="M9 4H4v5M15 4h5v5M15 20h5v-5M9 20H4v-5" />;
    case 'minimize':
      return <path d="M4 9h5V4M20 9h-5V4M20 15h-5v5M4 15h5v5" />;
    case 'search':
      return (
        <>
          <circle cx="10.8" cy="10.8" r="6.3" />
          <path d="M15.5 15.5L21 21" />
        </>
      );
    case 'copy':
      return (
        <>
          <rect x="8" y="8" width="12" height="12" rx="2" />
          <path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2" />
        </>
      );
    case 'rotate':
      return (
        <>
          <path d="M20 11a8 8 0 10-2.3 5.7" />
          <path d="M20 4.5V11h-6.5" />
        </>
      );
    case 'move':
      return (
        <path d="M12 3v18M3 12h18M12 3l-2.5 2.5M12 3l2.5 2.5M12 21l-2.5-2.5M12 21l2.5-2.5M3 12l2.5-2.5M3 12l2.5 2.5M21 12l-2.5-2.5M21 12l-2.5 2.5" />
      );
    case 'pdf':
      return (
        <>
          <path d="M5 3.8h9.5L19 8.3V20H5z" />
          <path d="M14.5 3.8v4.5H19" />
          <path d="M8 15.5h1.6a1.6 1.6 0 010 3.2H8v-3.2zM8 15.5v5" />
          <path d="M13 20.5v-5h1.2a2.5 2.5 0 010 5H13z" />
        </>
      );
    case 'code':
      return <path d="M9 7l-5 5 5 5M15 7l5 5-5 5" />;
    case 'printer':
      return (
        <>
          <path d="M7 9V4h10v5" />
          <rect x="4" y="9" width="16" height="8" rx="1.6" />
          <path d="M7 14h10v6H7z" />
          <circle cx="17" cy="11.5" r="0.8" fill="currentColor" stroke="none" />
        </>
      );
    default:
      return null;
  }
}
