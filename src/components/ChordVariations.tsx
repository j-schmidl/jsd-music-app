import { useCallback, useEffect, useRef, useState } from 'react';
import { sameChordPitches } from '../lib/chords';
import {
  BUILD_STEPS,
  degreeChips,
  describeSelection,
  firstWrongNote,
  pickQuiz,
  quizExplanation,
  toggleNote,
  wrongFeedback,
  type QuizChord,
} from '../lib/chordVariations';
import { noteSemi } from '../lib/scales';
import { octaveAbove, playNote } from '../lib/tone';
import { Piano } from './Piano';
import './ChordVariations.css';

type Phase = 'build' | 'quiz' | 'done';
type BuildFeedback = { result: 'right' | 'wrong'; text: string };
type QuizAnswer = { picked: 'in' | 'out'; correct: boolean };

const QUIZ_LENGTH = 6;
const COMPARE_GAP_MS = 700;

export function ChordVariations() {
  const [phase, setPhase] = useState<Phase>('build');
  const [stepIndex, setStepIndex] = useState(0);
  const [selection, setSelection] = useState<string[]>(BUILD_STEPS[0].start);
  const [feedback, setFeedback] = useState<BuildFeedback | null>(null);
  const [wrongKey, setWrongKey] = useState<string | null>(null);
  const [wrongChecks, setWrongChecks] = useState(0);

  const [quiz, setQuiz] = useState<QuizChord[]>(() => pickQuiz(Math.random, QUIZ_LENGTH));
  const [quizIndex, setQuizIndex] = useState(0);
  const [answer, setAnswer] = useState<QuizAnswer | null>(null);
  const [quizScore, setQuizScore] = useState(0);

  const timers = useRef<number[]>([]);
  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((t) => window.clearTimeout(t));
  }, []);

  const playChord = useCallback((root: string, notes: readonly string[], delayMs = 0) => {
    const play = () => notes.forEach((n) => playNote(n, octaveAbove(root, n)));
    if (delayMs === 0) play();
    else timers.current.push(window.setTimeout(play, delayMs));
  }, []);

  const step = BUILD_STEPS[stepIndex];
  const solved = feedback?.result === 'right';
  const isLastStep = stepIndex === BUILD_STEPS.length - 1;

  const loadStep = (index: number) => {
    setStepIndex(index);
    setSelection(BUILD_STEPS[index].start);
    setFeedback(null);
    setWrongKey(null);
    setWrongChecks(0);
  };

  const onKey = (note: string, octave: 0 | 1) => {
    if (solved) return;
    playNote(note, octave);
    setSelection((prev) => toggleNote(prev, note));
    setFeedback(null);
    setWrongKey(null);
  };

  const check = () => {
    if (sameChordPitches(selection, step.target)) {
      setFeedback({ result: 'right', text: step.success });
      setWrongKey(null);
      playChord(step.root, step.target);
      return;
    }
    const attempt = wrongChecks + 1;
    setWrongChecks(attempt);
    setWrongKey(firstWrongNote(selection, step.target));
    setFeedback({ result: 'wrong', text: wrongFeedback(step, selection, attempt) });
  };

  const compare = () => {
    playChord(step.root, step.start);
    playChord(step.root, step.target, COMPARE_GAP_MS);
  };

  const nextStep = () => {
    if (isLastStep) {
      setPhase('quiz');
      return;
    }
    loadStep(stepIndex + 1);
  };

  const restartQuiz = () => {
    setQuiz(pickQuiz(Math.random, QUIZ_LENGTH));
    setQuizIndex(0);
    setAnswer(null);
    setQuizScore(0);
    setPhase('quiz');
  };

  const restartAll = () => {
    loadStep(0);
    setQuiz(pickQuiz(Math.random, QUIZ_LENGTH));
    setQuizIndex(0);
    setAnswer(null);
    setQuizScore(0);
    setPhase('build');
  };

  const chord = quiz[quizIndex];

  const respond = (picked: 'in' | 'out') => {
    if (answer) return;
    const correct = (picked === 'in') === chord.inKey;
    setAnswer({ picked, correct });
    if (correct) setQuizScore((s) => s + 1);
    playChord(chord.root, chord.notes);
  };

  const nextQuiz = () => {
    if (quizIndex === quiz.length - 1) {
      setPhase('done');
      return;
    }
    setQuizIndex(quizIndex + 1);
    setAnswer(null);
  };

  const progress =
    phase === 'build'
      ? `Schritt ${stepIndex + 1} von ${BUILD_STEPS.length}`
      : phase === 'quiz'
        ? `Quiz ${quizIndex + 1} von ${quiz.length}`
        : 'Geschafft';

  // The piano paints "active" over "wrong", so the wrong key is left out of
  // the active list to stay visible.
  const pianoActive =
    wrongKey === null ? selection : selection.filter((n) => noteSemi(n) !== noteSemi(wrongKey));

  return (
    <section className="chord-variations" data-testid="variations" data-phase={phase}>
      <h2 className="chord-variations__title">Akkord-Varianten</h2>
      <p className="chord-variations__sub">In C-Dur spielst du nur die weißen Tasten.</p>
      <p className="chord-variations__progress" data-testid="variations-progress">
        {progress}
      </p>

      {phase === 'build' && (
        <>
          <h3 className="chord-variations__step-title" data-testid="variations-step-title">
            {step.title}
          </h3>
          <p className="chord-variations__prompt" data-testid="variations-prompt">
            {step.prompt}
          </p>

          <div className="chord-variations__count" data-testid="variations-count">
            <ol className="chord-variations__chips">
              {degreeChips(step.root).map((chip) => {
                const on = selection.includes(chip.note);
                return (
                  <li
                    key={chip.note}
                    className={`chord-variations__chip${on ? ' chord-variations__chip--on' : ''}`}
                    data-testid={`variations-degree-${chip.note}`}
                    data-selected={on}
                  >
                    <span className="chord-variations__chip-note">{chip.note}</span>
                    <span className="chord-variations__chip-degree">{chip.degree}</span>
                  </li>
                );
              })}
            </ol>
            <p className="chord-variations__chosen" data-testid="variations-chosen">
              Gewählt: {describeSelection(step.root, selection)}
            </p>
          </div>

          <Piano
            labels="white"
            activeNotes={pianoActive}
            wrongKey={wrongKey}
            onClick={onKey}
            disabled={solved}
          />

          <div className="chord-variations__actions">
            <button
              type="button"
              className="chord-variations__btn"
              data-testid="variations-play"
              disabled={selection.length === 0}
              onClick={() => playChord(step.root, selection)}
            >
              Anhören
            </button>
            {!solved && (
              <button
                type="button"
                className="chord-variations__btn chord-variations__btn--primary"
                data-testid="variations-check"
                onClick={check}
              >
                Prüfen
              </button>
            )}
            {solved && (
              <>
                {step.start.length > 0 && (
                  <button
                    type="button"
                    className="chord-variations__btn"
                    data-testid="variations-compare"
                    onClick={compare}
                  >
                    Vorher / Nachher
                  </button>
                )}
                <button
                  type="button"
                  className="chord-variations__btn chord-variations__btn--primary"
                  data-testid="variations-next"
                  onClick={nextStep}
                >
                  Weiter
                </button>
              </>
            )}
          </div>

          <p
            className="chord-variations__feedback"
            data-testid="variations-feedback"
            role="status"
            data-result={feedback?.result}
          >
            {feedback?.text}
          </p>
        </>
      )}

      {phase === 'quiz' && (
        <>
          <p className="chord-variations__prompt">Bleibt dieser Akkord in C-Dur?</p>
          <p className="chord-variations__quiz-chord" data-testid="variations-quiz-chord">
            {chord.name}
          </p>
          <div className="chord-variations__answers">
            <button
              type="button"
              className="chord-variations__btn chord-variations__btn--big"
              data-testid="variations-answer-in"
              disabled={answer !== null}
              onClick={() => respond('in')}
            >
              Passt in C-Dur
            </button>
            <button
              type="button"
              className="chord-variations__btn chord-variations__btn--big"
              data-testid="variations-answer-out"
              disabled={answer !== null}
              onClick={() => respond('out')}
            >
              Braucht schwarze Taste
            </button>
          </div>
          {answer && (
            <>
              <Piano
                labels="white"
                disabled
                onClick={() => undefined}
                wrongKey={chord.outside[0] ?? null}
                activeNotes={chord.notes.filter((n) => !chord.outside.includes(n))}
              />
              <p
                className="chord-variations__feedback"
                data-testid="variations-quiz-explain"
                data-result={answer.correct ? 'right' : 'wrong'}
              >
                {answer.correct ? 'Richtig! ' : 'Nicht ganz. '}
                {quizExplanation(chord)}
              </p>
              <div className="chord-variations__actions">
                <button
                  type="button"
                  className="chord-variations__btn chord-variations__btn--primary"
                  data-testid="variations-quiz-next"
                  onClick={nextQuiz}
                >
                  Weiter
                </button>
              </div>
            </>
          )}
        </>
      )}

      {phase === 'done' && (
        <>
          <p className="chord-variations__score" data-testid="variations-score">
            Quiz: {quizScore} von {quiz.length} richtig
          </p>
          <div className="chord-variations__recap" data-testid="variations-recap">
            <h3 className="chord-variations__recap-title">Merksatz</h3>
            <ul className="chord-variations__recap-list">
              <li>
                Akkord der Tonart = die Töne 1 – 3 – 5, gezählt ab dem Grundton auf den weißen
                Tasten.
              </li>
              <li>sus2 / sus4: die 3 wird zur 2 oder 4.</li>
              <li>7: die 7 kommt oben drauf.</li>
              <li>
                Alles weiß? Dann bleibt der Akkord in C-Dur. Die Tonart bleibt gleich, die Variante
                greift nur andere Tasten.
              </li>
            </ul>
          </div>
          <div className="chord-variations__actions">
            <button
              type="button"
              className="chord-variations__btn chord-variations__btn--primary"
              data-testid="variations-restart-quiz"
              onClick={restartQuiz}
            >
              Quiz nochmal
            </button>
            <button
              type="button"
              className="chord-variations__btn"
              data-testid="variations-restart"
              onClick={restartAll}
            >
              Von vorn
            </button>
          </div>
        </>
      )}
    </section>
  );
}
