// ── Estado global ─────────────────────────────────────────────────────────────
let projetos     = [];
let simulacoes   = [];
let registrosImportados = [];
let projetoAtivo = null;

const ADERENCIA_REFERENCE_YEAR = 2028;

// ── Formatação ────────────────────────────────────────────────────────────────
function fmtCapex(v) {
  if (!v) return "—";
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(v);
}

function fmtMi(v) {
  if (!Number.isFinite(v)) return "—";
  return `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(v / 1000000)} mi`;
}

function fmtMiGrafico(v) {
  return `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: Math.abs(v) < 0.01 ? 8 : 2 }).format(v)} mi`;
}

function fmtPercent(v) {
  if (!Number.isFinite(v)) return "—";
  return `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }).format(v)}%`;
}

function corrigirTextoBanco(value) {
  if (value === null || value === undefined) return "";

  const text = String(value);
  const hasMojibake = /Ã.|Â.|â.|Ê|�/.test(text);
  if (!hasMojibake) return text;

  const bytes = Array.from(text, (char) => char.codePointAt(0));
  if (bytes.some((byte) => byte > 255)) return text;

  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(bytes));
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    return text;
  }
}

function textoDisplay(value, fallback = "—") {
  const text = corrigirTextoBanco(value).trim();
  return text || fallback;
}

function escaparHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function textoBusca(value) {
  return corrigirTextoBanco(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function slugStatus(value) {
  return corrigirTextoBanco(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function toYear(value, fallback) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function getProjetoAnoBase(projeto) {
  const now = new Date().getFullYear();
  return toYear(projeto?.anoContratual, toYear(projeto?.anoReal, now));
}

function calcularAnoRealocacao(ano, anoBase, movimento) {
  return movimento === "postergar"
    ? Math.max(ano, anoBase)
    : Math.min(ano, anoBase);
}

function preencherSelectObras() {
  const select = document.getElementById("sim-work-obra");
  const previous = select.value;
  select.innerHTML = '<option value="">Selecione uma obra</option>';

  projetos.forEach((p) => {
    const opt = document.createElement("option");
    opt.value = String(p.id);
    opt.textContent = textoDisplay(p.nome);
    select.appendChild(opt);
  });

  if (previous && projetos.some((p) => String(p.id) === previous)) {
    select.value = previous;
  }
}

function atualizarWorkspaceFromProjeto(projeto) {
  if (!projeto) return;

  document.getElementById("sim-work-obra").value = String(projeto.id);
  document.getElementById("sim-work-ano").value = String(getProjetoAnoBase(projeto));
}

// ── Carregar dropdowns ────────────────────────────────────────────────────────
async function carregarDiretorias() {
  const res  = await fetch("/api/diretorias", { headers: authHeaders() });
  const data = await res.json();
  const sel  = document.getElementById("filtro-diretoria");
  sel.innerHTML = '<option value="">Diretoria</option>';
  data.forEach(d => {
    const opt = document.createElement("option");
    opt.value = d.id;
    opt.textContent = textoDisplay(d.nome, "Diretoria");
    sel.appendChild(opt);
  });
}

async function carregarProgramas(diretoriaId) {
  const url  = diretoriaId ? `/api/programas?diretoriaId=${diretoriaId}` : "/api/programas";
  const res  = await fetch(url, { headers: authHeaders() });
  const data = await res.json();
  const sel  = document.getElementById("filtro-programa");
  sel.innerHTML = '<option value="">Programa</option>';
  data.forEach(p => {
    const opt = document.createElement("option");
    opt.value = p.id;
    opt.textContent = textoDisplay(p.nome, "Programa");
    sel.appendChild(opt);
  });
}

// ── Projetos ──────────────────────────────────────────────────────────────────
async function carregarProjetos() {
  const diretoria = document.getElementById("filtro-diretoria").value;
  const programa  = document.getElementById("filtro-programa").value;
  const busca     = document.getElementById("filtro-busca").value.trim();
  const params    = new URLSearchParams();
  if (diretoria) params.set("diretoriaId", diretoria);
  if (programa)  params.set("programaId",  programa);

  const res  = await fetch(`/api/projetos?${params}`, { headers: authHeaders() });
  const data = await res.json();
  const projetosBase = data.projetos || [];
  projetos = busca
    ? projetosBase.filter((p) => {
        const nome = textoBusca(p.nome);
        const diretoriaNome = textoBusca(p.diretoria);
        const programaNome = textoBusca(p.programa);
        const escopoNome = textoBusca(p.escopo);
        const termo = textoBusca(busca);
        return nome.includes(termo) || diretoriaNome.includes(termo) || programaNome.includes(termo) || escopoNome.includes(termo);
      })
    : projetosBase;
  preencherSelectObras();
  renderTabela();
  atualizarMatchList();

  if (projetoAtivo) {
    const refreshed = projetos.find((p) => p.id === projetoAtivo.id);
    if (refreshed) {
      selecionarProjeto(refreshed);
    }
  }
}

function renderTabela() {
  const tbody = document.getElementById("projetos-tbody");
  document.getElementById("tabela-total").textContent = `${projetos.length} projeto(s)`;
  tbody.innerHTML = "";

  if (projetos.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8" class="sim-empty-row">Nenhum projeto encontrado</td></tr>';
    return;
  }

  projetos.forEach(p => {
    const tr  = document.createElement("tr");
    const ativo = projetoAtivo?.id === p.id;
    if (ativo) tr.classList.add("sim-row-active");
    tr.innerHTML = `
      <td class="sim-td-nome">${textoDisplay(p.nome)}</td>
      <td>${textoDisplay(p.diretoria)}</td>
      <td>${textoDisplay(p.programa)}</td>
      <td>${textoDisplay(p.escopo)}</td>
      <td>${fmtCapex(p.capexEstimado)}</td>
      <td>${p.anoContratual || "—"}</td>
      <td>${p.anoReal || "—"}</td>
      <td><span class="sim-status sim-status-${slugStatus(p.status || "")}">${textoDisplay(p.status)}</span></td>
    `;
    tr.style.cursor = "pointer";
    tr.addEventListener("click", () => selecionarProjeto(p));
    tbody.appendChild(tr);
  });
}

function selecionarProjeto(p) {
  projetoAtivo = p;

  document.getElementById("sim-projeto-id").value   = p.id;
  document.getElementById("sim-id").value           = "";
  document.getElementById("btn-exportar-relatorio").disabled = false;
  document.getElementById("sim-relatorio-status").textContent = "";
  document.getElementById("dados-atual-placeholder").hidden = true;
  document.getElementById("dados-atual-content").hidden     = false;
  document.getElementById("atual-capex").textContent         = fmtCapex(p.capexEstimado);
  document.getElementById("atual-ano-contratual").textContent = p.anoContratual || "—";
  document.getElementById("atual-ano-real").textContent       = p.anoReal || "—";
  document.getElementById("atual-diretoria").textContent      = textoDisplay(p.diretoria);
  document.getElementById("atual-programa").textContent       = textoDisplay(p.programa);
  document.getElementById("atual-escopo").textContent         = textoDisplay(p.escopo);

  document.getElementById("btn-salvar").disabled = false;
  document.getElementById("btn-apagar").hidden   = true;

  atualizarWorkspaceFromProjeto(p);
  limparFormSim();
  renderTabela();
  aplicarCenarioSimulacao();
}

// ── Busca sidebar ─────────────────────────────────────────────────────────────
function atualizarMatchList() {
  const busca = textoBusca(document.getElementById("busca-sidebar").value.trim());
  const lista = document.getElementById("lista-matches");
  lista.innerHTML = "";

  if (!busca) { lista.hidden = true; return; }

  const matches = projetos.filter(p => textoBusca(p.nome).includes(busca)).slice(0, 8);
  if (matches.length === 0) { lista.hidden = true; return; }

  matches.forEach(p => {
    const li = document.createElement("li");
    li.className = "sim-match-item";
    li.textContent = textoDisplay(p.nome);
    li.addEventListener("click", () => {
      selecionarProjeto(p);
      document.getElementById("busca-sidebar").value = textoDisplay(p.nome);
      lista.hidden = true;
    });
    lista.appendChild(li);
  });
  lista.hidden = false;
}

// ── Simulações ────────────────────────────────────────────────────────────────
async function carregarSimulacoes() {
  const res  = await fetch("/api/simulacoes", { headers: authHeaders() });
  const data = await res.json();
  simulacoes = data.simulacoes || [];
  renderSimulacoes();
}

async function carregarRegistrosImportados() {
  const res = await fetch("/api/simulador/registros", { headers: authHeaders() });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Falha ao carregar registros importados.");

  registrosImportados = data.registros || [];
  const tbody = document.getElementById("sim-importados-tbody");
  document.getElementById("sim-import-total").textContent = `${registrosImportados.length} registro(s)`;
  tbody.replaceChildren();

  if (registrosImportados.length === 0) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 9;
    cell.className = "sim-empty-row";
    cell.textContent = "Nenhum registro importado.";
    row.appendChild(cell);
    tbody.appendChild(row);
    return;
  }

  for (const registro of registrosImportados) {
    const row = document.createElement("tr");
    const dataSimulacao = registro.dataSimulacao
      ? new Date(`${registro.dataSimulacao.slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR")
      : "—";
    const values = [
      registro.idProjeto,
      registro.entregavel,
      dataSimulacao,
      fmtCapex(registro.capexEstimadoAtual),
      fmtCapex(registro.capexEstimadoSim),
      registro.anoContratualSim,
      registro.anoRealSim,
      registro.pontoAtencao,
      registro.contexto
    ];

    for (const value of values) {
      const cell = document.createElement("td");
      cell.textContent = textoDisplay(value);
      row.appendChild(cell);
    }
    tbody.appendChild(row);
  }
}

function renderSimulacoes() {
  const tbody = document.getElementById("simulacoes-tbody");
  const diretoria = document.getElementById("filtro-diretoria").value;
  const programa = document.getElementById("filtro-programa").value;
  const busca = textoBusca(document.getElementById("filtro-busca").value.trim());
  const hasFilters = Boolean(diretoria || programa || busca);
  const visibleProjectIds = new Set(projetos.map((p) => p.id));
  const visibleSimulacoes = hasFilters
    ? simulacoes.filter((s) => visibleProjectIds.has(s.projetoId))
    : simulacoes;
  tbody.innerHTML = "";

  if (visibleSimulacoes.length === 0) {
    tbody.innerHTML = '<tr><td colspan="12" class="sim-empty-row">Não encontramos nada para mostrar aqui</td></tr>';
    return;
  }

  visibleSimulacoes.forEach(s => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td class="sim-td-nome">${textoDisplay(s.nomeProjeto)}</td>
      <td>${textoDisplay(s.diretoria)}</td>
      <td>${textoDisplay(s.programa)}</td>
      <td>${fmtCapex(s.capexEstimadoAtual)}</td>
      <td>${fmtCapex(s.capexEstimadoSim)}</td>
      <td>${s.anoContratualAtual || "—"}</td>
      <td>${s.anoContratualSim || "—"}</td>
      <td>${s.anoRealAtual || "—"}</td>
      <td>${s.anoRealSim || "—"}</td>
      <td class="sim-td-contexto">${textoDisplay(s.contexto)}</td>
      <td>${s.dataSimulacao ? new Date(s.dataSimulacao).toLocaleDateString("pt-BR") : "—"}</td>
      <td>
        <button class="sim-btn sim-btn-sm" data-acao="editar" data-id="${s.id}">Editar</button>
        <button class="sim-btn sim-btn-danger sim-btn-sm" data-acao="excluir" data-id="${s.id}">✕</button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function distribuirCapexAnual(total, anoInicio, anoFim, profile = "balanced") {
  if (!Number.isFinite(total) || total <= 0) return new Map();

  const start = Math.min(anoInicio, anoFim);
  const end = Math.max(anoInicio, anoFim);
  const anos = [];
  for (let year = start; year <= end; year += 1) anos.push(year);

  const pesos = anos.map((_, index) => {
    const t = anos.length === 1 ? 1 : index / (anos.length - 1);

    if (profile === "front") {
      return (1.75 - t) ** 2 + 0.18;
    }

    if (profile === "back") {
      return (0.75 + t) ** 2 + 0.12;
    }

    return Math.sin(Math.PI * t) + 0.25;
  });
  const totalPeso = pesos.reduce((sum, value) => sum + value, 0);

  const distribuicao = new Map();
  anos.forEach((year, index) => {
    distribuicao.set(year, total * (pesos[index] / totalPeso));
  });

  return distribuicao;
}

function mergeDistribuicoes(...distribuicoes) {
  const merged = new Map();
  distribuicoes.forEach((mapa) => {
    mapa.forEach((valor, ano) => {
      merged.set(ano, (merged.get(ano) ?? 0) + valor);
    });
  });
  return merged;
}

function rangeAnos(minAno, maxAno) {
  const anos = [];
  for (let year = minAno; year <= maxAno; year += 1) anos.push(year);
  return anos;
}

function cumulativeSeries(anos, distribuicao) {
  let acumulado = 0;
  return anos.map((ano) => {
    acumulado += distribuicao.get(ano) ?? 0;
    return acumulado;
  });
}

function scaleSeries(values, divisor = 1) {
  return values.map((value) => value / divisor);
}

function valueAtYear(anos, series, year) {
  const index = anos.indexOf(year);
  if (index < 0) return 0;
  return series[index] ?? 0;
}

function calcularAderencia(anos, serieReal, serieContrato, anoReferencia) {
  const real = valueAtYear(anos, serieReal, anoReferencia);
  const contrato = valueAtYear(anos, serieContrato, anoReferencia);
  if (!contrato) return 0;
  return clamp((real / contrato) * 100, 0, 100);
}

function buildCurvePath(points, width, height, padding, maxY) {
  const chartW = width - padding.left - padding.right;
  const chartH = height - padding.top - padding.bottom;

  const xValues = points.map((point) => point.x);
  const minX = Math.min(...xValues);
  const maxX = Math.max(...xValues);

  const toX = (value) => {
    const ratio = maxX === minX ? 0.5 : (value - minX) / (maxX - minX);
    return padding.left + ratio * chartW;
  };

  const toY = (value) => {
    const ratio = value / maxY;
    return height - padding.bottom - ratio * chartH;
  };

  return points.map((point, index) => `${index === 0 ? "M" : "L"}${toX(point.x).toFixed(2)} ${toY(point.y).toFixed(2)}`).join(" ");
}

function getNiceAxisMax(value) {
  if (!Number.isFinite(value) || value <= 0) return 1;

  const exponent = Math.floor(Math.log10(value));
  const magnitude = 10 ** exponent;
  const normalized = value / magnitude;
  const steps = [1, 1.25, 1.5, 2, 2.5, 5, 6, 7.5, 10];
  const step = steps.find((candidate) => candidate >= normalized) ?? 10;

  return step * magnitude;
}

function getSmartLabelIndexes(values) {
  if (!Array.isArray(values) || values.length === 0) return [];

  const indexes = new Set([0]);
  for (let index = 1; index < values.length; index += 1) {
    const current = values[index];
    const previous = values[index - 1];

    if (!Number.isFinite(current) || !Number.isFinite(previous)) continue;
    if (current <= 0 && previous <= 0) continue;

    const delta = Math.abs(current - previous);
    const relativeJump = previous === 0 ? 1 : delta / Math.max(previous, 1);
    const estabilizou = index < values.length - 1 && delta > 0.000001 && Math.abs(values[index + 1] - current) < 0.000001;
    if (delta >= 8 || relativeJump >= 0.2 || estabilizou || (index === values.length - 1 && delta > 0.000001)) {
      indexes.add(index);
    }
  }

  return Array.from(indexes).sort((a, b) => a - b);
}

function renderCurvaSvg(svgId, anos, series, yLegend, options = {}) {
  const svg = document.getElementById(svgId);
  if (!svg) return;

  const width = 760;
  const height = 260;
  const padding = { top: 22, right: 14, bottom: 30, left: 52 };

  if (!anos.length) {
    svg.innerHTML = "";
    return;
  }

  const allValues = series.flatMap((item) => item.values);
  const valueMax = Math.max(...allValues, 0);
  const maxY = Number.isFinite(options.maxY) && options.maxY > 0
    ? options.maxY
    : getNiceAxisMax(valueMax * 1.08);
  const tickCount = Math.max(3, Number(options.tickCount) || 5);
  const chartH = height - padding.top - padding.bottom;
  const chartW = width - padding.left - padding.right;

  const yTicks = Array.from({ length: tickCount }, (_, idx) => idx / (tickCount - 1)).map((fraction) => maxY * fraction);
  const gridLines = yTicks.map((tick) => {
    const y = (height - padding.bottom - ((tick / maxY) * chartH)).toFixed(2);
    return `<line class="sim-chart-grid-y" x1="${padding.left}" y1="${y}" x2="${width - padding.right}" y2="${y}" />`;
  }).join("");

  const xTickStep = Math.max(1, Number(options.xLabelStep) || Math.ceil(anos.length / 8));
  const verticalGrid = anos.map((_, idx) => {
    if (idx % xTickStep !== 0 && idx !== anos.length - 1) return "";
    const x = padding.left + ((anos.length <= 1 ? 0 : idx / (anos.length - 1)) * chartW);
    return `<line class="sim-chart-grid-x" x1="${x.toFixed(2)}" y1="${padding.top}" x2="${x.toFixed(2)}" y2="${height - padding.bottom}" />`;
  }).join("");

  const xLabels = anos.map((ano, idx) => {
    if (idx % xTickStep !== 0 && idx !== anos.length - 1) return "";
    const x = padding.left + ((anos.length <= 1 ? 0 : idx / (anos.length - 1)) * chartW);
    return `<text class="sim-chart-x-label" x="${x.toFixed(2)}" y="${height - 10}" text-anchor="middle">${ano}</text>`;
  }).join("");

  const yLabels = yTicks.map((tick) => {
    const y = height - padding.bottom - ((tick / maxY) * chartH);
    return `<text class="sim-chart-y-label" x="8" y="${(y + 3).toFixed(2)}">${yLegend(tick)}</text>`;
  }).join("");

  const paths = series.map((serie) => {
    const points = anos.map((ano, index) => ({ x: ano, y: serie.values[index] }));
    return `<path class="sim-chart-line" d="${buildCurvePath(points, width, height, padding, maxY)}" stroke="${serie.color}" stroke-width="3" ${serie.dash ? `stroke-dasharray="${serie.dash}"` : ""} />`;
  }).join("");

  const pointLabels = options.showPointLabels
    ? series.map((serie, serieIndex) => {
        const labelIndexes = options.smartPointLabels === false
          ? anos.map((_, index) => index)
          : getSmartLabelIndexes(serie.values);

        return labelIndexes.map((index) => {
          const ano = anos[index];
          const value = serie.values[index];
          if (!Number.isFinite(value)) return "";
          if (value <= 0 && (index !== 0 || serieIndex !== 0)) return "";

          const ratioX = anos.length <= 1 ? 0 : index / (anos.length - 1);
          const x = padding.left + (ratioX * chartW);
          const y = height - padding.bottom - ((value / maxY) * chartH);
          const labelX = clamp(x, padding.left, width - padding.right - 20);
          const labelY = y < padding.top + 16
            ? y + 14 + (serieIndex * 11)
            : clamp(y + [-10, 14, -21, 25][serieIndex], padding.top + 10, height - padding.bottom - 4);
          const labelText = options.pointLabelFormatter
            ? options.pointLabelFormatter(value, ano, serie)
            : `${value.toFixed(0)}%`;

          return `
            <g>
              <circle class="sim-chart-point" cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="3" fill="${serie.color}" />
              <text class="sim-chart-label" x="${labelX.toFixed(2)}" y="${labelY.toFixed(2)}" fill="${serie.labelColor ?? serie.color}" text-anchor="middle">${labelText}</text>
            </g>
          `;
        }).join("");
      }).join("")
    : "";

  svg.innerHTML = `
    <rect x="0" y="0" width="${width}" height="${height}" fill="transparent" />
    ${gridLines}
    ${verticalGrid}
    ${paths}
    ${pointLabels}
    ${xLabels}
    ${yLabels}
  `;
}

function calcularMultaPrazo({ capexImpactado, anoBase, anoRealocacao, movimento, percentual }) {
  const deslocamento = Math.abs(anoRealocacao - anoBase);
  const tipo = movimento === "adiantar" ? "Antecipacao" : (anoRealocacao > anoBase ? "Atraso" : "Sem alteracao");
  const multaPrazo = tipo === "Atraso"
    ? capexImpactado * (0.015 * deslocamento)
    : 0;
  const creditoAntecipacao = tipo === "Antecipacao"
    ? capexImpactado * (0.006 * deslocamento)
    : 0;

  return { tipo, percentual, multaPrazo, creditoAntecipacao };
}

function renderTabelaPenalidades(impacto) {
  const tbody = document.getElementById("sim-penalty-tbody");
  const linhas = [
    { item: "Tipo", valor: impacto.tipo, obs: `Movimento de ${impacto.percentual}% da obra.` },
    { item: "Multa de Prazo", valor: fmtCapex(impacto.multaPrazo), obs: "Estimativa de 1,5% do CAPEX impactado por ano de atraso." },
    { item: "Crédito por Antecipação", valor: fmtCapex(impacto.creditoAntecipacao), obs: "Estimativa de 0,6% do CAPEX impactado por ano de antecipação." }
  ];

  tbody.innerHTML = linhas.map((linha) => `
    <tr>
      <td>${linha.item}</td>
      <td>${linha.valor}</td>
      <td>${linha.obs}</td>
    </tr>
  `).join("");
}

function renderResumoAnual(anos, data) {
  const tbody = document.getElementById("sim-resumo-anual-tbody");
  tbody.innerHTML = anos.map((ano, index) => `
    <tr>
      <td>${ano}</td>
      <td>${fmtCapex(data.contractCurrent[index] ?? 0)}</td>
      <td>${fmtCapex(data.contractSim[index] ?? 0)}</td>
      <td>${fmtCapex(data.realCurrent[index] ?? 0)}</td>
      <td>${fmtCapex(data.realSim[index] ?? 0)}</td>
    </tr>
  `).join("");
}

function linhasTabelaRelatorio(tbodyId) {
  const tbody = document.getElementById(tbodyId);
  return Array.from(tbody.rows)
    .filter((row) => !row.querySelector(".sim-empty-row"))
    .map((row) => Array.from(row.cells, (cell) => cell.textContent.trim()));
}

function tabelaRelatorio(headers, rows) {
  const header = headers.map((value) => `<th>${escaparHtml(value)}</th>`).join("");
  const body = rows.map((row) => `<tr>${row.map((value) => `<td>${escaparHtml(value)}</td>`).join("")}</tr>`).join("");
  return `<table><thead><tr>${header}</tr></thead><tbody>${body}</tbody></table>`;
}

function obterSvgRelatorio(svgId) {
  const source = document.getElementById(svgId);
  if (!source || !source.querySelector("path")) {
    throw new Error("A Curva S ainda não está pronta para exportação.");
  }

  const svg = source.cloneNode(true);
  svg.removeAttribute("id");
  svg.removeAttribute("hidden");
  svg.removeAttribute("style");
  svg.setAttribute("class", "report-chart-svg");
  return svg.outerHTML;
}

function criarHtmlRelatorioSimulador() {
  if (!projetoAtivo) {
    throw new Error("Selecione uma obra antes de exportar o relatório.");
  }

  const movimento = document.getElementById("sim-work-tipo").value === "adiantar" ? "Adiantar" : "Postergar";
  const percentual = clamp(Number(document.getElementById("sim-work-percent").value || 0), 0, 100);
  const anoBase = getProjetoAnoBase(projetoAtivo);
  const anoInformado = toYear(document.getElementById("sim-work-ano").value, anoBase);
  const anoRealocacao = calcularAnoRealocacao(anoInformado, anoBase, movimento.toLowerCase());
  const capexTotal = Number(projetoAtivo.capexEstimado) || 0;
  const capexImpactado = capexTotal * percentual / 100;
  const anoContratualBase = toYear(projetoAtivo.anoContratual, anoBase);
  const anoRealBase = toYear(projetoAtivo.anoReal, anoContratualBase);
  const gapRealBase = Math.max(0, anoRealBase - anoContratualBase);
  const anoContratualSim = toYear(document.getElementById("sim-ano-contratual").value, anoRealocacao);
  const anoRealSim = toYear(document.getElementById("sim-ano-real").value, anoContratualSim + gapRealBase);
  const moeda = (value) => new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2
  }).format(value);
  const geradoEm = new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short"
  }).format(new Date());
  const projectDetails = [
    ["Entregável", textoDisplay(projetoAtivo.nome)],
    ["ID do projeto", textoDisplay(projetoAtivo.id)],
    ["Diretoria", textoDisplay(projetoAtivo.diretoria)],
    ["Programa", textoDisplay(projetoAtivo.programa)],
    ["Escopo", textoDisplay(projetoAtivo.escopo)],
    ["Status", textoDisplay(projetoAtivo.status)]
  ];
  const projectDetailsHtml = projectDetails.map(([label, value]) => `
    <div class="project-detail">
      <span>${escaparHtml(label)}</span>
      <strong>${escaparHtml(value)}</strong>
    </div>
  `).join("");
  const annualRows = linhasTabelaRelatorio("sim-resumo-anual-tbody");
  const penaltyRows = linhasTabelaRelatorio("sim-penalty-tbody");

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Relatório de Simulação | SIGPO</title>
  <style>
    @page { size: A4 landscape; margin: 14mm; }
    :root {
      --brand: #003865;
      --ink: #203246;
      --muted: #5b6b7b;
      --line: #d9e0e5;
      --surface: #f5f7fa;
      --sim-chart-contract: #285bd6;
      --sim-chart-contract-sim: #0877a6;
      --sim-chart-real: #c94c0c;
      --sim-chart-real-sim: #e8ad16;
      --sim-chart-real-sim-label: #855800;
      --sim-muted: #5b6b7b;
      --sim-surface: #ffffff;
    }
    * { box-sizing: border-box; }
    body {
      position: relative;
      isolation: isolate;
      margin: 0;
      color: var(--ink);
      background: #fff;
      font: 12px/1.5 Arial, sans-serif;
    }
    .watermark {
      position: fixed;
      z-index: -1;
      top: 45%;
      left: 50%;
      transform: translate(-50%, -50%) rotate(-32deg);
      color: rgba(0, 56, 101, 0.07);
      font-size: 68px;
      font-weight: 700;
      white-space: nowrap;
    }
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 20px;
      margin-bottom: 16px;
      padding: 14px 18px;
      color: #fff;
      background: var(--brand);
    }
    header strong { display: block; font-size: 17px; }
    header span { font-size: 11px; opacity: 0.9; }
    header time { font-size: 10px; }
    h1 { margin: 0 0 12px; color: var(--brand); font-size: 19px; }
    h2 {
      margin: 0;
      padding: 8px 10px;
      color: #fff;
      background: var(--brand);
      font-size: 13px;
    }
    .project-card, .report-panel, .kpi-card {
      border: 1px solid var(--line);
      background: #fff;
    }
    .project-card { margin-bottom: 14px; padding: 12px; }
    .project-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px 16px; }
    .project-detail span, .kpi-card span {
      display: block;
      color: var(--muted);
      font-size: 9px;
      font-weight: 700;
      text-transform: uppercase;
    }
    .project-detail strong { display: block; margin-top: 2px; overflow-wrap: anywhere; }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 14px; }
    .kpi-card { padding: 11px; text-align: center; }
    .kpi-card strong { display: block; margin-top: 5px; color: var(--brand); font-size: 17px; }
    .scenario-table, .report-table { width: 100%; border-collapse: collapse; }
    table { margin-bottom: 14px; }
    th, td { padding: 7px; border: 1px solid var(--line); text-align: left; }
    th { color: var(--brand); background: #e9eef6; }
    .chart-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 14px; }
    .report-panel { min-width: 0; }
    .chart-legend { display: flex; flex-wrap: wrap; gap: 10px 14px; padding: 8px 10px; color: var(--muted); font-size: 9px; }
    .legend-item { display: inline-flex; align-items: center; gap: 5px; }
    .legend-dot { width: 8px; height: 8px; border-radius: 50%; }
    .report-chart-svg { display: block; width: 100%; height: auto; }
    .report-chart-svg .sim-chart-grid-y,
    .report-chart-svg .sim-chart-grid-x { stroke: #d9e0e5; stroke-width: 1; }
    .report-chart-svg .sim-chart-grid-x { stroke-dasharray: 4 6; }
    .report-chart-svg .sim-chart-line { fill: none; stroke-linecap: round; stroke-linejoin: round; }
    .report-chart-svg .sim-chart-point { stroke: #fff; stroke-width: 1.1; }
    .report-chart-svg .sim-chart-label { font: 700 10px Arial, sans-serif; }
    .report-chart-svg .sim-chart-y-label,
    .report-chart-svg .sim-chart-x-label { fill: #5b6b7b; font: 10px Arial, sans-serif; }
    .notice { margin-top: 14px; padding: 10px; color: var(--muted); background: var(--surface); font-size: 10px; }
    tr, .project-card, .kpi-card, .report-panel { break-inside: avoid; page-break-inside: avoid; }
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>
  <div class="watermark" aria-hidden="true">CONFIDENCIAL</div>
  <header>
    <div><strong>SIGPO</strong><span>SIMULADOR DE CENÁRIOS</span></div>
    <time>Relatório gerado em ${escaparHtml(geradoEm)}</time>
  </header>
  <main>
    <section class="project-card">
      <h1>Relatório de simulação de cenário</h1>
      <div class="project-grid">${projectDetailsHtml}</div>
    </section>
    <section class="kpi-grid" aria-label="Indicadores do cenário">
      <div class="kpi-card"><span>CAPEX base</span><strong>${escaparHtml(moeda(capexTotal))}</strong></div>
      <div class="kpi-card"><span>CAPEX simulado</span><strong>${escaparHtml(moeda(capexTotal))}</strong></div>
      <div class="kpi-card"><span>CAPEX impactado</span><strong>${escaparHtml(moeda(capexImpactado))}</strong></div>
      <div class="kpi-card"><span>Percentual impactado</span><strong>${escaparHtml(fmtPercent(percentual))}</strong></div>
      <div class="kpi-card"><span>Aderência atual</span><strong>${escaparHtml(document.getElementById("kpi-aderencia-atual").textContent)}</strong></div>
      <div class="kpi-card"><span>Aderência simulada</span><strong>${escaparHtml(document.getElementById("kpi-aderencia-sim").textContent)}</strong></div>
      <div class="kpi-card"><span>Deslocamento de prazo</span><strong>${escaparHtml(document.getElementById("kpi-delta-prazo").textContent)}</strong></div>
      <div class="kpi-card"><span>Movimento e ano-alvo</span><strong>${escaparHtml(`${movimento} · ${anoRealocacao}`)}</strong></div>
    </section>
    <section class="project-card">
      <h2>Parâmetros do cenário</h2>
      ${tabelaRelatorio(
        ["Parâmetro", "Base", "Simulado"],
        [
          ["Movimento", "—", movimento],
          ["Ano de realocação", String(anoBase), String(anoRealocacao)],
          ["BL contratual", String(anoContratualBase), String(anoContratualSim)],
          ["Real/Tendência", String(anoRealBase), String(anoRealSim)]
        ]
      )}
    </section>
    <section class="chart-grid" aria-label="Curva S do cenário">
      <article class="report-panel">
        <h2>Curva S percentual</h2>
        <div class="chart-legend">
          <span class="legend-item"><i class="legend-dot" style="background:#285bd6"></i>BL Contratual</span>
          <span class="legend-item"><i class="legend-dot" style="background:#0877a6"></i>BL Contratual Sim</span>
          <span class="legend-item"><i class="legend-dot" style="background:#c94c0c"></i>Real/Tendência</span>
          <span class="legend-item"><i class="legend-dot" style="background:#e8ad16"></i>Real/Tendência Sim</span>
        </div>
        ${obterSvgRelatorio("sim-curva-percentual")}
      </article>
      <article class="report-panel">
        <h2>Curva S de CAPEX</h2>
        ${obterSvgRelatorio("sim-curva-capex")}
      </article>
    </section>
    <section class="report-panel">
      <h2>Resumo anual do CAPEX</h2>
      ${tabelaRelatorio(
        ["Ano", "BL Contratual", "BL Contratual Sim", "Real/Tend. Atual", "Real/Tend. Sim"],
        annualRows
      )}
    </section>
    <section class="report-panel">
      <h2>Estimativa de multas por prazo</h2>
      ${tabelaRelatorio(["Item", "Valor", "Observação"], penaltyRows)}
    </section>
    <p class="notice">
      As curvas e os impactos financeiros são estimativas e não representam resultados validados.
      As premissas de multa e crédito por antecipação devem ser conferidas antes de qualquer uso decisório.
    </p>
  </main>
</body>
</html>`;
}

function setCurvaTab(mode) {
  const tabPercentual = document.getElementById("tab-curva-percentual");
  const tabCapex = document.getElementById("tab-curva-capex");
  const curvaPercentual = document.getElementById("sim-curva-percentual");
  const curvaCapex = document.getElementById("sim-curva-capex");

  const showPercentual = mode !== "capex";

  tabPercentual.classList.toggle("sim-curva-tab-active", showPercentual);
  tabCapex.classList.toggle("sim-curva-tab-active", !showPercentual);
  tabPercentual.setAttribute("aria-selected", String(showPercentual));
  tabCapex.setAttribute("aria-selected", String(!showPercentual));

  curvaPercentual.hidden = !showPercentual;
  curvaCapex.hidden = showPercentual;

  // Fallback visual in case global SVG display rules override hidden in some browsers.
  curvaPercentual.style.display = showPercentual ? "block" : "none";
  curvaCapex.style.display = showPercentual ? "none" : "block";
}

function aplicarCenarioSimulacao() {
  const projetoId = Number(document.getElementById("sim-work-obra").value);
  const projeto = projetos.find((p) => p.id === projetoId) ?? projetoAtivo;
  if (!projeto) return;

  const movimento = document.getElementById("sim-work-tipo").value === "adiantar" ? "adiantar" : "postergar";
  const percentual = clamp(Number(document.getElementById("sim-work-percent").value || 0), 0, 100);
  const anoBase = getProjetoAnoBase(projeto);
  const anoInput = toYear(document.getElementById("sim-work-ano").value, anoBase);

  const anoRealocacao = calcularAnoRealocacao(anoInput, anoBase, movimento);

  const capexTotal = Number(projeto.capexEstimado ?? 0);
  const capexImpactado = capexTotal * (percentual / 100);
  const capexNaoImpactado = capexTotal - capexImpactado;

  const anoContratualBase = toYear(projeto.anoContratual, anoBase);
  const anoRealBase = toYear(projeto.anoReal, anoContratualBase);
  const gapRealBase = Math.max(0, anoRealBase - anoContratualBase);
  const anoContratualSim = toYear(document.getElementById("sim-ano-contratual").value, anoRealocacao);
  const anoRealSim = toYear(document.getElementById("sim-ano-real").value, anoContratualSim + gapRealBase);

  const baseInicio = Math.min(anoContratualBase, anoRealBase) - 3;
  const simInicio = Math.min(anoContratualSim, anoRealSim) - 3;
  const simFim = Math.max(anoContratualSim, anoRealSim);

  const contractCurrentMap = distribuirCapexAnual(capexTotal, baseInicio, anoContratualBase, "front");
  const realCurrentMap = distribuirCapexAnual(capexTotal, baseInicio, anoRealBase, "back");
  const contractSimMap = mergeDistribuicoes(
    distribuirCapexAnual(capexNaoImpactado, baseInicio, anoContratualBase, "front"),
    distribuirCapexAnual(capexImpactado, simInicio, anoContratualSim, "front")
  );
  const realSimMap = mergeDistribuicoes(
    distribuirCapexAnual(capexNaoImpactado, baseInicio, anoRealBase, "back"),
    distribuirCapexAnual(capexImpactado, simInicio, anoRealSim, "back")
  );

  const minAno = Math.min(2021, baseInicio, simInicio);
  const maxAno = Math.max(2032, anoContratualBase, anoRealBase, anoContratualSim, anoRealSim);
  const anos = rangeAnos(minAno, maxAno);

  const contractCurrent = cumulativeSeries(anos, contractCurrentMap);
  const contractSim = cumulativeSeries(anos, contractSimMap);
  const realCurrent = cumulativeSeries(anos, realCurrentMap);
  const realSim = cumulativeSeries(anos, realSimMap);

  const capexSeries = [
    { label: "BL Contratual", color: "var(--sim-chart-contract)", values: scaleSeries(contractCurrent, 1000000) },
    { label: "BL Contratual Sim", color: "var(--sim-chart-contract-sim)", values: scaleSeries(contractSim, 1000000), dash: "8 6" },
    { label: "Real/Tend", color: "var(--sim-chart-real)", values: scaleSeries(realCurrent, 1000000) },
    { label: "Real/Tend Sim", color: "var(--sim-chart-real-sim)", labelColor: "var(--sim-chart-real-sim-label)", values: scaleSeries(realSim, 1000000), dash: "10 6" }
  ];

  const percentualSeries = [
    { label: "BL Contratual", color: "var(--sim-chart-contract)", values: contractCurrent.map((v) => capexTotal > 0 ? (v / capexTotal) * 100 : 0) },
    { label: "BL Contratual Sim", color: "var(--sim-chart-contract-sim)", values: contractSim.map((v) => capexTotal > 0 ? (v / capexTotal) * 100 : 0), dash: "8 6" },
    { label: "Real/Tend", color: "var(--sim-chart-real)", values: realCurrent.map((v) => capexTotal > 0 ? (v / capexTotal) * 100 : 0) },
    { label: "Real/Tend Sim", color: "var(--sim-chart-real-sim)", labelColor: "var(--sim-chart-real-sim-label)", values: realSim.map((v) => capexTotal > 0 ? (v / capexTotal) * 100 : 0), dash: "10 6" }
  ];

  renderCurvaSvg("sim-curva-capex", anos, capexSeries, fmtMiGrafico, {
    showPointLabels: true,
    pointLabelFormatter: fmtMiGrafico,
    tickCount: 5,
    xLabelStep: 2
  });
  renderCurvaSvg("sim-curva-percentual", anos, percentualSeries, (v) => `${v.toFixed(0)}%`, {
    showPointLabels: true,
    smartPointLabels: true,
    pointLabelFormatter: (value) => `${Math.round(value)}%`,
    maxY: 100,
    tickCount: 5,
    xLabelStep: 2
  });

  const deltaPrazo = anoRealocacao - anoBase;
  document.getElementById("kpi-capex-base").textContent = fmtMi(capexTotal);
  document.getElementById("kpi-capex-sim").textContent = fmtMi(capexNaoImpactado + capexImpactado);
  document.getElementById("kpi-delta-prazo").textContent = `${deltaPrazo >= 0 ? "+" : ""}${deltaPrazo} ano(s)`;
  document.getElementById("kpi-percentual").textContent = fmtPercent(percentual);
  const anoReferenciaAtual = Math.min(ADERENCIA_REFERENCE_YEAR, anoContratualBase);
  const anoReferenciaSim = Math.min(ADERENCIA_REFERENCE_YEAR, anoContratualSim);
  document.getElementById("kpi-aderencia-atual").textContent = fmtPercent(calcularAderencia(anos, realCurrent, contractCurrent, anoReferenciaAtual));
  document.getElementById("kpi-aderencia-sim").textContent = fmtPercent(calcularAderencia(anos, realSim, contractSim, anoReferenciaSim));

  const impacto = calcularMultaPrazo({
    capexImpactado,
    anoBase,
    anoRealocacao,
    movimento,
    percentual
  });

  renderTabelaPenalidades(impacto);
  renderResumoAnual(anos, {
    contractCurrent: anos.map((ano) => contractCurrentMap.get(ano) ?? 0),
    contractSim: anos.map((ano) => contractSimMap.get(ano) ?? 0),
    realCurrent: anos.map((ano) => realCurrentMap.get(ano) ?? 0),
    realSim: anos.map((ano) => realSimMap.get(ano) ?? 0)
  });
  document.getElementById("sim-work-percent-label").textContent = `${Math.round(percentual)}%`;
}

// ── Form de simulação ─────────────────────────────────────────────────────────
function limparFormSim() {
  document.getElementById("sim-capex").value          = "";
  document.getElementById("sim-ano-contratual").value = "";
  document.getElementById("sim-ano-real").value       = "";
  document.getElementById("sim-contexto").value       = "";
  document.getElementById("sim-ponto-atencao").value  = "";
  document.getElementById("sim-form-msg").textContent  = "";
  document.getElementById("sim-form-msg").className    = "sim-msg";
  document.getElementById("sim-id").value              = "";
  document.getElementById("btn-apagar").hidden          = true;
}

function mostrarMsgForm(texto, tipo) {
  const el = document.getElementById("sim-form-msg");
  el.textContent = texto;
  el.className   = `sim-msg sim-msg-${tipo}`;
}

function mostrarMsgImport(texto, tipo) {
  const el = document.getElementById("sim-import-msg");
  el.textContent = texto;
  el.className   = `sim-msg sim-msg-${tipo}`;
}

document.getElementById("sim-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const projetoId = Number(document.getElementById("sim-projeto-id").value);
  if (!projetoId) { mostrarMsgForm("Selecione um projeto antes de salvar.", "error"); return; }

  const simId     = document.getElementById("sim-id").value;
  const capex     = document.getElementById("sim-capex").value;
  const payload   = {
    projetoId,
    capexEstimadoSim:  capex ? Number(capex) : undefined,
    anoContratualSim:  document.getElementById("sim-ano-contratual").value.trim() || undefined,
    anoRealSim:        document.getElementById("sim-ano-real").value.trim()       || undefined,
    contexto:          document.getElementById("sim-contexto").value.trim()       || undefined,
    pontoAtencao:      document.getElementById("sim-ponto-atencao").value.trim()  || undefined
  };

  const method = simId ? "PUT" : "POST";
  const url    = simId ? `/api/simulacoes/${simId}` : "/api/simulacoes";

  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    const err = await res.json();
    mostrarMsgForm(err.error || "Falha ao salvar.", "error");
    return;
  }

  limparFormSim();
  mostrarMsgForm(simId ? "Simulação atualizada." : "Simulação salva.", "ok");
  await carregarSimulacoes();
});

document.getElementById("btn-limpar-form").addEventListener("click", () => {
  limparFormSim();
  document.getElementById("btn-salvar").disabled = !projetoAtivo;
});

document.getElementById("btn-importar-excel").addEventListener("click", async () => {
  const input = document.getElementById("sim-excel-input");
  const file = input.files?.[0];

  if (!file) {
    mostrarMsgImport("Selecione um arquivo Excel para importar.", "error");
    return;
  }

  const formData = new FormData();
  formData.append("arquivo", file);

  mostrarMsgImport("Importando planilha...", "ok");

  try {
    const res = await fetch("/api/simulador/upload", {
      method: "POST",
      headers: authHeaders(),
      body: formData
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      mostrarMsgImport(data.error || "Falha ao importar a planilha.", "error");
      return;
    }

    mostrarMsgImport(`${data.totalImportado} registro(s) importado(s). Confira a tabela abaixo.`, "ok");
    input.value = "";
    await carregarRegistrosImportados();
  } catch (error) {
    mostrarMsgImport("Falha ao enviar o arquivo.", "error");
  }
});

document.getElementById("btn-apagar").addEventListener("click", async () => {
  const simId = document.getElementById("sim-id").value;
  if (!simId || !confirm("Confirmar exclusão da simulação?")) return;

  const res = await fetch(`/api/simulacoes/${simId}`, { method: "DELETE", headers: authHeaders() });
  if (res.ok) {
    limparFormSim();
    mostrarMsgForm("Simulação excluída.", "ok");
    await carregarSimulacoes();
  }
});

// ── Ações da tabela de simulações ─────────────────────────────────────────────
document.getElementById("simulacoes-tbody").addEventListener("click", (event) => {
  const btn = event.target.closest("[data-acao]");
  if (!btn) return;
  const id   = btn.dataset.id;
  const acao = btn.dataset.acao;

  if (acao === "excluir") {
    if (!confirm("Confirmar exclusão?")) return;
    fetch(`/api/simulacoes/${id}`, { method: "DELETE", headers: authHeaders() })
      .then(() => carregarSimulacoes());
    return;
  }

  if (acao === "editar") {
    const s = simulacoes.find(x => String(x.id) === id);
    if (!s) return;

    const projeto = projetos.find(p => p.id === s.projetoId);
    if (projeto) selecionarProjeto(projeto);

    document.getElementById("sim-id").value                = s.id;
    document.getElementById("sim-capex").value             = s.capexEstimadoSim || "";
    document.getElementById("sim-ano-contratual").value    = s.anoContratualSim || "";
    document.getElementById("sim-ano-real").value          = s.anoRealSim || "";
    document.getElementById("sim-contexto").value          = s.contexto || "";
    document.getElementById("sim-ponto-atencao").value     = s.pontoAtencao || "";
    document.getElementById("btn-apagar").hidden            = false;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
});

// ── Filtros ───────────────────────────────────────────────────────────────────
document.getElementById("filtro-diretoria").addEventListener("change", async (e) => {
  await carregarProgramas(e.target.value || undefined);
  await carregarProjetos();
});
document.getElementById("filtro-programa").addEventListener("change", carregarProjetos);
document.getElementById("filtro-busca").addEventListener("input", carregarProjetos);

document.getElementById("btn-limpar-filtros").addEventListener("click", async () => {
  document.getElementById("filtro-diretoria").value = "";
  document.getElementById("filtro-programa").value  = "";
  document.getElementById("filtro-busca").value     = "";
  await carregarProgramas();
  await carregarProjetos();
});

document.getElementById("busca-sidebar").addEventListener("input", atualizarMatchList);
document.getElementById("btn-busca").addEventListener("click", atualizarMatchList);
document.getElementById("sim-work-obra").addEventListener("change", (event) => {
  const projetoId = Number(event.target.value);
  const projeto = projetos.find((p) => p.id === projetoId);
  if (projeto) {
    selecionarProjeto(projeto);
  }
});
document.getElementById("sim-work-percent").addEventListener("input", (event) => {
  const percentual = clamp(Number(event.target.value || 0), 0, 100);
  document.getElementById("sim-work-percent-label").textContent = `${Math.round(percentual)}%`;
});
document.getElementById("btn-toggle-resumo-anual").addEventListener("click", () => {
  const wrap = document.getElementById("sim-resumo-anual-wrap");
  const hidden = wrap.hasAttribute("hidden");
  wrap.toggleAttribute("hidden");
  document.getElementById("btn-toggle-resumo-anual").textContent = hidden ? "Ocultar resumo anual" : "Ver resumo anual";
});
document.getElementById("btn-exportar-relatorio").addEventListener("click", async () => {
  const button = document.getElementById("btn-exportar-relatorio");
  const status = document.getElementById("sim-relatorio-status");
  if (!projetoAtivo) {
    status.textContent = "Selecione uma obra antes de exportar o relatório.";
    status.dataset.state = "error";
    return;
  }

  button.disabled = true;
  status.textContent = "Gerando relatório PDF...";
  status.dataset.state = "loading";

  try {
    aplicarCenarioSimulacao();
    const response = await fetch("/api/relatorios/gerar", {
      method: "POST",
      headers: authHeaders(true),
      body: JSON.stringify({
        html: criarHtmlRelatorioSimulador(),
        fileName: `relatorio_simulador_${projetoAtivo.id}.pdf`
      })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "Não foi possível gerar o relatório.");

    const downloadResponse = await fetch(result.downloadPath, { headers: authHeaders() });
    if (!downloadResponse.ok) throw new Error("O relatório foi gerado, mas não foi possível baixá-lo.");

    const objectUrl = URL.createObjectURL(await downloadResponse.blob());
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = result.fileName || "relatorio_simulador.pdf";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    status.textContent = "Relatório PDF baixado.";
    status.dataset.state = "success";
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : "Não foi possível gerar o relatório.";
    status.dataset.state = "error";
  } finally {
    button.disabled = false;
  }
});
document.getElementById("tab-curva-percentual").addEventListener("click", () => setCurvaTab("percentual"));
document.getElementById("tab-curva-capex").addEventListener("click", () => setCurvaTab("capex"));
document.getElementById("btn-aplicar-cenario").addEventListener("click", aplicarCenarioSimulacao);
document.getElementById("sim-work-ano").addEventListener("change", aplicarCenarioSimulacao);
document.getElementById("sim-work-tipo").addEventListener("change", aplicarCenarioSimulacao);

async function carregarOutorga() {
  const resposta = await fetch("/api/outorga", { headers: authHeaders() });
  if (!resposta.ok) throw new Error("Não foi possível consultar a outorga da carteira.");
  const estado = await resposta.json();
  document.getElementById("workspace-outorga").hidden = !estado.ativa;
  document.getElementById("link-outorga").hidden = !estado.ativa;
  document.getElementById("card-outorga").hidden = !estado.ativa;
  document.getElementById("form-outorga").hidden = !estado.ativa;
  document.getElementById("outorga-status").textContent = estado.ativa
    ? "Base de outorga ativa."
    : "Outorga desativada ou sem planilha importada pelo administrador.";
}

document.getElementById("form-outorga").addEventListener("submit", async (event) => {
  event.preventDefault();
  const valor = (id) => Number(document.getElementById(id).value);
  const payload = {
    inicioAlteracao: document.getElementById("outorga-inicio").value,
    inicioOperacao: document.getElementById("outorga-operacao").value,
    atrasoMeses: valor("outorga-atraso"),
    saldoCapex: valor("outorga-capex"),
    acrescimo: valor("outorga-acrescimo") / 100,
    receitaMensal: valor("outorga-receita"),
    opexMensal: valor("outorga-opex"),
    waccAnual: valor("outorga-wacc") / 100
  };
  const status = document.getElementById("outorga-status");
  const resultado = document.getElementById("outorga-resultado");
  resultado.hidden = true;
  status.textContent = "Calculando cenário mensal...";
  try {
    const resposta = await fetch("/api/outorga/simular", {
      method: "POST",
      headers: authHeaders(true),
      body: JSON.stringify(payload)
    });
    const dados = await resposta.json();
    if (!resposta.ok) throw new Error(dados.error || "Falha ao calcular outorga.");
    const moeda = (valor) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(valor);
    document.getElementById("outorga-resumo").textContent =
      `Outorga: ${moeda(dados.totalBase)} (base) / ${moeda(dados.totalSimulado)} (simulada), variação ${moeda(dados.totalSimulado - dados.totalBase)}. VPL: ${moeda(dados.vplBase)} (base) / ${moeda(dados.vplSimulado)} (simulado), variação ${moeda(dados.vplSimulado - dados.vplBase)}.`;
    const corpo = document.getElementById("outorga-meses");
    corpo.replaceChildren();
    for (const mes of dados.meses) {
      const linha = document.createElement("tr");
      for (const valor of [mes.mes, moeda(mes.capex), moeda(mes.receita), moeda(mes.opex), moeda(mes.outorgaBase), moeda(mes.outorgaSimulada), moeda(mes.fluxoBase), moeda(mes.fluxoSimulado)]) {
        const celula = document.createElement("td");
        celula.textContent = valor;
        linha.appendChild(celula);
      }
      corpo.appendChild(linha);
    }
    resultado.hidden = false;
    status.textContent = "Simulação calculada com a base de carteira ativa.";
  } catch (error) {
    status.textContent = error.message || "Não foi possível calcular a outorga.";
  }
});

// ── Init ──────────────────────────────────────────────────────────────────────
(async () => {
  if (!(await exigirLogin())) return;
  await carregarDiretorias();
  await carregarProgramas();
  await carregarProjetos();
  await carregarSimulacoes();
  await carregarRegistrosImportados();
  try {
    await carregarOutorga();
  } catch (error) {
    document.getElementById("workspace-outorga").hidden = false;
    document.getElementById("outorga-status").textContent = error.message || "Não foi possível consultar a outorga.";
  }

  if (!projetoAtivo && projetos.length > 0) {
    selecionarProjeto(projetos[0]);
  } else {
    aplicarCenarioSimulacao();
  }

  setCurvaTab("percentual");
})();
