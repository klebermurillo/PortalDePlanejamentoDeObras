// ── Autenticação (compartilhada via auth.js) ────────────────────────────────
let diretorias = [];
let programas  = [];
let obraEmEdicaoId = null;
let usuarioEmEdicaoId = null;
let outorgaDisponivel = false;
let outorgaAtiva = false;

// ── Abas ──────────────────────────────────────────────────────────────────
function ativarAba(nome) {
  document.querySelectorAll("[data-tab]").forEach((btn) => {
    const ativo = btn.dataset.tab === nome;
    btn.classList.toggle("btn-primary", ativo);
    btn.classList.toggle("btn-secondary", !ativo);
  });
  document.getElementById("tab-obras").hidden = nome !== "obras";
  document.getElementById("tab-usuarios").hidden = nome !== "usuarios";
  document.getElementById("tab-parametros").hidden = nome !== "parametros";
}
document.querySelectorAll("[data-tab]").forEach((btn) => {
  btn.addEventListener("click", () => ativarAba(btn.dataset.tab));
});

// ── Guarda de perfil (aviso visual; a API já bloqueia no backend) ────────────
function aplicarGuardaPerfil() {
  const aviso = document.getElementById("perfil-aviso");
  const isAdm = authContext.role === "adm";
  aviso.hidden = isAdm;
  document.querySelectorAll("#form-obra button, #form-usuario button, #form-parametros button, #btn-importar-projetos, #arquivo-projetos-excel").forEach((btn) => {
    btn.disabled = !isAdm && btn.type === "submit";
    if (!isAdm && (btn.id === "btn-importar-projetos" || btn.id === "arquivo-projetos-excel")) btn.disabled = true;
  });
}

function fmtCapex(v) {
  if (!v && v !== 0) return "—";
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(v);
}

// ── Obras ─────────────────────────────────────────────────────────────────
async function carregarDiretorias() {
  const res = await fetch("/api/diretorias", { headers: authHeaders() });
  diretorias = await res.json();
  const select = document.getElementById("obra-diretoria");
  select.innerHTML = diretorias.map((d) => `<option value="${d.id}">${d.nome}</option>`).join("");
}

async function carregarProgramas(diretoriaId) {
  const params = diretoriaId ? `?diretoriaId=${diretoriaId}` : "";
  const res = await fetch(`/api/programas${params}`, { headers: authHeaders() });
  programas = await res.json();
  const select = document.getElementById("obra-programa");
  select.innerHTML = programas.map((p) => `<option value="${p.id}">${p.nome}</option>`).join("");
}

async function carregarObras() {
  const res = await fetch("/api/projetos", { headers: authHeaders() });
  const data = await res.json();
  const tbody = document.getElementById("tbody-obras");
  tbody.innerHTML = data.projetos.map((p) => `
    <tr>
      <td>${p.idProjeto}</td>
      <td>${p.nome}</td>
      <td>${p.diretoria}</td>
      <td>${p.programa}</td>
      <td>${fmtCapex(p.capexEstimado)}</td>
      <td>${p.anoContratual ?? "—"}</td>
      <td>${p.anoReal ?? "—"}</td>
      <td>${p.status ?? "—"}</td>
      <td>
        <button class="btn btn-secondary" data-editar-obra="${p.id}" type="button">Editar</button>
        <button class="btn btn-secondary" data-excluir-obra="${p.id}" type="button">Excluir</button>
      </td>
    </tr>
  `).join("");

  tbody.querySelectorAll("[data-editar-obra]").forEach((btn) => {
    btn.addEventListener("click", () => editarObra(Number(btn.dataset.editarObra), data.projetos));
  });
  tbody.querySelectorAll("[data-excluir-obra]").forEach((btn) => {
    btn.addEventListener("click", () => excluirObra(Number(btn.dataset.excluirObra)));
  });
}

function editarObra(id, lista) {
  const p = lista.find((item) => item.id === id);
  if (!p) return;
  obraEmEdicaoId = id;
  document.getElementById("obra-id").value = id;
  document.getElementById("obra-diretoria").value = p.diretoriaId;
  carregarProgramas(p.diretoriaId).then(() => {
    document.getElementById("obra-programa").value = p.programaId;
  });
  document.getElementById("obra-id-projeto").value = p.idProjeto;
  document.getElementById("obra-nome").value = p.nome;
  document.getElementById("obra-escopo").value = p.escopo ?? "";
  document.getElementById("obra-capex-regulatorio").value = p.capexRegulatorio ?? "";
  document.getElementById("obra-capex-estimado").value = p.capexEstimado ?? "";
  document.getElementById("obra-ano-contratual").value = p.anoContratual ?? "";
  document.getElementById("obra-ano-real").value = p.anoReal ?? "";
  document.getElementById("obra-status").value = p.status ?? "";
  document.getElementById("btn-cancelar-obra").hidden = false;
}

