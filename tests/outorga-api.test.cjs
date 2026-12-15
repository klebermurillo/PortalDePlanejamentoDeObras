const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const express = require("express");
const ExcelJS = require("exceljs");

const mysqlPath = require.resolve("../dist/db/mysql");
const sessoesPath = require.resolve("../dist/services/sessoesService");
let registro = null;
require.cache[mysqlPath] = {
  id: mysqlPath, filename: mysqlPath, loaded: true,
  exports: {
    queryOne: async () => registro,
    execute: async (sql, params = []) => {
      if (sql.startsWith("INSERT")) {
        registro = { ativa: registro?.ativa ?? false, dados: JSON.parse(params[0]) };
        return { affectedRows: 1 };
      }
      if (sql.startsWith("UPDATE")) {
        if (!registro) return { affectedRows: 0 };
        registro.ativa = params[0];
        return { affectedRows: 1 };
      }
      return { affectedRows: 0 };
    }
  }
};
require.cache[sessoesPath] = {
  id: sessoesPath, filename: sessoesPath, loaded: true,
  exports: {
    buscarUsuarioDaSessao: async (token) => ({
      admin: { id: 1, perfil: "adm" },
      usuario: { id: 2, perfil: "usuario" }
    })[token] || null
  }
};

const { apiRouter } = require("../dist/routes/api");
const app = express();
app.use(express.json());
app.use("/api", apiRouter);
let server;
let url;

before(async () => {
  server = await new Promise((resolve) => {
    const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
  });
  url = `http://127.0.0.1:${server.address().port}/api/outorga`;
});
after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));

async function planilha() {
  const workbook = new ExcelJS.Workbook();
  const cronograma = workbook.addWorksheet("Cronograma_Aliquotas");
  cronograma.addRow(["COMPETÊNCIA (AAAA-MM)", "ANO", "MÊS", "ALÍQUOTA OUTORGA (%)", "ÍNDICE REAJUSTE MENSAL (%)", "FATOR REAJUSTE ACUMULADO", "PARCELA FIXA MENSAL CONTRATUAL (R$)"]);
  const lancamentos = workbook.addWorksheet("Lancamentos_Obras_2020_2039");
  lancamentos.addRow(["COMPETÊNCIA (AAAA-MM)", "ANO", "DIRETORIA / CARTEIRA", "PROGRAMA / GRUPO DE OBRAS", "CENÁRIO", "CAPEX PREVISTO / CONTRATUAL (R$)", "CAPEX REAL / TENDÊNCIA (R$)", "RECEITA / BASE INCIDÊNCIA (R$)", "OPEX DO MÊS (R$)"]);
  for (let i = 0; i < 4; i++) {
    const mes = `2020-0${i + 1}`;
    cronograma.addRow([mes, null, null, 0.05, 0, null, 0]);
    lancamentos.addRow([mes, null, null, null, "Base", i < 2 ? 100 : 0, i < 2 ? 100 : 0, i >= 2 ? 100 : 0, i >= 2 ? 20 : 0]);
  }
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

function headers(token) {
  return { cookie: `sigpo_session=${token}` };
}

test("somente administrador pode importar outorga", async () => {
  for (const [token, status] of [["usuario", 403], ["admin", 400]]) {
    const response = await fetch(`${url}/importar`, { method: "POST", headers: headers(token) });
    assert.equal(response.status, status);
  }
});

test("importa, ativa e simula carteira; rejeita substituição inválida", async () => {
  let resposta = await fetch(url, { headers: headers("usuario") });
  assert.deepEqual(await resposta.json(), { disponivel: false, ativa: false });

  const form = new FormData();
  form.append("arquivo", new Blob([await planilha()]), "outorga.xlsx");
  resposta = await fetch(`${url}/importar`, { method: "POST", headers: headers("admin"), body: form });
  assert.equal(resposta.status, 200);
  assert.deepEqual(await resposta.json(), { meses: 4, lancamentos: 4 });

  const premissas = {
    inicioAlteracao: "2020-01", inicioOperacao: "2020-03", atrasoMeses: 1,
    saldoCapex: 200, acrescimo: 0.1, receitaMensal: 100, opexMensal: 20, waccAnual: 0
  };
  const opcoes = { method: "POST", headers: { ...headers("usuario"), "content-type": "application/json" }, body: JSON.stringify(premissas) };
  assert.equal((await fetch(`${url}/simular`, opcoes)).status, 409);

  resposta = await fetch(`${url}/ativacao`, {
    method: "PUT", headers: { ...headers("admin"), "content-type": "application/json" }, body: JSON.stringify({ ativa: true })
  });
  assert.equal(resposta.status, 200);
  resposta = await fetch(`${url}/simular`, opcoes);
  assert.equal(resposta.status, 200);
  const resultado = await resposta.json();
  assert.equal(resultado.totalBase, 10);
  assert.equal(resultado.totalSimulado, 5);
  assert.equal(resultado.meses.length, 4);

  const invalida = new FormData();
  invalida.append("arquivo", new Blob(["inválido"]), "erro.xlsx");
  assert.equal((await fetch(`${url}/importar`, { method: "POST", headers: headers("admin"), body: invalida })).status, 400);
  resposta = await fetch(`${url}/simular`, opcoes);
  assert.equal((await resposta.json()).totalSimulado, 5);

  resposta = await fetch(`${url}/ativacao`, {
    method: "PUT", headers: { ...headers("admin"), "content-type": "application/json" }, body: JSON.stringify({ ativa: false })
  });
  assert.equal(resposta.status, 200);
  assert.equal((await fetch(`${url}/simular`, opcoes)).status, 409);
});
