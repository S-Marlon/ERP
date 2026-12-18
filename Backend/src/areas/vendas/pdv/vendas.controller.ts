// Registro, consulta e cancelamento de vendas do PDV no modelo novo.
// Venda -> vendas_pedidos (+itens, +pagamentos); saída de estoque -> estoque_movimentos + estoque_saldos_itens.
import { lerVendaOffline, textoConferir } from './vendaOffline';
import { validarClienteRapido } from './clienteRapido';
import { Request, Response } from 'express';
import pool from '../../../infra/db';
import { calcularCustoMedio } from '../../compras/staging/penteFino';
import { carregarPrecos, clientePorTelefone, gravarClienteRapido, SELECT_ITENS } from './pdv.controller';
import { precosDoGrupo } from '../gruposPreco/gruposPreco.controller';
import { pisoDoGrupo, precoComGrupo } from '../gruposPreco/gruposPreco';
import { calcularLinha, conferirEstoque, ErroVenda, fecharVenda, LinhaPedido, validarPagamentos } from './vendaPdv';
import { carregarCaixaAberto } from '../caixa/caixa.controller';
import { operadorDe } from '../../../infra/requisicao';
import { emitirAutomaticoSeConfigurado } from '../../fiscal/saida/notasSaida.controller';
import { estornoDaVenda } from '../caixa/caixa';
import { cancelarTitulosDaVenda, gravarTitulosDaVenda, planejarPrazo, PrazoDaVenda } from '../../financeiro/receber/receber.controller';
import { ErroReceber } from '../../financeiro/receber/receber';
import { carregarRegras } from '../regras/regrasVenda.controller';
import { avaliarRegras, conferirSenha } from '../regras/regrasVenda';
import { carregarConfigTaxas } from '../taxas/taxas.controller';
import { calcularTaxas, descontoEfetivoPct, liquidoParaRegra, semTaxaNasLinhas, taxaPara } from '../taxas/taxas';
import { recebedorDoPagamento } from '../../estoque/consignacao/consignacao';
import { condicaoDaLinha, lerCondicao, pagamentoMaisCaro } from '../negociacao/condicaoPagamento';
import { reservasPorItem } from '../pedidos/pedidosFaturados.controller';
import { carregarDadosComponentes, saidasDoKitNaVenda } from '../../catalogo/kits/kitsBanco';
import { ErroKit, nomeComTrocas, saidaDosComponentes } from '../../catalogo/kits/kits';
import { escolhasDasLinhas, gravarEscolhasKit, resolverKitsDoPedido } from '../../catalogo/kits/kitsVenda';

import { carregarConsignacaoDaVenda, custoDaLinhaComParceiro, custoProprioNaSaida, estornarParteDaLinha, gravarParteVenda, planejarSaidas } from '../consignacao/consignacaoVendaBanco';
import { precoMinimoParceiro } from '../consignacao/consignacaoVenda';
import { moverParteParceiro } from '../../estoque/consignacao/consignacaoBanco';
import { tenantDe } from '../../../infra/requisicao';
import { f4 } from '../../../infra/numeros';
import { responderErro } from '../../../infra/erros';
import { compararItens, resumoDiferenca, semDiferenca } from './historicoPedido';
import { itensParaHistorico, registrarHistorico } from './historicoPedidoBanco';

const ORIGEM_VENDA = 'VENDA_PDV';
const ORIGEM_CANCELAMENTO = 'CANCELAMENTO_VENDA';


type ConnVenda = { execute: (sql: string, params?: any[]) => Promise<any> };

/** Preço congelado de um orçamento por item+unidade (+ configuração do kit) (venda convertida com "manter o preço"). */
export type PrecosCongelados = Map<string, { precoTabela: number; precoUnitario: number }>;
export const chaveLinha = (idItem: number, idUnidade: number | null | undefined, assinaturaKit = '') =>
  `${idItem}:${idUnidade ?? ''}${assinaturaKit ? `#${assinaturaKit}` : ''}`;

/**
 * Carrega e valida os itens do pedido e calcula cada linha (preço de tabela pela faixa da unidade/quantidade).
 * Usado pela venda, pelo orçamento e pela venda suspensa. Com `idCliente` de um grupo de preço, o preço do grupo
 * vira o preço de tabela das linhas das regras (preço profissional; não conta como desconto).
 */
export const calcularItensDoPedido = async (
  conn: ConnVenda, tenant: number, itens: any[], congelados?: PrecosCongelados, opcoes: { idCliente?: number | null } = {},
) => {
  const pedidos: LinhaPedido[] = itens.map((i: any) => ({
    idItem: Number(i.idItem),
    quantidade: Number(i.quantidade),
    idUnidade: i.idUnidade ? Number(i.idUnidade) : null,
    precoUnitario: i.precoUnitario === undefined || i.precoUnitario === null ? null : Number(i.precoUnitario),
    semAtacado: i.semAtacado === true,
  }));
  if (pedidos.some(p => !Number.isInteger(p.idItem) || p.idItem <= 0)) throw new ErroVenda('Item inválido na venda.');
  // Kit configurável: escolhas do cliente por posição ({ slot, idItem, quantidade })
  const escolhas = itens.map((i: any) => (Array.isArray(i.componentes) ? i.componentes : null));
  const ids = [...new Set(pedidos.map(p => p.idItem))].sort((a, b) => a - b);

  const [rows] = await conn.execute(
    `${SELECT_ITENS} WHERE ic.tenant_id = ? AND ic.id_item IN (${ids.map(() => '?').join(',')})`,
    [tenant, ...ids]
  );
  const itensBanco = new Map((rows as any[]).map(r => [Number(r.id_item), r]));
  const faltando = ids.filter(id => !itensBanco.has(id));
  if (faltando.length > 0) throw new ErroVenda(`Item não encontrado: ${faltando.join(', ')}.`, 404);
  for (const item of itensBanco.values()) {
    if (String(item.status).toUpperCase() !== 'ATIVO') throw new ErroVenda(`"${item.nome_comercial || item.nome_item}" está inativo.`);
    if (!['PRODUTO', 'SERVICO'].includes(String(item.tipo_recurso).toUpperCase())) throw new ErroVenda(`"${item.nome_comercial || item.nome_item}" não é um produto nem serviço de venda.`);
  }

  const precos = await carregarPrecos(conn as any, tenant, [...itensBanco.values()]);
  let kits: Awaited<ReturnType<typeof resolverKitsDoPedido>>;
  try {
    kits = await resolverKitsDoPedido(conn, tenant, pedidos.map((p, i) => ({
      idItem: p.idItem, componentes: escolhas[i], nome: itensBanco.get(p.idItem).nome_comercial || itensBanco.get(p.idItem).nome_item,
    })));
  } catch (e) {
    if (e instanceof ErroKit) throw new ErroVenda(e.message, e.status);
    throw e;
  }
  const comCongelado = new Set<number>();
  const linhas = pedidos.map((p, indice) => {
    const item = itensBanco.get(p.idItem);
    const linha = calcularLinha(p, {
      unidades: precos.unidadesPorItem.get(p.idItem) || [],
      faixas: precos.faixasPorItem.get(p.idItem) || [],
      precoCadastro: item.preco_venda !== null ? Number(item.preco_venda) : null,
    });
    // Kit: preço do kit + diferença das trocas (por kit, convertida para a unidade da linha)
    const kit = kits[indice];
    if (kit) {
      linha.kit = kit;
      if (kit.ajuste) {
        linha.precoTabela = Math.max(0, Math.round((linha.precoTabela + kit.ajuste * linha.fator) * 10000) / 10000);
        if (p.precoUnitario === null || p.precoUnitario === undefined) linha.precoPraticado = linha.precoTabela;
      }
    }
    // Orçamento convertido mantendo o preço: a tabela da linha é a do orçamento (não conta como desconto)
    const congelado = congelados?.get(chaveLinha(linha.idItem, linha.idUnidade, kit?.assinatura));
    if (congelado) {
      comCongelado.add(indice);
      linha.precoTabela = congelado.precoTabela;
      if (p.precoUnitario === null || p.precoUnitario === undefined) linha.precoPraticado = congelado.precoUnitario;
    }
    return linha;
  });
  // Preço profissional: o cliente de um grupo de preço compra os itens das regras pelo preço do grupo
  // (orçamento convertido mantendo o preço fica com o preço combinado)
  if (opcoes.idCliente) {
    const { grupo, porItem, fatorTaxa } = await precosDoGrupo(conn as any, tenant, Number(opcoes.idCliente), ids);
    if (grupo) {
      linhas.forEach((linha, indice) => {
        const daRegra = porItem.get(linha.idItem);
        if (!daRegra || comCongelado.has(indice)) return;
        const novo = precoComGrupo({
          precoTabela: linha.precoTabela, atacado: Boolean(linha.atacado), regra: daRegra.regra,
          piso: pisoDoGrupo(daRegra.custoBase, linha.fator, grupo.markupMinimo, fatorTaxa),
        });
        if (!novo) return;
        const p = pedidos[indice];
        linha.precoSemGrupo = linha.precoTabela;
        linha.precoTabela = novo.preco;
        linha.idGrupoPreco = grupo.idGrupo;
        if (p.precoUnitario === null || p.precoUnitario === undefined) linha.precoPraticado = novo.preco;
      });
    }
  }
  return { ids, itensBanco, linhas };
};