document.getElementById("btn-cancelar-obra").addEventListener("click", () => {
  obraEmEdicaoId = null;
  document.getElementById("form-obra").reset();
  document.getElementById("btn-cancelar-obra").hidden = true;
});

async function excluirObra(id) {
  if (!confirm("Excluir esta obra?")) return;
  const res = await fetch(`/api/projetos/${id}`, { method: "DELETE", headers: authHeaders() });
  if (res.ok || res.status === 204) carregarObras();
  else alert("Não foi possível excluir a obra.");
}

async function importarProjetosExcel() {
  const input = document.getElementById("arquivo-projetos-excel");
  const botao = document.getElementById("btn-importar-projetos");
  const mensagem = document.getElementById("projetos-import-msg");
  const arquivo = input.files?.[0];

  if (!arquivo) {
    mensagem.className = "msg error";
    mensagem.textContent = "Selecione uma planilha XLSX para importar.";
    return;
  }

  const dados = new FormData();
  dados.append("arquivo", arquivo);
  botao.disabled = true;
  mensagem.className = "msg";
  mensagem.textContent = "Validando e importando projetos...";

  try {
    const resposta = await fetch("/api/projetos/importar", {
      method: "POST",
      headers: authHeaders(),
      body: dados
    });
    const resultado = await resposta.json().catch(() => ({}));
    if (!resposta.ok) {
      throw new Error(resultado.error || "Não foi possível importar a planilha.");
    }

    mensagem.className = "msg ok";
    mensagem.textContent = `${resultado.total} projeto(s) importado(s). Diretorias criadas: ${resultado.diretoriasCriadas}; programas criados: ${resultado.programasCriados}.`;
    input.value = "";
    const diretoriaAtual = document.getElementById("obra-diretoria").value;
    await carregarDiretorias();
    document.getElementById("obra-diretoria").value = diretoriaAtual;
    await carregarProgramas(diretoriaAtual || undefined);
    await carregarObras();
  } catch (error) {
    mensagem.className = "msg error";
    mensagem.textContent = error instanceof Error ? error.message : "Falha ao importar a planilha.";
  } finally {
    botao.disabled = !authContext.role || authContext.role !== "adm";
  }
}

document.getElementById("btn-importar-projetos").addEventListener("click", importarProjetosExcel);

document.getElementById("obra-diretoria").addEventListener("change", (e) => carregarProgramas(Number(e.target.value)));

document.getElementById("form-obra").addEventListener("submit", async (e) => {
  e.preventDefault();

  let diretoriaId = Number(document.getElementById("obra-diretoria").value);
  const novaDiretoria = document.getElementById("obra-nova-diretoria").value.trim();
  if (novaDiretoria) {
    const res = await fetch("/api/diretorias", { method: "POST", headers: authHeaders(true), body: JSON.stringify({ nome: novaDiretoria }) });
    if (res.ok) {
      const created = await res.json();
      diretoriaId = created.id;
      await carregarDiretorias();
    }
  }

  let programaId = Number(document.getElementById("obra-programa").value);
  const novoPrograma = document.getElementById("obra-novo-programa").value.trim();
  if (novoPrograma) {
    const res = await fetch("/api/programas", { method: "POST", headers: authHeaders(true), body: JSON.stringify({ nome: novoPrograma, diretoriaId }) });
    if (res.ok) {
      const created = await res.json();
      programaId = created.id;
    }
  }

  const payload = {
    idProjeto: document.getElementById("obra-id-projeto").value.trim(),
    nome: document.getElementById("obra-nome").value.trim(),
    programaId,
    escopo: document.getElementById("obra-escopo").value.trim() || undefined,
    capexRegulatorio: parseFloat(document.getElementById("obra-capex-regulatorio").value) || undefined,
    capexEstimado: parseFloat(document.getElementById("obra-capex-estimado").value) || undefined,
    anoContratual: document.getElementById("obra-ano-contratual").value.trim() || undefined,
    anoReal: document.getElementById("obra-ano-real").value.trim() || undefined,
    status: document.getElementById("obra-status").value.trim() || undefined
  };

  const url = obraEmEdicaoId ? `/api/projetos/${obraEmEdicaoId}` : "/api/projetos";
  const method = obraEmEdicaoId ? "PUT" : "POST";
  const res = await fetch(url, { method, headers: authHeaders(true), body: JSON.stringify(payload) });

  if (res.ok) {
    obraEmEdicaoId = null;
    document.getElementById("form-obra").reset();
    document.getElementById("btn-cancelar-obra").hidden = true;
    carregarObras();
  } else {
    const erro = await res.json().catch(() => ({}));
    alert(erro.error || "Não foi possível salvar a obra.");
  }
});

