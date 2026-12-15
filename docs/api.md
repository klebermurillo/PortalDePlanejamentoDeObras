# API HTTP

Todas as rotas exigem sessão, exceto as indicadas.

## Sessão e autenticação

| Método | Rota | Acesso | Finalidade |
| --- | --- | --- | --- |
| GET | `/api/health` | Público | Verificar se o processo está ativo |
| POST | `/api/auth/login` | Público | Autenticar usuário |
| POST | `/api/auth/logout` | Público | Encerrar sessão |
| GET | `/api/auth/session` | Sessão | Consultar usuário atual |

## Simulador

| Método | Rota | Finalidade |
| --- | --- | --- |
| GET | `/api/simulador/registros` | Listar registros permitidos ao usuário |
| POST | `/api/simulador/registros` | Criar registro |
| PUT | `/api/simulador/registros/:id` | Alterar registro próprio, ou qualquer registro se administrador |
| DELETE | `/api/simulador/registros/:id` | Excluir registro próprio, ou qualquer registro se administrador |
| GET | `/api/simulador/template` | Baixar modelo Excel |
| POST | `/api/simulador/upload` | Importar registros XLSX |

## Projetos

| Método | Rota | Acesso | Finalidade |
| --- | --- | --- | --- |
| GET | `/api/projetos` | Sessão | Listar projetos |
| GET | `/api/projetos/template` | Administrador | Baixar modelo de projetos |
| GET | `/api/projetos/:id` | Sessão | Consultar projeto |
| POST | `/api/projetos` | Administrador | Criar projeto |
| POST | `/api/projetos/importar` | Administrador | Importar lote XLSX |
| PUT | `/api/projetos/:id` | Administrador | Editar projeto |
| DELETE | `/api/projetos/:id` | Administrador | Excluir projeto |

## Diretoria e programas

| Método | Rota | Acesso | Finalidade |
| --- | --- | --- | --- |
| GET | `/api/diretorias` | Sessão | Listar diretorias |
| POST | `/api/diretorias` | Administrador | Criar diretoria |
| GET | `/api/programas` | Sessão | Listar programas |
| POST | `/api/programas` | Administrador | Criar programa |

## Usuários e parâmetros

| Método | Rota | Acesso | Finalidade |
| --- | --- | --- | --- |
| GET | `/api/usuarios` | Administrador | Listar usuários |
| POST | `/api/usuarios` | Administrador | Criar usuário |
| PUT | `/api/usuarios/:id` | Administrador | Editar usuário |
| DELETE | `/api/usuarios/:id` | Administrador | Excluir usuário |
| GET | `/api/configuracoes` | Sessão | Consultar parâmetros globais |
| PUT | `/api/configuracoes` | Administrador | Atualizar parâmetros globais |

## Importação, gráficos e relatórios

| Método | Rota | Finalidade |
| --- | --- | --- |
| POST | `/api/importar-dados` | Ler Excel e retornar total e amostra de até 20 registros, sem persistir |
| POST | `/api/graficos/:tipo` | Gerar gráfico SVG convertido em base64 |
| POST | `/api/relatorios/gerar` | Gerar PDF temporário a partir de HTML |
| GET | `/api/relatorios/:id` | Baixar PDF temporário |
| POST | `/api/atualizar-historico` | Endpoint de compatibilidade; atualmente não persiste integração externa |

## Simulações

| Método | Rota | Finalidade |
| --- | --- | --- |
| GET | `/api/simulacoes` | Listar simulações permitidas |
| POST | `/api/simulacoes` | Criar simulação |
| PUT | `/api/simulacoes/:id` | Alterar simulação própria, ou qualquer simulação se administrador |
| DELETE | `/api/simulacoes/:id` | Excluir simulação própria, ou qualquer simulação se administrador |

Para usuários comuns, a alteração ou exclusão de uma simulação de outro usuário retorna `404`.

## Outorga da carteira

| Método | Rota | Acesso | Finalidade |
| --- | --- | --- | --- |
| GET | `/api/outorga` | Sessão | Consultar disponibilidade e ativação |
| GET | `/api/outorga/template` | Administrador | Baixar modelo XLSX |
| POST | `/api/outorga/importar` | Administrador | Validar e substituir a base mensal, no campo multipart `arquivo` |
| PUT | `/api/outorga/ativacao` | Administrador | Ativar ou desativar com `{ "ativa": true }` |
| POST | `/api/outorga/simular` | Sessão | Simular impacto mensal sobre a carteira ativa |

As premissas de simulação incluem `inicioAlteracao`, `inicioOperacao` (`AAAA-MM`), `atrasoMeses`, `saldoCapex`, `acrescimo`, `receitaMensal`, `opexMensal` e `waccAnual`. Os percentuais são enviados como frações decimais: 8,5% = `0.085`.
