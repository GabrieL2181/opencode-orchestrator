import type { TuiPluginModule } from '@opencode-ai/plugin/tui';
import { createElement, spread, type JSX } from '@opentui/solid';
import { createSignal, onCleanup } from 'solid-js';
import {
  readSessionMode,
  setDispatch,
  setSessionMode,
} from '../storage/control.js';
import type { TaskState } from '../scheduler/index.js';
import { decisionKey } from '../router/policy.js';
import { labels } from './pt-BR.js';

type Entry = Pick<
  TaskState,
  'state' | 'attempts' | 'start' | 'end' | 'reason' | 'error'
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
const colors = {
  pending: 'textMuted',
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
                  active: part.state.status === 'running',
                  tasks: part.state.metadata.tasks as Entry[],
                },
              ]
            : [],
        )
        .reverse();
      return entries[history() % Math.max(1, entries.length)];
    };
    const currentSessionID = () => {
      const route = api.route.current;
      return route.name === 'session' &&
        typeof route.params?.sessionID === 'string'
        ? route.params.sessionID
        : undefined;
    };
    const alert = (title: string, message: string) => {
      api.ui.dialog.replace(() => api.ui.DialogAlert({ title, message }));
    };
    const cancel = async (scope: 'workflow' | 'task') => {
      const root = currentSessionID();
      if (!root) return;
      const current = workflow(root);
      const selected = current?.tasks[node() % current.tasks.length];
      const sessionID =
        scope === 'task'
          ? selected?.state === 'running'
            ? selected.sessionID
            : undefined
          : current?.active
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
      const root = currentSessionID();
      const current = root && workflow(root);
      if (!current || !current.active || !current.control) return;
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
    const recover = async () => {
      const root = currentSessionID();
      if (!root || api.state.session.status(root)?.type === 'busy') return;
      const current = workflow(root);
      if (
        !current ||
        current.active ||
        current.tasks.every((task) => task.state === 'completed')
      )
        return;
      try {
        await api.client.session.promptAsync(
          {
            sessionID: root,
            agent: 'Orchestrator',
            parts: [
              { type: 'text', text: `/orchestrator-recover ${current.id}` },
            ],
          },
          { throwOnError: true },
        );
        older(0);
      } catch {
        api.ui.toast({
          message: 'Falha ao solicitar recuperação',
          variant: 'error',
        });
      }
    };
    const configure = async (mode: 'auto' | 'manual') => {
      const root = currentSessionID();
      if (!root) return;
      try {
        await setSessionMode(root, mode);
        api.ui.toast({
          message: `Modo ${mode} selecionado para a próxima mensagem`,
          variant: 'info',
        });
      } catch {
        api.ui.toast({
          message: 'Falha ao salvar modo da sessão',
          variant: 'error',
        });
      }
    };
    const settings = async () => {
      const root = currentSessionID();
      const mode = root
        ? await readSessionMode(root).catch(() => undefined)
        : undefined;
      alert(
        'Configuração do Orchestrator',
        `Modo da sessão: ${mode ?? 'configuração do projeto/usuário'}
Edite as opções do plugin em opencode.json ou opencode.jsonc.
Auto e Manual estão disponíveis para a sessão atual.`,
      );
    };
    const panel = (root: string, ignoreVisibility = false) => {
      const [now, tick] = createSignal(Date.now());
      const timer = setInterval(() => tick(Date.now()), 1000);
      onCleanup(() => clearInterval(timer));
      const messages = () => api.state.session.messages(root);
      const lines = () => {
        const theme = api.theme.current;
        if (!ignoreVisibility && !visible()) return [];
        const current = workflow(root);
        const assistant = [...messages()]
          .reverse()
          .find(
            (message) =>
              message.role === 'assistant' && message.agent === 'Orchestrator',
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
        if (assistant?.role === 'assistant') {
          const decision = api.state
            .part(assistant.parentID)
            .flatMap((part) =>
              part.type === 'text' && part.metadata?.[decisionKey]
                ? [part.metadata[decisionKey]]
                : [],
            )[0];
          if (
            decision &&
            typeof decision === 'object' &&
            'mode' in decision &&
            'specialty' in decision
          ) {
            rows.push(
              text(
                `Rota ${String(decision.specialty)} · ${String(decision.mode)}`,
                theme.textMuted,
              ),
            );
            if (
              'fallback' in decision &&
              decision.fallback === true &&
              'preferred' in decision &&
              typeof decision.preferred === 'string'
            ) {
              rows.push(
                text(`Preferido ${decision.preferred}`, theme.textMuted),
              );
            }
          }
        }
        if (!current) return rows;
        rows.push(text(`Workflow ${current.id.slice(-12)}`, theme.textMuted));
        if (current.paused) rows.push(text('Fila pausada', theme.warning));
        const tasks = current.tasks;
        const index = node() % Math.max(1, tasks.length);
        const beginnings = tasks.flatMap((task) =>
          task.start === undefined ? [] : [task.start],
        );
        const endings = tasks.flatMap((task) =>
          task.end === undefined ? [] : [task.end],
        );
        if (beginnings.length && (current.active || endings.length)) {
          const total = Math.max(
            0,
            Math.floor(
              ((current.active ? now() : Math.max(...endings)) -
                Math.min(...beginnings)) /
                1000,
            ),
          );
          rows.push(text(`Tempo total ${total} s`, theme.textMuted));
        }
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
        rows.push(text(`${selected.task.title} · ${selected.task.specialty}`));
        const elapsed =
          selected.start === undefined
            ? ''
            : ` · ${Math.max(0, Math.floor(((selected.end ?? now()) - selected.start) / 1000))} s`;
        rows.push(
          text(`Tentativas ${selected.attempts}${elapsed}`, theme.textMuted),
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
    };
    api.slots.register({
      slots: { sidebar_content: (_ctx, props) => panel(props.session_id) },
    });
    const openDag = () => {
      const root = currentSessionID();
      if (!root || !workflow(root)) return;
      api.ui.dialog.replace(() =>
        api.ui.Dialog({
          size: 'large',
          onClose: () => api.ui.dialog.clear(),
          children: render('scrollbox', {
            height: Math.max(6, Math.min(api.renderer.height - 8, 28)),
            children: panel(root, true),
          }),
        }),
      );
    };
    const catalogue =
      (title: string, load: () => Promise<string[]>) => async () => {
        try {
          const items = await load();
          api.ui.dialog.replace(() =>
            api.ui.Dialog({
              size: 'large',
              onClose: () => api.ui.dialog.clear(),
              children: render('scrollbox', {
                height: Math.max(6, Math.min(api.renderer.height - 8, 28)),
                children: [title, ...items].map((item) =>
                  render('text', {
                    children: item,
                    fg: api.theme.current.text,
                  }),
                ),
              }),
            }),
          );
        } catch {
          alert(title, 'O OpenCode não respondeu à consulta.');
        }
      };
    const models = catalogue('Modelos dos provedores conectados', async () => {
      const { data } = await api.client.provider.list(
        {},
        { throwOnError: true },
      );
      return data.all
        .filter((provider) => data.connected.includes(provider.id))
        .flatMap((provider) =>
          Object.values(provider.models).map((model) => {
            const variants = Object.keys(model.variants ?? {});
            return `${provider.id}/${model.id}${variants.length ? ` · ${variants.join(', ')}` : ''}`;
          }),
        );
    });
    const agents = catalogue('Agentes do Orchestrator', async () => {
      const { data } = await api.client.app.agents({}, { throwOnError: true });
      return data
        .filter(
          (agent) =>
            agent.name === 'Orchestrator' ||
            agent.name.startsWith('Orchestrator-'),
        )
        .map(
          (agent) =>
            agent.name + (agent.description ? ` · ${agent.description}` : ''),
        );
    });
    const doctor = catalogue('Diagnóstico do Orchestrator', async () => {
      const { data } = await api.client.global.health({ throwOnError: true });
      const agents = await api.client.app.agents({}, { throwOnError: true });
      return [
        `OpenCode ${data.version}`,
        agents.data.some((agent) => agent.name === 'Orchestrator')
          ? 'Agente Orchestrator registrado'
          : 'Agente Orchestrator indisponível',
      ];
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
        title: 'Orchestrator · Abrir DAG',
        value: 'orchestrator.open',
        slash: { name: 'orchestrator-dag' },
        onSelect: openDag,
      },
      {
        title: 'Orchestrator · Modelos',
        value: 'orchestrator.models',
        slash: { name: 'orchestrator-models' },
        onSelect: models,
      },
      {
        title: 'Orchestrator · Agentes',
        value: 'orchestrator.agents',
        slash: { name: 'orchestrator-agents' },
        onSelect: agents,
      },
      {
        title: 'Orchestrator · Diagnóstico',
        value: 'orchestrator.doctor',
        slash: { name: 'orchestrator-doctor' },
        onSelect: doctor,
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
        title: 'Orchestrator · Recuperar workflow anterior',
        value: 'orchestrator.recover',
        slash: { name: 'orchestrator-recover' },
        onSelect: recover,
      },
      {
        title: 'Orchestrator · Configuração',
        value: 'orchestrator.settings',
        slash: { name: 'orchestrator-settings' },
        onSelect: settings,
      },
      {
        title: 'Orchestrator · Auto',
        value: 'orchestrator.auto',
        slash: { name: 'orchestrator-auto' },
        onSelect: () => configure('auto'),
      },
      {
        title: 'Orchestrator · Manual',
        value: 'orchestrator.manual',
        slash: { name: 'orchestrator-manual' },
        onSelect: () => configure('manual'),
      },
      {
        title: 'Orchestrator · Status',
        value: 'orchestrator.status',
        slash: { name: 'orchestrator-status' },
        onSelect: () => {
          const root = currentSessionID();
          const current = root && workflow(root);
          alert(
            'Status do Orchestrator',
            current
              ? `${current.tasks.length} tarefas · ${current.active ? 'Em andamento' : 'Histórico'}`
              : 'Esta sessão ainda não apresenta um workflow.',
          );
        },
      },
      {
        title: 'Orchestrator · Abrir sessão filha',
        value: 'orchestrator.child',
        slash: { name: 'orchestrator-open' },
        onSelect: () => {
          const root = currentSessionID();
          const current = root && workflow(root);
          const tasks = current ? current.tasks : [];
          const child = tasks[node() % tasks.length]?.sessionID;
          if (child) api.route.navigate('session', { sessionID: child });
        },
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
