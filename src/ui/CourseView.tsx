import { LESSONS, PASS_ACCURACY, PASS_RUNS, type Lesson } from '../course/lessons';
import { recentAverage, type CourseProgress } from '../store/course';

export const isUnlocked = (progress: CourseProgress, i: number) => i === 0 || !!progress[LESSONS[i - 1].id]?.passed;

export function CourseView({ progress, onOpen }: { progress: CourseProgress; onOpen(l: Lesson): void }) {
  const passedCount = LESSONS.filter((l) => progress[l.id]?.passed).length;
  return (
    <div className="course">
      <div className="toolbar">
        <h2>Introduction course</h2>
        <span className="hint">
          {passedCount} of {LESSONS.length} passed. Each lesson passes when your last {PASS_RUNS} runs average{' '}
          {Math.round(PASS_ACCURACY * 100)}% or better, and that unlocks the next one.
        </span>
      </div>
      <div className="lesson-grid">
        {LESSONS.map((l, i) => {
          const p = progress[l.id];
          const unlocked = isUnlocked(progress, i);
          const avg = recentAverage(p);
          return (
            <button key={l.id} className={`lesson-card ${p?.passed ? 'passed' : ''}`} disabled={!unlocked} onClick={() => onOpen(l)}>
              <span className="lesson-num">{p?.passed ? '✓' : unlocked ? l.number : '🔒'}</span>
              <span className="lesson-body">
                <strong>{l.title}</strong>
                <span className="hint">{l.goal}</span>
                <span className="lesson-stat">
                  {p?.passed ? 'Passed' : unlocked ? (p?.runs.length ? `${p.runs.length} run(s)` : 'Not started') : 'Locked'}
                  {avg !== null && ` · recent ${Math.round(avg * 100)}%`}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
