import { randomUUID } from 'node:crypto';
import {
  open,
  lstat,
  mkdir,
  readFile,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

type Mode = 'running' | 'paused';

function root() {
  return join(
    process.env.XDG_STATE_HOME ?? join(homedir(), '.local', 'state'),
    'opencode-orchestrator',
    'control',
  );
}
function location(id: string) {
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id))
    throw new Error('Controle inválido');
  return join(root(), id);
}
async function checkDirectory() {
  const status = await lstat(root());
  if (
    !status.isDirectory() ||
    status.isSymbolicLink() ||
    (process.getuid &&
      (status.uid !== process.getuid() || (status.mode & 0o077) !== 0))
  ) {
    throw new Error('Diretório de controle deve ser privado');
  }
}

export async function createControl() {
  await mkdir(root(), { recursive: true, mode: 0o700 });
  await checkDirectory();
  const id = randomUUID();
  const path = location(id);
  await mkdir(path, { mode: 0o700 });
  try {
    await writeFile(join(path, 'dispatch'), 'running', {
      mode: 0o600,
      flag: 'wx',
    });
  } catch (error) {
    await rm(path, { recursive: true, force: true });
    throw error;
  }
  return {
    id,
    paused: async () =>
      (await readFile(join(path, 'dispatch'), 'utf8')) === 'paused',
    close: () => rm(path, { recursive: true, force: true }),
  };
}
export async function setDispatch(id: string, mode: Mode) {
  await checkDirectory();
  const directory = location(id);
  const status = await lstat(directory);
  if (!status.isDirectory() || status.isSymbolicLink())
    throw new Error('Workflow indisponível');
  const target = join(directory, 'dispatch');
  const temporary = join(directory, randomUUID());
  const guard = await open(temporary, 'wx', 0o600);
  try {
    try {
      await guard.writeFile(mode);
    } finally {
      await guard.close();
    }
    await rename(temporary, target);
  } finally {
    await rm(temporary, { force: true });
  }
}

type SessionMode = 'auto' | 'manual';

function preferenceFile(sessionID: string) {
  if (!/^ses_[a-zA-Z0-9]{8,64}$/.test(sessionID))
    throw new Error('Sessão inválida');
  return join(root(), `mode-${sessionID}`);
}

export async function readSessionMode(
  sessionID: string,
): Promise<SessionMode | undefined> {
  await checkDirectory();
  const mode = await readFile(preferenceFile(sessionID), 'utf8');
  return mode === 'auto' || mode === 'manual' ? mode : undefined;
}

export async function setSessionMode(sessionID: string, mode: SessionMode) {
  await mkdir(root(), { recursive: true, mode: 0o700 });
  await checkDirectory();
  const target = preferenceFile(sessionID);
  const temporary = join(root(), randomUUID());
  await writeFile(temporary, mode, { flag: 'wx', mode: 0o600 });
  try {
    await rename(temporary, target);
  } finally {
    await rm(temporary, { force: true });
  }
}
