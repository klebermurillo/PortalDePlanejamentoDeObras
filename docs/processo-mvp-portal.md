# Processo MVP do SIGPO

## Objetivo acadêmico

O SIGPO demonstra a substituição gradual de processos distribuídos em PowerApps, Power Automate e planilhas por uma aplicação web integrada, persistida em banco MySQL e organizada em módulos.

## Problema atendido

O planejamento de obras exige consolidação de projetos, hierarquia organizacional, indicadores, cenários hipotéticos e controle de acesso. O MVP concentra esses elementos em uma única aplicação local ou publicada em infraestrutura própria.

## Metodologia de implementação

1. Levantar os dados e fluxos existentes em planilhas e PowerApps.
2. Modelar a hierarquia Diretoria, Programa e Projeto.
3. Criar o banco MySQL e os índices necessários.
4. Implementar autenticação por sessão e perfis.
5. Expor operações por API Express.
6. Desenvolver as interfaces estáticas em HTML, CSS e JavaScript.
7. Validar importação, simulação, cadastro e relatório.

## Escopo desta fase

1. Portal web com acesso ao Simulador de Cenários e aos cadastros administrativos.

2. Operação independente de PowerApps/Power Automate e sem integração ativa com SharePoint.

3. Dados operacionais mantidos em MySQL.

4. Login por e-mail e senha, com sessão armazenada no servidor e perfis de administrador e usuário.

## Fluxo Simulador

1. Seleção de um projeto e comparação de cenários de prazo e CAPEX.
2. Criação, edição e exclusão de simulações vinculadas a projetos.
3. Download do modelo e upload de registros operacionais por Excel.
4. Consulta de curvas estimadas, resumo anual e impacto financeiro.

A API oferece geração de PDF, mas a tela atual do simulador não possui essa ação. As limitações dos cálculos e das permissões estão descritas no [manual](manual-do-usuario.md).

## Fluxo Tarifador (fase inicial)

1. Tela de indisponibilidade preparada no portal.
2. Estrutura futura de registro mantida no banco.
3. Regras finais e persistência podem ser evoluídas em uma próxima etapa.

## Enderecos do portal

1. Home: `/`
2. Simulador: `/simulador.html`
3. Tarifador: `/tarifador.html`

## Observações

1. O backend possui API para o Simulador, importação de Excel e geração de PDF.
2. As simulações e cadastros dependem da configuração MySQL descrita no README principal.
3. Integrações futuras permanecem desacopladas e podem ser adicionadas sem depender de SharePoint.
