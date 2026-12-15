# Frontend SIGPO

O frontend é composto por arquivos estáticos servidos pelo Express, sem framework ou processo de compilação.

## Páginas

| Arquivo | Finalidade |
| --- | --- |
| `index.html` | Página principal e visão geral |
| `login.html` | Login |
| `cadastro.html` | Administração de projetos, usuários e parâmetros |
| `simulador.html` | Simulação operacional e importação Excel |
| `tarifador.html` | Aviso de módulo temporariamente indisponível |

## Scripts

| Arquivo | Responsabilidade |
| --- | --- |
| `auth.js` | Sessão, usuário logado e logout |
| `login.js` | Envio das credenciais |
| `cadastro.js` | Operações administrativas |
| `simulador.js` | CRUD de registros e relatórios |
| `theme.js` | Tema claro/escuro |

## Estilos

- `styles.css`: componentes compartilhados e tema.
- `simulador.css`: estilos específicos da página de simulação.
- `logo-sigpo.png`: identidade visual e ícone das páginas.

Todas as chamadas de dados usam `fetch` para as rotas em `/api`. Os IDs e permissões exibidos na interface não substituem a autorização aplicada pelo backend.
