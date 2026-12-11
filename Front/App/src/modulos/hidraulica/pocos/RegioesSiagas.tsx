// Mapa dos poços › regiões do SIAGAS (base pública do Serviço Geológico do Brasil). Uma região só entra no mapa depois
// de baixada: por município (código do IBGE) ou a área que está na tela. O servidor guarda um arquivo por região (fora do
// banco); baixar de novo atualiza, e "Tirar do mapa" apaga o arquivo.
import React, { useEffect, useState } from 'react';
import { Alert, Button, List, Modal, Popconfirm, Select, Space, Tooltip, Typography, message } from 'antd';
import { CloudDownloadOutlined, DeleteOutlined, ExportOutlined, ReloadOutlined } from '@ant-design/icons';
import { CampoUf } from '../../../shared/formularios/Campos';
import { dataBr } from '../../../shared/utils/formatar';
import { FiltroGuardadoSiagas, FiltroRegiaoSiagas, obrasApi, RegiaoBaixada, RegiaoSiagas } from './obrasApi';
import { AreaMapa, conferirArea, contemSemAcento } from './mapaRegional';

const { Text } = Typography;
const CHAVE_UF = 'pocos.mapa.siagas.uf';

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
  const [uf, setUf] = useState<string | undefined>(() => { try { return localStorage.getItem(CHAVE_UF) || undefined; } catch { return undefined; } });
  const [municipios, setMunicipios] = useState<{ geocodigo: number; nome: string }[]>([]);
  const [carregandoMunicipios, setCarregandoMunicipios] = useState(false);
  const [geocodigo, setGeocodigo] = useState<number | undefined>();
  const [baixando, setBaixando] = useState<string | null>(null);   // qual botão está trabalhando

  useEffect(() => {
    setMunicipios([]); setGeocodigo(undefined);
    if (!open || !uf) return;
    try { localStorage.setItem(CHAVE_UF, uf); } catch { /* sem armazenamento: só não lembra */ }
    setCarregandoMunicipios(true);
    obrasApi.siagasMunicipios(uf).then(setMunicipios).catch(e => message.error(e.message)).finally(() => setCarregandoMunicipios(false));
  }, [uf, open]);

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
    const m = municipios.find(x => x.geocodigo === geocodigo);
    if (!uf || !m) { message.warning('Escolha o estado e o município.'); return; }
    baixar('municipio', { uf, geocodigo: m.geocodigo, municipio: m.nome });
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
          <CampoUf style={{ width: 90 }} value={uf} onChange={v => setUf(v || undefined)} />
          <Select style={{ width: 280 }} showSearch placeholder={uf ? 'Município' : 'Escolha o estado'} disabled={!uf} loading={carregandoMunicipios}
            value={geocodigo} onChange={setGeocodigo} options={municipios.map(m => ({ value: m.geocodigo, label: m.nome }))}
            filterOption={(busca, o) => contemSemAcento(String(o?.label ?? ''), busca)} popupMatchSelectWidth={false} />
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
