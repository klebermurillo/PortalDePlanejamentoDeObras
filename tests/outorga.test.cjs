const assert = require("node:assert/strict");
const { test } = require("node:test");
const ExcelJS = require("exceljs");
const { lerPlanilhaOutorga, simularOutorga } = require("../dist/services/outorgaService");

async function criarPlanilha() {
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
  for (let i = 0; i < 24; i++) {
    const mes = `${2020 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
    cronograma.addRow([mes, null, null, 0.05, 0, { formula: "1" }, 100]);
    lancamentos.addRow([mes, null, null, null, "Base Oficial", i < 12 ? 100000 : 0, i < 12 ? 100000 : 0, i >= 12 ? 80000 : 0, i >= 12 ? 20000 : 0]);
  }
  return workbook;
}

const premissas = {
  inicioAlteracao: "2020-07",
  inicioOperacao: "2021-01",
  atrasoMeses: 3,
  saldoCapex: 600000,
  acrescimo: 0.1,
  receitaMensal: 80000,
  opexMensal: 20000,
  waccAnual: 0.085
};

test("importa fórmulas fixas e reproduz o cenário mensal informado", async () => {
  const workbook = await criarPlanilha();
  const base = await lerPlanilhaOutorga(Buffer.from(await workbook.xlsx.writeBuffer()));
  const resultado = simularOutorga(base, premissas);
  const soma = (campo) => resultado.meses.reduce((total, mes) => total + mes[campo], 0);
  assert.equal(base.cronograma.length, 24);
  assert.ok(Math.abs(soma("capex") - 1260000) < 0.01);
  assert.equal(soma("receita"), 720000);
  assert.equal(soma("opex"), 180000);
  assert.ok(Math.abs(resultado.meses[6].capex - 73333.33333333333) < 0.01);
  assert.equal(resultado.totalBase, 50400);
  assert.equal(resultado.totalSimulado, 38400);
  const vplManual = resultado.meses.reduce((total, mes, i) => total + mes.fluxoSimulado / (1.085 ** ((i + 1) / 12)), 0);
  assert.ok(Math.abs(resultado.vplSimulado - vplManual) < 0.001);
});

test("rejeita competências ausentes e valores da obra maiores que a carteira", async () => {
  const workbook = await criarPlanilha();
  workbook.getWorksheet("Cronograma_Aliquotas").getRow(3).getCell(1).value = "2020-03";
  await assert.rejects(lerPlanilhaOutorga(Buffer.from(await workbook.xlsx.writeBuffer())), /consecutivas/);

  const valido = await criarPlanilha();
  const base = await lerPlanilhaOutorga(Buffer.from(await valido.xlsx.writeBuffer()));
  assert.throws(() => simularOutorga(base, { ...premissas, receitaMensal: 80001 }), /excedem a carteira/);
  assert.throws(() => simularOutorga(base, { ...premissas, inicioOperacao: "2021-12" }), /horizonte/);
});

test("aplica a alíquota e o reajuste mensal do modelo e rejeita cenários misturados", async () => {
  const workbook = await criarPlanilha();
  const cronograma = workbook.getWorksheet("Cronograma_Aliquotas");
  cronograma.getRow(2).getCell(4).value = 0.03;
  cronograma.getRow(2).getCell(5).value = 0.0038;
  cronograma.getRow(2).getCell(7).value = 0;
  const lancamentos = workbook.getWorksheet("Lancamentos_Obras_2020_2039");
  lancamentos.getRow(2).getCell(8).value = 220000;
  const base = await lerPlanilhaOutorga(Buffer.from(await workbook.xlsx.writeBuffer()));
  const resultado = simularOutorga(base, premissas);
  assert.ok(Math.abs(resultado.meses[0].outorgaBase - 6625.08) < 0.001);
  lancamentos.getRow(3).getCell(5).value = "Outro cenário";
  await assert.rejects(lerPlanilhaOutorga(Buffer.from(await workbook.xlsx.writeBuffer())), /somente um cenário/);
});
