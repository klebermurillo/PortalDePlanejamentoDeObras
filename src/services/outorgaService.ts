import ExcelJS from "exceljs";
import { Readable } from "node:stream";
import { execute, queryOne } from "../db/mysql";

export class ErroOutorga extends Error {}

type Cronograma = { mes: string; aliquota: number; reajuste: number; parcelaFixa: number };
type Lancamento = { mes: string; capexPrevisto: number; capexReal: number; receita: number; opex: number };
export type BaseOutorga = { cronograma: Cronograma[]; lancamentos: Lancamento[] };

function mesValido(valor: unknown): valor is string {
  return typeof valor === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(valor);
}

function numero(valor: unknown, campo: string, linha: number, minimo = 0): number {
  if (typeof valor !== "number" || !Number.isFinite(valor) || valor < minimo) {
    throw new ErroOutorga(`Linha ${linha}: ${campo} deve ser um número maior ou igual a ${minimo}.`);
  }
  return valor;
}

function conferirCabecalho(aba: ExcelJS.Worksheet, colunas: Record<number, string>): void {
  for (const [coluna, esperado] of Object.entries(colunas)) {
    if (aba.getRow(1).getCell(Number(coluna)).value !== esperado) {
      throw new ErroOutorga(`Cabeçalho inválido na aba ${aba.name}: esperado "${esperado}".`);
    }
  }
}

export async function lerPlanilhaOutorga(buffer: Uint8Array): Promise<BaseOutorga> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.read(Readable.from([buffer]));
  } catch {
    throw new ErroOutorga("O arquivo não é uma planilha XLSX válida.");
  }
  const cronogramaAba = workbook.getWorksheet("Cronograma_Aliquotas");
  const lancamentosAba = workbook.getWorksheet("Lancamentos_Obras_2020_2039");
  if (!cronogramaAba || !lancamentosAba) {
    throw new ErroOutorga("A planilha deve conter as abas Cronograma_Aliquotas e Lancamentos_Obras_2020_2039.");
  }
  conferirCabecalho(cronogramaAba, {
    1: "COMPETÊNCIA (AAAA-MM)", 4: "ALÍQUOTA OUTORGA (%)",
    5: "ÍNDICE REAJUSTE MENSAL (%)", 7: "PARCELA FIXA MENSAL CONTRATUAL (R$)"
  });
  conferirCabecalho(lancamentosAba, {
    1: "COMPETÊNCIA (AAAA-MM)", 5: "CENÁRIO", 6: "CAPEX PREVISTO / CONTRATUAL (R$)",
    7: "CAPEX REAL / TENDÊNCIA (R$)", 8: "RECEITA / BASE INCIDÊNCIA (R$)", 9: "OPEX DO MÊS (R$)"
  });

  const cronograma: Cronograma[] = [];
  cronogramaAba.eachRow((row, linha) => {
    if (linha === 1) return;
    const mes = row.getCell(1).value;
    if (!mesValido(mes)) throw new ErroOutorga(`Cronograma, linha ${linha}: competência inválida.`);
    const aliquota = numero(row.getCell(4).value, "alíquota", linha);
    if (aliquota > 1) throw new ErroOutorga(`Cronograma, linha ${linha}: alíquota deve estar entre 0 e 100%.`);
    const reajuste = numero(row.getCell(5).value, "reajuste", linha, -0.999999);
    const parcelaFixa = numero(row.getCell(7).value, "parcela fixa", linha);
    cronograma.push({ mes, aliquota, reajuste, parcelaFixa });
  });
  if (!cronograma.length) throw new ErroOutorga("O cronograma de alíquotas está vazio.");
  for (let i = 1; i < cronograma.length; i++) {
    const [ano, mes] = cronograma[i - 1].mes.split("-").map(Number);
    const proximo = new Date(Date.UTC(ano, mes, 1)).toISOString().slice(0, 7);
    if (cronograma[i].mes !== proximo) {
      throw new ErroOutorga("As competências do cronograma devem ser únicas, consecutivas e ordenadas.");
    }
  }

  const meses = new Set(cronograma.map((item) => item.mes));
  const lancamentos: Lancamento[] = [];
  let cenario: string | undefined;
  lancamentosAba.eachRow((row, linha) => {
    if (linha === 1) return;
    const mes = row.getCell(1).value;
    if (!mesValido(mes) || !meses.has(mes)) {
      throw new ErroOutorga(`Lançamentos, linha ${linha}: competência ausente ou fora do cronograma.`);
    }
    const nomeCenario = row.getCell(5).value;
    if (typeof nomeCenario !== "string" || !nomeCenario.trim()) {
      throw new ErroOutorga(`Lançamentos, linha ${linha}: informe o cenário.`);
    }
    if (cenario && cenario !== nomeCenario.trim()) {
      throw new ErroOutorga("Importe somente um cenário por planilha.");
    }
    cenario = nomeCenario.trim();
    lancamentos.push({
      mes,
      capexPrevisto: numero(row.getCell(6).value, "CAPEX previsto", linha),
      capexReal: numero(row.getCell(7).value, "CAPEX real", linha),
      receita: numero(row.getCell(8).value, "receita", linha),
      opex: numero(row.getCell(9).value, "OPEX", linha)
    });
  });
  if (!lancamentos.length) throw new ErroOutorga("A planilha não contém lançamentos.");
  const mesesLancados = new Set(lancamentos.map((item) => item.mes));
  const ausente = cronograma.find((item) => !mesesLancados.has(item.mes));
  if (ausente) throw new ErroOutorga(`Não há lançamento para ${ausente.mes}.`);
  return { cronograma, lancamentos };
}

