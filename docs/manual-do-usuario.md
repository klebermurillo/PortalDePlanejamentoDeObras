# Manual do usuário

## Primeiro acesso

1. Inicie o ambiente pelo Docker ou pela execução manual.
2. Abra `http://localhost:3000/login.html`.
3. Entre com o usuário criado pelo bootstrap.
4. O sistema redireciona para a página principal.

O primeiro administrador é criado pelo script `npm run admin:create`.

## Página inicial

A página inicial apresenta o estado do planejamento e permite acessar:

- `Simulador de Cenários`;
- `Cadastro` de projetos e usuários;
- informações de usuário e encerramento da sessão.

## Simulador

No simulador é possível:

1. Criar registro manual.
2. Editar registro próprio.
3. Excluir registro próprio.
4. Importar um modelo XLSX.
5. Filtrar e consultar registros.
6. Gerar relatório PDF da visão apresentada.

Usuários comuns só veem e alteram seus próprios registros. Administradores veem os registros de todos os usuários.

## Cadastro administrativo

Somente administradores podem alterar projetos, diretoria, programas, usuários e parâmetros.

### Projetos

É possível criar, editar ou excluir projetos. A tela também gera e importa o modelo XLSX de projetos.

Durante a importação:

- diretoria e programa informados são validados;
- diretoria ou programa inexistente pode ser criado;
- códigos duplicados são rejeitados;
- o lote é gravado apenas se todas as linhas forem válidas.

### Usuários

O administrador pode criar usuários, definir perfil, ativar ou desativar contas e alterar senha.

### Parâmetros

Os parâmetros definidos na tela são persistidos em `configuracoes_empresa` e usados pelo módulo de simulação.

## Relatórios

Os PDFs são arquivos temporários gerados em `tmp/relatorios`. O tempo de expiração é definido por `REPORT_TTL_SECONDS`, com padrão de 60 segundos.

## Safra de demonstração

O arquivo `database/seed_demo.sql` contém dados demonstrativos. Ele não cria usuários. Execute-o separadamente quando houver necessidade de demonstrar o sistema.