/**
 * POST /api/vendas/pdv/vendas
 * { clienteNome?, idCliente?, observacao?, descontoGeral?, frete? (cobrado do cliente, fora do preço dos itens),
 *   itens: [{ idItem, quantidade, idUnidade?, precoUnitario? }],
 *   pagamentos: [{ forma: DINHEIRO|PIX|DEBITO|CREDITO|PRAZO|TRANSFERENCIA, valor, parcelas?,
 *                  intervaloDias?, primeiroVencimento?, semPrazo? (só PRAZO: gera as parcelas em contas a receber;
 *                  semPrazo = um título sem vencimento, "paga quando puder") }] }
 * pendurado? = "Pendurar" (cliente leva e paga depois): passar do limite de crédito vira `avisos` na resposta, sem recusar.
 * O preço de tabela é recalculado aqui; precoUnitario é o preço praticado (desconto individual).
 * Desconto acima do limite / abaixo do custo: 403 AUTORIZACAO_NECESSARIA até vir
 *   autorizacao: { senha, nome, motivo } (vendas_configuracoes).
 */
export const registrarVenda = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  const { itens, pagamentos, descontoGeral, acrescimoGeral, observacao } = req.body || {};
  // Cliente: o da venda ou, na venda offline, o cliente rápido cadastrado sem conexão (resolvido abaixo)
  let { clienteNome, idCliente } = req.body || {};
  // Orçamento convertido em venda (manterPrecoOrcamento: usa os preços do orçamento se ainda válido)
  const idOrcamento = Number(req.body?.idOrcamento) || null;
  if (!Array.isArray(itens) || itens.length === 0) return res.status(400).json({ error: 'A venda não tem itens.' });

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // Toda venda pertence ao caixa aberto (trava compartilhada: o fechamento espera as vendas em andamento)
    const caixa = await carregarCaixaAberto(connection as any, tenant, 'LOCK IN SHARE MODE');
    if (!caixa) throw new ErroVenda('Abra o caixa antes de vender.', 409, { codigo: 'CAIXA_FECHADO' });

    // Venda feita no modo offline: o código dela já subiu (envio repetido)? devolve a mesma venda, sem gravar de novo
    const offline = lerVendaOffline(req.body);
    const conferir: string[] = [];
    const pendurado = Boolean(req.body?.pendurado);
    const avisos: string[] = [];
    if (offline) {
      const [[ja]]: any = await connection.execute(
        `SELECT id_venda, total_bruto, total_desconto, total_liquido FROM vendas_pedidos WHERE tenant_id = ? AND codigo_offline = ?`, [tenant, offline.codigo]);
      if (ja) {
        await connection.rollback();
        return res.json({ success: true, jaRecebida: true, idVenda: Number(ja.id_venda), totalBruto: Number(ja.total_bruto), totalDesconto: Number(ja.total_desconto),
          totalLiquido: Number(ja.total_liquido), troco: 0, parcelas: [] });
      }
      // Cliente rápido cadastrado sem conexão: o mesmo telefone já cadastrado vira esse cliente; senão grava agora
      if (req.body?.clienteNovo) {
        const c = validarClienteRapido(req.body.clienteNovo);
        const existe = await clientePorTelefone(connection as any, tenant, c.digitos);
        const cli = existe ?? await gravarClienteRapido(connection as any, tenant, c, 'Cadastro rápido no PDV sem conexão (só nome e telefone)');
        idCliente = cli.id;
        clienteNome = cli.nome;
        conferir.push(existe ? `Cliente novo do offline já existia pelo telefone: usou ${cli.nome}` : `Cliente cadastrado sem conexão: ${cli.nome} (completar o cadastro)`);
      }
    }

    // Orçamento de origem: precisa estar em aberto; com "manter o preço" e dentro da validade, congela os preços
    let congelados: PrecosCongelados | undefined;
    let condicaoCombinada: ReturnType<typeof lerCondicao> = null;
    // Orçamento vencido vendido pelos preços dele: vale, mas com a senha de autorização (o preço pode ter subido)
    let motivoOrcamentoVencido: string | null = null;
    if (idOrcamento) {
      const [[orc]]: any = await connection.execute(
        `SELECT id_venda, status, margem_alvo, condicao_forma, condicao_parcelas, condicao_intervalo_dias, condicao_entrada, condicao_desconto_pct,
                validade >= CURDATE() AS valido, DATE_FORMAT(validade, '%d/%m/%Y') AS validade_txt
         FROM vendas_pedidos WHERE id_venda = ? AND tenant_id = ? FOR UPDATE`,
        [idOrcamento, tenant]
      );
      if (!orc || orc.status !== 'ORCAMENTO') throw new ErroVenda('Orçamento não encontrado ou já convertido.', 409);
      if (req.body?.manterPrecoOrcamento) {
        if (!Number(orc.valido)) motivoOrcamentoVencido = `Orçamento ${idOrcamento} venceu em ${orc.validade_txt}: vendido pelos preços dele.`;
        const [linhasOrc]: any = await connection.execute(
          `SELECT id_venda_item, id_item, id_unidade, preco_tabela, preco_unitario FROM vendas_pedidos_itens WHERE id_venda = ? AND tenant_id = ?`,
          [idOrcamento, tenant]
        );
        const escolhasOrc = await escolhasDasLinhas(connection as any, tenant, idOrcamento);
        // Proposta negociada vendida pelos preços combinados: o pagamento é conferido com a condição combinada
        if (orc.margem_alvo !== null) condicaoCombinada = lerCondicao(condicaoDaLinha(orc));
        congelados = new Map(linhasOrc.map((l: any) => [
          chaveLinha(Number(l.id_item), l.id_unidade ? Number(l.id_unidade) : null, escolhasOrc.get(Number(l.id_venda_item))?.assinatura),
          // orçamento negociado: o preço combinado vale como tabela (já foi autorizado na negociação, não é desconto)
          { precoTabela: orc.margem_alvo !== null ? Number(l.preco_unitario) : Number(l.preco_tabela), precoUnitario: Number(l.preco_unitario) }]));
      }
    }

    const { ids, itensBanco, linhas } = await calcularItensDoPedido(connection as any, tenant, itens, congelados, { idCliente: idCliente ? Number(idCliente) : null });
    // Acréscimo: crédito parcelado acima do sem juros (a diferença de taxa repassada ao cliente)
    const venda = fecharVenda(linhas, Number(descontoGeral) || 0, Number(acrescimoGeral) || 0);
    // Frete cobrado do cliente: não mexe no preço dos itens, soma no total (na nota entra como outras despesas)
    const frete = Math.round(Math.max(0, Number(req.body?.frete) || 0) * 100) / 100;
    const totalComFrete = Math.round((venda.totalLiquido + frete) * 100) / 100;
    const pagamentosOk = validarPagamentos(pagamentos, totalComFrete);

    // Kit não tem estoque próprio: a saída é de cada componente (quantidade do kit × quantidade do componente)
    // Componentes vêm da linha (o cliente pode ter trocado a variação ou a quantidade)
    const componentes = await carregarDadosComponentes(connection as any, tenant, venda.linhas.flatMap(l => (l.kit?.componentes || []).map(c => c.idItem)));
    const tipoDe = (idItem: number) => String(itensBanco.get(idItem)?.tipo_recurso ?? componentes.get(idItem)?.tipoRecurso ?? 'PRODUTO').toUpperCase();
    const nomeDe = (idItem: number) => {
      const item = itensBanco.get(idItem);
      return item ? item.nome_comercial || item.nome_item : `${componentes.get(idItem)?.nome || `Item ${idItem}`} (no kit)`;
    };
    // Serviço (ex.: prensagem avulsa) não tem estoque: só produtos travam saldo e geram movimento
    const ehServico = (idItem: number) => tipoDe(idItem) === 'SERVICO';
    const saidasDaLinha = (l: { idItem: number; quantidadeBase: number; kit?: { componentes: Array<{ idItem: number; quantidade: number }> } | null }) => (l.kit
      ? saidaDosComponentes(l.kit.componentes, l.quantidadeBase)
        .filter(c => !ehServico(c.idItem)).map(c => ({ idItem: c.idItem, quantidadeBase: c.quantidade }))
      : ehServico(l.idItem) ? [] : [{ idItem: l.idItem, quantidadeBase: l.quantidadeBase }]);
    const linhasEstoque = venda.linhas.flatMap(saidasDaLinha);
    const idsEstoque = [...new Set(linhasEstoque.map(l => l.idItem))].sort((a, b) => a - b);

    // Trava os saldos (ordem fixa de ids para evitar deadlock)
    const [saldoRows] = idsEstoque.length === 0 ? [[]] : await connection.execute(
      `SELECT id_item, quantidade_atual, custo_medio FROM estoque_saldos_itens
       WHERE tenant_id = ? AND deposito = 'VENDA' AND id_item IN (${idsEstoque.map(() => '?').join(',')}) ORDER BY id_item FOR UPDATE`,
      [tenant, ...idsEstoque]
    );
    const saldos = new Map<number, number>();
    const custos = new Map<number, number>();
    for (const s of saldoRows as any[]) {
      saldos.set(Number(s.id_item), Number(s.quantidade_atual) || 0);
      custos.set(Number(s.id_item), Number(s.custo_medio) || 0);
    }
    const podeSemEstoque = new Map(idsEstoque.map(id => [id, itensBanco.has(id)
      ? Boolean(Number(itensBanco.get(id).pode_vender_sem_estoque))
      : Boolean(componentes.get(id)?.podeVenderSemEstoque)]));
    // O que está reservado para pedidos faturados (ainda não entregues) não pode ser vendido no balcão
    const reservas = idsEstoque.length ? await reservasPorItem(connection as any, tenant) : new Map<number, number>();
    const saldosLivres = new Map(idsEstoque.map(id => [id, Math.round(((saldos.get(id) || 0) - (reservas.get(id) || 0)) * 10000) / 10000]));
    const estoque = conferirEstoque(linhasEstoque as any, saldosLivres, podeSemEstoque);
    // offline: a mercadoria já saiu; o saldo fica negativo e a venda fica para conferir
    if (estoque.faltas.length > 0 && offline) {
      conferir.push(`Estoque ficou negativo: ${estoque.faltas.map(f => `${nomeDe(f.idItem)} (livre ${f.saldo}, venda ${f.saida})`).join('; ')}`);
    } else if (estoque.faltas.length > 0) {
      throw new ErroVenda(
        `Estoque insuficiente: ${estoque.faltas.map(f => {
          const sigla = itensBanco.get(f.idItem)?.sigla_base ?? componentes.get(f.idItem)?.sigla ?? '';
          const reservado = reservas.get(f.idItem) || 0;
          return `${nomeDe(f.idItem)} (livre ${f.saldo} ${sigla}${reservado > 0 ? `, ${reservado} reservado em pedido faturado` : ''}, venda ${f.saida})`;
        }).join('; ')}.`,
        409,
        estoque.faltas
      );
    }

    // Consignação: parte de cada parceiro nos itens (trava); sem parceiro nos itens, nada muda
    const consig = await carregarConsignacaoDaVenda(connection as any, tenant, idsEstoque);

    // A prazo: exige cliente, respeita o crédito e planeja as parcelas (gravadas depois da venda)
    const prazos: PrazoDaVenda[] = (Array.isArray(pagamentos) ? pagamentos : [])
      .filter((p: any) => String(p?.forma || '').toUpperCase() === 'PRAZO')
      .map((p: any) => ({ valor: Number(p.valor), parcelas: p.parcelas, intervaloDias: p.intervaloDias, primeiroVencimento: p.primeiroVencimento, semPrazo: Boolean(p.semPrazo) }));
    const parcelasPrazo = await planejarPrazo(connection as any, tenant, idCliente ? Number(idCliente) : null, String(clienteNome || '').trim(), prazos,
      offline ? { aoPassarDoCredito: aviso => conferir.push(`Fiado: ${aviso}`), dataBase: new Date(offline.feitaEm.replace(' ', 'T')) }
        // Pendurar (cliente leva e paga depois): passar do limite de crédito só avisa, não recusa
        : pendurado ? { aoPassarDoCredito: aviso => avisos.push(aviso), soLimite: true } : {});

    // Adiantamento (sinal): cada pagamento ADIANTAMENTO aponta para um sinal em aberto com saldo suficiente
    const usosAdiantamento: Array<{ indice: number; id: number; valor: number }> = [];
    for (const [indice, p] of pagamentosOk.entries()) {
      if (p.forma !== 'ADIANTAMENTO') continue;
      const idAdiantamento = Number((pagamentos as any[])[indice]?.idAdiantamento);
      if (!idAdiantamento) throw new ErroVenda('Escolha qual adiantamento (sinal) usar no pagamento.');
      const [[ad]]: any = await connection.execute(
        `SELECT id_adiantamento, id_cliente, valor, valor_usado, status FROM vendas_adiantamentos WHERE id_adiantamento = ? AND tenant_id = ? FOR UPDATE`,
        [idAdiantamento, tenant]
      );
      const jaUsadoNestaVenda = usosAdiantamento.filter(u => u.id === idAdiantamento).reduce((a, u) => a + u.valor, 0);
      const saldo = ad ? Number(ad.valor) - Number(ad.valor_usado) - jaUsadoNestaVenda : 0;
      if (!ad || ad.status !== 'ABERTO') throw new ErroVenda(`Adiantamento ${idAdiantamento} não está disponível.`, 409);
      if (ad.id_cliente && idCliente && Number(ad.id_cliente) !== Number(idCliente)) throw new ErroVenda('O adiantamento é de outro cliente.', 409);
      if (p.valor > saldo + 0.004) throw new ErroVenda(`O adiantamento ${idAdiantamento} tem só R$ ${saldo.toFixed(2)} disponível.`, 409);
      usosAdiantamento.push({ indice, id: idAdiantamento, valor: p.valor });
    }

    // Custo base: custo médio do estoque; sem ele, custo gerencial do cadastro. Kit: soma dos componentes.
    const custoItem = (idItem: number) => {
      const medio = custos.get(idItem) || 0;
      return medio > 0 ? medio : Number(itensBanco.get(idItem)?.custo_gerencial ?? componentes.get(idItem)?.custoGerencial) || 0;
    };
    const custoDaLinha = (l: { idItem: number; kit?: { componentes: Array<{ idItem: number; quantidade: number }> } | null }) => (l.kit
      ? l.kit.componentes.reduce((a, c) => a + Math.round(custoItem(c.idItem) * c.quantidade * 10000) / 10000, 0)
      : custoItem(l.idItem));

    // Taxas dos meios de pagamento: gravadas em cada pagamento (margem líquida) e, com o desconto da forma
    // automático, o desconto que a forma permite (PIX/débito) não conta para o limite
    const cfgTaxas = await carregarConfigTaxas(connection as any, tenant);
    // Conta que recebeu cada pagamento: da loja (padrão) ou do parceiro (PIX/maquininha dele). Na conta dele a taxa é dele.
    const recebedores = pagamentosOk.map((p, i) => recebedorDoPagamento(p.forma, (pagamentos as any[])[i]?.idParceiroRecebedor));
    for (const id of new Set(recebedores.filter((x): x is number => x !== null))) {
      const [[parc]]: any = await connection.execute(
        `SELECT ativo FROM estoque_consignacao_parceiros WHERE id_parceiro = ? AND tenant_id = ?`, [id, tenant]);
      if (!parc || !Number(parc.ativo)) throw new ErroVenda('O parceiro escolhido como recebedor do pagamento não está ativo.');
    }
    const taxas = semTaxaNasLinhas(
      calcularTaxas(cfgTaxas, pagamentosOk.map(p => ({ forma: p.forma, valor: p.valor, parcelas: p.parcelas, troco: p.troco }))),
      i => recebedores[i] !== null);
    const percentualEfetivo = cfgTaxas.descontoFormaAutomatico
      ? descontoEfetivoPct(cfgTaxas, venda.totalBruto, liquidoParaRegra(cfgTaxas, pagamentosOk.map(p => ({ forma: p.forma, valor: p.valor, parcelas: p.parcelas, troco: p.troco }))) - frete)
      : undefined;

    // Consignação: de quem sai cada saída (nosso ou do parceiro) e a parte do parceiro: o valor já com desconto, o frete e a
    // taxa rateados pelas linhas, a base (o que entrou de fato), a nossa comissão e o repasse. O custo da parte dele é o repasse.
    const planoSaidas = planejarSaidas(consig, venda.linhas.map(l => ({ totalItem: l.totalItem, kit: !!l.kit, saidas: saidasDaLinha(l) })),
      frete, taxas.totalTaxas, custoItem);
    const custoTotalLinha = (i: number) => custoDaLinhaComParceiro(planoSaidas[i], custoItem) ?? custoDaLinha(venda.linhas[i]) * venda.linhas[i].quantidadeBase;
    const totalCustoVenda = venda.linhas.reduce((a, _l, i) => a + custoTotalLinha(i), 0);

    // Regras de desconto e margem (servidor): acima do limite ou abaixo do custo exige autorização
    const regras = await carregarRegras(connection as any, tenant);
    // Proposta negociada com desconto por pagar na forma (ex.: 10% no PIX), paga nessa forma (ou com o sinal): esse
    // desconto já foi combinado e autorizado na negociação, então não conta para o limite de desconto
    const descontoCombinadoPct = condicaoCombinada?.descontoPct
      && pagamentosOk.every(p => p.forma === condicaoCombinada!.forma || p.forma === 'ADIANTAMENTO')
      ? condicaoCombinada.descontoPct * 100 : 0;
    const nominalPct = venda.totalBruto > 0 ? (venda.totalDesconto / venda.totalBruto) * 100 : 0;
    const percentualParaRegra = descontoCombinadoPct > 0
      ? Math.max(0, Number(((percentualEfetivo ?? nominalPct) - descontoCombinadoPct).toFixed(2)))
      : percentualEfetivo;
    const avaliacao = avaliarRegras(venda.totalBruto, venda.totalDesconto, venda.linhas.map((l, i) => ({
      idItem: l.idItem,
      nome: itensBanco.get(l.idItem).nome_comercial || itensBanco.get(l.idItem).nome_item,
      totalItem: l.totalItem,
      custoTotal: custoTotalLinha(i),
    })), regras, percentualParaRegra);
    if (avaliacao.bloqueio && offline) conferir.push(avaliacao.bloqueio);
    else if (avaliacao.bloqueio) throw new ErroVenda(avaliacao.bloqueio, 409, { codigo: 'ABAIXO_DO_CUSTO' });
    // Proposta negociada: pagamento mais caro para a loja que o combinado (mais taxa ou mais prazo) também pede a senha
    const motivoCondicao = condicaoCombinada
      ? pagamentoMaisCaro((f, n) => taxaPara(cfgTaxas.taxas, f, n), condicaoCombinada, totalComFrete, pagamentosOk.map((p, i) => ({
        forma: p.forma, valor: Math.round((p.valor - p.troco) * 100) / 100, parcelas: p.parcelas,
        intervaloDias: Number((pagamentos as any[])[i]?.intervaloDias) || 30, semPrazo: Boolean((pagamentos as any[])[i]?.semPrazo),
      })))
      : null;
    if (motivoCondicao) { avaliacao.motivos.push(motivoCondicao); avaliacao.exigeAutorizacao = true; }
    if (motivoOrcamentoVencido) { avaliacao.motivos.push(motivoOrcamentoVencido); avaliacao.exigeAutorizacao = true; }
    // Consignação: abaixo do preço mínimo do parceiro (custo dele com a margem mínima) também pede a senha
    for (const plano of planoSaidas) for (const s of plano) for (const p of s.partesParceiro) {
      const minimo = precoMinimoParceiro(p.custoUnitario, p.margemMinima);
      const precoBase = p.parte.quantidade > 0 ? p.parte.valorVenda / p.parte.quantidade : 0;
      if (minimo !== null && precoBase + 0.0001 < minimo) {
        avaliacao.motivos.push(`${nomeDe(s.idItem)}: abaixo do preço mínimo de ${p.nomeParceiro} (R$ ${minimo.toFixed(2).replace('.', ',')} por unidade).`);
        avaliacao.exigeAutorizacao = true;
      }
    }
    let autorizadoPor: string | null = null;
    let motivoAutorizacao: string | null = null;
    // offline não dá para conferir a senha: a venda sobe e o motivo fica para conferir
    if (avaliacao.exigeAutorizacao && offline) conferir.push(`Sem autorização (offline): ${avaliacao.motivos.join(' ')}`);
    else if (avaliacao.exigeAutorizacao) {
      const aut = req.body?.autorizacao;
      const detalhes = { codigo: 'AUTORIZACAO_NECESSARIA', motivos: avaliacao.motivos, percentualDesconto: avaliacao.percentualDesconto, temSenha: Boolean(regras.senhaHash) };
      if (!regras.senhaHash) {
        throw new ErroVenda(`${avaliacao.motivos.join(' ')} Nenhuma senha de autorização definida: configure em Vendas › Regras de venda.`, 403, detalhes);
      }
      if (!aut) throw new ErroVenda(`Autorização necessária: ${avaliacao.motivos.join(' ')}`, 403, detalhes);
      if (!conferirSenha(String(aut.senha || ''), regras.senhaHash)) throw new ErroVenda('Senha de autorização incorreta.', 403, { ...detalhes, senhaIncorreta: true });
      autorizadoPor = String(aut.nome || '').trim().slice(0, 60);
      motivoAutorizacao = String(aut.motivo || '').trim().slice(0, 255);
      if (!autorizadoPor || !motivoAutorizacao) throw new ErroVenda('Informe quem autorizou e o motivo.', 403, detalhes);
    }

    const [cab] = await connection.execute(
      `INSERT INTO vendas_pedidos
         (tenant_id, origem, codigo_offline, feita_em, conferir_offline, status, id_caixa, operador, autorizado_por, motivo_autorizacao, id_cliente, cliente_nome, total_bruto, total_desconto, total_liquido, total_custo, total_taxas, observacao)
       VALUES (?, 'PDV', ?, ?, ?, 'CONCLUIDA', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        tenant, offline?.codigo ?? null, offline?.feitaEm ?? null, textoConferir(conferir), caixa.id_caixa, operadorDe(req), autorizadoPor, motivoAutorizacao, idCliente ? Number(idCliente) : null, String(clienteNome || '').trim().slice(0, 150) || 'CONSUMIDOR',
        f4(venda.totalBruto), f4(venda.totalDesconto), f4(totalComFrete), f4(totalCustoVenda), f4(taxas.totalTaxas),
        String(observacao || '').trim().slice(0, 255) || null,
      ]
    );
    const idVenda = Number((cab as any).insertId);
    if (frete > 0) {
      await connection.execute(`UPDATE vendas_pedidos SET total_frete = ? WHERE id_venda = ?`, [f4(frete), idVenda]);
    }
    if (idOrcamento) {
      await connection.execute(`UPDATE vendas_pedidos SET id_orcamento = ? WHERE id_venda = ?`, [idOrcamento, idVenda]);
      await connection.execute(`UPDATE vendas_pedidos SET status = 'CONVERTIDO' WHERE id_venda = ? AND tenant_id = ?`, [idOrcamento, tenant]);
    }

    for (const [i, l] of venda.linhas.entries()) {
      const item = itensBanco.get(l.idItem);
      const custoLinha = custoTotalLinha(i);
      const custo = l.quantidadeBase > 0 ? custoLinha / l.quantidadeBase : 0;
      const [ins] = await connection.execute(
        `INSERT INTO vendas_pedidos_itens
           (tenant_id, id_venda, id_item, sku_snapshot, nome_snapshot, id_unidade, unidade_sigla, fator_conversao,
            quantidade, quantidade_base, preco_tabela, preco_unitario, desconto_valor, total_item, custo_unitario_base, custo_total,
            id_grupo_preco, preco_sem_grupo)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          tenant, idVenda, l.idItem, item.sku_customizado || item.sku_core, nomeComTrocas(item.nome_comercial || item.nome_item, l.kit),
          l.idUnidade, l.sigla, Number(l.fator).toFixed(6), f4(l.quantidade), f4(l.quantidadeBase),
          f4(l.precoTabela), f4(l.precoUnitarioFinal), f4(l.descontoValor), f4(l.totalItem),
          f4(custo), f4(custoLinha),
          l.idGrupoPreco ?? null, l.precoSemGrupo !== undefined && l.precoSemGrupo !== null ? f4(l.precoSemGrupo) : null,
        ]
      );
      const idVendaItem = Number((ins as any).insertId);
      await gravarEscolhasKit(connection as any, tenant, idVenda, idVendaItem, l.kit ?? null);

      // Item comum: sai ele mesmo; kit: sai cada componente, ligado a esta linha (id_origem_item).
      // Consignação: um movimento por dono (nosso e/ou do parceiro); a parte do parceiro baixa e a comissão fica gravada.
      for (const s of planoSaidas[i]) {
        const doKit = s.idItem !== l.idItem;
        for (const d of s.divisao) {
          const custoSaida = d.idParceiro !== null ? consig!.custos.get(`${s.idItem}:${d.idParceiro}`) || 0 : custoItem(s.idItem);
          const saldoAnterior = saldos.get(s.idItem) || 0;
          const saldoPosterior = saldoAnterior - d.quantidade;
          saldos.set(s.idItem, saldoPosterior);
          const fracao = s.quantidadeBase > 0 ? d.quantidade / s.quantidadeBase : 1;
          await connection.execute(
            `INSERT INTO estoque_movimentos
               (tenant_id, id_item, deposito, id_parceiro, tipo_movimento, origem, id_origem, id_origem_item, documento_origem, tipo_recurso,
                quantidade, quantidade_documento, unidade_documento, fator_conversao,
                custo_unitario, custo_total, saldo_anterior, saldo_posterior, observacao)
             VALUES (?, ?, 'VENDA', ?, 'SAIDA', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              tenant, s.idItem, d.idParceiro, ORIGEM_VENDA, idVenda, idVendaItem, `VENDA ${idVenda}`, tipoDe(s.idItem),
              f4(d.quantidade), f4(doKit ? d.quantidade : l.quantidade * fracao), doKit ? componentes.get(s.idItem)?.sigla || null : l.sigla,
              doKit ? '1.000000' : Number(l.fator).toFixed(6),
              f4(custoSaida), f4(custoSaida * d.quantidade), f4(saldoAnterior), f4(saldoPosterior),
              (doKit ? `Venda PDV ${idVenda} (kit ${item.sku_customizado || item.sku_core})` : `Venda PDV ${idVenda}`)
                + (d.idParceiro !== null ? ` · de ${consig!.parceiros.get(d.idParceiro)?.nome}` : ''),
            ]
          );
          if (d.idParceiro !== null) await moverParteParceiro(connection as any, tenant, d.idParceiro, s.idItem, -d.quantidade);
        }
        for (const p of s.partesParceiro) {
          await gravarParteVenda(connection as any, tenant, {
            idParceiro: p.idParceiro, idVenda, idVendaItem, idItem: s.idItem, tipo: 'VENDA', origem: ORIGEM_VENDA, parte: p.parte, operador: operadorDe(req),
          });
        }
      }
    }

    // Saldo final por item (custo médio não muda na saída)
    for (const id of estoque.saidaPorItem.keys()) {
      await connection.execute(
        `INSERT INTO estoque_saldos_itens (tenant_id, id_item, deposito, quantidade_atual, custo_medio)
         VALUES (?, ?, 'VENDA', ?, ?)
         ON DUPLICATE KEY UPDATE quantidade_atual = VALUES(quantidade_atual)`,
        [tenant, id, f4(saldos.get(id) || 0), f4(custos.get(id) || 0)]
      );
    }

    for (const [indice, p] of taxas.linhas.entries()) {
      const uso = usosAdiantamento.find(u => u.indice === indice);
      await connection.execute(
        `INSERT INTO vendas_pedidos_pagamentos (tenant_id, id_venda, forma, valor, parcelas, troco, taxa_percentual, taxa_valor, id_adiantamento, id_parceiro_recebedor)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [tenant, idVenda, p.forma, f4(p.valor), p.parcelas, f4(p.troco), f4(p.taxaPercentual), f4(p.taxaValor), uso ? uso.id : null, recebedores[indice]]
      );
    }
    for (const u of usosAdiantamento) {
      await connection.execute(
        `UPDATE vendas_adiantamentos SET valor_usado = valor_usado + ?,
                status = CASE WHEN valor_usado + ? >= valor - 0.004 THEN 'USADO' ELSE 'ABERTO' END
         WHERE id_adiantamento = ?`,
        [f4(u.valor), f4(u.valor), u.id]
      );
    }

    if (parcelasPrazo.length > 0) {
      await gravarTitulosDaVenda(connection as any, tenant, idVenda, Number(idCliente), parcelasPrazo, operadorDe(req));
    }

    // Linha do tempo do orçamento: virou a venda (com o que mudou entre o orçado e o vendido)
    if (idOrcamento) {
      const [[orcTotal]]: any = await connection.execute(`SELECT total_liquido FROM vendas_pedidos WHERE id_venda = ?`, [idOrcamento]);
      const diferenca = compararItens(await itensParaHistorico(connection, tenant, idOrcamento), await itensParaHistorico(connection, tenant, idVenda));
      const usouSinal = usosAdiantamento.reduce((a, u) => a + u.valor, 0);
      await registrarHistorico(connection, tenant, idOrcamento, {
        evento: 'VENDIDO',
        descricao: [`Virou a venda Nº ${idVenda} no PDV`, req.body?.manterPrecoOrcamento ? 'preços do orçamento' : 'preços atuais',
          semDiferenca(diferenca) ? 'itens iguais ao orçado' : resumoDiferenca(diferenca),
          usouSinal > 0 ? `sinal usado R$ ${usouSinal.toFixed(2).replace('.', ',')}` : ''].filter(Boolean).join(' · '),
        totalAntes: Number(orcTotal?.total_liquido) || 0, totalDepois: totalComFrete,
        detalhe: semDiferenca(diferenca) ? null : diferenca, idReferencia: idVenda, operador: operadorDe(req),
      });
    }

    await connection.commit();
    // Nota fiscal no modo automático (no modo fila a venda espera a aprovação do dia)
    void emitirAutomaticoSeConfigurado(tenant, idVenda, operadorDe(req));
    return res.status(201).json({
      success: true,
      idVenda,
      ...(offline ? { conferir: textoConferir(conferir) } : {}),
      ...(avisos.length ? { avisos } : {}),
      parcelas: parcelasPrazo,
      totalBruto: venda.totalBruto,
      totalDesconto: venda.totalDesconto,
      totalLiquido: totalComFrete,
      frete,
      totalTaxas: taxas.totalTaxas,
      troco: pagamentosOk.reduce((a, p) => a + p.troco, 0),
    });
  } catch (error: any) {
    await connection.rollback().catch(() => undefined);
    return responderErro(res, error, 'Erro ao registrar a venda.');
  } finally {
    connection.release();
  }
};

