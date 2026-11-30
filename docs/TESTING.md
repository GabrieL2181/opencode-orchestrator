# Testes

Execute `npm run lint`, `npm run typecheck` e `npm test`. A matriz de CI cobre Linux, macOS e Windows. Os testes locais cobrem classificação, fallback, validação do DAG, concorrência, cancelamento e escalonamento.

Depois do build, execute `node scripts/smoke-opencode.mjs` com OpenCode 1.19.6 no PATH ou em ORCHESTRATOR_OPENCODE. O teste usa o binário real e um provedor HTTP local para observar o modelo enviado. Credenciais, disponibilidade e qualidade de provedores comerciais exigem validação separada.

Defina ORCHESTRATOR_SMOKE_TUI=1 em Linux com Python 3 para reabrir a sessão num PTY e verificar a renderização dos três nós persistidos. O teste do servidor verifica a seleção no pedido HTTP, a execução de sessões filhas, a dependência e os tokens observados.
