# OpenCode Orchestrator

Extensão experimental para OpenCode 1.19.6. O agente Orchestrator escolhe modelo e variante por mensagem. Para análises independentes, usa sessões filhas e mostra o DAG no terminal.

Compile com `npm ci && npm run build`. No projeto de destino, execute `node /caminho/do/clone/dist/cli/index.js install`. Abra o OpenCode e selecione o agente **Orchestrator**. O modo inicial é Auto e autoriza somente OpenAI.

[Instalação](docs/INSTALLATION.md) · [Configuração](docs/CONFIGURATION.md) · [Arquitetura](docs/ARCHITECTURE.md) · [Validação](docs/TESTING.md) · [Pendências](docs/ROADMAP.md)
