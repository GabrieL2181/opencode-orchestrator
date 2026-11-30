import { setTimeout as delay } from 'node:timers/promises';
import { layers, type Node } from '../dag/index.js';

export interface Task extends Node {
  title: string;
  description: string;
  specialty: string;
}
export type State =
  | 'pending'
  | 'waiting'
  | 'ready'
  | 'running'
  | 'completed'
  | 'failed'
  | 'blocked'
  | 'cancelled'
  | 'escalated';
export interface TaskState {
  task: Task;
  state: State;
  attempts: number;
  start?: number;
  end?: number;
  reason?: string;
  error?: string;
}

export class TaskCancelled extends Error {}

export async function schedule(
  tasks: readonly Task[],
  options: {
    concurrency: number;
    paused?: () => Promise<boolean>;
    completed?: ReadonlyMap<
      string,
      { result: string; attempts?: number; start?: number; end?: number }
    >;
    signal: AbortSignal;
    execute: (
      task: Task,
      attempt: number,
      signal: AbortSignal,
    ) => Promise<string>;
    retry: (error: unknown) => boolean;
    onChange: (state: Readonly<TaskState>) => void;
  },
) {
  const order = layers(tasks).flat();
  if (!Number.isInteger(options.concurrency) || options.concurrency < 1)
    throw new Error('Concorrência inválida');
  const states = new Map(
    tasks.map((task) => [
      task.id,
      { task, state: 'pending', attempts: 0 } as TaskState,
    ]),
  );
  const active = new Set<Promise<void>>();
  const results = new Map<string, string>();
  const update = (state: TaskState, next: State) => {
    state.state = next;
    options.onChange({ ...state });
  };
  const run = async (state: TaskState) => {
    state.start = Date.now();
    let final: State = 'failed';
    try {
      for (let attempt = 1; attempt <= 2; attempt++) {
        options.signal.throwIfAborted();
        state.attempts = attempt;
        update(state, 'running');
        try {
          const result = await options.execute(
            state.task,
            attempt,
            options.signal,
          );
          options.signal.throwIfAborted();
          results.set(state.task.id, result);
          final = 'completed';
          break;
        } catch (error) {
          if (options.signal.aborted || attempt === 2 || !options.retry(error))
            throw error;
          state.reason =
            'Falha de capacidade ou limite informado pelo OpenCode';
          update(state, 'escalated');
        }
      }
    } catch (error) {
      state.error =
        error instanceof Error && /^[a-zA-Z0-9_]{1,80}$/.test(error.name)
          ? error.name
          : 'ErroDeExecucao';
      final =
        options.signal.aborted || error instanceof TaskCancelled
          ? 'cancelled'
          : 'failed';
    } finally {
      state.end = Date.now();
      update(state, final);
    }
  };
  const pending = new Set<TaskState>();
  for (const id of order) {
    const state = states.get(id)!;
    const saved = options.completed?.get(id);
    if (
      saved &&
      state.task.dependencies.every((dependency) => results.has(dependency))
    ) {
      const { result, ...stats } = saved;
      Object.assign(state, stats);
      results.set(id, result);
      update(state, 'completed');
    } else {
      pending.add(state);
      update(state, state.task.dependencies.length ? 'waiting' : 'pending');
    }
  }
  while (pending.size || active.size) {
    let changed = false;
    const paused =
      !options.signal.aborted &&
      pending.size > 0 &&
      options.paused !== undefined &&
      (await options.paused());
    for (const state of pending) {
      const prerequisites = state.task.dependencies.map(
        (id) => states.get(id)!.state,
      );
      if (
        options.signal.aborted ||
        prerequisites.some((status) =>
          ['failed', 'blocked', 'cancelled'].includes(status),
        )
      ) {
        update(state, options.signal.aborted ? 'cancelled' : 'blocked');
      } else if (
        !paused &&
        active.size < options.concurrency &&
        prerequisites.every((status) => status === 'completed')
      ) {
        update(state, 'ready');
        const worker = run(state).finally(() => {
          active.delete(worker);
        });
        active.add(worker);
      } else {
        continue;
      }
      pending.delete(state);
      changed = true;
    }
    if (!changed) {
      if (active.size) await Promise.race(active);
      else if (paused)
        await delay(250, undefined, { signal: options.signal }).catch(
          () => undefined,
        );
    }
  }
  return { states: [...states.values()], results };
}
