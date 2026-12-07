// Certificado digital A1: o que o sistema ganha com ele (plano de desenvolvimento) e a regra que bloqueia os botões
// enquanto o certificado não existe ou a função ainda não foi feita. A tela é Configurações › Certificado digital;
// os botões usam <ExigeCertificado recurso="...">.

export type AreaRecurso = 'BASE' | 'COMPRAS' | 'SAIDA' | 'CADASTRO' | 'FRETE';
export type Prioridade = 1 | 2 | 3;
export type SituacaoRecurso = 'PLANEJADO' | 'PRONTO';

export interface RecursoCertificado {
  codigo: string;
  titulo: string;
  area: AreaRecurso;
  prioridade: Prioridade;
  situacao: SituacaoRecurso;
  resumo: string;           // o que faz, para o operador
  ganho: string;            // por que vale a pena
  onde: string;             // tela onde vai ficar
  servico: string;          // serviço da SEFAZ usado
  desenvolver: string[];    // o que falta fazer quando tivermos o certificado
  observacao?: string;
}

export const AREAS_RECURSO: Record<AreaRecurso, { rotulo: string; descricao: string }> = {
  BASE: { rotulo: 'Base (vem antes de tudo)', descricao: 'O que precisa existir para as outras funções funcionarem.' },
  COMPRAS: { rotulo: 'Compras e notas de entrada', descricao: 'Notas que os fornecedores emitem contra o CNPJ da loja.' },
  SAIDA: { rotulo: 'Notas de saída', descricao: 'Notas que a loja emite nas vendas.' },
  CADASTRO: { rotulo: 'Cadastros', descricao: 'Conferir dados de clientes e fornecedores na SEFAZ.' },
  FRETE: { rotulo: 'Frete', descricao: 'Conhecimentos de transporte (CT-e) das compras.' },
};

export const PRIORIDADES: Record<Prioridade, { rotulo: string; cor: string }> = {
  1: { rotulo: 'Fazer primeiro', cor: 'red' },
  2: { rotulo: 'Depois', cor: 'gold' },
  3: { rotulo: 'Quando precisar', cor: 'default' },
};

