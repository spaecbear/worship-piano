import type { ComponentProps } from 'react';
import { LESSONS, PASS_ACCURACY, PASS_RUNS, type Lesson } from '../course/lessons';
import { recentAverage, type CourseProgress } from '../store/course';
import { PracticeView } from './PracticeView';

type PracticeProps = ComponentProps<typeof PracticeView>;

interface Props extends Omit<PracticeProps, 'song' | 'lesson' | 'onRun' | 'history' | 'onBack' | 'flashOn'> {
  lesson: Lesson;
  progress: CourseProgress;
  onLessonRun(lessonId: string, accuracy: number): void;
  onOpen(l: Lesson): void;
  onBack(): void;
}

export function LessonView({ lesson, progress, onLessonRun, onOpen, onBack, ...practice }: Props) {
  const p = progress[lesson.id];
  const recent = p?.runs.slice(-PASS_RUNS) ?? [];
  const avg = recentAverage(p);
  const next = LESSONS[lesson.number]; // number is 1-based, so this is the following lesson
  const flashOn = (p?.runs.length ?? 0) < (lesson.flashRuns ?? 0);

  return (
    <div className="lesson">
      <section className="panel lesson-intro">
        <h2>
          Lesson {lesson.number}: {lesson.title}
          {p?.passed && <span className="ok">✓ Passed</span>}
        </h2>
        <p>{lesson.goal}</p>
        <ol>
          {lesson.instructions.map((t, i) => (
            <li key={i}>{t}</li>
          ))}
        </ol>
        <details className="lesson-why" open={!p?.passed}>
          <summary>Why this lesson?</summary>
          {lesson.why.map((t, i) => (
            <p key={i}>{t}</p>
          ))}
        </details>
        <div className="lesson-progress">
          <span>
            Last {PASS_RUNS} runs:{' '}
            {recent.length ? recent.map((r) => `${Math.round(r * 100)}%`).join(', ') : 'none yet'}
            {avg !== null && ` (average ${Math.round(avg * 100)}%, need ${Math.round(PASS_ACCURACY * 100)}% over ${PASS_RUNS})`}
          </span>
          {p?.passed && next && (
            <button className="primary" onClick={() => onOpen(next)}>
              Next: Lesson {next.number} →
            </button>
          )}
          {p?.passed && !next && <span className="ok">Course complete! Head to the Library to play more songs.</span>}
        </div>
      </section>
      <PracticeView
        {...practice}
        key={lesson.id}
        song={lesson.song}
        lesson={lesson}
        flashOn={flashOn}
        history={[]}
        onRun={(r) => onLessonRun(lesson.id, r.accuracy)}
        onBack={onBack}
        backLabel="Course"
      />
    </div>
  );
}
