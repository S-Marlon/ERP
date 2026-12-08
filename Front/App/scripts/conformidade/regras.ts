// Conformidade das telas: as regras do padrão do sistema que dá para detectar no código (o checklist completo, com as
// regras que só se conferem olhando, está em docs/conformidade/regras.md). Cada regra recebe o texto do arquivo e
// devolve as linhas fora do padrão. Exceções por tela ficam em docs/conformidade/excecoes.json.

export interface Ocorrencia { linha: number; trecho: string }
export interface Regra {
  codigo: string;
  titulo: string;
  porque: string;
  comoCorrigir: string;
  detectar: (texto: string, arquivo: string) => Ocorrencia[];
}

/** Linhas que casam com o padrão (uma ocorrência por linha). */
const porLinha = (padrao: RegExp) => (texto: string): Ocorrencia[] =>
  texto.split(/\r?\n/).flatMap((l, i) => (padrao.test(l) ? [{ linha: i + 1, trecho: l.trim().slice(0, 140) }] : []));

/** Primeira linha que casa (para regras que olham o arquivo inteiro). */
const primeira = (texto: string, padrao: RegExp): Ocorrencia[] => porLinha(padrao)(texto).slice(0, 1);

export const REGRAS: Regra[] = [
  {
    codigo: 'ARQUIVO_ARRASTAR',
    titulo: 'Envio de arquivo aceita arrastar e soltar',
    porque: 'O operador arrasta o arquivo do Windows direto para a tela; procurar o arquivo pelo botão é mais lento.',
    comoCorrigir: 'Usar Upload.Dragger (antd) ou uma área de soltar como a fila/SoltarXml da Entrada de NF.',
    detectar: t => (/<Upload\b|type=["']file["']/.test(t) && !/Dragger|SoltarXml|onDrop|dragover|ondrop/i.test(t)
      ? primeira(t, /<Upload\b|type=["']file["']/) : []),
  },
  {
    codigo: 'CAMPO_DO_KIT',
    titulo: 'Número, dinheiro e quantidade com o kit de formulários',
    porque: 'O kit aceita vírgula decimal e colar "1.234,56"; InputNumber puro confunde ponto e vírgula.',
    comoCorrigir: 'Trocar InputNumber por CampoDinheiro, CampoQuantidade, CampoPercentual ou CampoNumero (shared/formularios).',
    detectar: porLinha(/<InputNumber\b/),
  },
  {
    codigo: 'ANTD6',
    titulo: 'Propriedades do antd 6 (sem as antigas)',
    porque: 'As propriedades antigas geram aviso no console e vão sumir; o guia do projeto pede as do antd 6.',
    comoCorrigir: 'destroyOnClose → destroyOnHidden · Card bordered={false} → variant="borderless" · Divider orientation → titlePlacement · '
      + 'bodyStyle/headStyle → styles={{ body, header }} · dropdownMatchSelectWidth → popupMatchSelectWidth · Breadcrumb.Item → items · Tabs.TabPane → items.',
    detectar: porLinha(/destroyOnClose|<Card\b[^>]*\bbordered=|<Divider\b[^>]*orientation=["'](left|right|center)|\bbodyStyle=|\bheadStyle=|dropdownMatchSelectWidth|Breadcrumb\.Item|Tabs\.TabPane|<TabPane\b/),
  },
  {
    codigo: 'ICONE_COM_DICA',
    titulo: 'Botão só com ícone tem dica (Tooltip)',
    porque: 'Ícone sozinho não diz o que faz: o operador clica para descobrir (ou não clica).',
    comoCorrigir: 'Envolver em <Tooltip title="O que faz"> (ou Popconfirm com título, quando confirma algo).',
    detectar: t => {
      const l = t.split(/\r?\n/);
      return l.flatMap((x, i) => {
        const s = x.replace(/<\w+(Outlined|Filled|TwoTone)\b[^>]*\/>/g, 'ICONE');
        const perto = (l[i - 1] || '') + (l[i - 2] || '') + x;
        return /<Button\b[^>]*\bicon=\{ICONE\}[^>]*\/>/.test(s) && !/aria-label/.test(s) && !/<Tooltip|title=/.test(perto)
          ? [{ linha: i + 1, trecho: x.trim().slice(0, 140) }] : [];
      });
    },
  },
  {
    codigo: 'NAVEGAR_SEM_RECARREGAR',
    titulo: 'Links internos sem recarregar a página',
    porque: 'href="/rota" ou window.location recarregam o sistema inteiro (perde o estado, a fila, o caixa aberto na tela).',
    comoCorrigir: 'useNavigate() / navigate("/rota") do react-router.',
    detectar: porLinha(/href=\{?["'`]\/(?!\/)|window\.location(\.href)?\s*=\s*["'`]\//),
  },
  {
    codigo: 'CONFIRMACAO_DO_SISTEMA',
    titulo: 'Confirmações e avisos no padrão do sistema',
    porque: 'alert/confirm do navegador e o SweetAlert têm outro visual e travam a tela; o sistema usa antd.',
    comoCorrigir: 'Popconfirm ou Modal.confirm para confirmar; message/notification/Modal para avisar.',
    detectar: porLinha(/(?<![.\w])(alert|confirm|prompt)\(|window\.(alert|confirm|prompt)\(|from ['"]sweetalert2['"]/),
  },
  {
    codigo: 'SEM_CONSOLE_LOG',
    titulo: 'Sem console.log esquecido',
    porque: 'Polui o console e às vezes mostra dados do cliente; erro de verdade usa console.error.',
    comoCorrigir: 'Remover, ou trocar por console.error/console.warn quando for erro.',
    detectar: porLinha(/console\.log\(/),
  },
  {
    codigo: 'ENDERECO_DO_BACKEND',
    titulo: 'Endereço do backend só pelo config',
    porque: 'Endereço fixo quebra quando o backend muda de máquina ou porta.',
    comoCorrigir: 'Importar API_URL de shared/api/config.ts.',
    detectar: (t, arquivo) => (/shared[\\/]api[\\/]config\.ts$/.test(arquivo) ? [] : porLinha(/localhost:3001|127\.0\.0\.1:3001/)(t)),
  },
  {
    codigo: 'CHAMADA_PELO_CLIENTE',
    titulo: 'Tela chama o backend pela API da área (cliente único)',
    porque: 'O cliente único (shared/api/cliente) dá a mesma mensagem de erro em todo o sistema: sem conexão, "reinicie o backend (rs)" e o motivo que o backend mandou. fetch direto na tela inventa a sua (ou mostra "API error 500").',
    comoCorrigir: "Função no xApi.ts da área com pedir<T>(url, init, 'Erro ao ...') (json('POST', corpo) para enviar); a tela chama a função e mostra e.message no catch.",
    // fetch(dataUrl) lê uma imagem do próprio navegador e o ViaCEP é serviço de fora: não são chamadas ao backend
    detectar: porLinha(/\bfetch\((?!\s*(dataUrl|blobUrl|`https:\/\/viacep))/),
  },
  {
    codigo: 'SEM_DADOS_DE_EXEMPLO',
    titulo: 'Sem dados de exemplo fixos',
    porque: 'Número ou lista inventada parece real para o operador (como os contadores antigos do painel de Parceiros).',
    comoCorrigir: 'Buscar do backend; enquanto não existir, mostrar "—" e uma Tag "Dados de exemplo".',
    detectar: porLinha(/from ['"][^'"]*\bmock\w*['"]/i),
  },
  {
    codigo: 'TABELA_PAGINACAO_DO_SISTEMA',
    titulo: 'Paginação das tabelas pela preferência do sistema',
    porque: 'Onde fica a paginação, quantos itens por página e o total são definidos uma vez em Configurações › Preferências do Sistema › Tabelas; número fixo em cada tela não segue a escolha.',
    comoCorrigir: 'const paginacao = usePaginacao() (shared/core/tabelas/usePaginacao) e <Table pagination={paginacao} size={useTamanhoTabela()}>. pagination={false} só em lista curta ou que precisa ficar inteira (conferência).',
    detectar: porLinha(/pagination=\{\{/),
  },
];

export type Excecoes = Record<string, Record<string, string>>;

export interface Pendencia { arquivo: string; regra: string; ocorrencias: Ocorrencia[] }

/** Pendências de um arquivo, já sem as exceções registradas para ele. */
export const verificarArquivo = (arquivo: string, texto: string, excecoes: Excecoes = {}, regras: Regra[] = REGRAS): Pendencia[] => {
  const doArquivo = excecoes[arquivo] || {};
  return regras
    .filter(r => !doArquivo[r.codigo])
    .map(r => ({ arquivo, regra: r.codigo, ocorrencias: r.detectar(texto, arquivo) }))
    .filter(p => p.ocorrencias.length > 0);
};

/** Exceções que não servem mais (a tela já está no padrão ou o arquivo sumiu): para limpar o excecoes.json. */
export const excecoesSobrando = (excecoes: Excecoes, textos: Record<string, string>, regras: Regra[] = REGRAS) =>
  Object.entries(excecoes).flatMap(([arquivo, porRegra]) => Object.keys(porRegra).flatMap(codigo => {
    const texto = textos[arquivo];
    const regra = regras.find(r => r.codigo === codigo);
    if (texto === undefined) return [{ arquivo, regra: codigo, motivo: 'arquivo não existe mais' }];
    if (!regra) return REGRAS_MANUAIS.some(m => m.codigo === codigo) ? [] : [{ arquivo, regra: codigo, motivo: 'regra não existe mais' }];
    return regra.detectar(texto, arquivo).length ? [] : [{ arquivo, regra: codigo, motivo: 'a tela já está no padrão' }];
  }));

/** Regras que só se conferem olhando a tela (checklist em docs/conformidade/regras.md): o verificador não detecta,
 *  mas aceita exceção registrada com estes códigos. */
export const REGRAS_MANUAIS: Array<{ codigo: string; titulo: string }> = [
  { codigo: 'EXCLUSAO_POR_NIVEL', titulo: 'Exclusão confirmada conforme o nível: simples, delicada (dupla confirmação) ou proibida (estorno)' },
  { codigo: 'PREVIA_ANTES_DE_LOTE', titulo: 'Ação em lote mostra a prévia (quantos e quais) antes de aplicar' },
  { codigo: 'VARIOS_DE_UMA_VEZ', titulo: 'Escolher vários arquivos/itens de uma vez quando o trabalho vem em lote' },
  { codigo: 'BOTAO_CARREGANDO', titulo: 'Botão que chama o backend mostra "carregando" e não aceita clique duplo' },
  { codigo: 'LISTA_VAZIA_EXPLICA', titulo: 'Lista vazia diz por que está vazia e qual o próximo passo' },
  { codigo: 'SOMENTE_LEITURA_EXPLICA', titulo: 'Registro fechado diz por que não dá para editar e onde mexer' },
  { codigo: 'ERRO_CLARO', titulo: 'Erro do backend chega ao operador com o motivo (e.message), em português, no padrão de mensagens do sistema' },
  { codigo: 'DATA_E_DINHEIRO', titulo: 'Datas DD/MM/AAAA (formatadas no SQL) e dinheiro em R$ com 2 casas' },
  { codigo: 'DOCUMENTOS_DO_KIT', titulo: 'CPF/CNPJ, telefone, CEP e UF com os campos do kit' },
  { codigo: 'CERTIFICADO_A1', titulo: 'Função que fala com a SEFAZ usa <ExigeCertificado>' },
  { codigo: 'NAO_PERDE_TRABALHO', titulo: 'Trabalho em andamento não se perde ao trocar de tela ou recarregar' },
  { codigo: 'FILTROS_LEMBRADOS', titulo: 'Lista com filtros guarda os filtros ao voltar para ela' },
  { codigo: 'FOCO_E_TECLADO', titulo: 'Formulário rápido abre com foco no 1º campo; Enter salva, Esc fecha' },
  { codigo: 'PROGRESSO_EM_TAREFA_LONGA', titulo: 'Tarefa demorada mostra progresso e não trava a tela' },
  { codigo: 'QUEM_E_QUANDO', titulo: 'Ação que muda dado importante grava o operador e a data' },
  { codigo: 'ATALHO_ENTRE_TELAS', titulo: 'Tela que depende de outra tem botão para ir até ela' },
  { codigo: 'BUSCA_EM_LISTA_LONGA', titulo: 'Lista que cresce tem busca e/ou filtro' },
  { codigo: 'IMPRIMIR_EXPORTAR', titulo: 'Lista que vai para o papel ou para o contador tem imprimir/CSV' },
  { codigo: 'TERMOS_DO_BALCAO', titulo: 'Textos na língua do operador; termo técnico vem com explicação' },
  { codigo: 'CABE_NO_BALCAO', titulo: 'Tela funciona em 1366×768 sem rolagem para o lado' },
  { codigo: 'NUMERO_COM_ORIGEM', titulo: 'Total ou indicador diz de onde vem (tooltip com a conta ou o período)' },
  { codigo: 'TABELA_ORDENAVEL', titulo: 'Colunas de texto, número, data e situação ordenam ao clicar no título (ordenarTexto/Numero/Data)' },
  { codigo: 'TABELA_FILTROS', titulo: 'Coluna com poucos valores (situação, tipo, destino) tem filtro no título; lista longa tem busca' },
];
