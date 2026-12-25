const PATHS = {
  search: 'M4 10.5a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0-13 0M15.5 15.5 21 21',
  queue: 'M4 6h16M4 12h16M4 18h9',
  library: 'M5 4v16M10 4v16M15 4.5l4.5 15',
  check: 'M5 12.5 10 17.5 19.5 7',
  close: 'M6 6l12 12M18 6 6 18',
  expand: 'M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7',
  collapse: 'M20 10h-6V4M14 10l6-6M4 14h6v6M10 14l-6 6',
  send: 'M12 20V5M5.5 11 12 4.5 18.5 11',
  chat: 'M20 4H4v13h4v4l5-4h7z'
};

type Props = {
  name: keyof typeof PATHS;
  className?: string;
};

export function Icon({ name, className = 'size-5' }: Props): JSX.Element {
  return (
    <svg
      aria-hidden="true"
      className={`flex-none ${className}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === 'check' ? 2.6 : 1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
