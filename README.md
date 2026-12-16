# 🏗️ SIGPO — Sistema Integrado de Gestão e Planejamento de Obras

Plataforma web de apoio à tomada de decisão em projetos de infraestrutura, integrando planejamento, custos, cronogramas, curvas estimadas e simulação de cenários. O backend em Node.js/TypeScript substitui parte das rotinas antes executadas por PowerApps/Power Automate.

> O Tarifador é um módulo futuro para composição de custos e precificação por atividade, baseado na planilha de referência. Ele ainda não está ativo; a outorga mensal da carteira disponível no simulador é um fluxo separado.

## 🎯 Objetivos

1. Centralizar em uma única plataforma as informações de planejamento, custos e cronogramas hoje fragmentadas entre planilhas e ferramentas descentralizadas.
2. Aplicar conceitos de gerenciamento de valor agregado (EVM) para análise de desempenho de prazo e custo.
3. Permitir a simulação de cenários (reprogramação de obras, custos e prazos) sem alterar a base oficial de projetos, apoiando a priorização de investimentos.
4. Implementar controle de acesso por perfil de usuário para preservar a integridade das análises.

## 📁 Estrutura do Projeto

```
PortalDePlanejamentoDeObras/
├── database/            # Schema SQL, massa de demonstração e MER (README.md)
│   ├── README.md
│   ├── schema.sql
│   └── seed_demo.sql
├── docs/                 # Documentação funcional e de migração
│   ├── migracao-powerapps-portal.md
│   ├── processo-mvp-portal.md
│   ├── arquitetura.md
│   ├── api.md
│   └── manual-do-usuario.md
├── public/               # Frontend estático (portal e simulador de planejamento)
│   ├── index.html
│   ├── simulador.html / simulador.js / simulador.css
│   ├── tarifador.html   # protótipo do módulo futuro de tarifas
│   ├── README.md         # Explicação das páginas e scripts
│   └── theme.js
├── src/                  # Código-fonte da API
│   ├── server.ts         # Bootstrap do servidor Express
│   ├── config.ts         # Variáveis de ambiente e configuração
│   ├── types.ts          # Tipos compartilhados
│   ├── db/               # Conexão com banco MySQL
│   ├── routes/           # Definição das rotas HTTP
│   ├── README.md         # Explicação do backend
│   └── services/         # Regras de negócio (import, relatórios, gráficos, simulações)
├── tests/                # Testes de simulação, permissões e texto
└── tmp/relatorios/       # Relatórios gerados temporariamente
```

### Guias completos

- [Arquitetura do sistema](docs/arquitetura.md)
- [API HTTP](docs/api.md)
- [Manual do usuário](docs/manual-do-usuario.md)
- [Backend](src/README.md)
- [Frontend](public/README.md)

## 🚀 Tecnologias

| Camada             | Tecnologias                                   |
| ------------------ | ---------------------------------------------- |
| Runtime / Linguagem | Node.js, TypeScript                            |
| API                | Express, Zod (validação), Multer (upload)      |
| Banco de dados     | MySQL (`mysql2`) |
| Relatórios         | Puppeteer (PDF), ExcelJS (planilhas)           |

## ⚙️ Instalação e uso local

Requisito: Docker Desktop (Windows/macOS) ou Docker Engine com Docker Compose v2 (Linux). Como o SIGPO é Node.js/TypeScript, não precisa de Python nem `requirements.txt`; `package.json` e `package-lock.json` controlam as dependências. Os scripts constroem a aplicação, baixam as imagens e o Chrome do Puppeteer, iniciam o MySQL, criam `.env` com senhas aleatórias se o arquivo ainda não existir ou substituem apenas os placeholders de banco existentes, aplicam o schema na primeira inicialização do banco, configuram o primeiro administrador e abrem o portal no navegador.

Linux/macOS:

```bash
bash ./setup.sh
```

Windows: baixe o ZIP do repositório e extraia todo o conteúdo para uma pasta; não execute os arquivos pelo visualizador do ZIP. Na primeira vez, execute `instalar-sigpo.cmd`: ele instala o Docker Desktop pelo `winget` (pode solicitar permissão de administrador) e, se o `winget` não estiver disponível, abre a página oficial para instalação manual. Abra o Docker Desktop, aguarde o mecanismo iniciar e execute `iniciar-sigpo.cmd`. Se o Windows pedir reinicialização ou configuração do Docker/WSL, conclua essas etapas antes de iniciar. Na primeira inicialização do SIGPO, aguarde a construção da aplicação e informe os dados do administrador. Nas próximas vezes, use apenas `iniciar-sigpo.cmd`.

Como alternativa, execute no PowerShell:

```powershell
powershell -ExecutionPolicy Bypass -File .\setup.ps1
```

Na primeira execução, informe nome, e-mail e uma senha de pelo menos 12 caracteres para o administrador. Execuções seguintes preservam `.env` e o banco existente, sem recriar usuários. Acesse `http://localhost:3000/` (ou a porta definida em `.env`).

Para parar os containers sem apagar os dados:

```bash
docker compose down
```

O volume do MySQL é persistente. `docker compose down -v` apaga esse banco e todos os dados locais. A carga de demonstração não é inserida automaticamente; para carregá-la, use `docker compose exec -T database sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot portal_obras' < database/seed_demo.sql`.

### Execução manual sem Docker

Também é possível executar com Node.js, npm e MySQL já instalados. Use `npm ci`, configure `.env`, aplique `database/schema.sql`, crie o administrador com `npm run admin:create -- "Nome" email@empresa.com` e inicie com `npm run dev`.

