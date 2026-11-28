import Anser, { type AnserJsonEntry } from 'anser';
import { createStyle, type TerminalTextRun } from './ansi-style';

function ansiToJSON(input: string): AnserJsonEntry[] {
  return Anser.ansiToJson(input, {
    json: true,
    remove_empty: true,
    use_classes: false,
  });
}

export function ansiRender(input: string) {
  return renderTextRuns(ansiToJSON(input).map(bundle => ({ text: bundle.content, style: createStyle(bundle) })));
}

export function renderTextRuns(runs: readonly TerminalTextRun[]) {
  const elements = runs.map((run, index) => {
    return (
      <code key={index} style={run.style}>
        {run.text}
      </code>
    );
  });
  return <>{elements}</>;
}