export const RECURSOS_CERTIFICADO = [
  {
    codigo: 'BASE_SEFAZ', titulo: 'Ler o certificado e conversar com a SEFAZ', area: 'BASE', prioridade: 1, situacao: 'PLANEJADO',
    resumo: 'Carregar o arquivo .pfx com a senha, abrir a conexão segura com os serviços da SEFAZ e assinar os XMLs enviados.',
    ganho: 'É a peça que todas as outras funções usam: feita uma vez, cada função nova fica bem menor.',
    onde: 'Backend (não aparece em tela)', servico: 'Conexão com certificado (mTLS) + assinatura XML',
    desenvolver: ['Ler o .pfx do .env e conferir a senha', 'Cliente dos serviços da SEFAZ (endereços por UF, homologação e produção)', 'Assinatura do XML (eventos e notas)', 'Teste em homologação antes de ligar em produção'],
  },
  {
    codigo: 'VALIDADE', titulo: 'Validade e aviso de vencimento do certificado', area: 'BASE', prioridade: 1, situacao: 'PLANEJADO',
    resumo: 'Mostrar de quem é o certificado (CNPJ) e até quando vale, e avisar 30 dias antes de vencer.',
    ganho: 'O A1 vale 1 ano: vencido, tudo que depende dele para de uma vez. O aviso dá tempo de renovar.',
    onde: 'Esta tela e a Central de Notificações', servico: 'Leitura do próprio certificado (sem SEFAZ)',
    desenvolver: ['Ler titular, CNPJ e validade do .pfx', 'Conferir se o CNPJ é o da empresa', 'Notificação 30, 15 e 5 dias antes'],
  },
  {
    codigo: 'XML_PELA_CHAVE', titulo: 'Baixar o XML pela chave (bipar a DANFE)', area: 'COMPRAS', prioridade: 1, situacao: 'PLANEJADO',
    resumo: 'Bipar o código de barras da DANFE (ou digitar a chave) e a nota aparecer na Entrada de NF, sem pedir o XML ao fornecedor.',
    ganho: 'Acaba com o "manda o XML por favor": a nota em papel já basta para dar entrada.',
    onde: 'Compras › Entrada de NF (e Patrimônio)', servico: 'NFeDistribuicaoDFe (consulta por chave)',
    desenvolver: ['Campo para bipar/digitar a chave', 'Ciência da operação automática quando a SEFAZ exigir', 'Abrir o XML baixado no fluxo normal da Entrada de NF'],
    observacao: 'Só vale para notas emitidas contra o CNPJ da loja; notas muito antigas podem não estar mais disponíveis.',
  },
  {
    codigo: 'NOTAS_CONTRA_CNPJ', titulo: 'Notas contra o CNPJ chegam sozinhas', area: 'COMPRAS', prioridade: 1, situacao: 'PLANEJADO',
    resumo: 'O sistema consulta a SEFAZ de tempos em tempos e lista toda nota emitida contra a loja, já com o XML.',
    ganho: 'Ver a nota antes da mercadoria chegar, não perder nenhuma e descobrir nota emitida no CNPJ da loja sem compra.',
    onde: 'Compras › Notas de entrada ("a receber")', servico: 'NFeDistribuicaoDFe (por NSU)',
    desenvolver: ['Guardar o último NSU consultado (tabela nova, via script)', 'Consulta periódica respeitando o limite da SEFAZ', 'Lista "a receber" com resumo da nota e botão de dar entrada'],
  },
  {
    codigo: 'MANIFESTACAO', titulo: 'Manifestar a nota (ciência, confirmação, desconhecimento)', area: 'COMPRAS', prioridade: 1, situacao: 'PLANEJADO',
    resumo: 'Dizer à SEFAZ que a loja recebeu a nota, que não reconhece a compra ou que a operação não aconteceu.',
    ganho: 'Libera o XML completo das notas listadas e protege contra nota emitida indevidamente no CNPJ da loja.',
    onde: 'Compras › Notas de entrada (detalhe da nota)', servico: 'RecepcaoEvento (eventos 210200, 210210, 210220, 210240)',
    desenvolver: ['Botões de manifestação no detalhe da nota', 'Ciência automática ao dar entrada', 'Histórico dos eventos de cada nota'],
  },
  {
    codigo: 'SITUACAO_NOTA', titulo: 'Conferir se a nota de entrada foi cancelada', area: 'COMPRAS', prioridade: 2, situacao: 'PLANEJADO',
    resumo: 'Consultar na SEFAZ a situação de uma nota já lançada (autorizada ou cancelada pelo fornecedor).',
    ganho: 'Evita pagar boleto ou ficar com estoque de uma nota que o fornecedor cancelou depois.',
    onde: 'Compras › Notas de entrada (detalhe da nota)', servico: 'NFeConsultaProtocolo',
    desenvolver: ['Botão "Conferir na SEFAZ" no detalhe', 'Alerta se a nota estiver cancelada e o estoque/pagar ligado a ela'],
  },
  {
    codigo: 'EMISSAO_DIRETA', titulo: 'Emitir NF-e e NFC-e direto na SEFAZ', area: 'SAIDA', prioridade: 2, situacao: 'PLANEJADO',
    resumo: 'Autorizar as notas de venda direto na SEFAZ, sem provedor intermediário, incluindo o cancelamento.',
    ganho: 'Sem mensalidade de provedor. A fila de notas da venda já está pronta: muda só quem transmite.',
    onde: 'Fiscal › Notas de saída (emissor "Direto")', servico: 'NFeAutorizacao / NFeRetAutorizacao / evento de cancelamento',
    desenvolver: ['Montar e assinar o XML da nota a partir da fila existente', 'Transmitir, ler o protocolo e guardar o XML autorizado', 'DANFE/DANFCE gerados pelo sistema', 'Contingência quando a SEFAZ estiver fora'],
    observacao: 'A NFC-e também precisa do CSC (código do contribuinte) cadastrado na SEFAZ. Com provedor contratado, o certificado vai para o provedor.',
  },
  {
    codigo: 'CARTA_CORRECAO', titulo: 'Carta de correção (CC-e)', area: 'SAIDA', prioridade: 3, situacao: 'PLANEJADO',
    resumo: 'Corrigir um erro de texto numa NF-e já autorizada (endereço, dados adicionais...) sem cancelar a nota.',
    ganho: 'Evita cancelar e emitir de novo por um erro pequeno.',
    onde: 'Fiscal › Notas de saída (na nota autorizada)', servico: 'RecepcaoEvento (evento 110110)',
    desenvolver: ['Tela com o texto da correção e as regras do que pode ser corrigido', 'Imprimir a carta junto da nota'],
  },
  {
    codigo: 'INUTILIZAR', titulo: 'Inutilizar numeração pulada', area: 'SAIDA', prioridade: 3, situacao: 'PLANEJADO',
    resumo: 'Avisar a SEFAZ que uma faixa de números de nota não vai ser usada (falha, pulo de numeração).',
    ganho: 'Mantém a numeração em dia, como o fisco exige.',
    onde: 'Fiscal › Notas de saída', servico: 'NFeInutilizacao',
    desenvolver: ['Detectar buracos na numeração', 'Tela de inutilização com justificativa'],
  },
  {
    codigo: 'CONSULTA_CADASTRO', titulo: 'Consultar a Inscrição Estadual na SEFAZ', area: 'CADASTRO', prioridade: 3, situacao: 'PLANEJADO',
    resumo: 'Ao cadastrar um cliente ou fornecedor com CNPJ, buscar a IE e a situação dele na SEFAZ.',
    ganho: 'NF-e para empresa com IE errada é rejeitada: a consulta evita a rejeição.',
    onde: 'Parceiros › Clientes e Fornecedores', servico: 'CadConsultaCadastro',
    desenvolver: ['Botão no campo de IE do cadastro', 'Preencher IE e indicador de contribuinte'],
    observacao: 'Nem todo estado responde a esta consulta.',
  },
  {
    codigo: 'CTE_RECEBIDOS', titulo: 'CT-e de frete das compras', area: 'FRETE', prioridade: 3, situacao: 'PLANEJADO',
    resumo: 'Receber os conhecimentos de transporte emitidos contra a loja e ligar o frete à nota e à transportadora.',
    ganho: 'Custo de frete real por compra e por transportadora (junto com a tela de Transportadoras, hoje "em breve").',
    onde: 'Compras › Notas de entrada e Parceiros › Transportadoras', servico: 'CTeDistribuicaoDFe',
    desenvolver: ['Consulta de CT-e por NSU', 'Ligar o CT-e às notas que ele transportou', 'Cadastro de transportadoras'],
  },
] as const satisfies readonly RecursoCertificado[];

