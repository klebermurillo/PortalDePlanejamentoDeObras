const assert = require("node:assert/strict");
const { after, before, beforeEach, test } = require("node:test");
const express = require("express");

const mysqlPath = require.resolve("../dist/db/mysql");
const sessoesPath = require.resolve("../dist/services/sessoesService");
let registro;

require.cache[mysqlPath] = {
  id: mysqlPath,
  filename: mysqlPath,
  loaded: true,
  exports: {
    queryOne: async (sql, params) => {
      if (!registro || registro.id !== params[0]) return null;
      if (sql.includes("s.usuario = ?") && registro.usuario !== params[1]) return null;
      return { ...registro };
    },
    execute: async (sql, params) => {
      const id = sql.startsWith("UPDATE") ? params[6] : params[0];
      const usuario = sql.startsWith("UPDATE") ? params[7] : params[1];
      if (!registro || registro.id !== id || (sql.includes("AND usuario = ?") && registro.usuario !== usuario)) {
        return { affectedRows: 0 };
      }
      if (sql.startsWith("UPDATE")) registro.contexto = params[5];
      else registro = null;
      return { affectedRows: 1 };
    }
  }
};

require.cache[sessoesPath] = {
  id: sessoesPath,
  filename: sessoesPath,
  loaded: true,
  exports: {
    buscarUsuarioDaSessao: async (token) => ({
      dono: { id: 1, perfil: "usuario" },
      outro: { id: 2, perfil: "usuario" },
      admin: { id: 3, perfil: "adm" }
    })[token] || null
  }
};

const { apiRouter } = require("../dist/routes/api");
const app = express();
app.use(express.json());
app.use("/api", apiRouter);
let server;
let baseUrl;

before(async () => {
  server = await new Promise((resolve) => {
    const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
  });
  baseUrl = `http://127.0.0.1:${server.address().port}/api/simulacoes/11`;
});

after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));

beforeEach(() => {
  registro = {
    id: 11,
    projeto_id: 1,
    nome_projeto: "Projeto",
    diretoria: "Diretoria",
    programa: "Programa",
    usuario: "1",
    contexto: "Original"
  };
});

async function requisitar(token, method) {
  return fetch(baseUrl, {
    method,
    headers: { cookie: `sigpo_session=${token}`, "content-type": "application/json" },
    ...(method === "PUT" ? { body: JSON.stringify({ contexto: "Alterado" }) } : {})
  });
}

for (const method of ["PUT", "DELETE"]) {
  test(`${method}: impede alteração de simulação de outro usuário`, async () => {
    const response = await requisitar("outro", method);
    assert.equal(response.status, 404);
    assert.equal(registro.contexto, "Original");
  });

  for (const token of ["dono", "admin"]) {
    test(`${method}: permite operação por ${token}`, async () => {
      const response = await requisitar(token, method);
      assert.equal(response.status, method === "PUT" ? 200 : 204);
      assert.equal(registro?.contexto, method === "PUT" ? "Alterado" : undefined);
    });
  }
}
