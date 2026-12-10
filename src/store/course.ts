import { PASS_ACCURACY, PASS_RUNS } from '../course/lessons';
import { loadJson, saveJson } from './jsonStore';

export interface LessonProgress {
  runs: number[]; // accuracies, oldest first
  passed: boolean;
  lastRun?: string; // ISO date
}

export type CourseProgress = Record<string, LessonProgress>;

export const loadCourse = async () => (await loadJson<CourseProgress>('course')) ?? {};
export const saveCourse = (p: CourseProgress) => saveJson('course', p);

export function recordLessonRun(progress: CourseProgress, lessonId: string, accuracy: number): CourseProgress {
  const prev = progress[lessonId] ?? { runs: [], passed: false };
  const runs = [...prev.runs, accuracy].slice(-50);
  const recent = runs.slice(-PASS_RUNS);
  const avg = recent.reduce((a, b) => a + b, 0) / recent.length;
  const passed = prev.passed || (recent.length >= PASS_RUNS && avg >= PASS_ACCURACY);
  return { ...progress, [lessonId]: { runs, passed, lastRun: new Date().toISOString() } };
}

/** Average of the latest three runs (or fewer, if fewer exist). */
export function recentAverage(p?: LessonProgress) {
  if (!p?.runs.length) return null;
  const r = p.runs.slice(-PASS_RUNS);
  return r.reduce((a, b) => a + b, 0) / r.length;
}