export type CodigoRecurso = typeof RECURSOS_CERTIFICADO[number]['codigo'];

export const recursoPorCodigo = (codigo: CodigoRecurso): RecursoCertificado =>
  RECURSOS_CERTIFICADO.find(r => r.codigo === codigo) as RecursoCertificado;

export const TEXTO_CERTIFICADO_NECESSARIO = 'Certificado digital A1 necessário';

/** null = liberado; senão o motivo do bloqueio para o tooltip do botão. */
export const bloqueioDoRecurso = (codigo: CodigoRecurso, certificadoConfigurado: boolean): { titulo: string; detalhe: string } | null => {
  const r = recursoPorCodigo(codigo);
  if (!r) return { titulo: 'Função indisponível', detalhe: 'Função não encontrada no plano do certificado.' };
  if (!certificadoConfigurado) return { titulo: TEXTO_CERTIFICADO_NECESSARIO, detalhe: `${r.titulo}: precisa do certificado A1 da empresa.` };
  if (r.situacao !== 'PRONTO') return { titulo: 'Em desenvolvimento', detalhe: `${r.titulo}: o certificado já está configurado; esta função ainda vai ser feita.` };
  return null;
};

/** O que já funciona sem certificado (lado esquerdo da comparação na tela). */
export const SEM_CERTIFICADO_FUNCIONA = [
  'Entrada de NF pelo XML que o fornecedor envia (ou entrada sem nota)',
  'DANFE e XML das notas de entrada já lançadas',
  'Vendas, caixa, estoque, financeiro, patrimônio e módulos',
  'Fila de notas de saída e emissão simulada (teste)',
];
