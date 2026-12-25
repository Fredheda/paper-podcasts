import { Icon } from './Icon';

export type Tab = 'search' | 'queue' | 'library';

const TABS: { id: Tab; label: string; shortcut: string }[] = [
  { id: 'search', label: 'Search', shortcut: '1' },
  { id: 'queue', label: 'Queue', shortcut: '2' },
  { id: 'library', label: 'Library', shortcut: '3' }
];

type Props = {
  tab: Tab;
  onTabChange: (tab: Tab) => void;
  unfinishedCount: number;
};

export function NavBar({ tab, onTabChange, unfinishedCount }: Props): JSX.Element {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-3 bottom-[calc(var(--tab-bar-space)-4rem)] z-40 grid grid-cols-3 gap-1 rounded-full bg-surface p-1.5 max-md:shadow-float md:static md:flex md:gap-0.5 md:p-[5px]"
    >
      {TABS.map(({ id, label, shortcut }) => (
        <button
          key={id}
          type="button"
          className={`tab-btn ${tab === id ? 'tab-btn-active' : ''}`}
          aria-current={tab === id ? 'page' : undefined}
          aria-keyshortcuts={shortcut}
          title={`Shortcut: ${shortcut}`}
          onClick={() => onTabChange(id)}
        >
          <Icon name={id} className="size-[1.1875rem] max-[380px]:hidden md:hidden" />
          {label}
          {id === 'queue' && unfinishedCount > 0 && (
            <span className="rounded-full bg-tomato px-[7px] py-0.5 text-xs leading-tight text-on-tomato">
              {unfinishedCount}
              <span className="sr-only"> unfinished</span>
            </span>
          )}
        </button>
      ))}
    </nav>
  );
}
