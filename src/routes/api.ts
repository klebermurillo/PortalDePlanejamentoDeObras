import express, { Request, Response } from "express";
import rateLimit from "express-rate-limit";
import multer from "multer";
import { z } from "zod";
import { ErroPlanilhaSimulador, importarDadosDeArquivoExcel } from "../services/excelImportService";
import { gerarGraficoBase64 } from "../services/chartService";
import { gerarRelatorioPdfTemporario, getRelatorioPdf } from "../services/reportService";
import {
  buscarRegistroSimuladorPorId,
  atualizarRegistroSimulador,
  criarRegistroSimulador,
  excluirRegistroSimulador,
  gerarTemplateSimuladorExcel,
  importarExcelParaSimulador,
  listarRegistrosSimulador
} from "../services/simuladorService";
import {
  listarProjetos,
  buscarProjetoPorId,
  listarDiretorias,
  criarDiretoria,
  listarProgramas,
  criarPrograma,
  criarProjeto,
  atualizarProjeto,
  excluirProjeto,
  importarProjetos
} from "../services/projetosService";
import { ErroPlanilhaProjetos, gerarModeloImportacaoProjetos, lerProjetosDaPlanilha } from "../services/projetosExcelService";
import {
  listarSimulacoes,
  criarSimulacao,
  atualizarSimulacao,
  excluirSimulacao
} from "../services/simulacoesService";
import {
  listarUsuarios,
  criarUsuario,
  atualizarUsuario,
  excluirUsuario,
  autenticar
} from "../services/usuariosService";
import { getConfiguracao, atualizarConfiguracao } from "../services/configuracaoService";
import {
  ativarOutorga, ErroOutorga, gerarModeloOutorga, lerPlanilhaOutorga,
  obterOutorga, salvarOutorga, simularOutorga
} from "../services/outorgaService";
import { criarSessao, excluirSessao, type UsuarioSessao } from "../services/sessoesService";
import { exigirAdministrador as requireAdmin, exigirSessao, lerTokenSessao } from "../middleware/auth";
import { config } from "../config";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 }
});
export const apiRouter = express.Router();
const limitarTentativasLogin = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Muitas tentativas de login. Tente novamente em alguns minutos." }
});

function getAuthContext(req: Request): { usuario: string; perfil: "adm" | "usuario" } {
  const usuario = req.usuarioAutenticado as UsuarioSessao;
  return { usuario: String(usuario.id), perfil: usuario.perfil };
}

function definirCookieSessao(res: Response, token: string): void {
  const secure = config.nodeEnv === "production" ? "; Secure" : "";
  res.setHeader(
    "Set-Cookie",
    `sigpo_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${config.sessionTtlSeconds}${secure}`
  );
}

function limparCookieSessao(res: Response): void {
  const secure = config.nodeEnv === "production" ? "; Secure" : "";
  res.setHeader(
    "Set-Cookie",
    `sigpo_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`
  );
}

apiRouter.get("/health", (_req: Request, res: Response) => {
  res.status(200).json({ ok: true });
});

// ── Autenticacao ──────────────────────────────────────────────────────────────

const loginSchema = z.object({
  email: z.string().email(),
  senha: z.string().min(1)
});

apiRouter.post("/auth/login", limitarTentativasLogin, async (req: Request, res: Response) => {
  try {
    const body = loginSchema.parse(req.body ?? {});
    const usuario = await autenticar(body.email, body.senha);
    if (!usuario) {
      return res.status(401).json({ error: "E-mail ou senha invalidos." });
    }
    const token = await criarSessao(usuario.id);
    definirCookieSessao(res, token);
    return res.status(200).json(usuario);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro inesperado";
    return res.status(400).json({ error: message });
  }
});

apiRouter.post("/auth/logout", async (req: Request, res: Response) => {
  try {
    const token = lerTokenSessao(req);
    if (token) await excluirSessao(token);
    limparCookieSessao(res);
    return res.status(204).send();
  } catch {
    limparCookieSessao(res);
    return res.status(500).json({ error: "Não foi possível encerrar a sessão." });
  }
});

apiRouter.use(exigirSessao);

apiRouter.get("/auth/session", (req: Request, res: Response) => {
  return res.status(200).json(req.usuarioAutenticado);
});

const registroSchema = z.object({
  idProjeto: z.string().optional(),
  usuario: z.string().optional(),
  dataSimulacao: z.string().optional(),
  entregavel: z.string().optional(),
  capexEstimadoAtual: z.number().optional(),
  capexEstimadoSim: z.number().optional(),
  anoContratualSim: z.string().optional(),
  anoRealSim: z.string().optional(),
  pontoAtencao: z.string().optional(),
  contexto: z.string().optional()
});

