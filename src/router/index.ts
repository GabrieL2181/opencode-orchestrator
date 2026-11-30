export interface AvailableModel {
  readonly provider: string;
  readonly id: string;
  readonly variants: readonly string[];
  readonly context?: number;
  readonly tools?: boolean;
  readonly inputCost?: number;
}
export interface RoutePolicy {
  readonly preferred: readonly string[];
  readonly reasoning: readonly string[];
  readonly allowedProviders?: readonly string[];
}
/** Routes only against host-discovered models; speed suffixes remain part of IDs. */
export function route(models: readonly AvailableModel[], policy: RoutePolicy) {
  const allowed = policy.allowedProviders ?? ['openai'];
  for (const requested of policy.preferred) {
    const model = models.find((candidate) => `${candidate.provider}/${candidate.id}` === requested && allowed.includes(candidate.provider));
    if (!model) continue;
    const variant = policy.reasoning.find((candidate) => model.variants.includes(candidate));
    return { provider: model.provider, model: model.id, variant, requestedModel: policy.preferred[0], fallback: requested !== policy.preferred[0] };
  }
  throw new Error('Nenhum modelo disponível satisfaz a política autorizada');
}
