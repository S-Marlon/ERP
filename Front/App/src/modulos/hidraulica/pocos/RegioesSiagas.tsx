// Mapa dos poços › regiões do SIAGAS (base pública do Serviço Geológico do Brasil). Uma região só entra no mapa depois
// de baixada: por município (código do IBGE) ou a área que está na tela. O servidor guarda um arquivo por região (fora do
// banco); baixar de novo atualiza, e "Tirar do mapa" apaga o arquivo.
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Button, List, Modal, Popconfirm, Select, Space, Tooltip, Typography, message } from 'antd';
import { CloudDownloadOutlined, DeleteOutlined, ExportOutlined, ReloadOutlined } from '@ant-design/icons';
import { dataBr } from '../../../shared/utils/formatar';
import { FiltroGuardadoSiagas, FiltroRegiaoSiagas, MunicipioBr, municipiosBr, obrasApi, RegiaoBaixada, RegiaoSiagas } from './obrasApi';
import { AreaMapa, conferirArea, filtrarCidades } from './mapaRegional';

const { Text } = Typography;

const quando = (s: string) => (s ? `${dataBr(s.slice(0, 10))} ${s.slice(11, 16)}` : '—');
const paraBaixar = (f: FiltroGuardadoSiagas): FiltroRegiaoSiagas => (f.tipo === 'MUNICIPIO'
  ? { uf: f.uf, geocodigo: f.geocodigo, municipio: f.municipio }
  : { area: { latMin: f.latMin, latMax: f.latMax, lonMin: f.lonMin, lonMax: f.lonMax } });

