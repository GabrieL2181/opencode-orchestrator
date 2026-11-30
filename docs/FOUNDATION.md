# Fundação do OpenCode Orchestrator

Status: fundação implementada. Consulte ARCHITECTURE.md, TESTING.md e ROADMAP.md para o estado da integração e os critérios pendentes.

## Objetivo

Extensão reutilizável para OpenCode que escolhe automaticamente modelos e variantes disponíveis, delega tarefas a agentes especializados e apresenta o estado real da execução em um painel de terminal com DAG. A camfin será o primeiro projeto de uso, mas não uma dependência.

## Referências técnicas

- [OpenCode: agentes](https://opencode.ai/docs/agents/)
- [OpenCode: plugins TUI](https://opencode.ai/docs/build/plugins/cli/)
- [Oh My OpenAgent](https://github.com/code-yeongyu/oh-my-openagent): referência funcional para delegação.
- [omo-herdr-dag](https://github.com/jc01rho/omo-herdr-dag): referência visual de tarefas e dependências; seu transporte de eventos é específico do OMO Native, não deve ser presumido compatível com OpenCode.

Implementar código próprio por padrão. Antes de reutilizar código de terceiros, verificar a licença no commit exato e preservar avisos e atribuições aplicáveis. Não depender de OMO ou Herdr no MVP.

## Arquitetura proposta

TypeScript, módulos separados e APIs públicas da versão instalada do OpenCode. Validar a versão e o contrato do SDK antes de escolher a versão das dependências.

- core: tipos, classificação, roteamento, DAG, validação, estados e limites.
- adapters/opencode: descoberta dos modelos/variantes reais, execução de sessões/agentes, eventos e cancelamento.
- tui: painel lateral por plugin TUI, visualização de dependências e detalhes.
- config: preferências do usuário, política de fallback, limites e modelos permitidos.
- tests: testes unitários, integração com servidor de teste e smoke test manual.

## Política inicial de roteamento

| Perfil | Modelo preferencial | Variante desejada |
| --- | --- | --- |
| rápido | openai/gpt-6-luna | low |
| intermediário | openai/gpt-6.1-terra | medium |
| complexo | openai/gpt-6.2-sol | high |
| crítico | openai/gpt-6.2-astra | variante mais adequada suportada |

Estes IDs foram informados pelo usuário; não foram verificados por execução nesta máquina. Variantes devem ser descobertas antes de uso. fast e ultrafast são IDs de modelos, não sinônimos de variantes de raciocínio. O roteador deve aceitar ajuste manual e nunca usar um provedor não autorizado. Se o modelo estiver indisponível, aplicar fallback previamente autorizado ou informar o bloqueio. Não ocultar falhas.

Primeiro validar duas estratégias:
1. Roteamento do modelo principal por mensagem, antes do envio, se a API pública da versão permitir.
2. Agente coordenador que delega a subagentes de modelos distintos, quando a troca direta não estiver disponível.

Não afirmar que a estratégia 2 troca o modelo principal. Não criar um classificador remoto obrigatório para toda tarefa trivial; medir overhead.

## Fluxo e segurança

Cada execução tem identificador, tarefas com dependências, modelo e variante solicitados, modelo e variante observados quando disponíveis, estado, início/fim, erro e métricas fornecidas pelo host. Estado derivado de eventos reais; ausência de informação deve aparecer como indisponível. Não persistir prompts completos, credenciais ou conteúdo de arquivos por padrão.

Validar DAG sem ciclos, dependências ausentes ou IDs duplicados. Executar apenas tarefas prontas e respeitar limite configurável de concorrência (proposta inicial: 2). Propagar falhas aos dependentes, permitir cancelamento, limitar tentativas e escalonamentos. Paralelizar leitura e trabalho independente; impedir edições conflitantes no mesmo arquivo. Respeitar permissões do OpenCode, sem commits, pushes ou operações destrutivas automáticas.

## Painel TUI

O OpenCode 1.19.6 oferece o slot sidebar_content, comandos e projeção de partes de mensagem. A integração registra o painel nesse slot e usa um diálogo com rolagem quando o usuário abre o DAG pela paleta. O contrato 2.x usa sidebar.content e requer outra integração.

Exibir lista/gráfico de tarefas, arestas, dependências, estado, modelos, variantes, agentes, duração e consumo observado. O painel usa os metadados da ferramenta e as mensagens registradas pelo OpenCode. Apresenta nós, arestas por identificador, detalhes, andamento e estados em português. Consulte TUI.md para comandos e TESTING.md para a cobertura da interface.

## Marcos e aceite

1. Fundação: verificar versão, SDK, APIs públicas, licenças e instalação; criar estrutura TypeScript com testes.
2. Roteamento: demonstrar escolhas distintas para quatro classes de tarefa e fallback de variante inválida.
3. Orquestração: executar DAG de teste com duas tarefas independentes e uma dependente; testar falha e cancelamento.
4. Telemetria: reconciliar eventos e métricas com sessões reais, testar reconexão e isolamento.
5. TUI: visualizar o DAG ao vivo, alternar detalhes e testar terminal estreito.
6. Instalação: configuração global ou por projeto, backup, desinstalação e validação em Windows e Linux/Codespaces.

Antes de considerar o MVP pronto, executar uma integração real com os modelos autorizados pelo usuário; nenhum teste simulado substitui essa validação. Preservar as autenticações do OpenCode e não enviar dados para novos serviços sem autorização.

## Progresso da implementação

A branch `feat/core-foundation` implementa validação de DAG e seleção determinística
sobre um catálogo fornecido pelo chamador, com restrição inicial ao provedor OpenAI.
O catálogo ainda não é descoberto por integração com OpenCode. Variantes inexistentes
são omitidas; velocidade permanece parte do identificador do modelo. Quatro testes
unitários, build e TypeScript strict passaram em Node 24/Linux.

Ainda pendentes: análise aprofundada e licenças das referências, adaptador real,
classificador, execução de DAG, agentes, telemetria, persistência, TUI, instalador,
ESLint/Prettier, CI e validação multiplataforma. Este núcleo não é um plugin instalável
nem comprova acesso a provedores. Nenhum código das referências foi incorporado.
