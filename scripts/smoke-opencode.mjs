import { createServer } from 'node:http';
import { spawn, execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = await mkdtemp(join(tmpdir(), 'orchestrator-smoke-'));
const requests = [];
const tasks = [
  {
    id: 'a',
    title: 'A',
    description: 'worker-alpha',
    specialty: 'Quick',
    dependencies: [],
  },
  {
    id: 'b',
    title: 'B',
    description: 'worker-beta',
    specialty: 'Quick',
    dependencies: [],
  },
  {
    id: 'c',
    title: 'C',
    description: 'worker-gamma',
    specialty: 'Quick',
    dependencies: ['a', 'b'],
  },
];
const user = (input, text) =>
  input.messages?.some(
    (message) =>
      message.role === 'user' && JSON.stringify(message.content).includes(text),
  );

const host = createServer(async (request, response) => {
  let body = '';
  for await (const chunk of request) body += chunk;
  const input = JSON.parse(body);
  requests.push(input);
  response.writeHead(200, { 'Content-Type': 'text/event-stream' });
  const chunk = {
    id: 'smoke',
    object: 'chat.completion.chunk',
    created: 1,
    model: input.model,
  };
  const delegate =
    user(input, 'execute-fixture-dag') &&
    !input.messages.some((message) => message.role === 'tool') &&
    input.tools?.some((entry) => entry.function?.name === 'orchestrator_dag');
  const delta = delegate
    ? {
        role: 'assistant',
        tool_calls: [
          {
            index: 0,
            id: 'call_workflow',
            type: 'function',
            function: {
              name: 'orchestrator_dag',
              arguments: JSON.stringify({ tasks }),
            },
          },
        ],
      }
    : { role: 'assistant', content: 'fixture respondeu' };
  response.write(
    `data: ${JSON.stringify({ ...chunk, choices: [{ index: 0, delta }] })}\n\n`,
  );
  response.write(
    `data: ${JSON.stringify({ ...chunk, choices: [{ index: 0, delta: {}, finish_reason: delegate ? 'tool_calls' : 'stop' }], usage: { prompt_tokens: 12, completion_tokens: 3, total_tokens: 15 } })}\n\n`,
  );
  response.end('data: [DONE]\n\n');
});
try {
  await new Promise((resolve) => host.listen(0, '127.0.0.1', resolve));
  const config = {
    plugin: [
      new URL('../dist/adapters/opencode/server.js', import.meta.url).href,
    ],
    enabled_providers: ['fixture'],
    provider: {
      fixture: {
        npm: '@ai-sdk/openai-compatible',
        name: 'Fixture local',
        options: {
          baseURL: `http://127.0.0.1:${host.address().port}`,
          apiKey: 'fixture-local',
        },
        models: {
          initial: { name: 'Inicial', limit: { context: 8192, output: 1024 } },
          chosen: {
            name: 'Escolhido',
            limit: { context: 8192, output: 1024 },
            variants: { low: { reasoningEffort: 'low' } },
          },
        },
      },
    },
  };
  config.plugin[0] = [
    config.plugin[0],
    {
      allowedProviders: ['fixture'],
      routes: Object.fromEntries(
        ['Quick', 'Developer'].map((name) => [
          name,
          { preferred: ['fixture/chosen'], reasoning: ['low'] },
        ]),
      ),
    },
  ];
  await writeFile(join(root, 'opencode.json'), JSON.stringify(config));
  const executable = process.env.ORCHESTRATOR_OPENCODE ?? 'opencode';
  const env = {
    ...process.env,
    XDG_CONFIG_HOME: join(root, 'config'),
    XDG_DATA_HOME: join(root, 'data'),
    XDG_STATE_HOME: join(root, 'state'),
    XDG_CACHE_HOME: join(root, 'cache'),
    OPENCODE_DISABLE_AUTOUPDATE: '1',
    OPENCODE_CONFIG_DIR: join(root, 'config'),
    OPENCODE_CONFIG: join(root, 'opencode.json'),
    OPENCODE_CONFIG_CONTENT: '',
    OPENCODE_DISABLE_MODELS_FETCH: '1',
  };
  async function run(prompt) {
    const child = spawn(
      executable,
      [
        'run',
        '--agent',
        'Orchestrator',
        '--format',
        'json',
        '--model',
        'fixture/initial',
        prompt,
      ],
      {
        cwd: root,
        env,
        stdio: ['ignore', 'pipe', 'pipe'],
        signal: AbortSignal.timeout(90_000),
      },
    );
    let output = '';
    child.stdout.on('data', (data) => {
      output += data;
    });
    child.stderr.on('data', (data) => {
      output += data;
    });
    await new Promise((resolve, reject) => {
      child.on('error', reject);
      child.on('close', (code) =>
        code === 0 ? resolve() : reject(new Error(output)),
      );
    });
    return output;
  }
  const output = await run('oi');
  const turn = requests.find((input) => user(input, '"oi"'));
  assert.equal(
    turn?.model,
    'chosen',
    JSON.stringify(requests.map((input) => input.model)),
  );
  assert.match(output, /fixture respondeu/);
  const workflow = await run('execute-fixture-dag');
  const events = workflow.split('\n').flatMap((line) => {
    try {
      return [JSON.parse(line)];
    } catch {
      return [];
    }
  });
  const result = events.find(
    (event) =>
      event.type === 'tool_use' && event.part?.tool === 'orchestrator_dag',
  );
  assert.equal(result?.part.state.status, 'completed', workflow);
  assert.deepEqual(
    result.part.state.metadata.tasks.map((entry) => entry.state),
    ['completed', 'completed', 'completed'],
  );
  const gammaRequest = requests.find((input) => user(input, 'worker-gamma'));
  assert.ok(gammaRequest && user(gammaRequest, 'fixture respondeu'));
  assert.ok(
    result.part.state.metadata.tasks.every(
      (entry) => entry.observed.tokens.output === 3,
    ),
  );
  if (process.env.ORCHESTRATOR_SMOKE_TUI === '1') {
    await mkdir(join(root, 'config'), { recursive: true });
    await writeFile(
      join(root, 'config', 'tui.json'),
      JSON.stringify({
        plugin: [new URL('../dist/tui/index.js', import.meta.url).href],
      }),
    );
    execFileSync(
      'python3',
      [
        fileURLToPath(new URL('./smoke-tui.py', import.meta.url)),
        executable,
        result.sessionID,
      ],
      { cwd: root, env, stdio: 'inherit', timeout: 55000 },
    );
  }
  console.log(
    'OpenCode real validou seleção por mensagem, DAG em sessões filhas e tokens observados com provedor local.',
  );
} finally {
  host.close();
  await rm(root, { recursive: true, force: true });
}
