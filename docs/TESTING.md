# Testes

Execute `npm run lint`, `npm run typecheck` e `npm test`. A matriz de CI executa a suíte automatizada e o smoke com OpenCode em Linux, macOS e Windows. O PTY é exercitado no job Linux. Os testes locais cobrem classificação, fallback, validação do DAG, concorrência, cancelamento e escalonamento.

Depois do build, execute `node scripts/smoke-opencode.mjs` com OpenCode 1.19.6 no PATH ou em ORCHESTRATOR_OPENCODE. O teste usa o binário real e um provedor HTTP local para observar o modelo enviado. Credenciais, disponibilidade e qualidade de provedores comerciais exigem validação separada.

Defina ORCHESTRATOR_SMOKE_TUI=1 em Linux com Python 3 para reabrir a sessão num PTY e verificar a renderização dos três nós persistidos. O teste do servidor verifica a seleção no pedido HTTP, a execução de sessões filhas, a dependência e os tokens observados.

O smoke também injeta uma falha no último nó, reabre a sessão em outro processo e verifica que as duas sessões concluídas são reutilizadas. Inclui instalação e remoção em escopos isolados de usuário e projeto.
