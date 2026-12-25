import { NavBar, type Tab } from './NavBar';

type Props = {
  tab: Tab;
  onTabChange: (tab: Tab) => void;
  unfinishedCount: number;
  backendOnline: boolean | null;
};

export function AppHeader({ tab, onTabChange, unfinishedCount, backendOnline }: Props): JSX.Element {
  return (
    <header className="items-center gap-3 md:grid md:grid-cols-[1fr_auto_1fr] md:px-9 md:py-5">
      <p className="hidden font-display text-[1.4375rem] font-[680] tracking-[-0.03em] md:block">Paper Podcasts</p>
      <NavBar tab={tab} onTabChange={onTabChange} unfinishedCount={unfinishedCount} />
      <BackendStatus online={backendOnline} />
    </header>
  );
}

function BackendStatus({ online }: { online: boolean | null }): JSX.Element {
  const label = online === null ? 'Connecting' : online ? 'Online' : 'Offline';
  const dotColour = online === null ? 'bg-marigold' : online ? 'bg-good' : 'bg-bad';

  return (
    <p
      role="status"
      className={`items-center gap-2 text-sm text-muted max-md:px-4 max-md:pt-4 md:flex md:justify-self-end ${
        online === false ? 'flex' : 'hidden'
      }`}
    >
      <span className={`size-2 rounded-full ${dotColour}`} />
      {label}
    </p>
  );
}