const RegioesSiagas: React.FC<{
  open: boolean;
  regioes: RegiaoSiagas[];
  /** A área que está aparecendo no mapa agora */
  area: AreaMapa | null;
  onFechar: () => void;
  /** Uma região entrou, foi atualizada ou saiu do mapa (baixada = a que acabou de entrar, para o mapa ir até ela) */
  onMudou: (baixada: RegiaoBaixada | null) => void;
}> = ({ open, regioes, area, onFechar, onMudou }) => {
  const [municipios, setMunicipios] = useState<MunicipioBr[]>([]);
  const [carregandoMunicipios, setCarregandoMunicipios] = useState(false);
  const [busca, setBusca] = useState('');
  const [geocodigo, setGeocodigo] = useState<number | undefined>();
  const [baixando, setBaixando] = useState<string | null>(null);   // qual botão está trabalhando

  useEffect(() => {
    if (!open || municipios.length) return;
    setCarregandoMunicipios(true);
    municipiosBr().then(setMunicipios).catch(e => message.error(e.message)).finally(() => setCarregandoMunicipios(false));
  }, [open]);   // eslint-disable-line react-hooks/exhaustive-deps
  const escolhida = municipios.find(x => x.geocodigo === geocodigo);
  // a lista mostra as que combinam com a busca (sem acento; "lavras mg" filtra o estado) e mantém a escolhida
  const opcoes = useMemo(() => {
    const achadas = filtrarCidades(municipios, busca, 30);
    return (escolhida && !achadas.includes(escolhida) ? [escolhida, ...achadas] : achadas).map(c => ({ value: c.geocodigo, label: `${c.nome}/${c.uf}` }));
  }, [municipios, busca, escolhida]);

  const baixar = async (chave: string, filtro: FiltroRegiaoSiagas) => {
    setBaixando(chave);
    try {
      const r = await obrasApi.siagasBaixarRegiao(filtro);
      message.success(`${r.nome}: ${r.quantidade.toLocaleString('pt-BR')} poço${r.quantidade === 1 ? '' : 's'} no mapa.`);
      if (r.aviso) message.info(r.aviso, 6);
      onMudou(r);
    } catch (e) { message.error(e instanceof Error ? e.message : 'Erro ao baixar a região.'); }
    finally { setBaixando(null); }
  };
  const baixarMunicipio = () => {
    if (!escolhida) { message.warning('Escolha a cidade.'); return; }
    baixar('municipio', { uf: escolhida.uf, geocodigo: escolhida.geocodigo, municipio: escolhida.nome });
  };
  const tirar = async (r: RegiaoSiagas) => {
    try { await obrasApi.siagasApagarRegiao(r.arquivo); message.success(`${r.nome} saiu do mapa.`); onMudou(null); }
    catch (e) { message.error(e instanceof Error ? e.message : 'Erro ao tirar a região do mapa.'); }
  };
  const motivoArea = conferirArea(area);
  const jaTem = regioes.some(r => r.filtro.tipo === 'MUNICIPIO' && r.filtro.geocodigo === geocodigo);

  return (
    <Modal open={open} title="Poços do SIAGAS por região" footer={null} onCancel={onFechar} width={640} destroyOnHidden>
      <Space direction="vertical" size={12} style={{ width: '100%' }}>
        <Text type="secondary">
          Base pública do Serviço Geológico do Brasil. Baixe só as regiões onde há serviço: os poços tubulares entram no mapa e na análise
          do raio e ficam guardados no servidor (funcionam sem internet). Baixar de novo atualiza.
        </Text>
        <Space wrap>
          <Select style={{ width: 320 }} showSearch placeholder="Cidade (ex.: Lavras)" loading={carregandoMunicipios}
            value={geocodigo} onChange={setGeocodigo} options={opcoes} filterOption={false} onSearch={setBusca} searchValue={busca}
            onBlur={() => setBusca('')} notFoundContent={carregandoMunicipios ? 'Carregando as cidades…' : busca.trim().length < 2 ? 'Digite o nome da cidade' : 'Nenhuma cidade'} />
          <Button type="primary" icon={<CloudDownloadOutlined />} loading={baixando === 'municipio'} disabled={!geocodigo} onClick={baixarMunicipio}>
            {jaTem ? 'Atualizar' : 'Baixar'}
          </Button>
        </Space>
        <Tooltip title={motivoArea}>
          <Button icon={<CloudDownloadOutlined />} disabled={!!motivoArea} loading={baixando === 'area'} onClick={() => area && baixar('area', { area })}>
            Baixar a área que está no mapa
          </Button>
        </Tooltip>
        <div>
          <Text strong>Regiões no mapa</Text>
          <List size="small" dataSource={regioes} locale={{ emptyText: 'Nenhuma região baixada ainda' }} renderItem={r => (
            <List.Item actions={[
              <Tooltip key="a" title="Baixar de novo (atualiza os poços)">
                <Button size="small" icon={<ReloadOutlined />} loading={baixando === r.arquivo} onClick={() => baixar(r.arquivo, paraBaixar(r.filtro))} />
              </Tooltip>,
              <Popconfirm key="t" title={`Tirar ${r.nome} do mapa?`} description="Os poços saem do mapa; dá para baixar de novo quando quiser." okText="Tirar" cancelText="Voltar" onConfirm={() => tirar(r)}>
                <Button size="small" danger icon={<DeleteOutlined />} />
              </Popconfirm>,
            ]}>
              <List.Item.Meta title={r.nome}
                description={<>{r.quantidade.toLocaleString('pt-BR')} poço{r.quantidade === 1 ? '' : 's'}{r.total > r.quantidade ? ` (de ${r.total.toLocaleString('pt-BR')} pontos no SIAGAS; o resto são piezômetros, nascentes ou sem localização)` : ''} · baixado em {quando(r.baixadoEm)}</>} />
            </List.Item>
          )} />
        </div>
        <Alert type="info" showIcon message={<>Fonte: SIAGAS / Serviço Geológico do Brasil. Muitos cadastros são antigos ou incompletos (sem vazão, sem níveis).{' '}
          <a href="https://siagasweb.sgb.gov.br/layout/" target="_blank" rel="noreferrer">Abrir o SIAGAS <ExportOutlined /></a></>} />
      </Space>
    </Modal>
  );
};

export default RegioesSiagas;