## 🔌 Endpoints da API

| Método | Rota                        | Descrição                                  |
| ------ | --------------------------- | -------------------------------------------- |
| GET    | `/api/health`                | Verifica se a API está no ar                |
| GET    | `/api/projetos/template`     | Baixa o modelo XLSX de cadastro de projetos (administrador) |
| POST   | `/api/projetos/importar`     | Importa projetos em lote do modelo XLSX (administrador) |
| POST   | `/api/importar-dados`        | Importa dados de arquivo Excel               |
| POST   | `/api/graficos/:tipo`        | Gera gráfico (base64) para um dado tipo      |
| POST   | `/api/relatorios/gerar`      | Gera relatório em PDF                        |
| GET    | `/api/relatorios/:id`        | Consulta/baixa relatório gerado              |
| POST   | `/api/atualizar-historico`   | Retorna resposta de compatibilidade sem persistir histórico |
| POST   | `/api/simulador/upload`      | Importa registros para o simulador via Excel |

### Autenticação e perfis de acesso

O login valida a senha armazenada com hash scrypt e cria uma sessão aleatória no MySQL. O navegador recebe apenas um cookie `HttpOnly`, `SameSite=Lax` e, em produção, `Secure`; o token é armazenado no banco somente como hash. O servidor recupera usuário e perfil do banco em cada requisição protegida. Os headers `x-user-id` e `x-user-role` não são usados como identidade. Tentativas de login são limitadas a 10 por endereço IP a cada 15 minutos; novas senhas devem ter pelo menos 12 caracteres.

O perfil `adm` pode administrar cadastros e parâmetros. O perfil `usuario` lista e altera apenas seus próprios registros e simulações; o administrador pode acessar os de todos. As rotas da API exigem sessão, com exceção de login, logout e verificação de saúde.

## 🗄️ Banco de Dados

O schema, o modelo de entidade-relacionamento (MER) e a descrição de cada tabela estão documentados em [database/README.md](database/README.md).

## 🖥️ Módulo de Planejamento e Simulação de Cenários

- Cadastro individual e edição de projetos, com importação em lote pela planilha XLSX padrão disponível na área administrativa
- Curva S gerada no navegador, com comparativo entre cenários em percentual e CAPEX, e indicadores de aderência
- Simulação de prazo, percentual impactado e valores financeiros, além do cadastro de simulações vinculadas a projetos
- Exportação de relatório PDF da simulação, com dados do projeto, indicadores, Curva S, resumo anual e estimativas de multas por prazo
- Importação Excel e tabela própria para conferência dos registros importados
- Importação administrativa e simulação mensal opcional de outorga da carteira
- Temas claro e escuro, com preferência salva no navegador

As curvas e os impactos financeiros são estimativas, não resultados financeiros validados. A outorga mensal usa a base importada e as premissas informadas; seus totais e VPL exigem conferência antes de qualquer uso decisório. Os parâmetros administrativos anteriores são armazenados, mas ainda não alimentam esses cálculos.

### Módulo futuro: Tarifador

O Tarifador está temporariamente desativado e apresenta uma página de indisponibilidade. A referência funcional é uma planilha de custos por atividade: o objetivo é calcular custo unitário e tempo de execução a partir dos recursos utilizados, detalhando componentes como mão de obra, EPI/EPC, materiais, ferramentas, veículos, administração e impostos. O relatório previsto deve mostrar o resumo da atividade, a composição e participação dos custos e os recursos e tempos considerados.

Esse modelo ainda precisa ser implementado e validado no portal. A tabela `TARIFADOR_REGISTROS` é apenas uma estrutura preliminar e não representa a composição detalhada da planilha. O relatório do Tarifador também permanece futuro.

## 💾 Persistência

O fluxo atual da aplicação utiliza MySQL. `database/schema.sql` cria as tabelas, incluindo sessões e outorga; `database/seed_demo.sql` contém dados demonstrativos e não cria usuários. Em instalações existentes, a tabela de outorga é criada no primeiro acesso à funcionalidade; o usuário do banco precisa ter permissão `CREATE`, ou um administrador do banco pode aplicar o schema atualizado.

## 🚀 Publicação

O processo de deploy depende da infraestrutura escolhida. Em produção:

- configure `NODE_ENV=production`, `PORT`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` e `DB_PASSWORD` no gerenciador de segredos do ambiente. `SESSION_TTL_SECONDS` e `TRUST_PROXY_HOPS` também podem ser ajustados;
- use HTTPS no proxy/domínio e mantenha a aplicação e o navegador na mesma origem; o cookie de sessão terá o atributo `Secure`; se houver proxy reverso, configure `TRUST_PROXY_HOPS` para a quantidade de proxies confiáveis;
- crie o banco, aplique o schema e faça o bootstrap do primeiro administrador antes de iniciar o serviço;
- instale as bibliotecas nativas de sistema exigidas pelo Chromium do Puppeteer para gerar relatórios PDF em Linux;
- execute `npm ci`, `npm run build` e `npm start`;
- configure backups do MySQL, monitoramento, política de atualização e procedimento de restauração antes de liberar dados reais.

O endpoint `GET /api/health` verifica a disponibilidade do processo, não a conectividade com o banco. O repositório ainda não define um provedor de hospedagem ou pipeline de deploy.

## 📚 Documentação

- Guia de migração PowerApps → Portal: [docs/migracao-powerapps-portal.md](docs/migracao-powerapps-portal.md)
- Processo do MVP: [docs/processo-mvp-portal.md](docs/processo-mvp-portal.md)
