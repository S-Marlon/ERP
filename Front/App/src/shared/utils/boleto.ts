// Boleto (linha digitável) para ler/conferir: usado no pedido faturado e na conta do cliente.

/** Linha digitável em blocos (47: 5.5 5.6 5.6 1 14). Outro tamanho volta só com os números. */
export const formatarLinhaDigitavel = (s: string | null | undefined) => {
  const d = String(s || '').replace(/\D/g, '');
  if (d.length !== 47) return d;
  return `${d.slice(0, 5)}.${d.slice(5, 10)} ${d.slice(10, 15)}.${d.slice(15, 21)} ${d.slice(21, 26)}.${d.slice(26, 32)} ${d[32]} ${d.slice(33)}`;
};
