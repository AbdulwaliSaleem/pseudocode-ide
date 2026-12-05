/**
 * A practice question from the buddy (api/buddy.js modes "practice" and "convert"), kept on the program that holds
 * the student's answer (Program.task). Same fields as the website's `pide.lastTask` (js/buddy.js).
 */
export type MarkPoint = { point: string; marks: number };
export type Task = {
  title: string;
  marks?: number;
  question: string;
  starter?: string;
  solution?: string;
  tests?: { name: string; input: string; expected: string }[];
  markScheme?: MarkPoint[];
  /** The mark scheme came from the student (the official one), not the AI. */
  msOfficial?: boolean;
  /** Set when this is a classroom task: the assignment's id (handed in with Hand in, see src/classes/). */
  assignmentId?: string;
  /** Exam mode is running on this question: tests hidden, no marking or model answer until it is submitted. */
  exam?: boolean;
  /** The last marking, as Markdown (shown on the Question screen). */
  lastMark?: string;
};

export const PRACTICE_TOPICS: [string, string][] = [
  ['mixed', 'Mixed scenario (Paper 2 style)'], ['totalling', 'Totalling and counting'], ['maxmin', 'Max, min and average'],
  ['validation', 'Validation'], ['arrays', '1D arrays'], ['arrays2d', '2D arrays'], ['strings', 'String handling'],
  ['search', 'Linear search'], ['sort', 'Bubble sort'], ['selection', 'IF and CASE'], ['loops', 'Loops'],
  ['subroutines', 'Procedures and functions'], ['files', 'File handling'],
];

export const slugName = (title: string) =>
  (title || 'practice').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'practice';