export async function gerarModeloOutorga(): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const cronograma = workbook.addWorksheet("Cronograma_Aliquotas");
  cronograma.addRow([
    "COMPETÊNCIA (AAAA-MM)", "ANO", "MÊS", "ALÍQUOTA OUTORGA (%)",
    "ÍNDICE REAJUSTE MENSAL (%)", "FATOR REAJUSTE ACUMULADO",
    "PARCELA FIXA MENSAL CONTRATUAL (R$)", "OBSERVAÇÃO / REGRA VIGENTE"
  ]);
  const lancamentos = workbook.addWorksheet("Lancamentos_Obras_2020_2039");
  lancamentos.addRow([
    "COMPETÊNCIA (AAAA-MM)", "ANO", "DIRETORIA / CARTEIRA", "PROGRAMA / GRUPO DE OBRAS",
    "CENÁRIO", "CAPEX PREVISTO / CONTRATUAL (R$)", "CAPEX REAL / TENDÊNCIA (R$)",
    "RECEITA / BASE INCIDÊNCIA (R$)", "OPEX DO MÊS (R$)"
  ]);
  const instrucoes = workbook.addWorksheet("Instrucoes");
  instrucoes.addRows([
    ["Aba", "Instrução"],
    ["Cronograma_Aliquotas", "Informe uma linha por mês, em ordem e sem lacunas. Preencha alíquota, reajuste e parcela fixa como números; use 0 quando aplicável."],
    ["Lancamentos_Obras_2020_2039", "Informe ao menos um lançamento por mês do cronograma, com o mesmo cenário em todas as linhas e CAPEX previsto, CAPEX real, receita e OPEX numéricos."],
    ["Percentuais", "Use valores decimais: 3% = 0,03. Os cálculos são feitos pelo SIGPO; fórmulas enviadas não são executadas."],
    ["Parcela fixa", "Como no modelo de referência, a parcela fixa é aplicada a cada linha de lançamento no mês."]
  ]);
  for (const sheet of workbook.worksheets) {
    sheet.getRow(1).font = { bold: true };
    sheet.views = [{ state: "frozen", ySplit: 1 }];
    sheet.columns.forEach((column) => { column.width = 28; });
  }
  instrucoes.getColumn(2).width = 110;
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

export type PremissasOutorga = {
  inicioAlteracao: string;
  inicioOperacao: string;
  atrasoMeses: number;
  saldoCapex: number;
  acrescimo: number;
  receitaMensal: number;
  opexMensal: number;
  waccAnual: number;
};

