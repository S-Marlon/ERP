// Módulos plugáveis: cada um vive em src/modulos/<area>/<assunto>, usa tabelas modulo_<area>_<assunto>_*
// e só é alcançado por aqui. O núcleo (vendas, estoque, caixa) não importa nada de módulo.
// Para remover um módulo: tirar a pasta e a linha dele em MODULOS (as tabelas podem ficar).
import { NextFunction, Request, Response, Router } from 'express';
import pool from '../infra/db';
import hidraulicaMontagensRoutes from './hidraulica/montagens/montagens.routes';
import transmissaoRolamentosRoutes from './transmissao/rolamentos/rolamentos.routes';
import { iniciarTagsLinha } from './transmissao/rolamentos/tagsLinha';
import hidraulicaPocosRoutes from './hidraulica/pocos/pocos.routes';
import { recebidoDasObrasPorMes } from './hidraulica/pocos/cobranca.controller';
import ecommerceMercadoLivreRoutes from './ecommerce/mercadolivre/mercadolivre.routes';
import { iniciarSincronizacaoAutomatica } from './ecommerce/mercadolivre/sincronizacao';
import logisticaFrotaRoutes from './logistica/frota/frota.routes';
import { tenantDe } from '../infra/requisicao';
import { responderErro } from '../infra/erros';

export interface ModuloRegistrado {
  codigo: string;      // padrão AREA_ASSUNTO (sistema_modulos.codigo)
  nome: string;
  area: string;
  descricao: string;
  rotaBase: string;    // montado em /api/modulos<rotaBase>
  router: Router;
  iniciar?: () => void; // tarefa de fundo do módulo (roda quando o servidor sobe; ela mesma confere se o módulo está ligado)
  /**
   * Receita do módulo que entra no Resultado do Financeiro (linha própria) e aparece separada no Painel (só com o módulo
   * ligado). jaNoReceber = o módulo recebe pelas contas a receber padrão (o Painel já conta nas baixas: só separa o valor).
   */
  financeiro?: { rotulo: string; jaNoReceber?: boolean; recebidoPorMes: (tenant: number, desde: string) => Promise<{ mes: string; valor: number }[]> };
}

export const MODULOS: ModuloRegistrado[] = [
  {
    codigo: 'HIDRAULICA_MONTAGENS',
    nome: 'Montagem de mangueiras',
    area: 'Hidráulica',
    descricao: 'Montagem de mangueiras hidráulicas no PDV, OS com sinal e ficha técnica para refazer igual.',
    rotaBase: '/hidraulica/montagens',
    router: hidraulicaMontagensRoutes,
  },
  {
    codigo: 'TRANSMISSAO_ROLAMENTOS',
    nome: 'Entrada de rolamentos',
    area: 'Transmissão mecânica',
    descricao: 'Lê os rolamentos da nota (tipo, código, vedação, marca), sugere as medidas pelo código e cadastra em lote com 1ª/2ª linha.',
    rotaBase: '/transmissao/rolamentos',
    router: transmissaoRolamentosRoutes,
    iniciar: iniciarTagsLinha, // tags "1ª linha"/"2ª linha" em dia com a linha da marca
  },
  {
    codigo: 'HIDRAULICA_POCOS',
    nome: 'Obras de poços artesianos',
    area: 'Hidráulica',
    descricao: 'Para empresa de poços: obras (perfuração, instalação, manutenção), ficha de cada poço, mapa regional, sinal e cobrança, materiais, agenda e monitoramento remoto. Abre por etapas; o relatório técnico e as impressões já funcionam.',
    rotaBase: '/hidraulica/pocos',
    router: hidraulicaPocosRoutes,
    financeiro: { rotulo: 'Obras de poços (recebido)', jaNoReceber: true, recebidoPorMes: recebidoDasObrasPorMes },
  },
  {
    codigo: 'ECOMMERCE_MERCADOLIVRE',
    nome: 'Mercado Livre',
    area: 'E-commerce',
    descricao: 'Conecta a conta do Mercado Livre pela API: anúncios a partir do catálogo (fotos, categoria, atributos), preço e estoque sincronizados e pedidos que viram venda.',
    rotaBase: '/ecommerce/mercadolivre',
    router: ecommerceMercadoLivreRoutes,
    iniciar: iniciarSincronizacaoAutomatica,
  },
  {
    codigo: 'LOGISTICA_FROTA',
    nome: 'Gestor de frotas',
    area: 'Logística',
    descricao: 'Veículos da loja, abastecimentos (consumo e custo por km), manutenções preventivas, documentos e vencimentos, motoristas e viagens, com o custo indo para o financeiro.',
    rotaBase: '/logistica/frota',
    router: logisticaFrotaRoutes,
  },
];


