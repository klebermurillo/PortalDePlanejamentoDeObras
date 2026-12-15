# Manual do usuário

## Primeiro acesso

1. Inicie o ambiente pelo Docker ou pela execução manual.
2. Abra `http://localhost:3000/login.html`.
3. Entre com o usuário criado pelo bootstrap.
4. O sistema redireciona para a página principal.

Os scripts de instalação orientam a criação do primeiro administrador. Na execução manual, use `npm run admin:create -- "Nome" email@empresa.com` e informe a senha quando solicitada.

## Página inicial

A página inicial apresenta o estado do planejamento e permite acessar:

- `Simulador de Cenários`;
- `Cadastro` de projetos e usuários;
- informações de usuário e encerramento da sessão.

O botão de tema alterna entre claro e escuro. Antes da primeira escolha, o portal segue a preferência do sistema; a escolha fica salva no navegador.

## Simulador

Para comparar um cenário:

1. Selecione uma obra na tabela, na busca lateral ou no campo Obra.
2. Ajuste o ano, o movimento e o percentual da obra e clique em **Aplicar cenário**.
3. Alterne a Curva S entre **Percentual** e **CAPEX**; em CAPEX, os valores são apresentados em milhões.
4. Consulte o resumo anual da Curva S pelo botão correspondente.
5. Para guardar uma simulação vinculada ao projeto, preencha os campos laterais e clique em **Salvar**. Ela poderá ser editada ou excluída na tabela de simulações salvas.

Para importar registros operacionais, baixe o modelo Excel do simulador, preencha-o e envie o arquivo na seção **Importação Excel**. Os registros aparecem na tabela própria e não alteram a base oficial de projetos.

As curvas são estimadas a partir de uma distribuição de CAPEX, não de medições reais por período. A multa e o crédito de antecipação usam percentuais fixos de demonstração e exigem validação de negócio. Valores monetários zero podem aparecer como `—` nessa área.

Usuários comuns listam e alteram apenas suas simulações e registros, enquanto administradores podem acessar os de todos.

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

Os parâmetros definidos na tela são persistidos em `configuracoes_empresa`, mas ainda não são usados nos cálculos do simulador.

### Outorga da carteira

Na aba **Parâmetros da Empresa**, o administrador pode baixar o modelo XLSX e importar a planilha mensal de outorga. A importação substitui a base anterior após validação; a primeira base fica desativada até o administrador ativá-la. Quando desativada, a área de outorga não é exibida no simulador.

O cronograma precisa ter competências consecutivas e ordenadas, com alíquota, reajuste e parcela fixa numéricos. Os lançamentos devem cobrir todos os meses, ter o mesmo cenário e informar CAPEX previsto, CAPEX real, receita e OPEX. Percentuais na planilha são frações: 3% = `0,03`. As fórmulas do Excel não são executadas: o sistema aplica as fórmulas fixas descritas no cadastro.

Os lançamentos são somados para a carteira inteira. Os nomes de diretoria, programa e cenário e as observações da planilha não são armazenados para consultas individuais. A importação não modifica os projetos cadastrados.

Com a outorga ativa, o simulador oferece uma área mensal separada da Curva S. Informe o início da alteração, a entrada em operação original, o atraso, o saldo de CAPEX, o acréscimo, a receita e o OPEX operacional mensais da obra e o WACC anual. Os valores da obra devem estar incluídos na carteira. O cálculo distribui igualmente o saldo de CAPEX até a nova entrada em operação e considera receita e OPEX da obra constantes até o fim da planilha; custos contínuos não devem ser incluídos no OPEX deslocado.

A outorga mensal é `(receita × alíquota + parcela fixa) × fator acumulado`; a parcela fixa é aplicada a cada linha de lançamento, conforme o modelo. O fluxo mensal é receita menos OPEX, CAPEX real e outorga. O VPL desconta os fluxos desde o primeiro mês da planilha pela taxa equivalente `(1 + WACC anual)^(1/12) − 1`. O sistema compara os totais e o VPL da carteira base e simulada. Os resultados são estimativas e precisam ser validados com o contrato.

## Relatórios

A API oferece geração de PDF a partir de HTML, mas não há botão para gerar relatórios na tela atual do simulador. Por padrão, os arquivos ficam em `tmp/relatorios` por 60 segundos; `REPORT_OUTPUT_DIR` e `REPORT_TTL_SECONDS` permitem alterar esses valores.

## Dados de demonstração

O arquivo `database/seed_demo.sql` contém dados demonstrativos. Ele não cria usuários. Execute-o separadamente quando houver necessidade de demonstrar o sistema.