/**
 * POST /api/vendas/pdv/vendas/:idVenda/cancelar { motivo }
 * Devolve o estoque (entrada com o custo registrado na venda) e marca a venda como CANCELADA.
 */
export const cancelarVenda = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  const idVenda = Number(req.params.idVenda);
  const motivo = String(req.body?.motivo || '').trim();
  if (!motivo) return res.status(400).json({ error: 'Informe o motivo do cancelamento.' });

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [[venda]]: any = await connection.execute(
      `SELECT id_venda, status, origem, id_caixa, total_devolvido FROM vendas_pedidos WHERE id_venda = ? AND tenant_id = ? FOR UPDATE`,
      [idVenda, tenant]
    );
    if (!venda) throw new ErroVenda('Venda não encontrada.', 404);
    if (venda.origem === 'ERP') throw new ErroVenda('Este é um pedido faturado: cancele em Vendas › Pedidos faturados.', 409);
    if (venda.status !== 'CONCLUIDA') throw new ErroVenda(`A venda já está ${String(venda.status).toLowerCase()}.`, 409);
    if (Number(venda.total_devolvido) > 0) throw new ErroVenda('Esta venda já teve devolução: devolva o restante pela devolução (não dá para cancelar).', 409);
    // Nota autorizada precisa ser cancelada antes (Notas fiscais); a que ainda está na fila sai dela
    const [[nota]]: any = await connection.execute(
      `SELECT status FROM fiscal_documentos WHERE id_venda = ? AND status IN ('AUTORIZADA', 'PROCESSANDO') LIMIT 1`, [idVenda]
    );
    if (nota) throw new ErroVenda(nota.status === 'AUTORIZADA'
      ? 'Esta venda tem nota fiscal autorizada: cancele a nota em Vendas › Notas fiscais antes de cancelar a venda.'
      : 'A nota fiscal desta venda está sendo emitida: aguarde e tente de novo.', 409);
    await connection.execute(
      `UPDATE fiscal_documentos SET status = 'DISPENSADA', motivo_status = 'Venda cancelada' WHERE id_venda = ? AND status IN ('AGUARDANDO', 'REJEITADA')`, [idVenda]
    );

    // A prazo: parcelas sem recebimento são canceladas (com recebimento, pede o estorno antes)
    await cancelarTitulosDaVenda(connection as any, tenant, idVenda);

    // Venda do caixa aberto: basta sair da soma. De outro caixa (já fechado): o dinheiro sai do caixa aberto.
    // Venda sem caixa (ex.: Mercado Livre: o dinheiro entra pelo canal) não mexe no caixa.
    const caixaAberto = await carregarCaixaAberto(connection as any, tenant, 'LOCK IN SHARE MODE');
    const mesmoCaixa = caixaAberto && venda.id_caixa && Number(venda.id_caixa) === Number(caixaAberto.id_caixa);
    if (venda.id_caixa && !mesmoCaixa) {
      const [pags]: any = await connection.execute(
        // o que entrou na conta do parceiro não passou pelo nosso caixa: quem devolve ao cliente é ele
        `SELECT forma, valor, troco FROM vendas_pedidos_pagamentos WHERE id_venda = ? AND tenant_id = ? AND id_parceiro_recebedor IS NULL`, [idVenda, tenant]
      );
      const estornos = estornoDaVenda(pags.map((p: any) => ({ forma: p.forma, valor: Number(p.valor), troco: Number(p.troco) })));
      if (estornos.length > 0 && !caixaAberto) {
        throw new ErroVenda('Esta venda é de um caixa já fechado: abra o caixa para devolver o valor ao cliente.', 409, { codigo: 'CAIXA_FECHADO' });
      }
      for (const e of estornos) {
        await connection.execute(
          `INSERT INTO vendas_caixas_movimentos (tenant_id, id_caixa, tipo, forma, valor, id_origem, motivo, operador)
           VALUES (?, ?, 'ESTORNO_VENDA', ?, ?, ?, ?, ?)`,
          [tenant, caixaAberto.id_caixa, e.forma, f4(e.valor), idVenda, `Cancelamento da venda ${idVenda}: ${motivo}`.slice(0, 255), operadorDe(req)]
        );
      }
    }

    const [itens]: any = await connection.execute(
      `SELECT vi.id_venda_item, vi.id_item, vi.quantidade, vi.quantidade_base, vi.unidade_sigla, vi.fator_conversao,
              vi.custo_unitario_base, ic.tipo_recurso
       FROM vendas_pedidos_itens vi
       INNER JOIN itens_core ic ON ic.id_item = vi.id_item
       WHERE vi.id_venda = ? AND vi.tenant_id = ? ORDER BY vi.id_item`,
      [idVenda, tenant]
    );

    // Adiantamentos usados na venda voltam a ficar disponíveis (o dinheiro continua no sinal)
    const [usados]: any = await connection.execute(
      `SELECT id_adiantamento, valor FROM vendas_pedidos_pagamentos WHERE id_venda = ? AND tenant_id = ? AND id_adiantamento IS NOT NULL`,
      [idVenda, tenant]
    );
    for (const u of usados) {
      await connection.execute(
        `UPDATE vendas_adiantamentos SET valor_usado = GREATEST(0, valor_usado - ?), status = 'ABERTO' WHERE id_adiantamento = ?`,
        [f4(Number(u.valor)), u.id_adiantamento]
      );
    }

    // Entradas de volta: o próprio item ou, no kit, o que saiu de cada componente nesta venda
    const entradas: Array<{ idItem: number; idVendaItem: number; tipoRecurso: string; qtd: number; qtdDocumento: number; sigla: string | null; fator: number; custo: number }> = [];
    for (const it of itens) {
      if (String(it.tipo_recurso).toUpperCase() === 'SERVICO') continue;
      const doKit = await saidasDoKitNaVenda(connection as any, tenant, idVenda, Number(it.id_venda_item), Number(it.id_item));
      if (doKit) {
        for (const s of doKit) {
          entradas.push({ idItem: s.idItem, idVendaItem: Number(it.id_venda_item), tipoRecurso: s.tipoRecurso, qtd: s.quantidade, qtdDocumento: s.quantidade, sigla: s.sigla, fator: 1, custo: s.custo });
        }
        continue;
      }
      entradas.push({
        idItem: Number(it.id_item), idVendaItem: Number(it.id_venda_item), tipoRecurso: it.tipo_recurso || 'PRODUTO',
        qtd: Number(it.quantidade_base), qtdDocumento: Number(it.quantidade), sigla: it.unidade_sigla,
        fator: Number(it.fator_conversao), custo: Number(it.custo_unitario_base) || 0,
      });
    }
    entradas.sort((a, b) => a.idItem - b.idItem);

    for (const e of entradas) {
      // Consignação: o que era do parceiro volta para ele (comissão e repasse estornados); o resto volta como nosso,
      // pelo custo que a nossa parte teve na saída
      const doParceiro = await estornarParteDaLinha(connection as any, tenant, {
        idVenda, idVendaItem: e.idVendaItem, idItem: e.idItem, quantidadeVolta: e.qtd, voltaEstoque: true,
        tipo: 'CANCELAMENTO', origem: ORIGEM_CANCELAMENTO, idOrigem: idVenda, operador: operadorDe(req),
      });
      const qParceiros = doParceiro.reduce((a, p) => a + p.quantidade, 0);
      const custoNosso = qParceiros > 0
        ? (await custoProprioNaSaida(connection as any, tenant, [ORIGEM_VENDA], idVenda, e.idVendaItem, e.idItem)) ?? e.custo
        : e.custo;
      const pedacos = [
        ...doParceiro.map(p => ({ idParceiro: p.idParceiro as number | null, qtd: p.quantidade, custo: p.custoUnitario })),
        ...(e.qtd - qParceiros > 0.00005 ? [{ idParceiro: null as number | null, qtd: Math.round((e.qtd - qParceiros) * 10000) / 10000, custo: custoNosso }] : []),
      ];
      for (const pd of pedacos) {
        const qtd = pd.qtd;
        const custo = pd.custo;
        const [[saldo]]: any = await connection.execute(
          `SELECT quantidade_atual, custo_medio FROM estoque_saldos_itens WHERE tenant_id = ? AND id_item = ? AND deposito = 'VENDA' FOR UPDATE`,
          [tenant, e.idItem]
        );
        const saldoAnterior = Number(saldo?.quantidade_atual) || 0;
        const custoMedioAnterior = Number(saldo?.custo_medio) || 0;
        const saldoPosterior = saldoAnterior + qtd;
        // a parte do parceiro não mexe no nosso custo médio
        const custoMedio = pd.idParceiro === null && custo > 0 ? calcularCustoMedio(saldoAnterior, custoMedioAnterior, qtd, custo) : custoMedioAnterior;

        await connection.execute(
          `INSERT INTO estoque_movimentos
             (tenant_id, id_item, deposito, id_parceiro, tipo_movimento, origem, id_origem, id_origem_item, documento_origem, tipo_recurso,
              quantidade, quantidade_documento, unidade_documento, fator_conversao,
              custo_unitario, custo_total, saldo_anterior, saldo_posterior, observacao)
           VALUES (?, ?, 'VENDA', ?, 'ENTRADA', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            tenant, e.idItem, pd.idParceiro, ORIGEM_CANCELAMENTO, idVenda, e.idVendaItem, `VENDA ${idVenda}`, e.tipoRecurso,
            f4(qtd), f4(e.qtd > 0 ? e.qtdDocumento * (qtd / e.qtd) : qtd), e.sigla, Number(e.fator).toFixed(6),
            f4(custo), f4(custo * qtd), f4(saldoAnterior), f4(saldoPosterior),
            `Cancelamento da venda ${idVenda}: ${motivo}`.slice(0, 255),
          ]
        );
        await connection.execute(
          `INSERT INTO estoque_saldos_itens (tenant_id, id_item, deposito, quantidade_atual, custo_medio)
           VALUES (?, ?, 'VENDA', ?, ?)
           ON DUPLICATE KEY UPDATE quantidade_atual = VALUES(quantidade_atual), custo_medio = VALUES(custo_medio)`,
          [tenant, e.idItem, f4(saldoPosterior), f4(custoMedio)]
        );
      }
    }

    await connection.execute(
      `UPDATE vendas_pedidos SET status = 'CANCELADA', cancelado_em = NOW(), motivo_cancelamento = ? WHERE id_venda = ? AND tenant_id = ?`,
      [motivo.slice(0, 255), idVenda, tenant]
    );
    await connection.commit();
    return res.json({ success: true });
  } catch (error: any) {
    await connection.rollback().catch(() => undefined);
    return responderErro(res, error, 'Erro ao cancelar a venda.');
  } finally {
    connection.release();
  }
};

// GET /api/vendas/pdv/vendas?data=AAAA-MM-DD (padrão: hoje)
export const listarVendas = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  try {
    const data = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.data || '')) ? String(req.query.data) : null;
    const [rows] = await pool.execute(
      `SELECT v.id_venda, v.status, v.cliente_nome, v.operador, v.id_caixa, v.total_taxas, v.total_devolvido, v.total_bruto, v.total_desconto, v.total_liquido, v.total_custo,
              v.created_at, v.cancelado_em, v.motivo_cancelamento,
              (SELECT COUNT(*) FROM vendas_pedidos_itens i WHERE i.id_venda = v.id_venda) AS qtd_itens,
              (SELECT GROUP_CONCAT(DISTINCT p.forma) FROM vendas_pedidos_pagamentos p WHERE p.id_venda = v.id_venda) AS formas
       FROM vendas_pedidos v
       WHERE v.tenant_id = ? AND v.status IN ('CONCLUIDA', 'CANCELADA') AND v.origem <> 'ERP' AND DATE(v.created_at) = COALESCE(?, CURDATE())
       ORDER BY v.id_venda DESC`,
      [tenant, data]
    );
    return res.json((rows as any[]).map(r => ({
      idVenda: Number(r.id_venda),
      status: r.status,
      clienteNome: r.cliente_nome,
      operador: r.operador,
      idCaixa: r.id_caixa ? Number(r.id_caixa) : null,
      totalBruto: Number(r.total_bruto),
      totalDesconto: Number(r.total_desconto),
      totalLiquido: Number(r.total_liquido),
      totalCusto: Number(r.total_custo),
      totalTaxas: Number(r.total_taxas) || 0,
      totalDevolvido: Number(r.total_devolvido) || 0,
      qtdItens: Number(r.qtd_itens),
      formas: r.formas ? String(r.formas).split(',') : [],
      criadoEm: r.created_at,
      canceladoEm: r.cancelado_em,
      motivoCancelamento: r.motivo_cancelamento,
    })));
  } catch (error: any) {
    return responderErro(res, error, 'Erro ao listar vendas.');
  }
};

// GET /api/vendas/pdv/vendas/:idVenda
export const detalheVenda = async (req: Request, res: Response) => {
  const tenant = tenantDe(req);
  try {
    const idVenda = Number(req.params.idVenda);
    const [[venda]]: any = await pool.execute(`SELECT * FROM vendas_pedidos WHERE id_venda = ? AND tenant_id = ?`, [idVenda, tenant]);
    if (!venda) return res.status(404).json({ error: 'Venda não encontrada.' });
    // linha tirada num ajuste da venda fica com quantidade 0 (histórico): não aparece na impressão
    const [itens] = await pool.execute(`SELECT * FROM vendas_pedidos_itens WHERE id_venda = ? AND tenant_id = ? AND quantidade > 0 ORDER BY id_venda_item`, [idVenda, tenant]);
    const [pagamentos] = await pool.execute(`SELECT * FROM vendas_pedidos_pagamentos WHERE id_venda = ? AND tenant_id = ? ORDER BY id_pagamento`, [idVenda, tenant]);
    return res.json({ ...venda, itens, pagamentos });
  } catch (error: any) {
    return responderErro(res, error, 'Erro ao carregar a venda.');
  }
};
