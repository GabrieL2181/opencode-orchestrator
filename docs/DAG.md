# DAG

Cada workflow aceita até oito tarefas. IDs duplicados, dependências ausentes e ciclos são rejeitados. Tarefas independentes ocupam até o limite de concorrência. Falhas bloqueiam descendentes e liberam as demais tarefas elegíveis. Especialistas leem o projeto e o coordenador concentra as alterações autorizadas.

Cancelar a geração principal sinaliza as sessões filhas ativas e cancela os nós restantes. Os metadados registrados ficam na sessão do OpenCode. Para recuperar um DAG interrompido, selecione o workflow histórico e use /orchestrator-recover. A extensão valida o plano salvo e a origem de cada subsessão. Nós concluídos recuperáveis mantêm seus resultados. Os demais usam novas sessões de leitura.
