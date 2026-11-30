# Configuração

As opções vêm da entrada do plugin no opencode.json ou opencode.jsonc. O OpenCode determina a precedência entre os arquivos globais e do projeto. Reinicie após editar.

```json
{
  "plugin": [
    ["file:///caminho/do/clone/dist/adapters/opencode/server.js", {
      "mode": "auto",
      "allowedProviders": ["openai"],
      "concurrency": 2,
      "timeoutMs": 120000
    }]
  ]
}
```

Modos aceitos: auto, economy, balanced, performance, maximum e manual. Concorrência de 1 a 4 e timeout por tentativa de 1 a 600 segundos. Inclua outros provedores apenas se eles puderem receber os prompts enviados.

Opcionalmente, use a opção routes para personalizar perfis. Cada perfil aceita uma lista de IDs qualificados em preferred e uma lista ordenada de variantes em reasoning. Por exemplo:

```json
{
  "routes": {
    "Frontend": {
      "preferred": ["openai/gpt-6.1-terra", "openai/gpt-6.2-sol"],
      "reasoning": ["high", "medium"]
    }
  }
}
```