// ── Usuários ──────────────────────────────────────────────────────────────
async function carregarUsuarios() {
  const res = await fetch("/api/usuarios", { headers: authHeaders() });
  if (!res.ok) {
    document.getElementById("tbody-usuarios").innerHTML = `<tr><td colspan="5">Acesso restrito ao administrador.</td></tr>`;
    return;
  }
  const usuarios = await res.json();
  const tbody = document.getElementById("tbody-usuarios");
  tbody.innerHTML = usuarios.map((u) => `
    <tr>
      <td>${u.nome}</td>
      <td>${u.email}</td>
      <td>${u.perfil}</td>
      <td>${u.ativo ? "Sim" : "Não"}</td>
      <td>
        <button class="btn btn-secondary" data-editar-usuario="${u.id}" type="button">Editar</button>
        <button class="btn btn-secondary" data-excluir-usuario="${u.id}" type="button">Excluir</button>
      </td>
    </tr>
  `).join("");

  tbody.querySelectorAll("[data-editar-usuario]").forEach((btn) => {
    btn.addEventListener("click", () => editarUsuario(Number(btn.dataset.editarUsuario), usuarios));
  });
  tbody.querySelectorAll("[data-excluir-usuario]").forEach((btn) => {
    btn.addEventListener("click", () => excluirUsuario(Number(btn.dataset.excluirUsuario)));
  });
}

function editarUsuario(id, lista) {
  const u = lista.find((item) => item.id === id);
  if (!u) return;
  usuarioEmEdicaoId = id;
  document.getElementById("usuario-id").value = id;
  document.getElementById("usuario-nome").value = u.nome;
  document.getElementById("usuario-email").value = u.email;
  document.getElementById("usuario-senha").value = "";
  document.getElementById("usuario-perfil").value = u.perfil;
  document.getElementById("usuario-ativo").value = String(u.ativo);
  document.getElementById("btn-cancelar-usuario").hidden = false;
}

document.getElementById("btn-cancelar-usuario").addEventListener("click", () => {
  usuarioEmEdicaoId = null;
  document.getElementById("form-usuario").reset();
  document.getElementById("btn-cancelar-usuario").hidden = true;
});

async function excluirUsuario(id) {
  if (!confirm("Excluir este usuário?")) return;
  const res = await fetch(`/api/usuarios/${id}`, { method: "DELETE", headers: authHeaders() });
  if (res.ok || res.status === 204) carregarUsuarios();
  else alert("Não foi possível excluir o usuário.");
}

document.getElementById("form-usuario").addEventListener("submit", async (e) => {
  e.preventDefault();

  const senha = document.getElementById("usuario-senha").value;
  const payload = {
    nome: document.getElementById("usuario-nome").value.trim(),
    email: document.getElementById("usuario-email").value.trim(),
    perfil: document.getElementById("usuario-perfil").value,
    ativo: document.getElementById("usuario-ativo").value === "true"
  };
  if (senha) payload.senha = senha;

  const url = usuarioEmEdicaoId ? `/api/usuarios/${usuarioEmEdicaoId}` : "/api/usuarios";
  const method = usuarioEmEdicaoId ? "PUT" : "POST";
  const res = await fetch(url, { method, headers: authHeaders(true), body: JSON.stringify(payload) });

  if (res.ok) {
    usuarioEmEdicaoId = null;
    document.getElementById("form-usuario").reset();
    document.getElementById("btn-cancelar-usuario").hidden = true;
    carregarUsuarios();
  } else {
    const erro = await res.json().catch(() => ({}));
    alert(erro.error || "Não foi possível salvar o usuário.");
  }
});

