# TUI

O plugin ocupa o slot sidebar_content do OpenCode 1.19.6. A visualização acompanha as tarefas e arestas por ID, com duração e tokens fornecidos pelo OpenCode. A largura da barra lateral é controlada pelo host.

- /orchestrator alterna a seção.
- /orchestrator-next seleciona a próxima tarefa.
- /orchestrator-details alterna detalhes.
- /orchestrator-history alterna workflows da sessão atual.
- /orchestrator-cancel-task solicita cancelamento da sessão filha selecionada.
- /orchestrator-cancel cancela a geração do workflow ativo.
- /orchestrator-pause suspende a fila. Tarefas que já iniciaram podem terminar.
- /orchestrator-resume libera a fila de um workflow ativo.

Pausa e retomada usam um pequeno controle privativo no diretório de estado, com um UUID e o estado da fila. Ambos os processos precisam compartilhar o diretório. Em conexões remotas a visualização e o cancelamento via API permanecem separados desse controle local.

Use /orchestrator-dag para abrir uma visualização com rolagem em terminais em que a barra lateral estiver oculta. /orchestrator-open abre a sessão filha selecionada. /orchestrator-status, /orchestrator-settings, /orchestrator-models, /orchestrator-agents e /orchestrator-doctor mostram o estado ou dados do host.

Use /orchestrator-auto ou /orchestrator-manual para as próximas mensagens da sessão atual. A escolha local é persistida por ID de sessão. /orchestrator-recover solicita ao coordenador a recuperação do workflow selecionado. A recuperação só aceita um plano da sessão atual e reutiliza resultados concluídos que ainda estejam no histórico do host.