apiRouter.get("/simulador/registros", async (req: Request, res: Response) => {
  try {
    const auth = getAuthContext(req);
    const registros = await listarRegistrosSimulador(auth.perfil === "adm" ? undefined : { usuario: auth.usuario });
    return res.status(200).json({ total: registros.length, registros });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro inesperado";
    return res.status(500).json({ error: message });
  }
});

apiRouter.post("/simulador/registros", async (req: Request, res: Response) => {
  try {
    const auth = getAuthContext(req);
    const payload = registroSchema.parse(req.body ?? {});
    const created = await criarRegistroSimulador({
      ...payload,
      usuario: auth.perfil === "adm" ? (payload.usuario ?? auth.usuario) : auth.usuario
    });

    return res.status(201).json(created);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro inesperado";
    return res.status(400).json({ error: message });
  }
});

apiRouter.put("/simulador/registros/:id", async (req: Request, res: Response) => {
  try {
    const auth = getAuthContext(req);
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: "ID invalido." });
    }

    const existing = await buscarRegistroSimuladorPorId(id);
    if (!existing) {
      return res.status(404).json({ error: "Registro nao encontrado." });
    }

    if (auth.perfil !== "adm" && existing.usuario !== auth.usuario) {
      return res.status(403).json({ error: "Acesso negado para alterar registro de outro usuario." });
    }

    const payload = registroSchema.parse(req.body ?? {});
    const updated = await atualizarRegistroSimulador(id, {
      ...payload,
      usuario: auth.perfil === "adm" ? (payload.usuario ?? existing.usuario) : auth.usuario
    });

    if (!updated) {
      return res.status(404).json({ error: "Registro nao encontrado." });
    }

    return res.status(200).json(updated);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro inesperado";
    return res.status(400).json({ error: message });
  }
});

apiRouter.delete("/simulador/registros/:id", async (req: Request, res: Response) => {
  const auth = getAuthContext(req);
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "ID invalido." });
  }

  const existing = await buscarRegistroSimuladorPorId(id);
  if (!existing) {
    return res.status(404).json({ error: "Registro nao encontrado." });
  }

  if (auth.perfil !== "adm" && existing.usuario !== auth.usuario) {
    return res.status(403).json({ error: "Acesso negado para excluir registro de outro usuario." });
  }

  const deleted = await excluirRegistroSimulador(id);
  if (!deleted) {
    return res.status(404).json({ error: "Registro nao encontrado." });
  }

  return res.status(204).send();
});

apiRouter.get("/simulador/template", async (_req: Request, res: Response) => {
  try {
    const fileBuffer = await gerarTemplateSimuladorExcel();
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", 'attachment; filename="template_simulador.xlsx"');
    return res.status(200).send(fileBuffer);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro inesperado";
    return res.status(500).json({ error: message });
  }
});

