import { summaryTextToSafeHtml } from '../lib/summaryHtml';

export function RichSummaryBlock({ summaryText }: { summaryText: string }): JSX.Element {
  if (!summaryText.trim()) {
    return <p className="text-slate-500">No summary available.</p>;
  }

  const safeHtml = summaryTextToSafeHtml(summaryText);
  if (!safeHtml.trim()) {
    return <p className="text-slate-500">No summary available.</p>;
  }

  return (
    <div
      className="max-h-72 overflow-y-auto rounded-lg bg-white px-3 py-2 text-[0.95rem] leading-relaxed text-slate-800
      [&_h1]:mb-2 [&_h1]:mt-4 [&_h1]:text-xl [&_h1]:font-bold
      [&_h2]:mb-2 [&_h2]:mt-4 [&_h2]:text-lg [&_h2]:font-bold
      [&_h3]:mb-1 [&_h3]:mt-3 [&_h3]:text-base [&_h3]:font-semibold
      [&_p]:my-2
      [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5
      [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5
      [&_li]:my-1
      [&_strong]:font-semibold
      [&_em]:italic
      [&_code]:rounded [&_code]:bg-slate-100 [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-[0.9em]"
      dangerouslySetInnerHTML={{ __html: safeHtml }}
    />
  );
}
