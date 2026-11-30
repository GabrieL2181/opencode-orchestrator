import type { TuiPluginModule } from '@opencode-ai/plugin/tui';
import { createElement, spread, type JSX } from '@opentui/solid';
import { createSignal, onCleanup } from 'solid-js';
import { setDispatch } from '../storage/control.js';
import type { TaskState } from '../scheduler/index.js';

type Entry = Pick<
  TaskState,
  'state' | 'attempts' | 'start' | 'end' | 'reason'
> & {
  task: Pick<TaskState['task'], 'id' | 'title' | 'dependencies' | 'specialty'>;
  sessionID?: string;
  requested?: { modelID: string; providerID: string; variant?: string };
  observed?: {
    modelID: string;
    providerID: string;
    variant?: string;
    error?: string;
    tokens?: {
      input: number;
      output: number;
      cache: { read: number; write: number };
    };
    cost?: number;
    tools?: string[];
    scope?: 'session' | 'message';
  };
};
const labels = {
  waiting: 'Aguardando',
  ready: 'Pronto',
  running: 'Executando',
  completed: 'Concluído',
  failed: 'Falhou',
  blocked: 'Bloqueado',
  cancelled: 'Cancelado',
  escalated: 'Escalonado',
} as const;
const colors = {
  waiting: 'warning',
  ready: 'textMuted',
  running: 'info',
  completed: 'success',
  failed: 'error',
  blocked: 'warning',
  cancelled: 'textMuted',
  escalated: 'accent',
} as const;

