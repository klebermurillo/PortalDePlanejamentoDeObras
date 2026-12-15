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
| `simulador.js` | Projetos, simulações, importação, gráficos e formulário de outorga |
| `theme.js` | Seleção e persistência do tema claro/escuro |

## Estilos

- `styles.css`: componentes compartilhados e tema.
- `simulador.css`: estilos específicos da página de simulação.
- `logo-sigpo.png`: identidade visual e ícone das páginas.

O tema segue a preferência do sistema até o usuário escolher claro ou escuro; a escolha é salva no navegador. No simulador, a Curva S pode ser exibida em percentual ou CAPEX, com cores adaptadas ao tema. As curvas são estimadas; o cálculo mensal de outorga é feito pela API. As premissas e limitações estão descritas no [manual](../docs/manual-do-usuario.md).

Todas as chamadas de dados usam `fetch` para as rotas em `/api`. Os IDs e permissões exibidos na interface não substituem a autorização aplicada pelo backend.
