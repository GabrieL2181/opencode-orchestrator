import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { spawn, execFileSync } from 'node:child_process';
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  writeFile,
  rm,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = await mkdtemp(join(tmpdir(), 'orchestrator-smoke-'));
const requests = [];
let failGamma = true;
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
  if (failGamma && user(input, 'worker-gamma')) {
    response.writeHead(400, { 'Content-Type': 'application/json' });
    response.end(
      JSON.stringify({ error: { message: 'Fixture de falha do nó gamma' } }),
    );
    return;
  }
  response.writeHead(200, { 'Content-Type': 'text/event-stream' });
  const chunk = {
    id: 'smoke',
    object: 'chat.completion.chunk',
    created: 1,
    model: input.model,
  };
  const lastUser =
    input.messages?.findLastIndex((message) => message.role === 'user') ?? -1;
  const lastText = JSON.stringify(input.messages?.[lastUser]?.content ?? '');
  const recoverFrom = lastText.match(
    /\/orchestrator-recover ([a-zA-Z0-9_-]+)/,
  )?.[1];
  const delegate =
    (lastText.includes('execute-fixture-dag') || recoverFrom) &&
    !input.messages
      .slice(lastUser + 1)
      .some((message) => message.role === 'tool') &&
    input.tools?.some((entry) => entry.function?.name === 'orchestrator_dag');
  const delta = delegate
    ? {
        role: 'assistant',
        tool_calls: [
          {
            index: 0,
            id: recoverFrom ? 'call_recovery' : 'call_workflow',
            type: 'function',
            function: {
              name: 'orchestrator_dag',
              arguments: JSON.stringify(
                recoverFrom ? { recoverFrom } : { tasks },
              ),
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
          initial: {
            name: 'Inicial',
            tool_call: true,
            limit: { context: 8192, output: 1024 },
          },
          chosen: {
            name: 'Escolhido',
            tool_call: true,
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
  const npmWindowsBinary =
    process.platform === 'win32'
      ? (process.env.PATH ?? '')
          .split(delimiter)
          .map((directory) =>
            join(dirname(directory), 'opencode-ai', 'bin', 'opencode.exe'),
          )
          .find(existsSync)
      : undefined;
  const executable =
    process.env.ORCHESTRATOR_OPENCODE ?? npmWindowsBinary ?? 'opencode';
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
    ORCHESTRATOR_OPENCODE: executable,
  };
  const cli = fileURLToPath(new URL('../dist/cli/index.js', import.meta.url));
  await writeFile(join(root, 'opencode.json'), '{ "autoupdate": false }');
  for (const args of [
    ['install'],
    ['uninstall'],
    ['install', '--global'],
    ['uninstall', '--global'],
  ]) {
    console.log(`Verificando instalador · ${args.join(' ')}`);
    execFileSync(process.execPath, [cli, ...args], {
      cwd: root,
      env,
      stdio: 'inherit',
      timeout: process.platform === 'win32' ? 275_000 : 110_000,
    });
  }
  const preserved = JSON.parse(
    await readFile(join(root, 'opencode.json'), 'utf8'),
  );
  assert.equal(preserved.autoupdate, false);
  assert.deepEqual(preserved.plugin ?? [], []);
  await writeFile(join(root, 'opencode.json'), JSON.stringify(config));
  async function run(prompt, sessionID) {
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
        ...(sessionID ? ['--session', sessionID] : []),
        ...prompt.split(' '),
      ],
      {
        cwd: root,
        env,
        stdio: ['ignore', 'pipe', 'pipe'],
        signal: AbortSignal.timeout(
          process.platform === 'win32' ? 180_000 : 90_000,
        ),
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
  const workflowResult = (output) => {
    const events = output.split('\n').flatMap((line) => {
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
    assert.equal(result?.part.state.status, 'completed', output);
    return result;
  };
  const partial = workflowResult(await run('execute-fixture-dag'));
  assert.deepEqual(
    partial.part.state.metadata.tasks.map((entry) => entry.state),
    ['completed', 'completed', 'failed'],
  );
  failGamma = false;
  const before = requests.length;
  const result = workflowResult(
    await run(
      `/orchestrator-recover ${partial.part.callID}`,
      partial.sessionID,
    ),
  );
  assert.deepEqual(
    result.part.state.metadata.tasks.map((entry) => entry.state),
    ['completed', 'completed', 'completed'],
  );
  assert.equal(
    result.part.state.metadata.tasks[0].sessionID,
    partial.part.state.metadata.tasks[0].sessionID,
  );
  assert.equal(
    result.part.state.metadata.tasks[1].sessionID,
    partial.part.state.metadata.tasks[1].sessionID,
  );
  assert.notEqual(
    result.part.state.metadata.tasks[2].sessionID,
    partial.part.state.metadata.tasks[2].sessionID,
  );
  const recovered = requests.slice(before);
  assert.ok(
    !recovered.some(
      (input) => user(input, 'worker-alpha') || user(input, 'worker-beta'),
    ),
  );
  const gammaRequest = recovered.find((input) => user(input, 'worker-gamma'));
  assert.ok(gammaRequest && user(gammaRequest, 'fixture respondeu'));
  const workerTools =
    gammaRequest.tools?.map((entry) => entry.function?.name) ?? [];
  assert.ok(workerTools.includes('read'), JSON.stringify(workerTools));
  for (const name of [
    'bash',
    'edit',
    'write',
    'apply_patch',
    'task',
    'webfetch',
    'orchestrator_dag',
  ]) {
    assert.ok(!workerTools.includes(name), JSON.stringify(workerTools));
  }
  assert.ok(
    result.part.state.metadata.tasks.every(
      (entry) =>
        entry.observed.tokens.output === 3 && entry.observed.variant === 'low',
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
    'OpenCode real validou seleção por mensagem, DAG, retomada em sessões filhas, variante e tokens observados com provedor local.',
  );
} catch (error) {
  const logs = join(root, 'data', 'opencode', 'log');
  for (const file of (await readdir(logs).catch(() => [])).sort().slice(-2)) {
    const contents = await readFile(join(logs, file), 'utf8').catch(() => '');
    if (contents) console.error(contents.split('\n').slice(-14).join('\n'));
  }
  throw error;
} finally {
  host.close();
  await rm(root, { recursive: true, force: true });
}
