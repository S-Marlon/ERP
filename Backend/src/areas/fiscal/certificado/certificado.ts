// Certificado digital A1 (e-CNPJ, arquivo .pfx): só diz se o backend tem um certificado utilizável. O arquivo e a
// senha ficam no .env (FISCAL_CERTIFICADO_ARQUIVO, FISCAL_CERTIFICADO_SENHA), nunca no banco nem na resposta da API.
// O que cada recurso faz com o certificado está no plano da tela Configurações › Certificado digital.

export type SituacaoCertificado = 'SEM_CERTIFICADO' | 'SEM_SENHA' | 'ARQUIVO_NAO_ENCONTRADO' | 'CONFIGURADO';

export interface EstadoCertificado { situacao: SituacaoCertificado; configurado: boolean; mensagem: string }

export const situacaoCertificado = (env: { arquivo?: string | null; senha?: string | null }, arquivoExiste: (caminho: string) => boolean): EstadoCertificado => {
  const arquivo = String(env.arquivo || '').trim();
  const senha = String(env.senha || '');
  if (!arquivo) return { situacao: 'SEM_CERTIFICADO', configurado: false, mensagem: 'Nenhum certificado A1 configurado no backend.' };
  if (!senha) return { situacao: 'SEM_SENHA', configurado: false, mensagem: 'O arquivo do certificado está informado, mas falta a senha (FISCAL_CERTIFICADO_SENHA no .env).' };
  if (!/\.(pfx|p12)$/i.test(arquivo)) return { situacao: 'ARQUIVO_NAO_ENCONTRADO', configurado: false, mensagem: 'O certificado A1 é um arquivo .pfx (ou .p12): confira FISCAL_CERTIFICADO_ARQUIVO no .env.' };
  if (!arquivoExiste(arquivo)) return { situacao: 'ARQUIVO_NAO_ENCONTRADO', configurado: false, mensagem: 'O arquivo do certificado informado no .env não foi encontrado no servidor.' };
  return { situacao: 'CONFIGURADO', configurado: true, mensagem: 'Certificado A1 configurado no backend.' };
};
