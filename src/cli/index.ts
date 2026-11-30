#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import {
  open,
  mkdir,
  readFile,
  rename,
  unlink,
  writeFile,
} from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { applyEdits, modify, parse, type ParseError } from 'jsonc-parser';

const supported = '1.19.6';
const server = new URL('../adapters/opencode/server.js', import.meta.url).href;
const tui = new URL('../tui/index.js', import.meta.url).href;
const env = process.env;
const executable = env.ORCHESTRATOR_OPENCODE ?? 'opencode';

function invoke(args: string[]) {
  // The Windows npm distribution also ships opencode.exe.
  return execFileSync(executable, args, {
    encoding: 'utf8',
    timeout: 45_000,
    windowsHide: true,
  }).trim();
}
function version() {
  const found = invoke(['--version']);
  if (found !== supported)
    throw new Error(
      `OpenCode ${found} detectado. Versão validada para esta instalação: ${supported}`,
    );
  return found;
}
async function read(path: string) {
  try {
    return await readFile(path, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    return undefined;
  }
}
async function target(directory: string, name: string) {
  const jsonc = join(directory, name + '.jsonc');
  return (await read(jsonc)) === undefined
    ? join(directory, name + '.json')
    : jsonc;
}
function update(
  contents: string,
  spec: string,
  install: boolean,
  mode: string,
) {
  const errors: ParseError[] = [];
  const config: unknown = parse(contents, errors, { allowTrailingComma: true });
  if (
    errors.length ||
    !config ||
    Array.isArray(config) ||
    typeof config !== 'object'
  ) {
    throw new Error('Configuração JSON/JSONC inválida');
  }
  const entries = 'plugin' in config ? config.plugin : [];
  if (!Array.isArray(entries))
    throw new Error('A configuração plugin deve ser uma lista');
  const matches = (entry: unknown) =>
    entry === spec || (Array.isArray(entry) && entry[0] === spec);
  if (install === entries.some(matches)) return contents;
  const formattingOptions = { insertSpaces: true, tabSize: 2 };
  if (install) {
    const entry = spec === server && mode !== 'auto' ? [spec, { mode }] : spec;
    const edits =
      'plugin' in config
        ? modify(contents, ['plugin', -1], entry, {
            formattingOptions,
            isArrayInsertion: true,
          })
        : modify(contents, ['plugin'], [entry], { formattingOptions });
    return applyEdits(contents, edits);
  }
  for (let index = entries.length - 1; index >= 0; index--) {
    if (matches(entries[index])) {
      contents = applyEdits(
        contents,
        modify(contents, ['plugin', index], undefined, { formattingOptions }),
      );
    }
  }
  return contents;
}
async function writeAtomic(path: string, value: string) {
  const temporary = `${path}.${process.pid}.tmp`;
  await writeFile(temporary, value, { flag: 'wx', mode: 0o600 });
  try {
    await rename(temporary, path);
  } finally {
    await unlink(temporary).catch(() => undefined);
  }
}
async function change(directory: string, install: boolean, mode: string) {
  await mkdir(directory, { recursive: true });
  const lock = join(directory, '.orchestrator-install.lock');
  const handle = await open(lock, 'wx', 0o600);
  const applied: { path: string; original: string | undefined }[] = [];
  try {
    const plans = await Promise.all(
      (
        [
          [await target(directory, 'opencode'), server],
          [await target(directory, 'tui'), tui],
        ] as const
      ).map(async ([path, spec]) => {
        const original = await read(path);
        const base = original ?? '{}\n';
        return {
          path,
          original,
          base,
          next: update(base, spec, install, mode),
        };
      }),
    );
    for (const plan of plans) {
      const { path, original, base, next } = plan;
      if (next === base) continue;
      if (original !== undefined)
        await writeFile(`${path}.orchestrator.${Date.now()}.bak`, original, {
          flag: 'wx',
          mode: 0o600,
        });
      await writeAtomic(path, next);
      applied.push(plan);
    }
    if (install) {
      const agents = invoke(['agent', 'list']);
      if (!/^Orchestrator \(primary\)/m.test(agents))
        throw new Error('O OpenCode não registrou o agente Orchestrator');
    }
  } catch (error) {
    for (const { path, original } of applied.reverse()) {
      if (original === undefined) await unlink(path);
      else await writeAtomic(path, original);
    }
    throw error;
  } finally {
    await handle.close();
    await unlink(lock);
  }
}
export async function main(args: string[]) {
  const [command, ...options] = args;
  const mode =
    options.find((option) => option.startsWith('--mode='))?.slice(7) ?? 'auto';
  if (
    ![
      'auto',
      'manual',
      'economy',
      'balanced',
      'performance',
      'maximum',
    ].includes(mode)
  )
    throw new Error('Modo inválido');
  if (
    options.some(
      (option) => option !== '--global' && !option.startsWith('--mode='),
    )
  )
    throw new Error('Opção desconhecida');
  const directory = options.includes('--global')
    ? (env.OPENCODE_CONFIG_DIR ??
      join(env.XDG_CONFIG_HOME ?? join(homedir(), '.config'), 'opencode'))
    : process.cwd();
  switch (command) {
    case 'install':
      version();
      await change(directory, true, mode);
      console.log(
        'Extensão instalada. Abra o OpenCode e selecione o agente Orchestrator.',
      );
      break;
    case 'uninstall':
      await change(directory, false, mode);
      console.log('Registros da extensão removidos. Reinicie o OpenCode.');
      break;
    case 'models':
      console.log(invoke(['models']));
      break;
    case 'agents':
      console.log(invoke(['agent', 'list']));
      break;
    case 'status':
    case 'doctor':
      console.log(
        `OpenCode ${version()} · ${dirname(join(directory, 'opencode.json'))}`,
      );
      console.log(
        invoke(['agent', 'list'])
          .split('\n')
          .filter((line) => /^Orchestrator/.test(line))
          .join('\n') || 'Orchestrator indisponível',
      );
      break;
    default:
      console.log(
        'orchestrator <install|uninstall|status|doctor|models|agents> [--global] [--mode=auto|manual|economy|balanced|performance|maximum]',
      );
  }
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  main(process.argv.slice(2)).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
