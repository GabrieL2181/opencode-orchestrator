# Instalação

Compile com `npm ci && npm run build`. Execute `node /caminho/do/clone/dist/cli/index.js install` no projeto de destino. Use `--global` para a configuração de usuário e `ORCHESTRATOR_OPENCODE` se precisar indicar o executável. No Windows indique opencode.exe.

O instalador exige OpenCode 1.19.6, registra os plugins de servidor e TUI e valida o agente. Arquivos existentes recebem backup com sufixo .orchestrator.<id>.bak. Mantenha o clone no mesmo caminho enquanto a extensão estiver instalada.

Use uninstall no mesmo escopo para remover os registros. Outros registros são preservados. A desinstalação restaura a versão anterior se o arquivo instalado e seu backup coincidirem com os registros de integridade. Arquivos com edições posteriores recebem apenas a remoção da entrada do plugin. Os backups ficam disponíveis para restauração manual. A CLI também oferece status, doctor, models e agents.
