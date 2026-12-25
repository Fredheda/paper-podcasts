import { Icon } from './Icon';

export type ToastTone = 'success' | 'info' | 'error';

const TONE_CLASSES: Record<ToastTone, string> = {
  success: 'bg-marigold text-on-marigold',
  info: 'bg-bar text-on-bar',
  error: 'bg-tomato text-on-tomato'
};

export function Toast({ tone, message }: { tone: ToastTone; message: string }): JSX.Element {
  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-[calc(var(--tab-bar-space)+var(--player-space)+0.875rem)] z-50 flex justify-center">
      <p
        role={tone === 'error' ? 'alert' : 'status'}
        className={`flex animate-slide-up items-center gap-2.5 rounded-card px-5 py-3.5 text-[0.9375rem] font-semibold max-md:w-full ${TONE_CLASSES[tone]}`}
      >
        {tone === 'success' && <Icon name="check" className="size-[1.0625rem]" />}
        {message}
      </p>
    </div>
  );
}
