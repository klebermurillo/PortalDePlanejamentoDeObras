const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const vm = require("node:vm");

const source = readFileSync("public/simulador.js", "utf8");
const context = vm.createContext({ TextDecoder, TypeError, Uint8Array });
vm.runInContext(source.slice(0, source.indexOf("function clamp")), context);

test("preserva acentos legítimos e caracteres Unicode", () => {
  for (const texto of [
    "Substituição de Cabos Subterrâneos Centro",
    "Ângela e a Área Técnica",
    "Substituição – Região 🚧"
  ]) {
    assert.equal(context.textoDisplay(texto), texto);
  }
  assert.equal(context.textoBusca("Subterrâneos"), "subterraneos");
});

test("mantém correção de texto UTF-8 interpretado como Latin-1", () => {
  assert.equal(context.textoDisplay("SubstituiÃ§Ã£o"), "Substituição");
});
