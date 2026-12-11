// Mapa do módulo Obras de poços (HIDRAULICA_POCOS): da perfuração à manutenção do poço, para empresa de poços
// artesianos. É um sistema à parte dentro do ERP (veio de outro sistema): clientes, cobrança, materiais, equipe e
// resultado próprios, sem misturar com o caixa, o financeiro, os clientes ou o estoque da loja.
import type { Funcionalidade } from '../../../shared/components/mapaModulo/mapaModulo';

export const FUNCIONALIDADES: Funcionalidade[] = [
  {
    chave: 'relatorio', titulo: 'Relatório técnico', etapa: 0, situacao: 'PRONTA',
    resumo: 'O formulário completo do poço e as impressões (relatório, cobrança, teste de vazão, garantia, formulário de campo).',
    oQueFaz: [
      'Dados do poço, perfuração e revestimento por camada, diagnóstico e bombeamento',
      'Teste de vazão com NE, ND, rebaixamento, vazão específica e gráfico',
      'Financeiro da obra: metros contratados, excedente, abatimento, adicionais e pagamentos',
      'Dentro da obra ele grava sozinho; aqui fica o relatório avulso (no navegador e em arquivo), para quando não há obra'
    ],
    dados: ['(no navegador e em arquivo XML, até a etapa 1)'],
    ligaCom: [],
  },
  {
    chave: 'obras', titulo: 'Obras e poços', etapa: 1, situacao: 'PRONTA',
    resumo: 'A lista de obras, a ficha permanente de cada poço e os clientes de poço: o relatório técnico passa a ser gravado na obra.',
    oQueFaz: [
      'Obra com os serviços dela: perfuração, instalação da bomba (junto ou separada), limpeza, manutenção, troca de bomba',
      'Situação: orçamento, aguardando sinal, em execução, concluída, cancelada (garantia contada da conclusão)',
      'Poço como ficha própria (inclusive os que outros perfuraram): local (GPS), profundidade, vazão, níveis, histórico de obras',
      'O formulário e as impressões de hoje abrem dentro da obra, com o cliente vindo do cadastro de clientes de poço',
      'Clientes de poço com cadastro próprio (nome e telefone bastam), separado dos clientes da loja por enquanto',
    ],
    dados: ['obra: cliente, poço, serviços, situação, datas, valores do contrato, relatório', 'poço: identificação, endereço, GPS, profundidade, diâmetro, vazão, NE/ND, solo, quem perfurou'],
    ligaCom: ['Mapa regional (ver no mapa a partir da obra, do poço e do cliente)'],
  },
  {
    chave: 'mapa', titulo: 'Mapa regional dos poços', etapa: 2, situacao: 'PRONTA',
    resumo: 'Todos os poços no mapa: antes de perfurar, a profundidade e a vazão dos poços da região dão a ideia de onde sai água.',
    oQueFaz: [
      'Poços dos clientes (cor pela situação da obra) e poços de referência da base pública, sem misturar',
      'Camada de potencial hídrico que liga e desliga (e o satélite)',
      'Ao clicar num ponto: poços num raio, profundidade média/mediana/faixa, vazão média e o potencial do local',
      'Estimativa de metros para a obra nova; clicar no poço mostra o cliente e abre a obra',
      'Referência e potencial lidos direto dos GeoJSON do maperf (fora do banco): região nova é só pôr o arquivo na pasta',
      'Regiões novas do SIAGAS (Serviço Geológico do Brasil) baixadas pelo botão SIAGAS, por município ou pela área da tela',
      'Ficha completa do poço de referência no SIAGAS: camadas do terreno, onde começa a rocha, revestimento e teste de bombeamento',
    ],
    dados: ['(no banco, só os poços dos clientes; a base pública fica nos arquivos do maperf e do SIAGAS, em Backend/dados)'],
    ligaCom: ['Obras e poços (etapa 1)', 'Orçamento da obra (etapa 3)'],
  },
  {
    chave: 'cobranca', titulo: 'Orçamento, sinal e cobrança', etapa: 3, situacao: 'PRONTA',
    resumo: 'Orçamento por metro, o sinal que libera o início da obra, adicionais aprovados pelo cliente e o saldo no contas a receber.',
    oQueFaz: [
      'Orçamento: metros previstos, valor do pacote, metro excedente, instalação e materiais à parte',
      'Sinal obrigatório: a obra só sai de "aguardando sinal" quando ele é recebido (ou no ato da perfuração)',
      'Adicionais com aprovação do cliente (registrada: por mensagem, assinatura ou presencial) entram no saldo',
      'Saldo à vista, parcelado ou sem prazo, a receber no próprio módulo (os clientes de poço não estão no cadastro geral)',
      'Metro excedente sugerido pelo relatório (perfurado além do previsto × valor do metro)',
      'Recebimentos e estornos (com motivo) só no módulo; lista "a receber de obras"',
    ],
    dados: ['sinal (valor, antes ou no ato)', 'adicionais (descrição, valor, aprovação: meio, data)', 'parcelas (sinal e saldo)', 'recebimentos'],
    ligaCom: ['Nada da loja: caixa e financeiro próprios do módulo'],
  },
  {
    chave: 'materiais', titulo: 'Materiais da obra', etapa: 4, situacao: 'PRONTA',
    resumo: 'Tubos, filtros, bomba, cabos, brita e conexões usados na obra, com o custo real dela (lista própria do módulo).',
    oQueFaz: [
      'Lista de materiais da obra (previstos no orçamento e usados de fato), com custo',
      'Cadastro próprio do módulo (tubo, filtro, bomba, cabo...) e item avulso; copiar a lista de uma obra parecida',
      'Custo congelado na linha (mudar o cadastro não mexe nas obras antigas); custo real = usado × custo',
      'Material cobrado à parte vira adicional da obra (o cliente aprova como os outros)',
    ],
    dados: ['obra', 'material (cadastro do módulo)', 'quantidade prevista e usada', 'custo'],
    ligaCom: ['Nada da loja: o estoque e o catálogo da loja não são tocados'],
  },
  {
    chave: 'agenda', titulo: 'Agenda, equipe e sonda', etapa: 5, situacao: 'PRONTA',
    resumo: 'Calendário das obras, quem trabalha em cada uma e qual sonda ou equipamento vai.',
    oQueFaz: [
      'Calendário do mês e lista dos próximos: obras (de vários dias), visitas de orçamento e manutenções',
      'Quem vai e qual equipamento vai em cada compromisso; "Agendar" direto da obra',
      'Equipe e equipamentos (sonda, caminhão, compressor) cadastrados no próprio módulo',
      'Aviso (sem bloquear) de pessoa ou equipamento em dois lugares e de equipamento em manutenção',
    ],
    dados: ['obra', 'datas', 'equipe (cadastro do módulo)', 'equipamento'],
    ligaCom: ['Nada da loja'],
  },
  {
    chave: 'manutencao', titulo: 'Histórico e manutenção do poço', etapa: 6, situacao: 'PRONTA',
    resumo: 'O histórico de cada poço e o plano de manutenção, com aviso de garantia e de limpeza periódica.',
    oQueFaz: [
      'Linha do tempo do poço: as obras (perfuração, limpezas, trocas de bomba) e registros avulsos (medição, visita, problema)',
      'Medições de nível e vazão ao longo dos anos, com gráfico (a mesma base do monitoramento remoto)',
      'Plano de manutenção (ex.: limpeza a cada 24 meses): a última vez vem da última obra concluída com o serviço',
      'Lista de manutenções vencidas/a vencer e garantias vencendo, com "criar obra" e "criar e agendar"',
    ],
    dados: ['registros do poço (data, tipo, medidas)', 'plano (serviço, a cada meses, última informada)'],
    ligaCom: ['Obras (cada manutenção é uma obra)', 'Agenda (criar e agendar)'],
  },
  {
    chave: 'iot', titulo: 'Monitoramento remoto (IoT)', etapa: 7, situacao: 'PRONTA',
    resumo: 'Sensores no poço mandando nível, vazão e corrente da bomba: alerta antes de o poço secar ou a bomba queimar.',
    oQueFaz: [
      'Aparelho ligado ao poço com limites próprios; chave calculada da IOT_CHAVE_MESTRA do .env (não fica no banco)',
      'Rota que recebe leituras em lote (nível ou coluna d\'água, vazão, corrente, tensão, bomba, horímetro, sinal, bateria)',
      'Quadro de comando: fases, contator, térmico, boia, seletora, pressão, energia e partidas',
      'Alertas que abrem e fecham sozinhos: falta de fase, sem energia, não parte, sem funcionamento (bomba queimada), térmico, pressão baixa (cano estourado), ligada demais (boia), partidas demais, nível baixo, a seco, corrente, vazão, tensão, sem sinal',
      'Poço sem internet: leituras por arquivo importado (CSV/JSON), sem alerta de sem sinal',
      'Painel com o estado do quadro; gráficos de 24 h, 7 e 30 dias; relatório do mês (horas, partidas, kWh, custo, m³/kWh) com impressão e CSV',
      'Comandos remotos (bloquear, liberar, reconhecer) pela resposta do envio, com confirmação e validade',
      'Guia: esquema do quadro, ESP-01 x ESP32, peças e exemplo de firmware ESP-01; o servidor não depende da placa',
    ],
    dados: ['aparelho (poço, identificador, conexão, intervalo, limites)', 'leituras (hora, medidas)', 'alertas (tipo, início, fim, visto)'],
    ligaCom: ['Histórico do poço (etapa 6)', 'Notificações'],
  },
  {
    chave: 'atendimento', titulo: 'Atendimento e pós-venda', etapa: 9, situacao: 'PRONTA',
    resumo: 'O processo da empresa: todo contato vira lead com origem, orçamento em PDF em 24 h, fotos de toda obra, laudo e adesivo na entrega, avaliação e revisão.',
    oQueFaz: [
      'Leads com origem (Google, indicação, placa, Instagram...) e prazo de resposta de 1 h em horário comercial; do lead nasce a obra',
      'Orçamento em PDF com logo, escopo, prazo, garantia e pagamento; prazo de 24 h depois da visita',
      'Fotos de antes, durante e depois em toda obra, com "pode divulgar" e galeria para propaganda',
      'Laudo de entrega (profundidade, vazão, níveis) e adesivo do quadro para imprimir',
      'Avaliação no Google pedida 7 dias depois e lembrete de revisão aos 11 meses, pelo WhatsApp com a mensagem pronta',
      'Checklist do processo em cada obra, pendências de todas as obras e indicadores (resposta, orçamento, fotos, conversão por origem)',
    ],
    dados: ['lead (origem, contato, prazo, situação)', 'etapas do processo de cada obra', 'fotos da obra', 'configuração (empresa, logo, mensagens, prazos)'],
    ligaCom: ['Obras e poços (o lead vira cliente e obra)', 'Agenda (visita de orçamento)'],
  },
  {
    chave: 'resultado', titulo: 'Resultado e painel', etapa: 8, situacao: 'PRONTA',
    resumo: 'Lucro de cada obra e o painel da empresa: metros perfurados, obras em andamento e atrasadas.',
    oQueFaz: [
      'Lucro por obra: contrato + adicionais aprovados − materiais (estimado enquanto faltar conferir)',
      'Período escolhido: recebido, faturado (obras concluídas), custo, lucro e metros perfurados; últimos 12 meses no gráfico',
      'Obras para olhar: orçamento parado, início atrasado, execução longa e concluída sem o saldo lançado',
    ],
    dados: ['(calculado das outras etapas)'],
    ligaCom: ['Nada da loja: o painel é do próprio módulo'],
  },
];
