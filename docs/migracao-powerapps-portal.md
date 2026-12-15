# Migração PowerApps/Power Automate para Portal

Este documento relaciona os flows anteriores aos endpoints e serviços disponíveis no portal. Ele descreve a migração, não uma integração ativa com SharePoint.

## Objetivo

Remover dependencia de PowerApps e Power Automate, mantendo as funcoes:

1. Importar dados do Excel para base de simulacao.
2. Atualizar historico e base local.
3. Gerar graficos em base64 para o front.
4. Gerar relatorio e disponibilizar download temporario.

## Mapeamento de Flows para API

1. Flow `SIM_IMPORTARDADOS` + flow com upload de arquivo:
- Antes: PowerApps envia arquivo, flow grava no SharePoint, le tabela do Excel e cria itens.
- Agora: `POST /api/importar-dados` recebe o campo multipart `arquivo` e retorna o total e uma amostra de registros normalizados, sem persistir.
- O fluxo de importação em massa passou a ser feito diretamente pelo portal via Excel.

2. Flow `Fluxo atualizacao tabela base Simulador`:
- Antes: executa Office Script e retorna JSON/base64.
- Agora: `POST /api/atualizar-historico` (stub) permanece local e pode ser expandido sem depender de SharePoint.

3. Flows `GraficoExcel`, `GraficoExcel1`, `GraficoExcel2`, `TabelaCad`:
- Antes: executa script no Excel e retorna `image` em base64.
- Agora: `POST /api/graficos/:tipo` retorna `imageBase64` para o front.
- Limitação atual: os valores podem ser enviados pelo frontend; não há consulta ativa a uma integração externa.

4. Flow `FlowGerarRelatorio`:
- Antes: cria arquivo HTML no SharePoint, devolve link, apaga arquivo apos 1 minuto.
- Agora: `POST /api/relatorios/gerar` gera PDF com Puppeteer e devolve link `GET /api/relatorios/:id`.
- Expiracao automatica configurada por `REPORT_TTL_SECONDS` (padrao 60s).

## Endpoints implementados

1. `GET /api/health`
2. `POST /api/importar-dados`
3. `POST /api/graficos/:tipo`
4. `POST /api/relatorios/gerar`
5. `GET /api/relatorios/:id`
6. `POST /api/atualizar-historico`

## Uso no portal atual

- O simulador envia planilhas para `POST /api/simulador/upload` e armazena os registros operacionais no MySQL. O endpoint `POST /api/importar-dados` apenas retorna o total e uma amostra, sem persistir.
- As curvas do simulador são geradas no navegador a partir dos projetos e de estimativas. O endpoint de gráficos permanece disponível, mas não é chamado pela interface atual.
- A API gera PDFs temporários, porém a interface atual não possui ação para solicitá-los.
- O acesso às rotas protegidas usa sessão; usuários comuns podem alterar apenas suas próprias simulações.

## Pontos para evolução

1. Validar as regras de cálculo financeiro e as curvas com as referências de negócio.
2. Implementar auditoria persistente e integração da interface com relatórios, se necessárias.
