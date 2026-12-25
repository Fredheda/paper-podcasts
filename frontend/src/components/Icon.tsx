const PATHS = {
  search: 'M4 10.5a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0-13 0M15.5 15.5 21 21',
  queue: 'M4 6h16M4 12h16M4 18h9',
  library: 'M5 4v16M10 4v16M15 4.5l4.5 15',
  check: 'M5 12.5 10 17.5 19.5 7',
  close: 'M6 6l12 12M18 6 6 18',
  expand: 'M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7',
  collapse: 'M20 10h-6V4M14 10l6-6M4 14h6v6M10 14l-6 6',
  send: 'M12 20V5M5.5 11 12 4.5 18.5 11',
  chat: 'M20 4H4v13h4v4l5-4h7z',
  play: 'M7 4.5v15l12.5-7.5z',
  pause: 'M7 4.5h3.6v15H7zM13.4 4.5H17v15h-3.6z',
  back: 'M4 12a8 8 0 1 0 2.6-5.9M4 4v4.5h4.5',
  forward: 'M20 12a8 8 0 1 1-2.6-5.9M20 4v4.5h-4.5',
  external: 'M8 16 17 7M9.5 7H17v7.5',
  chevronDown: 'M5 9l7 7 7-7',
  chevronLeft: 'M15 5l-7 7 7 7'
};

type Props = {
  name: keyof typeof PATHS;
  className?: string;
};

export function Icon({ name, className = 'size-5' }: Props): JSX.Element {
  const solid = name === 'play' || name === 'pause';

  return (
    <svg
      aria-hidden="true"
      className={`flex-none ${className}`}
      viewBox="0 0 24 24"
      fill={solid ? 'currentColor' : 'none'}
      stroke={solid ? 'none' : 'currentColor'}
      strokeWidth={name === 'check' ? 2.6 : 1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