apiRouter.post("/importar-dados", upload.single("arquivo"), async (req: Request, res: Response) => {
  try {
    const auth = getAuthContext(req);

    if (!req.file?.buffer) {
      return res.status(400).json({ error: "Arquivo Excel e obrigatorio no campo arquivo." });
    }

    const registros = await importarDadosDeArquivoExcel(req.file.buffer, auth.usuario);
    return res.status(200).json({
      total: registros.length,
      amostra: registros.slice(0, 20)
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro inesperado";
    return res.status(error instanceof ErroPlanilhaSimulador ? 400 : 500).json({ error: message });
  }
});

apiRouter.post("/simulador/upload", upload.single("arquivo"), async (req: Request, res: Response) => {
  try {
    const auth = getAuthContext(req);

    if (!req.file?.buffer) {
      return res.status(400).json({ error: "Arquivo Excel e obrigatorio no campo arquivo." });
    }

    const resultado = await importarExcelParaSimulador(req.file.buffer, auth.usuario);
    return res.status(200).json({
      totalImportado: resultado.total
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro inesperado";
    return res.status(error instanceof ErroPlanilhaSimulador ? 400 : 500).json({ error: message });
  }
});

const graficoSchema = z.object({
  titulo: z.string().optional(),
  valores: z.array(z.number()).optional()
});

apiRouter.post("/graficos/:tipo", async (req: Request, res: Response) => {
  try {
    const payload = graficoSchema.parse(req.body ?? {});
    const imagem = gerarGraficoBase64(payload);

    return res.status(200).json({
      tipo: req.params.tipo,
      imageBase64: imagem
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro inesperado";
    return res.status(400).json({ error: message });
  }
});

const relatorioSchema = z.object({
  html: z.string().min(1),
  fileName: z.string().optional()
});

apiRouter.post("/relatorios/gerar", async (req: Request, res: Response) => {
  try {
    const input = relatorioSchema.parse(req.body ?? {});
    const created = await gerarRelatorioPdfTemporario(input.html, input.fileName);

    return res.status(200).json({
      id: created.id,
      fileName: created.fileName,
      downloadPath: `/api/relatorios/${created.id}`
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro inesperado";
    return res.status(400).json({ error: message });
  }
});

apiRouter.get("/relatorios/:id", async (req: Request, res: Response) => {
  const report = await getRelatorioPdf(req.params.id);
  if (!report) {
    return res.status(404).json({ error: "Relatorio expirado ou inexistente." });
  }

  return res.download(report.filePath, report.fileName);
});

const historicoSchema = z.object({
  referencia: z.string().min(1),
  payload: z.record(z.string(), z.unknown()).optional()
});

apiRouter.post("/atualizar-historico", async (req: Request, res: Response) => {
  try {
    const body = historicoSchema.parse(req.body ?? {});
    return res.status(200).json({
      status: "queued",
      referencia: body.referencia,
      message: "Integração futura pode ser ativada sem depender de SharePoint."
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro inesperado";
    return res.status(400).json({ error: message });
  }
});

// ── Projetos (base oficial) ───────────────────────────────────────────────────

apiRouter.get("/projetos", async (req: Request, res: Response) => {
  try {
    const projetos = await listarProjetos({
      diretoriaId: req.query.diretoriaId ? Number(req.query.diretoriaId) : undefined,
      programaId:  req.query.programaId  ? Number(req.query.programaId)  : undefined,
      escopo: req.query.escopo  ? String(req.query.escopo)  : undefined,
      busca:  req.query.busca   ? String(req.query.busca)   : undefined
    });
    return res.status(200).json({ total: projetos.length, projetos });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro inesperado";
    return res.status(500).json({ error: message });
  }
});

apiRouter.get("/projetos/template", requireAdmin, async (_req: Request, res: Response) => {
  try {
    const arquivo = await gerarModeloImportacaoProjetos();
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", 'attachment; filename="modelo_projetos_sigpo.xlsx"');
    return res.status(200).send(arquivo);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro inesperado";
    return res.status(500).json({ error: message });
  }
});

apiRouter.get("/projetos/:id", async (req: Request, res: Response) => {
  const projeto = await buscarProjetoPorId(Number(req.params.id));
  if (!projeto) return res.status(404).json({ error: "Projeto nao encontrado." });
  return res.status(200).json(projeto);
});

apiRouter.get("/diretorias", async (_req: Request, res: Response) => {
  const diretorias = await listarDiretorias();
  return res.status(200).json(diretorias);
});

apiRouter.post("/diretorias", requireAdmin, async (req: Request, res: Response) => {
  try {
    const body = z.object({ nome: z.string().min(1) }).parse(req.body ?? {});
    const created = await criarDiretoria(body.nome);
    return res.status(201).json(created);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro inesperado";
    return res.status(400).json({ error: message });
  }
});

apiRouter.get("/programas", async (req: Request, res: Response) => {
  const programas = await listarProgramas(
    req.query.diretoriaId ? Number(req.query.diretoriaId) : undefined
  );
  return res.status(200).json(programas);
});

apiRouter.post("/programas", requireAdmin, async (req: Request, res: Response) => {
  try {
    const body = z.object({ nome: z.string().min(1), diretoriaId: z.number().int().positive() }).parse(req.body ?? {});
    const created = await criarPrograma(body.nome, body.diretoriaId);
    return res.status(201).json(created);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro inesperado";
    return res.status(400).json({ error: message });
  }
});

const projetoSchema = z.object({
  idProjeto: z.string().min(1),
  nome: z.string().min(1),
  programaId: z.number().int().positive(),
  escopo: z.string().optional(),
  capexRegulatorio: z.number().optional(),
  capexEstimado: z.number().optional(),
  anoContratual: z.string().optional(),
  anoReal: z.string().optional(),
  status: z.string().optional()
});

apiRouter.post("/projetos", requireAdmin, async (req: Request, res: Response) => {
  try {
    const body = projetoSchema.parse(req.body ?? {});
    const created = await criarProjeto(body);
    return res.status(201).json(created);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro inesperado";
    return res.status(400).json({ error: message });
  }
});

apiRouter.post("/projetos/importar", requireAdmin, upload.single("arquivo"), async (req: Request, res: Response) => {
  try {
    if (!req.file?.buffer) {
      return res.status(400).json({ error: "Selecione uma planilha Excel no campo arquivo." });
    }

    const projetos = await lerProjetosDaPlanilha(req.file.buffer);
    const resultado = await importarProjetos(projetos);
    return res.status(201).json(resultado);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro inesperado";
    return res.status(error instanceof ErroPlanilhaProjetos ? 400 : 500).json({ error: message });
  }
});

apiRouter.put("/projetos/:id", requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "ID invalido." });

    const body = projetoSchema.partial().parse(req.body ?? {});
    const updated = await atualizarProjeto(id, body);
    if (!updated) return res.status(404).json({ error: "Projeto nao encontrado." });
    return res.status(200).json(updated);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro inesperado";
    return res.status(400).json({ error: message });
  }
});

apiRouter.delete("/projetos/:id", requireAdmin, async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "ID invalido." });
  const deleted = await excluirProjeto(id);
  if (!deleted) return res.status(404).json({ error: "Projeto nao encontrado." });
  return res.status(204).send();
});

// ── Usuarios (cadastro restrito ao administrador) ────────────────────────────

const usuarioSchema = z.object({
  nome: z.string().min(1),
  email: z.string().email(),
  senha: z.string().min(12).optional(),
  perfil: z.enum(["adm", "usuario"]),
  ativo: z.boolean().optional()
});

apiRouter.get("/usuarios", requireAdmin, async (_req: Request, res: Response) => {
  const usuarios = await listarUsuarios();
  return res.status(200).json(usuarios);
});

apiRouter.post("/usuarios", requireAdmin, async (req: Request, res: Response) => {
  try {
    const body = usuarioSchema.parse(req.body ?? {});
    if (!body.senha) return res.status(400).json({ error: "Senha e obrigatoria." });
    const created = await criarUsuario(body);
    return res.status(201).json(created);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro inesperado";
    return res.status(400).json({ error: message });
  }
});

apiRouter.put("/usuarios/:id", requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "ID invalido." });

    const body = usuarioSchema.partial().parse(req.body ?? {});
    const updated = await atualizarUsuario(id, body);
    if (!updated) return res.status(404).json({ error: "Usuario nao encontrado." });
    return res.status(200).json(updated);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro inesperado";
    return res.status(400).json({ error: message });
  }
});

