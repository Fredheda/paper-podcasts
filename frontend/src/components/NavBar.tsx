import { NavButton } from './NavButton';

export type Tab = 'search' | 'queue' | 'library';

type Props = {
  tab: Tab;
  onTabChange: (tab: Tab) => void;
  backendOnline: boolean | null;
};

export function NavBar({ tab, onTabChange, backendOnline }: Props): JSX.Element {
  return (
    <div className="glass-card p-3">
      <div className="flex flex-wrap items-center gap-2">
        <NavButton active={tab === 'search'} onClick={() => onTabChange('search')} label="Search" />
        <NavButton active={tab === 'queue'} onClick={() => onTabChange('queue')} label="Queue" />
        <NavButton active={tab === 'library'} onClick={() => onTabChange('library')} label="Library" />
        <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-500">
          Shortcuts: `/` focus, `1/2/3` tabs
        </span>
        <div className="ml-auto inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold">
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              backendOnline === true
                ? 'bg-emerald-500'
                : backendOnline === false
                ? 'bg-rose-500'
                : 'bg-amber-500'
            }`}
          />
          {backendOnline === null && 'Checking backend'}
          {backendOnline === true && 'Backend online'}
          {backendOnline === false && 'Backend offline'}
        </div>
      </div>
    </div>
  );
}