// ── Parâmetros da Empresa ───────────────────────────────────────────────────
async function carregarParametros() {
  const res = await fetch("/api/configuracoes", { headers: authHeaders() });
  const config = await res.json();
  document.getElementById("param-juros").value = config.taxaJuros;
  document.getElementById("param-multa-ativa").value = String(config.multaAtiva);
  document.getElementById("param-multa-percentual").value = config.multaPercentual;
  document.getElementById("param-meta").value = config.metaDesempenho;
}

document.getElementById("form-parametros").addEventListener("submit", async (e) => {
  e.preventDefault();
  const payload = {
    taxaJuros: parseFloat(document.getElementById("param-juros").value) || 0,
    multaAtiva: document.getElementById("param-multa-ativa").value === "true",
    multaPercentual: parseFloat(document.getElementById("param-multa-percentual").value) || 0,
    metaDesempenho: parseFloat(document.getElementById("param-meta").value) || 0
  };
  const res = await fetch("/api/configuracoes", { method: "PUT", headers: authHeaders(true), body: JSON.stringify(payload) });
  if (res.ok) alert("Parâmetros salvos com sucesso.");
  else alert("Não foi possível salvar os parâmetros.");
});

function mensagemOutorga(texto, tipo = "") {
  const mensagem = document.getElementById("outorga-import-msg");
  mensagem.textContent = texto;
  mensagem.className = `msg ${tipo}`;
}

async function carregarStatusOutorga() {
  const resposta = await fetch("/api/outorga", { headers: authHeaders() });
  if (!resposta.ok) throw new Error("Não foi possível consultar a outorga.");
  const estado = await resposta.json();
  outorgaDisponivel = estado.disponivel;
  outorgaAtiva = estado.ativa;
  const botao = document.getElementById("btn-ativar-outorga");
  botao.disabled = !outorgaDisponivel || authContext.role !== "adm";
  botao.textContent = outorgaAtiva ? "Desativar outorga" : "Ativar outorga";
  mensagemOutorga(outorgaDisponivel ? `Outorga ${outorgaAtiva ? "ativa" : "desativada"}.` : "Nenhuma planilha importada.");
}

document.getElementById("btn-importar-outorga").addEventListener("click", async () => {
  const input = document.getElementById("arquivo-outorga");
  if (!input.files?.[0]) {
    mensagemOutorga("Selecione uma planilha XLSX.", "error");
    return;
  }
  if (outorgaDisponivel && !confirm("Substituir a base de outorga atual?")) return;
  const dados = new FormData();
  dados.append("arquivo", input.files[0]);
  try {
    const resposta = await fetch("/api/outorga/importar", { method: "POST", headers: authHeaders(), body: dados });
    const resultado = await resposta.json();
    if (!resposta.ok) throw new Error(resultado.error || "Falha na importação.");
    input.value = "";
    await carregarStatusOutorga();
    mensagemOutorga(`${resultado.meses} meses e ${resultado.lancamentos} lançamentos importados. Outorga ${outorgaAtiva ? "ativa" : "desativada"}.`, "ok");
  } catch (error) {
    mensagemOutorga(error.message || "Não foi possível importar a planilha.", "error");
  }
});

document.getElementById("btn-ativar-outorga").addEventListener("click", async () => {
  try {
    const resposta = await fetch("/api/outorga/ativacao", {
      method: "PUT",
      headers: authHeaders(true),
      body: JSON.stringify({ ativa: !outorgaAtiva })
    });
    const resultado = await resposta.json();
    if (!resposta.ok) throw new Error(resultado.error || "Falha ao alterar a outorga.");
    await carregarStatusOutorga();
  } catch (error) {
    mensagemOutorga(error.message || "Não foi possível alterar a outorga.", "error");
  }
});

// ── Inicialização ───────────────────────────────────────────────────────────
(async function init() {
  if (!(await exigirLogin())) return;
  aplicarGuardaPerfil();
  await carregarDiretorias();
  await carregarProgramas();
  await carregarObras();
  await carregarUsuarios();
  await carregarParametros();
  if (authContext.role === "adm") {
    try {
      await carregarStatusOutorga();
    } catch (error) {
      mensagemOutorga(error.message || "Não foi possível consultar a outorga.", "error");
    }
  } else {
    document.getElementById("arquivo-outorga").disabled = true;
    document.getElementById("btn-importar-outorga").disabled = true;
  }
})();
