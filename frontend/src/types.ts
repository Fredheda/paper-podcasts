type Author = {
  name: string;
};

export type Paper = {
  arxiv_id: string;
  title: string;
  authors: Author[];
  abstract: string;
  published: string;
};

export type SearchResponse = {
  papers: Paper[];
};

export type EnqueueResponse = {
  queued_count: number;
  skipped_count: number;
};

export type Job = {
  arxiv_id: string;
  title: string;
  stage: string;
  is_active: boolean;
  queue_position: number | null;
  error: string | null;
};

export type JobCounts = {
  queued: number;
  active: number;
  completed: number;
  failed: number;
};

export type JobsResponse = {
  counts: JobCounts;
  jobs: Job[];
};

export type LibraryItem = {
  title: string;
  arxiv_id: string;
  authors: Author[];
  status: string;
  listen_status: string;
  last_listened_at: string | null;
  arxiv_url: string;
  audio_url: string | null;
};

export type LibraryContent = {
  arxiv_id: string;
  summary_text: string | null;
};

type BoardColor = 'ink' | 'muted' | 'red' | 'blue' | 'green' | 'gold' | 'plum';
export type Point = [x: number, y: number];

/** Coordinates are inside the step's section, which is 800 by 500. */
export type BoardStep = { section: number; color: BoardColor; start: number } & (
  | { shape: 'text'; x: number; y: number; text: string; size: 'small' | 'medium' | 'large' }
  | { shape: 'line' | 'arrow'; points: Point[]; bend: number }
  | { shape: 'ellipse' | 'point'; x: number; y: number; rx: number; ry: number }
  | { shape: 'box'; x: number; y: number; width: number; height: number; filled: boolean }
);

export type Board = {
  sections: string[];
  steps: BoardStep[];
  /** The words of each spoken sentence. */
  captions: { start: number; text: string }[][];
};

export type ChatMessage = {
  role: 'user' | 'assistant';
  content: string;
};