export function simularOutorga(base: BaseOutorga, premissas: PremissasOutorga) {
  const inicio = base.cronograma.findIndex((row) => row.mes === premissas.inicioAlteracao);
  const operacao = base.cronograma.findIndex((row) => row.mes === premissas.inicioOperacao);
  if (inicio < 0 || operacao <= inicio || operacao + premissas.atrasoMeses >= base.cronograma.length) {
    throw new ErroOutorga("Informe meses válidos no cronograma, com início da operação após a alteração e atraso dentro do horizonte.");
  }
  const prazoOriginal = operacao - inicio;
  const prazoSimulado = prazoOriginal + premissas.atrasoMeses;
  const valores = new Map<string, { capex: number; receita: number; opex: number; parcelas: number }>();
  for (const item of base.lancamentos) {
    const anterior = valores.get(item.mes) ?? { capex: 0, receita: 0, opex: 0, parcelas: 0 };
    anterior.capex += item.capexReal;
    anterior.receita += item.receita;
    anterior.opex += item.opex;
    anterior.parcelas++;
    valores.set(item.mes, anterior);
  }

  let fator = 1;
  let vplBase = 0;
  let vplSimulado = 0;
  let totalBase = 0;
  let totalSimulado = 0;
  const meses = base.cronograma.map((regra, i) => {
    fator *= 1 + regra.reajuste;
    if (!Number.isFinite(fator)) throw new ErroOutorga(`O fator de reajuste excedeu o limite em ${regra.mes}.`);
    const valor = valores.get(regra.mes);
    if (!valor) throw new ErroOutorga(`Não há lançamento para ${regra.mes}.`);
    const capexOriginal = i >= inicio && i < operacao ? premissas.saldoCapex / prazoOriginal : 0;
    const capexNovo = i >= inicio && i < operacao + premissas.atrasoMeses
      ? premissas.saldoCapex * (1 + premissas.acrescimo) / prazoSimulado : 0;
    const receitaOriginal = i >= operacao ? premissas.receitaMensal : 0;
    const receitaNova = i >= operacao + premissas.atrasoMeses ? premissas.receitaMensal : 0;
    const opexOriginal = i >= operacao ? premissas.opexMensal : 0;
    const opexNovo = i >= operacao + premissas.atrasoMeses ? premissas.opexMensal : 0;
    if (valor.capex + 0.000001 < capexOriginal || valor.receita + 0.000001 < receitaOriginal || valor.opex + 0.000001 < opexOriginal) {
      throw new ErroOutorga(`Os valores informados para a obra excedem a carteira em ${regra.mes}.`);
    }
    const capex = valor.capex - capexOriginal + capexNovo;
    const receita = valor.receita - receitaOriginal + receitaNova;
    const opex = valor.opex - opexOriginal + opexNovo;
    const fixa = regra.parcelaFixa * valor.parcelas;
    const outorgaBase = (valor.receita * regra.aliquota + fixa) * fator;
    const outorgaSimulada = (receita * regra.aliquota + fixa) * fator;
    const fluxoBase = valor.receita - valor.opex - valor.capex - outorgaBase;
    const fluxoSimulado = receita - opex - capex - outorgaSimulada;
    if (![capex, receita, opex, outorgaBase, outorgaSimulada, fluxoBase, fluxoSimulado].every(Number.isFinite)) {
      throw new ErroOutorga(`Os valores calculados excederam o limite em ${regra.mes}.`);
    }
    const desconto = (1 + premissas.waccAnual) ** ((i + 1) / 12);
    vplBase += fluxoBase / desconto;
    vplSimulado += fluxoSimulado / desconto;
    totalBase += outorgaBase;
    totalSimulado += outorgaSimulada;
    if (![vplBase, vplSimulado, totalBase, totalSimulado].every(Number.isFinite)) {
      throw new ErroOutorga(`Os totais calculados excederam o limite em ${regra.mes}.`);
    }
    return { mes: regra.mes, capex, receita, opex, outorgaBase, outorgaSimulada, fluxoBase, fluxoSimulado };
  });
  return { totalBase, totalSimulado, vplBase, vplSimulado, meses };
}

let tabelaPronta: Promise<void> | undefined;

async function garantirTabela(): Promise<void> {
  if (!tabelaPronta) {
    tabelaPronta = execute(`CREATE TABLE IF NOT EXISTS outorga_carteira (
      id INT PRIMARY KEY,
      ativa BOOLEAN NOT NULL DEFAULT FALSE,
      dados JSON NOT NULL,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )`).then(() => undefined).catch((error: unknown) => {
      tabelaPronta = undefined;
      throw error;
    });
  }
  await tabelaPronta;
}

export async function obterOutorga(): Promise<{ ativa: boolean; dados: BaseOutorga } | null> {
  await garantirTabela();
  const row = await queryOne<{ ativa: number; dados: BaseOutorga | string }>(
    "SELECT ativa, dados FROM outorga_carteira WHERE id = 1"
  );
  if (!row) return null;
  return { ativa: Boolean(row.ativa), dados: typeof row.dados === "string" ? JSON.parse(row.dados) : row.dados };
}

export async function salvarOutorga(dados: BaseOutorga): Promise<void> {
  await garantirTabela();
  await execute(
    "INSERT INTO outorga_carteira (id, ativa, dados) VALUES (1, FALSE, ?) ON DUPLICATE KEY UPDATE dados = VALUES(dados)",
    [JSON.stringify(dados)]
  );
}

export async function ativarOutorga(ativa: boolean): Promise<boolean> {
  await garantirTabela();
  const result = await execute("UPDATE outorga_carteira SET ativa = ? WHERE id = 1", [ativa]);
  return result.affectedRows > 0;
}
