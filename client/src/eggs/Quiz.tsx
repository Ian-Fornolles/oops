import { useEffect, useState } from "react";
import { play } from "../sounds.ts";
import { QUESTIONS, type Question } from "./questions.ts";
import { eggSwitch } from "./switches.ts";

const SEEN = "oops.quizSeen";
const STAY_MS = 120_000;

/** One this visitor has not had yet. After the last, they start again. */
function nextQuestion(): Question {
  let seen: string[] = [];
  try {
    seen = JSON.parse(localStorage.getItem(SEEN) ?? "[]");
  } catch {
    // Not ours. Start again.
  }
  const key = ({ ask, types = "", main = "" }: Question) => ask + types + main;
  let fresh = QUESTIONS.filter((question) => !seen.includes(key(question)));
  if (!fresh.length) [fresh, seen] = [QUESTIONS, []];
  const question = fresh[Math.floor(Math.random() * fresh.length)];
  localStorage.setItem(SEEN, JSON.stringify([...seen, key(question)]));
  return question;
}

const shuffled = (choices: readonly string[]) =>
  choices.map((text, i) => ({ text, isRight: i === 0, order: Math.random() })).sort((a, b) => a.order - b.order);

/** Matrix's surprise: a transmission with a question about object-oriented Java. */
export function Quiz({ onDone }: { onDone(): void }) {
  const [round, setRound] = useState(() => {
    const question = nextQuestion();
    return { question, choices: shuffled(question.choices) };
  });
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState({ right: 0, asked: 0 });
  const { question, choices } = round;

  // Ignored for two minutes, the line goes dead.
  useEffect(() => {
    const timer = setTimeout(onDone, STAY_MS);
    return () => clearTimeout(timer);
  }, [round, picked, onDone]);

  const answer = (i: number) => {
    if (picked !== null) return;
    setPicked(i);
    setScore(({ right, asked }) => ({ right: right + Number(choices[i].isRight), asked: asked + 1 }));
    play(choices[i].isRight ? "save" : "delete");
  };
  const another = () => {
    const question = nextQuestion();
    setRound({ question, choices: shuffled(question.choices) });
    setPicked(null);
  };
  const code = [question.types, question.main && (question.types ? `// in main\n${question.main}` : question.main)].filter(Boolean).join("\n\n");
  const isRight = picked !== null && choices[picked].isRight;
  return (
    <aside className="quiz" aria-label="A question about Java" onKeyDown={(event) => event.key === "Escape" && onDone()}>
      <header>
        <span>Incoming transmission</span>
        {score.asked > 0 && <span>{score.right}/{score.asked}</span>}
        <button type="button" className="icon" aria-label="Close the question" title="Close" onClick={onDone}>×</button>
      </header>
      <div className="quiz-body">
        <p className="quiz-ask">{question.ask}</p>
        {code && <pre tabIndex={0}>{code}</pre>}
        <ol>
          {choices.map(({ text, isRight }, i) => (
            <li key={text}>
              <button type="button" aria-disabled={picked !== null} className={picked === null ? "" : isRight ? "right" : i === picked ? "wrong" : "other"} onClick={() => answer(i)}>
                <b>{"abc"[i]}</b> <span>{text}</span>
              </button>
            </li>
          ))}
        </ol>
        <div role="status">
          {picked !== null && <p className={isRight ? "good" : "bad"}>{isRight ? "Correct." : `Not quite. The answer is ${"abc"[choices.findIndex((choice) => choice.isRight)]}.`} <span>{question.why}</span></p>}
        </div>
      </div>
      <footer>
        {picked === null ? (
          <button type="button" className="link" onClick={() => eggSwitch.set(false)}>Don't show surprises</button>
        ) : (
          <><button type="button" className="primary" onClick={another}>Another one</button><button type="button" onClick={onDone}>Back to my code</button></>
        )}
      </footer>
    </aside>
  );
}