apiRouter.delete("/usuarios/:id", requireAdmin, async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "ID invalido." });
  const deleted = await excluirUsuario(id);
  if (!deleted) return res.status(404).json({ error: "Usuario nao encontrado." });
  return res.status(204).send();
});

// ── Configuracoes da empresa (juros, multa, meta) ────────────────────────────

apiRouter.get("/configuracoes", async (_req: Request, res: Response) => {
  const configuracao = await getConfiguracao();
  return res.status(200).json(configuracao);
});

const configuracaoSchema = z.object({
  taxaJuros: z.number().min(0).optional(),
  multaAtiva: z.boolean().optional(),
  multaPercentual: z.number().min(0).optional(),
  metaDesempenho: z.number().min(0).optional()
});

apiRouter.put("/configuracoes", requireAdmin, async (req: Request, res: Response) => {
  try {
    const body = configuracaoSchema.parse(req.body ?? {});
    const updated = await atualizarConfiguracao(body);
    return res.status(200).json(updated);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro inesperado";
    return res.status(400).json({ error: message });
  }
});

apiRouter.get("/outorga", async (_req: Request, res: Response) => {
  try {
    const base = await obterOutorga();
    return res.json({ disponivel: Boolean(base), ativa: base?.ativa ?? false });
  } catch (error) {
    console.error("Erro ao consultar outorga:", error);
    return res.status(500).json({ error: "Não foi possível consultar a outorga." });
  }
});

apiRouter.get("/outorga/template", requireAdmin, async (_req: Request, res: Response) => {
  try {
    const buffer = await gerarModeloOutorga();
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", 'attachment; filename="modelo_outorga.xlsx"');
    return res.send(buffer);
  } catch (error) {
    console.error("Erro ao gerar modelo de outorga:", error);
    return res.status(500).json({ error: "Não foi possível gerar o modelo de outorga." });
  }
});

