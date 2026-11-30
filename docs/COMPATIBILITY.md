# Compatibilidade

| Ambiente | Estado |
| --- | --- |
| OpenCode 1.19.6 em Linux no Codespaces | Instalação e remoção global e por projeto, DAG em sessões filhas, recuperação explícita e renderização TUI verificadas no binário com fixture local |
| Windows, macOS e WSL | Validação de instalação e TUI pendente |
| OpenCode 2.x | Contrato de plugins distinto |

SDK e plugin são fixados em 1.19.6. O TypeScript usa strict para o código da extensão e ignora a checagem interna das declarações de bibliotecas.
