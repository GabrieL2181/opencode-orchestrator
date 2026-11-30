import type { AssistantMessage, Message, Part } from '@opencode-ai/sdk/v2';

export function identity(info: AssistantMessage) {
  return {
    providerID: info.providerID,
    modelID: info.modelID,
    variant: info.variant,
    error: info.error?.name,
  };
}
export function usage(
  entries: readonly { info: Message; parts: readonly Part[] }[],
  final: AssistantMessage,
  scope: 'session' | 'message',
) {
  const assistants = entries.flatMap(({ info }) =>
    info.role === 'assistant' && info.tokens ? [info] : [],
  );
  const tokens = assistants.length
    ? {
        input: assistants.reduce((sum, info) => sum + info.tokens.input, 0),
        output: assistants.reduce((sum, info) => sum + info.tokens.output, 0),
        reasoning: assistants.reduce(
          (sum, info) => sum + info.tokens.reasoning,
          0,
        ),
        cache: {
          read: assistants.reduce(
            (sum, info) => sum + info.tokens.cache.read,
            0,
          ),
          write: assistants.reduce(
            (sum, info) => sum + info.tokens.cache.write,
            0,
          ),
        },
      }
    : undefined;
  const costs = assistants.filter(
    (info) => Number.isFinite(info.cost) && info.cost >= 0,
  );
  return {
    ...identity(final),
    scope,
    tokens,
    cost:
      costs.length === assistants.length && costs.length
        ? costs.reduce((sum, info) => sum + info.cost, 0)
        : undefined,
    tools: [
      ...new Set(
        entries.flatMap(({ parts }) =>
          parts.flatMap((part) =>
            part.type === 'tool' && part.state.status !== 'pending'
              ? [part.tool]
              : [],
          ),
        ),
      ),
    ],
  };
}
