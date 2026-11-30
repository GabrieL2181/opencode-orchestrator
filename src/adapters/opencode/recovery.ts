import type { Part, ToolPart } from '@opencode-ai/sdk/v2';

export type RecoveryEntry = {
  task: { id: string };
  state: 'completed';
  sessionID: string;
  attempts?: number;
  start?: number;
  end?: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
function isCompleted(value: unknown): value is RecoveryEntry {
  return (
    isRecord(value) &&
    value.state === 'completed' &&
    isRecord(value.task) &&
    typeof value.task.id === 'string' &&
    typeof value.sessionID === 'string' &&
    (value.attempts === undefined || typeof value.attempts === 'number') &&
    (value.start === undefined || typeof value.start === 'number') &&
    (value.end === undefined || typeof value.end === 'number')
  );
}

export function previousWorkflow(
  parts: readonly Part[],
  callID: string,
  tool: string,
) {
  const found = new Map(
    parts
      .filter(
        (part): part is ToolPart => part.type === 'tool' && part.tool === tool,
      )
      .map((part) => [part.callID, part]),
  );
  const previous = found.get(callID);
  if (!previous || previous.state.status === 'pending')
    throw new Error('Workflow anterior indisponível nesta sessão');
  const startID = previous.state.metadata?.sourceCallID;
  const source = typeof startID === 'string' ? found.get(startID) : previous;
  if (!source)
    throw new Error('O plano original já não está disponível na sessão');
  const completed = previous.state.metadata?.tasks;
  return {
    sourceCallID: source.callID,
    input: source.state.input.tasks,
    entries: Array.isArray(completed) ? completed.filter(isCompleted) : [],
  };
}

export function resultText(parts: readonly Part[]) {
  return parts
    .flatMap((part) => (part.type === 'text' ? [part.text] : []))
    .join('\n')
    .slice(0, 12_000);
}
