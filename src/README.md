# Backend SIGPO

O backend é uma API Express escrita em TypeScript.

## Arquivos principais

| Caminho | Responsabilidade |
| --- | --- |
| `server.ts` | Configura Express, Helmet, JSON, arquivos estáticos e inicia o servidor |
| `config.ts` | Lê variáveis de ambiente e valida configurações críticas |
| `types.ts` | Tipos compartilhados para registros e relatório |
| `db/mysql.ts` | Mantém o pool de conexões e executa SQL parametrizado |
| `routes/api.ts` | Declara rotas, schemas Zod e respostas HTTP |
| `middleware/auth.ts` | Valida sessão e perfil administrador |
| `services/` | Implementa autenticação, banco, importação e geração de arquivos |
| `scripts/criarAdministrador.ts` | Cria o primeiro administrador por terminal |

## Serviços

- `usuariosService.ts`: criação, edição, autenticação e exclusão de usuários.
- `sessoesService.ts`: criação, validação e remoção de sessões.
- `projetosService.ts`: hierarquia de diretoria, programa e projeto.
- `projetosExcelService.ts`: geração e leitura do modelo XLSX de projetos.
- `simulacoesService.ts`: cenários vinculados a projetos.
- `simuladorService.ts`: registros operacionais do simulador.
- `excelImportService.ts`: leitura e normalização de planilhas.
- `reportService.ts`: geração e expiração de relatórios PDF.
- `chartService.ts`: geração local de gráfico SVG em base64.
- `configuracaoService.ts`: parâmetros globais da empresa.
- `outorgaService.ts`: importação da base mensal da carteira e cálculo de outorga e VPL.

O simulador monta o HTML do relatório no navegador e usa `POST /api/relatorios/gerar` para convertê-lo em PDF. O arquivo fica disponível temporariamente por `GET /api/relatorios/:id`, respeitando o prazo configurado em `REPORT_TTL_SECONDS`.

## Execução

```bash
npm ci
npm run build
npm start
```

Para desenvolvimento com reinício automático:

```bash
npm run dev
```

Após compilar, execute os testes com `node --test tests/*.test.cjs`.

Para criar o primeiro administrador:

```bash
npm run admin:create -- "Nome" email@empresa.com
```
