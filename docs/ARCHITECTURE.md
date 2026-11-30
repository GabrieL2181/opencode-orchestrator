# Arquitetura

O plugin de servidor recebe do OpenCode um cliente com transporte, diretório e autenticação do host. Em 1.19.6, o hook chat.message recebe a mensagem editável antes da persistência. O loop resolve o modelo a partir da mensagem gravada. O hook verifica o agente e preserva o ID da sessão. A API de mensagens aceita um modelo e uma variante por chamada, usados nas sessões filhas.

O coordenador decide se chama a ferramenta orchestrator_dag. O escalonador publica o estado como metadados da ferramenta. O plugin da TUI acompanha as partes de mensagem no armazenamento reativo do host. A API de plugins 2.x tem outro contrato.
