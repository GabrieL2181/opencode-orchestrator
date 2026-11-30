# Instalação

Compile com `npm ci && npm run build`. Execute `node /caminho/do/clone/dist/cli/index.js install` no projeto de destino. Use `--global` para a configuração de usuário e `ORCHESTRATOR_OPENCODE` se precisar indicar o executável. No Windows indique opencode.exe.

O instalador exige OpenCode 1.19.6, registra os plugins de servidor e TUI e valida o agente. Arquivos existentes recebem backup com sufixo .orchestrator.<timestamp>.bak. Mantenha o clone no mesmo caminho enquanto a extensão estiver instalada.

Use uninstall no mesmo escopo para remover os registros. Outros registros são preservados. Os backups ficam disponíveis para restauração manual. A CLI também oferece status, doctor, models e agents.