export default {
  id: 'opencode-orchestrator',
  async tui(api) {
    const [visible, show] = createSignal(true);
    const [node, select] = createSignal(0);
    const [history, older] = createSignal(0);
    const [details, expand] = createSignal(true);
    const render = (tag: string, props: object) => {
      const element = createElement(tag);
      spread(element, props);
      return element as unknown as JSX.Element;
    };
    const workflow = (sessionID: string) => {
      const entries = api.state.session
        .messages(sessionID)
        .flatMap((message) => api.state.part(message.id))
        .flatMap((part) =>
          part.type === 'tool' &&
          part.tool === 'orchestrator_dag' &&
          part.state.status !== 'pending' &&
          Array.isArray(part.state.metadata?.tasks)
            ? [
                {
                  id: part.callID,
                  control:
                    typeof part.state.metadata.control === 'string'
                      ? part.state.metadata.control
                      : undefined,
                  paused: part.state.metadata.paused === true,
                  tasks: part.state.metadata.tasks as Entry[],
                },
              ]
            : [],
        )
        .reverse();
      return entries[history() % Math.max(1, entries.length)];
    };
    const cancel = async (scope: 'workflow' | 'task') => {
      const route = api.route.current;
      if (
        route.name !== 'session' ||
        !route.params ||
        typeof route.params.sessionID !== 'string'
      )
        return;
      const root = route.params.sessionID;
      const current = workflow(root);
      const selected = current?.tasks[node() % current.tasks.length];
      const sessionID =
        scope === 'task'
          ? selected?.state === 'running'
            ? selected.sessionID
            : undefined
          : current?.tasks.some((entry) => entry.state === 'running')
            ? root
            : undefined;
      if (!sessionID) return;
      try {
        await api.client.session.abort({ sessionID }, { throwOnError: true });
        api.ui.toast({ message: 'Cancelamento solicitado', variant: 'info' });
      } catch {
        api.ui.toast({
          message: 'Falha ao solicitar cancelamento',
          variant: 'error',
        });
      }
    };
    const dispatch = async (mode: 'running' | 'paused') => {
      const route = api.route.current;
      if (
        route.name !== 'session' ||
        typeof route.params?.sessionID !== 'string'
      )
        return;
      const current = workflow(route.params.sessionID);
      if (!current?.control) return;
      try {
        await setDispatch(current.control, mode);
        api.ui.toast({
          message:
            mode === 'paused'
              ? 'Novas tarefas serão suspensas'
              : 'Retomada solicitada',
          variant: 'info',
        });
      } catch {
        api.ui.toast({
          message: 'Workflow ativo indisponível neste host',
          variant: 'error',
        });
      }
    };
    api.slots.register({
      slots: {
        sidebar_content(_ctx, props) {
          const [now, tick] = createSignal(Date.now());
          const timer = setInterval(() => tick(Date.now()), 1000);
          onCleanup(() => clearInterval(timer));
          const messages = () => api.state.session.messages(props.session_id);
          const lines = () => {
            const theme = api.theme.current;
            if (!visible()) return [];
            const current = workflow(props.session_id);
            const assistant = [...messages()]
              .reverse()
              .find(
                (message) =>
                  message.role === 'assistant' &&
                  message.agent === 'Orchestrator',
              );
            if (!current && !assistant) return [];
            const text = (content: string, fg = theme.text) =>
              render('text', { fg, children: content });
            const rows = [text('Orchestrator', theme.accent)];
            if (assistant?.role === 'assistant') {
              const variant =
                'variant' in assistant && typeof assistant.variant === 'string'
                  ? ` · ${assistant.variant}`
                  : '';
              rows.push(
                text(
                  `${assistant.providerID}/${assistant.modelID}${variant}`,
                  theme.textMuted,
                ),
              );
            }
            if (!current) return rows;
            if (current.paused) rows.push(text('Fila pausada', theme.warning));
            const tasks = current.tasks;
            const index = node() % Math.max(1, tasks.length);
            rows.push(
              text(
                `${tasks.filter((entry) => entry.state === 'completed').length}/${tasks.length} concluídas · ${tasks.filter((entry) => entry.state === 'running').length} ativas`,
              ),
            );
            for (const [position, entry] of tasks.entries()) {
              rows.push(
                text(
                  `${position === index ? '▸' : '│'} ${entry.task.id} · ${labels[entry.state]}`,
                  theme[colors[entry.state]],
                ),
              );
              if (entry.task.dependencies.length)
                rows.push(
                  text(
                    `  ↳ ${entry.task.dependencies.join(', ')}`,
                    theme.textMuted,
                  ),
                );
            }
            const selected = tasks[index];
            if (!details() || !selected) return rows;
            rows.push(
              text(`${selected.task.title} · ${selected.task.specialty}`),
            );
            const elapsed =
              selected.start === undefined
                ? ''
                : ` · ${Math.max(0, Math.floor(((selected.end ?? now()) - selected.start) / 1000))} s`;
            rows.push(
              text(
                `Tentativas ${selected.attempts}${elapsed}`,
                theme.textMuted,
              ),
            );
            for (const [label, model] of [
              ['Solicitado', selected.requested],
              ['Observado', selected.observed],
            ] as const) {
              if (model)
                rows.push(
                  text(
                    `${label} ${model.providerID}/${model.modelID}${model.variant ? ` · ${model.variant}` : ''}`,
                  ),
                );
            }
            const tokens = selected.observed?.tokens;
            if (tokens)
              rows.push(
                text(
                  `Tokens ${tokens.input} entrada · ${tokens.output} saída · cache ${tokens.cache.read}/${tokens.cache.write}`,
                ),
              );
            if (selected.observed?.tools?.length) {
              rows.push(
                text(
                  `Ferramentas ${selected.observed.tools.join(', ')}`,
                  theme.textMuted,
                ),
              );
            }
            if (
              selected.observed?.cost !== undefined &&
              selected.observed.cost > 0
            ) {
              rows.push(
                text(
                  `Custo informado pelo host US$ ${selected.observed.cost.toPrecision(3)}`,
                  theme.textMuted,
                ),
              );
            }
            if (selected.reason) rows.push(text(selected.reason, theme.accent));
            if (selected.observed?.error)
              rows.push(text(selected.observed.error, theme.error));
            return rows;
          };
          return render('box', {
            flexDirection: 'column',
            get children() {
              return lines();
            },
          });
        },
      },
    });
    const cleanup = api.command?.register(() => [
      {
        title: 'Orchestrator · Alternar painel',
        value: 'orchestrator.dag',
        slash: { name: 'orchestrator' },
        onSelect: () => {
          show(!visible());
        },
      },
      {
        title: 'Orchestrator · Próxima tarefa',
        value: 'orchestrator.next',
        slash: { name: 'orchestrator-next' },
        onSelect: () => {
          select(node() + 1);
        },
      },
      {
        title: 'Orchestrator · Detalhes',
        value: 'orchestrator.details',
        slash: { name: 'orchestrator-details' },
        onSelect: () => {
          expand(!details());
        },
      },
      {
        title: 'Orchestrator · Cancelar tarefa',
        value: 'orchestrator.cancelTask',
        slash: { name: 'orchestrator-cancel-task' },
        onSelect: () => cancel('task'),
      },
      {
        title: 'Orchestrator · Cancelar workflow',
        value: 'orchestrator.cancel',
        slash: { name: 'orchestrator-cancel' },
        onSelect: () => cancel('workflow'),
      },
      {
        title: 'Orchestrator · Pausar fila',
        value: 'orchestrator.pause',
        slash: { name: 'orchestrator-pause' },
        onSelect: () => dispatch('paused'),
      },
      {
        title: 'Orchestrator · Retomar fila',
        value: 'orchestrator.resume',
        slash: { name: 'orchestrator-resume' },
        onSelect: () => dispatch('running'),
      },
      {
        title: 'Orchestrator · Alternar workflow',
        value: 'orchestrator.history',
        slash: { name: 'orchestrator-history' },
        onSelect: () => {
          older(history() + 1);
          select(0);
        },
      },
    ]);
    if (cleanup) api.lifecycle.onDispose(cleanup);
  },
} satisfies TuiPluginModule;