apiRouter.post("/outorga/importar", requireAdmin, upload.single("arquivo"), async (req: Request, res: Response) => {
  if (!req.file?.buffer) return res.status(400).json({ error: "Selecione uma planilha XLSX no campo arquivo." });
  try {
    const dados = await lerPlanilhaOutorga(req.file.buffer);
    await salvarOutorga(dados);
    return res.status(200).json({ meses: dados.cronograma.length, lancamentos: dados.lancamentos.length });
  } catch (error) {
    if (error instanceof ErroOutorga) return res.status(400).json({ error: error.message });
    console.error("Erro ao importar outorga:", error);
    return res.status(500).json({ error: "Não foi possível ler ou salvar a planilha de outorga." });
  }
});

apiRouter.put("/outorga/ativacao", requireAdmin, async (req: Request, res: Response) => {
  const parsed = z.object({ ativa: z.boolean() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Informe se a outorga está ativa." });
  try {
    if (!(await ativarOutorga(parsed.data.ativa))) {
      return res.status(404).json({ error: "Importe a planilha de outorga antes de alterar sua ativação." });
    }
    return res.json({ ativa: parsed.data.ativa });
  } catch (error) {
    console.error("Erro ao atualizar outorga:", error);
    return res.status(500).json({ error: "Não foi possível atualizar a outorga." });
  }
});

const premissasOutorgaSchema = z.object({
  inicioAlteracao: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  inicioOperacao: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  atrasoMeses: z.number().int().min(1).max(240),
  saldoCapex: z.number().nonnegative(),
  acrescimo: z.number().min(0).max(10),
  receitaMensal: z.number().nonnegative(),
  opexMensal: z.number().nonnegative(),
  waccAnual: z.number().min(0).max(10)
});

apiRouter.post("/outorga/simular", async (req: Request, res: Response) => {
  const parsed = premissasOutorgaSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Preencha todas as premissas com valores válidos." });
  try {
    const base = await obterOutorga();
    if (!base?.ativa) return res.status(409).json({ error: "A outorga da carteira não está ativa." });
    return res.json(simularOutorga(base.dados, parsed.data));
  } catch (error) {
    if (error instanceof ErroOutorga) return res.status(400).json({ error: error.message });
    console.error("Erro ao simular outorga:", error);
    return res.status(500).json({ error: "Não foi possível simular a outorga." });
  }
});

// ── Simulacoes (cenarios do usuario) ─────────────────────────────────────────

const simulacaoSchema = z.object({
  projetoId:         z.number().int().positive(),
  dataSimulacao:     z.string().optional(),
  capexEstimadoSim:  z.number().optional(),
  anoContratualSim:  z.string().optional(),
  anoRealSim:        z.string().optional(),
  pontoAtencao:      z.string().optional(),
  contexto:          z.string().optional()
});

apiRouter.get("/simulacoes", async (req: Request, res: Response) => {
  try {
    const auth = getAuthContext(req);
    const simulacoes = await listarSimulacoes(
      auth.perfil === "adm"
        ? { projetoId: req.query.projetoId ? Number(req.query.projetoId) : undefined }
        : { usuario: auth.usuario }
    );
    return res.status(200).json({ total: simulacoes.length, simulacoes });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro inesperado";
    return res.status(500).json({ error: message });
  }
});

apiRouter.post("/simulacoes", async (req: Request, res: Response) => {
  try {
    const auth = getAuthContext(req);
    const body = simulacaoSchema.parse(req.body ?? {});
    const created = await criarSimulacao({ ...body, usuario: auth.usuario });
    return res.status(201).json(created);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro inesperado";
    return res.status(400).json({ error: message });
  }
});

apiRouter.put("/simulacoes/:id", async (req: Request, res: Response) => {
  try {
    const auth = getAuthContext(req);
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "ID invalido." });

    const body = simulacaoSchema.partial().parse(req.body ?? {});
    const updated = await atualizarSimulacao(id, body, auth.perfil === "adm" ? undefined : auth.usuario);
    if (!updated) return res.status(404).json({ error: "Simulacao nao encontrada." });
    return res.status(200).json(updated);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro inesperado";
    return res.status(400).json({ error: message });
  }
});

apiRouter.delete("/simulacoes/:id", async (req: Request, res: Response) => {
  const auth = getAuthContext(req);
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "ID invalido." });
  const deleted = await excluirSimulacao(id, auth.perfil === "adm" ? undefined : auth.usuario);
  if (!deleted) return res.status(404).json({ error: "Simulacao nao encontrada." });
  return res.status(204).send();
});
