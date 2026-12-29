// Auditoria (sistema_auditoria): quem mudou o quê, com o antes e o depois. Hoje registra o acesso do parceiro de
// consignação (preço, custo, ajuste e contagem dos produtos dele); serve para qualquer área que precise.
// Os textos respeitam o tamanho das colunas (MySQL sem STRICT corta em silêncio).
type Conn = { execute: (sql: string, params?: any[]) => Promise<any> };

/** CADASTRO = item novo; DADOS = nome ou categoria; FOTO = foto principal (acao é varchar(20)). */
export type AcaoAuditoria = 'PRECO' | 'CUSTO' | 'AJUSTE' | 'CONTAGEM' | 'CADASTRO' | 'DADOS' | 'FOTO';

export interface LinhaAuditoria {
  tenant: number; idUsuario: number | null; operador: string; idParceiro: number | null;
  acao: AcaoAuditoria; entidade?: 'ITEM'; idEntidade: number;
  antes: string | number | null; depois: string | number | null; observacao?: string | null;
}

const texto = (v: string | number | null | undefined, max: number) => (v === null || v === undefined ? null : String(v).slice(0, max));

export const registrarAuditoria = async (conn: Conn, linhas: LinhaAuditoria[]) => {
  for (const l of linhas) {
    await conn.execute(
      `INSERT INTO sistema_auditoria (tenant_id, id_usuario, operador, id_parceiro, acao, entidade, id_entidade, antes, depois, observacao)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [l.tenant, l.idUsuario, texto(l.operador, 60) || 'ADM', l.idParceiro, l.acao, l.entidade || 'ITEM', l.idEntidade,
        texto(l.antes, 255), texto(l.depois, 255), texto(l.observacao, 255)]);
  }
};
