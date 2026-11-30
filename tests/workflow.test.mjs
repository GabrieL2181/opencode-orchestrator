import test from 'node:test';
import assert from 'node:assert/strict';
import { schedule } from '../dist/scheduler/index.js';
import { choose, classify } from '../dist/router/policy.js';

const task = (id, dependencies = []) => ({
  id,
  dependencies,
  title: id,
  description: id,
  specialty: 'Explorer',
});

test('permite duas análises em paralelo e aguarda todos os pré-requisitos', async () => {
  const events = [];
  let unblock;
  const barrier = new Promise((resolve) => {
    unblock = resolve;
  });
  const running = schedule([task('a'), task('b'), task('c', ['a', 'b'])], {
    concurrency: 2,
    signal: new AbortController().signal,
    retry: () => false,
    onChange: ({ task, state }) => events.push([task.id, state]),
    execute: async ({ id }) => {
      if (id !== 'c') await barrier;
      return id;
    },
  });
  assert.deepEqual(
    events.filter(([, state]) => state === 'running').map(([id]) => id),
    ['a', 'b'],
  );
  unblock();
  assert.equal((await running).results.get('c'), 'c');
  assert.ok(
    events.findIndex(([id, state]) => id === 'c' && state === 'running') >
      events.findIndex(([id, state]) => id === 'b' && state === 'completed'),
  );
});

test('limita tentativas e bloqueia somente os dependentes de uma falha', async () => {
  const events = [];
  const { states } = await schedule([task('a'), task('b', ['a']), task('c')], {
    concurrency: 2,
    signal: new AbortController().signal,
    retry: () => true,
    onChange: ({ task, state }) => events.push([task.id, state]),
    execute: async ({ id }) => {
      if (id === 'a') throw new Error('capacidade');
      return id;
    },
  });
  assert.deepEqual(
    states.map(({ state, attempts }) => [state, attempts]),
    [
      ['failed', 2],
      ['blocked', 0],
      ['completed', 1],
    ],
  );
  assert.ok(events.some(([id, state]) => id === 'a' && state === 'escalated'));
});

test('cancela o trabalho restante após interrupção', async () => {
  const controller = new AbortController();
  const { states } = await schedule([task('a'), task('b')], {
    concurrency: 1,
    signal: controller.signal,
    retry: () => false,
    onChange: () => {},
    execute: async () => {
      controller.abort();
      return '';
    },
  });
  assert.deepEqual(
    states.map(({ state }) => state),
    ['cancelled', 'cancelled'],
  );
});

test('usa variantes declaradas e mantém provedores gratuitos desabilitados', () => {
  const models = [
    { provider: 'opencode', id: 'free', variants: ['xhigh'] },
    { provider: 'openai', id: 'gpt-6.2-sol', variants: ['low', 'medium'] },
  ];
  assert.equal(classify('Revisar a migração SQL'), 'Database');
  assert.equal(
    choose(models, 'Database', 'auto', ['openai']).variant,
    'medium',
  );
  assert.throws(() => choose(models.slice(0, 1), 'Quick', 'auto', ['openai']));
  assert.equal(
    choose(models.slice(0, 1), 'Quick', 'auto', ['opencode']).variant,
    undefined,
  );
});

test('pausa o despacho e retoma sem descartar a tarefa', async () => {
  const controller = new AbortController();
  let paused = true;
  const active = [];
  const run = schedule([task('a')], {
    concurrency: 1,
    signal: controller.signal,
    paused: async () => paused,
    retry: () => false,
    onChange: ({ state }) => active.push(state),
    execute: async () => 'concluído',
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(active, ['pending']);
  paused = false;
  assert.equal((await run).results.get('a'), 'concluído');
});

test('controle privado aceita pausa e retomada de um workflow ativo', async () => {
  const { mkdtemp, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { createControl, setDispatch } =
    await import('../dist/storage/control.js');
  const folder = await mkdtemp(join(tmpdir(), 'orchestrator-control-'));
  const previous = process.env.XDG_STATE_HOME;
  process.env.XDG_STATE_HOME = folder;
  try {
    const control = await createControl();
    assert.equal(await control.paused(), false);
    await setDispatch(control.id, 'paused');
    assert.equal(await control.paused(), true);
    await setDispatch(control.id, 'running');
    assert.equal(await control.paused(), false);
    await assert.rejects(
      setDispatch('../../worktree', 'paused'),
      /Controle inválido/,
    );
    await control.close();
    await assert.rejects(setDispatch(control.id, 'paused'));
  } finally {
    if (previous === undefined) delete process.env.XDG_STATE_HOME;
    else process.env.XDG_STATE_HOME = previous;
    await rm(folder, { force: true, recursive: true });
  }
});

test('prioriza provedores autorizados e preserva o fallback de contexto', () => {
  const models = [
    { provider: 'opencode', id: 'outro', variants: [], context: 32000 },
    {
      provider: 'openai',
      id: 'local',
      variants: ['medium'],
      context: 4000,
      tools: true,
    },
  ];
  assert.equal(
    choose(models, 'Developer', 'auto', ['openai', 'opencode']).provider,
    'openai',
  );
  assert.equal(
    choose(
      models,
      'Developer',
      'auto',
      ['openai'],
      false,
      {},
      { prompt: 'x'.repeat(20_000), tools: true },
    ).provider,
    'openai',
  );
});
