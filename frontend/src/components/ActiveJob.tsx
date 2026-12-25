import type { Job } from '../types';
import { Icon } from './Icon';
import { PaperCover } from './PaperCover';

const STEPS = [
  { stage: 'downloading', label: 'Download' },
  { stage: 'extracting', label: 'Extract' },
  { stage: 'summarizing', label: 'Summarise' },
  { stage: 'generating_audio', label: 'Record' }
];

export function ActiveJob({ job }: { job: Job }): JSX.Element {
  const currentStep = STEPS.findIndex((step) => step.stage === job.stage);

  return (
    <article className="animate-fade-in rounded-[1.75rem] bg-pink p-5 text-on-pink md:rounded-panel md:p-8">
      <div className="flex items-center gap-4 md:gap-6">
        <PaperCover arxivId={job.arxiv_id} className="w-21 rounded-row inset-ring inset-ring-on-pink/25 md:w-33" />
        <div className="min-w-0">
          <p className="text-[0.9375rem] font-semibold">Making this one now</p>
          <h2 className="mt-1.5 text-[1.375rem] leading-[1.05] md:text-[2.5rem]">{job.title}</h2>
        </div>
      </div>
      <ol className="mt-5 grid grid-cols-4 gap-2 md:mt-7">
        {STEPS.map((step, index) => (
          <Step
            key={step.stage}
            label={step.label}
            state={index < currentStep ? 'done' : index === currentStep ? 'current' : 'waiting'}
          />
        ))}
      </ol>
    </article>
  );
}

function Step({ label, state }: { label: string; state: 'done' | 'current' | 'waiting' }): JSX.Element {
  const colours = {
    done: 'bg-plum text-on-plum',
    current: 'bg-white text-on-pink',
    waiting: 'bg-pink-soft text-on-pink'
  }[state];

  return (
    <li
      aria-current={state === 'current' ? 'step' : undefined}
      className={`flex min-h-14 flex-col justify-between gap-1.5 rounded-[1.125rem] px-1.5 py-2.5 text-xs font-[640] md:min-h-[4.875rem] md:px-4.5 md:py-4 md:text-[0.9375rem] ${colours}`}
    >
      {state === 'done' ? (
        <Icon name="check" className="size-4" />
      ) : (
        <span className={`size-3.5 rounded-full border-[2.5px] border-plum ${state === 'current' ? 'bg-plum' : ''}`} />
      )}
      <span>
        {label}
        {state === 'done' && <span className="sr-only"> done</span>}
      </span>
    </li>
  );
}
