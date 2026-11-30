import { route, type AvailableModel } from './index.js';

const luna = 'openai/gpt-6-luna';
const terra = 'openai/gpt-6.1-terra';
const sol = 'openai/gpt-6.2-sol';
const astra = 'openai/gpt-6.2-astra';

export const profiles = {
  Quick: [luna + '-fast', 'low'],
  Explorer: [luna, 'medium'],
  Researcher: [luna, 'medium'],
  Documentation: [luna, 'medium'],
  Frontend: [terra, 'high'],
  Designer: [terra, 'high'],
  Backend: [sol, 'high'],
  Developer: [sol, 'medium'],
  Database: [sol, 'xhigh'],
  Architect: [astra, 'xhigh'],
  Debugger: [sol, 'xhigh'],
  Tester: [terra, 'medium'],
  Reviewer: [sol, 'high'],
  Security: [astra, 'xhigh'],
  Auditor: [astra, 'xhigh'],
} as const;
export type Specialty = keyof typeof profiles;
export type Override = { preferred: string[]; reasoning: string[] };
export const decisionKey = 'opencode-orchestrator.route';
export const modes = [
  'auto',
  'economy',
  'balanced',
  'performance',
  'maximum',
  'manual',
] as const;
export type Mode = (typeof modes)[number];

const rules: [RegExp, Specialty][] = [
  [/segurança|security|permissões/i, 'Security'],
  [/auditoria|audit/i, 'Auditor'],
  [/arquitetura|architecture/i, 'Architect'],
  [/banco de dados|database|sql|migraç/i, 'Database'],
  [/depura|debug|regressão/i, 'Debugger'],
  [/ui\/ux|design visual/i, 'Designer'],
  [/frontend|interface|css/i, 'Frontend'],
  [/backend|integração|\bapi\b/i, 'Backend'],
  [/documenta|readme/i, 'Documentation'],
  [/pesquis|research/i, 'Researcher'],
  [/explor|localiz/i, 'Explorer'],
  [/revise|review/i, 'Reviewer'],
  [/teste|\btest/i, 'Tester'],
  [/^(oi|olá|hello|hi)[!.? ]*$/i, 'Quick'],
];

export function classify(prompt: string): Specialty {
  const content = prompt.trim();
  const specialty = rules.find(([pattern]) => pattern.test(content))?.[1];
  if (specialty) return specialty;
  if (
    content.length < 120 &&
    /^(o que é|qual é|what is|resuma|summarize)(?:\s|[?!]|$)/i.test(content)
  )
    return 'Quick';
  return 'Developer';
}

export function choose(
  models: readonly AvailableModel[],
  specialty: Specialty,
  mode: Exclude<Mode, 'manual'>,
  allowedProviders: readonly string[],
  upgraded = false,
  overrides: Partial<Record<Specialty, Override>> = {},
  request?: { prompt: string; tools: boolean },
) {
  const override = overrides[specialty];
  const [profile, effort] = profiles[specialty];
  const critical = profile === astra || effort === 'xhigh';
  const preferred =
    upgraded || mode === 'maximum'
      ? astra
      : mode === 'economy' && !critical
        ? luna
        : mode === 'performance' && !critical
          ? sol
          : profile;
  const reasoning = upgraded || mode === 'maximum' ? 'xhigh' : effort;
  const order = ['minimal', 'low', 'medium', 'high', 'xhigh'];
  const toolCapable = request?.tools
    ? models.filter((model) => model.tools !== false)
    : models;
  const estimate = request
    ? Math.ceil(Buffer.byteLength(request.prompt) / 3) + 2_000
    : 0;
  const contextCapable = toolCapable.filter(
    (model) => model.context === undefined || model.context >= estimate,
  );
  const authorized = (model: AvailableModel) =>
    allowedProviders.includes(model.provider);
  const eligible = contextCapable.some(authorized)
    ? contextCapable.filter(authorized)
    : toolCapable.filter(authorized);
  const providers = [...new Set(['openai', ...allowedProviders])];
  const ordered = [...eligible].sort(
    (a, b) =>
      providers.indexOf(a.provider) - providers.indexOf(b.provider) ||
      (mode === 'economy'
        ? (a.inputCost ?? Infinity) - (b.inputCost ?? Infinity)
        : 0),
  );
  return route(ordered, {
    preferred: [
      ...new Set([
        ...(upgraded ? [preferred] : []),
        ...(override?.preferred ?? []),
        preferred,
        profile,
        sol,
        terra,
        luna,
        astra,
        ...ordered.map((model) => `${model.provider}/${model.id}`),
      ]),
    ],
    reasoning: override?.reasoning ?? [
      ...order
        .slice(0, order.indexOf(reasoning) + 1)
        .reverse()
        .flatMap((id) =>
          id === 'xhigh' ? ['xhigh', 'extra-high', 'extraHigh'] : [id],
        ),
    ],
    allowedProviders,
  });
}
