# Roteamento

A heurística usa termos em português e inglês e perfis no arquivo src/router/policy.ts. Prioriza Luna para tarefas leves, Terra para interface, Sol para desenvolvimento e Astra para arquitetura e auditoria. A ordem de fallback considera apenas modelos elegíveis e níveis anunciados pelo host.

Economy tende a Luna para demandas de menor risco, Performance tende a Sol, e Maximum prioriza Astra. Balanced e Auto usam a mesma heurística nesta versão. Manual preserva a escolha do OpenCode. Tarefas filhas têm até uma nova tentativa por estouro de contexto ou HTTP 429.
