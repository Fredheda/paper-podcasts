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
  /** Null for an uploaded PDF. */
  arxiv_url: string | null;
  audio_url: string | null;
};

export type LibraryContent = {
  arxiv_id: string;
  summary_text: string | null;
};

type BoardColor = 'ink' | 'muted' | 'red' | 'blue' | 'green' | 'gold' | 'plum';
export type Point = [x: number, y: number];

type Area = { x: number; y: number; width: number; height: number };
type Centred = { x: number; y: number; size: number; label: string };

/** Shapes that are more than lines: they fill, grow or keep moving. */
export type BoardFigure =
  | ({ shape: 'picture'; name: string } & Centred)
  /** SVG paths in a 100 by 100 square. */
  | ({ shape: 'sketch'; paths: string[] } & Centred)
  | ({
      shape: 'chart';
      kind: 'bars' | 'line';
      labels: string[];
      values: number[];
      unit: string;
      highlight: number | null;
    } & Area)
  | ({
      shape: 'heatmap';
      rows: string[];
      columns: string[];
      values: number[][];
      highlight: [row: number, column: number] | null;
    } & Area)
  | ({ shape: 'network'; layers: number[]; labels: string[] } & Area);

/** Coordinates are inside the step's section, which is 800 by 500. */
export type BoardStep = { section: number; color: BoardColor; start: number } & (
  | { shape: 'text'; x: number; y: number; text: string; size: 'small' | 'medium' | 'large' }
  | { shape: 'line' | 'arrow'; points: Point[]; bend: number; flow?: boolean; to_section?: number | null }
  | { shape: 'ellipse' | 'point'; x: number; y: number; rx: number; ry: number; label?: string }
  | ({ shape: 'box'; filled: boolean; label?: string } & Area)
  | BoardFigure
);

export type Board = {
  sections: string[];
  steps: BoardStep[];
  /** The words of each spoken sentence. */
  captions: { start: number; text: string }[][];
};

export type SuggestedPaper = Paper & {
  /** Why Claude suggests it. */
  reason: string;
};

export type RelationKind = 'builds_on' | 'challenges' | 'alternative';

/** How the finished papers of a library relate. Each one is in exactly one topic. */
export type PaperMap = {
  topics: { name: string; papers: { arxiv_id: string; label: string }[] }[];
  relations: { source: string; target: string; kind: RelationKind; reason: string }[];
};

export type ChatMessage = {
  role: 'user' | 'assistant';
  content: string;
};

export type ChatDrawing = { title: string; steps: BoardStep[] };

/** One message on the page: its text, drawings and suggested papers, in the order in which they were written. */
export type ChatEntry = {
  role: ChatMessage['role'];
  parts: (string | ChatDrawing | SuggestedPaper[])[];
};
