# Arquitetura do SIGPO

## Visão geral

O SIGPO é uma aplicação web dividida em três partes:

1. Frontend estático em HTML, CSS e JavaScript, servido pelo Express.
2. API em Node.js e TypeScript, responsável por autenticação, regras e validação.
3. Banco MySQL para usuários, sessões, projetos, simulações e registros operacionais.

O navegador acessa o frontend em `/`. Os scripts do frontend enviam requisições para `/api`. O backend usa o `mysql2` para ler e escrever no banco.

```mermaid
flowchart LR
    U[Usuário] --> F[Frontend estático]
    F -->|fetch /api| A[API Express]
    A --> S[Serviços TypeScript]
    S --> M[(MySQL)]
    A --> P[Puppeteer / PDF]
    A --> E[ExcelJS]
```

## Estrutura das pastas

| Pasta | Responsabilidade |
| --- | --- |
| `database/` | Schema, dados demonstrativos e modelo de dados |
| `docs/` | Arquitetura, API, processo, migração e manual |
| `public/` | Páginas HTML, CSS e JavaScript executados pelo navegador |
| `src/db/` | Criação e utilização do pool de conexões MySQL |
| `src/middleware/` | Autenticação por sessão e autorização por perfil |
| `src/routes/` | Contratos HTTP e ligação entre requisições e serviços |
| `src/scripts/` | Operações administrativas executadas no terminal |
| `src/services/` | Regras de negócio, banco, Excel e relatórios |
| `tmp/relatorios/` | PDFs temporários gerados pelo serviço de relatórios |

## Fluxo de uma requisição

1. O navegador envia uma requisição ao Express.
2. O middleware de sessão lê o cookie `sigpo_session`.
3. O token é convertido em hash SHA-256 e pesquisado em `sessoes`.
4. O usuário ativo e seu perfil são associados à requisição.
5. O middleware de administrador bloqueia operações restritas, quando necessário.
6. A rota valida os dados com Zod.
7. O serviço executa a operação no MySQL ou em um gerador local.
8. A API devolve JSON ou um arquivo ao navegador.

## Perfis de acesso

| Perfil | Permissões principais |
| --- | --- |
| `usuario` | Visualizar projetos e listar e alterar suas próprias simulações e registros |
| `adm` | Todas as funções de usuário, além de usuários, projetos, diretoria, programas e parâmetros |

As verificações no frontend são apenas experiência de uso. A API valida a sessão, o perfil e o proprietário nas operações protegidas de simulações e registros.

## Segurança implementada

- Senhas com hash scrypt e salt aleatório.
- Sessões com token aleatório enviado ao navegador.
- Apenas o hash do token é armazenado no banco.
- Cookie `HttpOnly`, `SameSite=Lax` e `Secure` em produção.
- Limite de tentativas de login por endereço IP.
- Validação de entrada com Zod.
- Consultas parametrizadas no MySQL.
- Headers HTTP básicos fornecidos pelo Helmet.

## Hierarquia de dados

```text
Diretoria
  └── Programa
        └── Projeto
              └── Simulação vinculada ao projeto

Usuário
  └── Sessão
  └── Simulações próprias
  └── Registros operacionais próprios
```

## Limitações atuais

- Não há integração ativa com SharePoint ou Microsoft Graph.
- O relatório é gerado a partir de HTML enviado pelo cliente.
- Parte dos gráficos usa dados fornecidos pelo frontend e não consulta diretamente o banco.
- As curvas do simulador são estimadas e os cálculos financeiros, incluindo a outorga mensal, precisam de validação de negócio.
- As configurações administrativas são salvas, mas não são utilizadas nos cálculos atuais do simulador.
- A outorga é calculada para a carteira importada, separadamente da Curva S de uma obra.
- A API gera PDFs, mas o simulador atual não possui botão para solicitá-los.
- O módulo Tarifador está desativado.
- O projeto não contém provedor de hospedagem nem pipeline de CI/CD definido.
