# Referências técnicas

| Projeto | Revisão identificada | Licença | Aplicação |
| --- | --- | --- | --- |
| [OpenCode](https://github.com/anomalyco/opencode/tree/v1.19.6) | v1.19.6 | MIT | Cliente do host, catálogo, mensagens, sessões, permissões e slots da TUI v1 |
| [Oh My OpenAgent](https://github.com/code-yeongyu/oh-my-openagent/tree/v5.1.88) | v5.1.88 | Sustainable Use License 1.0 e componentes com licenças próprias | Planejamento, especialização, roteamento por perfil e continuidade |
| [OMO Herdr DAG](https://github.com/jc01rho/omo-herdr-dag/tree/v1.7.0) | v1.7.0 | MIT | Hierarquia visual e dependências. O evento omo.dag.updated e o transporte Herdr pertencem ao OMO Native |
| [OpenCode Agents Monitor](https://github.com/Dqz00116/opencode-agents-monitor/tree/67540e342ecc395ac31afee277866e8464801cfad) | 0.1.2, commit 67540e3 | MIT | Filhos por parentID, estados, métricas e slot sidebar_content |
| [OpenCode Agent Pulse](https://github.com/mrchipset/opencode-agent-pulse/tree/v1.1.0) | v1.1.0 | MIT | Ciclo de vida e projeção de dados no slot sidebar.content da API 2.x |

A extensão usa código próprio e as interfaces públicas do OpenCode.

## Contratos e decisões por referência

- OpenCode 1.19.6. O agente e as permissões são resolvidos a partir da configuração do host. O plugin recebe o cliente autenticado e os eventos do diretório da instância. O processamento de prompt valida a mensagem depois do hook e busca o modelo da mensagem salva. As partes da mensagem registram ferramentas, custo, tokens e erro. A extensão usa o transporte e a projeção de sessão existentes. [Hooks do servidor](https://github.com/anomalyco/opencode/blob/v1.19.6/packages/opencode/src/plugin/index.ts) · [Processamento de prompts](https://github.com/anomalyco/opencode/blob/v1.19.6/packages/opencode/src/session/prompt.ts)
- Oh My OpenAgent separa o núcleo de categorias e requisitos de modelo do executor de background para OpenCode. As fontes tratam concorrência, timeout, cancelamento, fallback por provedor e resolução de mensagens após compactação. A implementação deste projeto mantém o isolamento entre decisão de rota e execução. O coordenador submete um plano explícito e o escalonador aplica limites próprios. [Políticas de modelo](https://github.com/code-yeongyu/oh-my-openagent/tree/v5.1.88/packages/model-core/src) · [Executor de background](https://github.com/code-yeongyu/oh-my-openagent/tree/v5.1.88/packages/omo-opencode/src/features/background-agent)
- OMO Herdr DAG recebe eventos de atualização de DAG e de tarefas, normaliza estados em camadas e guarda expansão dos nós no estado da visualização. O controlador abre ou reutiliza um painel via Herdr. O OpenCode Orchestrator usa a projeção local de mensagens da TUI e conserva a navegação por nó e a exibição de dependências. [Extensão](https://github.com/jc01rho/omo-herdr-dag/blob/v1.7.0/extension.mjs) · [Modelo do grafo](https://github.com/jc01rho/omo-herdr-dag/blob/v1.7.0/src/model.mjs)
- Agents Monitor 0.1.2 usa parentID para associar sessões, eventos de sessão e mensagens para estado e ferramentas, com consulta adicional para recuperar sessões concluídas. O painel desta extensão usa metadados do DAG para relacionar os nós com sessões filhas e busca métricas na fonte do OpenCode. [Implementação da TUI](https://github.com/Dqz00116/opencode-agents-monitor/blob/67540e342ecc395ac31afee277866e8464801cfad/src/index.tsx)
- Agent Pulse usa família e estado de sessões projetados pelo runtime OpenCode 2.x, com abertura de sessões filhas e estado de visualização persistente. Serve de referência para ciclo de vida e navegação. O OpenCode 1.19.6 usa a interface de slots e eventos da sua própria versão. [Plugin TUI](https://github.com/mrchipset/opencode-agent-pulse/blob/v1.1.0/src/tui.tsx)