export const modulosAtivos = async (tenant: number): Promise<Set<string>> => {
  const [rows]: any = await pool.execute(`SELECT codigo FROM sistema_modulos WHERE tenant_id = ? AND ativo = 1`, [tenant]);
  return new Set(rows.map((r: any) => String(r.codigo)));
};

export interface ReceitaDeModulo { codigo: string; chave: string; rotulo: string; jaNoReceber: boolean; porMes: Map<string, number> }

/** Receita dos módulos ligados na empresa, mês a mês (AAAA-MM), desde a data dada. Módulo que falhar fica de fora (com aviso no log). */
export const receitasDosModulos = async (tenant: number, desde: string): Promise<ReceitaDeModulo[]> => {
  const ativos = await modulosAtivos(tenant);
  const lista: ReceitaDeModulo[] = [];
  for (const m of MODULOS) {
    if (!m.financeiro || !ativos.has(m.codigo)) continue;
    try {
      const meses = await m.financeiro.recebidoPorMes(tenant, desde);
      lista.push({ codigo: m.codigo, chave: `mod:${m.codigo}`, rotulo: m.financeiro.rotulo, jaNoReceber: !!m.financeiro.jaNoReceber, porMes: new Map(meses.map(x => [x.mes, x.valor])) });
    } catch (e: any) { console.error(`[módulo ${m.codigo}] receita para o financeiro:`, e?.message || e); }
  }
  return lista;
};

/** Bloqueia as rotas do módulo quando ele está desligado na loja. */
const exigirModulo = (codigo: string) => async (req: Request, res: Response, next: NextFunction) => {
  try {
    if ((await modulosAtivos(tenantDe(req))).has(codigo)) return next();
    return res.status(403).json({ error: 'Módulo desativado nesta loja (Configurações › Módulos).', detalhes: { codigo: 'MODULO_DESATIVADO', modulo: codigo } });
  } catch (error: any) {
    return responderErro(res, error, 'Erro ao verificar o módulo.');
  }
};

const router = Router();

/** GET /api/sistema/modulos — módulos disponíveis e se estão ligados na loja */
router.get('/sistema/modulos', async (req: Request, res: Response) => {
  try {
    const ativos = await modulosAtivos(tenantDe(req));
    return res.json(MODULOS.map(m => ({ codigo: m.codigo, nome: m.nome, area: m.area, descricao: m.descricao, ativo: ativos.has(m.codigo) })));
  } catch (error: any) {
    return responderErro(res, error, 'Erro ao listar os módulos.');
  }
});

/** PUT /api/sistema/modulos/:codigo { ativo } — liga/desliga (os dados do módulo ficam guardados) */
router.put('/sistema/modulos/:codigo', async (req: Request, res: Response) => {
  const codigo = String(req.params.codigo || '').toUpperCase();
  if (!MODULOS.some(m => m.codigo === codigo)) return res.status(404).json({ error: 'Módulo desconhecido.' });
  try {
    await pool.execute(
      `INSERT INTO sistema_modulos (tenant_id, codigo, ativo) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE ativo = VALUES(ativo)`,
      [tenantDe(req), codigo, req.body?.ativo ? 1 : 0]
    );
    return res.json({ success: true, codigo, ativo: Boolean(req.body?.ativo) });
  } catch (error: any) {
    return responderErro(res, error, 'Erro ao salvar o módulo.');
  }
});

for (const m of MODULOS) router.use(`/modulos${m.rotaBase}`, exigirModulo(m.codigo), m.router);

/** Liga as tarefas de fundo dos módulos (chamado uma vez quando o servidor sobe). */
export const iniciarModulos = () => {
  for (const m of MODULOS) {
    try { m.iniciar?.(); } catch (e: any) { console.error(`[módulo ${m.codigo}] não iniciou:`, e?.message || e); }
  }
};

export default router;
