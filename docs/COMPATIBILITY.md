# Compatibilidade

A integração mira OpenCode **1.19.6**. O SDK e o plugin são fixados nessa versão. A API de plugins do OpenCode 2.x usa outro contrato. O TypeScript usa strict para o código da extensão e ignora a checagem interna das declarações das bibliotecas.

| Ambiente | Verificação |
| --- | --- |
| Linux em GitHub Codespaces | Instalação e remoção global e por projeto, roteamento, DAG, recuperação e renderização da TUI verificadas com o binário e um provedor HTTP local |
| GitHub Actions Windows, macOS e Linux | Instalação, desinstalação, roteamento, variantes, permissões, DAG e recuperação exercitados com o binário e um provedor HTTP local |
| PTY Linux | Barra lateral a 160 colunas e comando de abertura do DAG a 86 colunas |
| WSL e TUI nativa no Windows e macOS | Execução visual pendente |

O OpenCode pode demorar na primeira inicialização no Windows. O instalador informa qual comando falhou se exceder o tempo limite.

[Execução da matriz com OpenCode 1.19.6](https://github.com/GabrieL2181/opencode-orchestrator/actions/runs/46403734286)
