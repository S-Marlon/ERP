// Obras de poços › cobrança: as leituras e gravações que a obra também usa (a parcela do sinal acompanha o valor do
// sinal da obra; o início da obra consulta se o sinal foi pago). A parcela é uma conta a receber padrão (parcelasObra.ts).
import { acertoDoSinal, descricaoParcela } from './cobranca';
import { acertarPessoaDasParcelas, lancarParcelaObra, ORIGEM_OBRA, pessoaDaObra } from './parcelasObra';

type Conn = { execute: (sql: string, params?: any[]) => Promise<any> };

export const parcelaDoSinal = async (conn: Conn, idObra: number) => {
  const [[p]]: any = await conn.execute(
    `SELECT * FROM financeiro_contas_receber WHERE origem = '${ORIGEM_OBRA}' AND id_origem = ? AND tipo_origem = 'SINAL' AND status <> 'CANCELADO'
     ORDER BY id_titulo DESC LIMIT 1 FOR UPDATE`, [idObra]);
  return p ? { idParcela: Number(p.id_titulo), valor: Number(p.valor), valorPago: Number(p.valor_pago), status: p.status as 'ABERTO' | 'PAGO' | 'CANCELADO' } : null;
};

/**
 * Deixa a parcela do sinal igual ao sinal da obra (cria, muda o valor ou cancela) e as contas em aberto no nome de quem
 * deve a obra agora. Chamar dentro da transação.
 */
export const acertarSinal = async (conn: Conn, tenant: number, idObra: number, valorSinal: number | null, operador: string) => {
  const a = acertoDoSinal(valorSinal, await parcelaDoSinal(conn, idObra));
  if (a.acao === 'CRIAR') {
    await lancarParcelaObra(conn, tenant, {
      idObra, idPessoa: await pessoaDaObra(conn, tenant, idObra), tipo: 'SINAL', parcela: 1, totalParcelas: 1,
      descricao: descricaoParcela(idObra, 'SINAL', 1, 1), vencimento: null, valor: a.valor, operador,
    });
  } else if (a.acao === 'ATUALIZAR') {
    await conn.execute(`UPDATE financeiro_contas_receber SET valor = ?, status = ?, operador = ? WHERE id_titulo = ?`, [a.valor, a.status, operador, a.idParcela]);
  } else if (a.acao === 'CANCELAR') {
    await conn.execute(`UPDATE financeiro_contas_receber SET status = 'CANCELADO', operador = ? WHERE id_titulo = ?`, [operador, a.idParcela]);
  }
  await acertarPessoaDasParcelas(conn, tenant, idObra);
  return a.acao;
};
