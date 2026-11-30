# Segurança

Reporte vulnerabilidades de forma privada pelo GitHub quando a opção estiver disponível. Omita credenciais e conversas.

A extensão usa o cliente fornecido pelo OpenCode. Sessões filhas são destinadas à leitura. O coordenador tem shell e delegação nativa bloqueados. Permissões de edição e de ferramentas adicionais do coordenador seguem as regras do OpenCode. O histórico segue a retenção do OpenCode. Os backups podem conter configuração sensível.

O npm audit sinaliza dependências transitivas na cadeia do SDK e do runtime TUI fixados para 1.19.6. A avaliação e atualização dessas dependências fazem parte dos critérios para distribuição estável.
