import { NavBar, type Tab } from './NavBar';

type Props = {
  tab: Tab;
  onTabChange: (tab: Tab) => void;
  unfinishedCount: number;
};

export function AppHeader({ tab, onTabChange, unfinishedCount }: Props): JSX.Element {
  return (
    <header className="items-center gap-3 md:grid md:grid-cols-[1fr_auto_1fr] md:px-9 md:py-5">
      <p className="hidden font-display text-[1.4375rem] font-[680] tracking-[-0.03em] md:block">Paper Podcasts</p>
      <NavBar tab={tab} onTabChange={onTabChange} unfinishedCount={unfinishedCount} />
    </header>
  );
}
