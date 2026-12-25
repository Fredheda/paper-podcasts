import { useMemo } from 'react';
import { summaryTextToSafeHtml } from '../lib/summaryHtml';

export function RichSummaryBlock({
  summaryText,
  isLoading
}: {
  summaryText: string;
  isLoading: boolean;
}): JSX.Element {
  const safeHtml = useMemo(() => summaryTextToSafeHtml(summaryText), [summaryText]);

  if (!safeHtml.trim()) {
    return <p className="text-muted">{isLoading ? 'Loading summary...' : 'No summary available.'}</p>;
  }

  return <div className="summary" dangerouslySetInnerHTML={{ __html: safeHtml }} />;
}
