// Busca de cidade do mapa dos poços: filtra a lista de municípios do IBGE enquanto digita (no navegador; o serviço de
// mapas não permite autocompletar) e, ao escolher, pergunta ao servidor onde a cidade fica. Também aceita coordenada
// colada ("-21.24, -44.99", link do Google Maps...), como o antigo "Ir para".
import React, { useMemo, useState } from 'react';
import { AutoComplete, Input, message } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import { LocalMunicipio, MunicipioBr, municipiosBr, obrasApi } from './obrasApi';
import { filtrarCidades, lerGpsTexto } from './mapaRegional';

const BuscaCidade: React.FC<{
  onCidade: (c: LocalMunicipio) => void;
  onCoordenada: (gps: { latitude: number; longitude: number }) => void;
  width?: number;
}> = ({ onCidade, onCoordenada, width = 260 }) => {
  const [lista, setLista] = useState<MunicipioBr[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [texto, setTexto] = useState('');
  const [indo, setIndo] = useState(false);

  const carregarLista = () => {
    if (lista.length || carregando) return;
    setCarregando(true);
    municipiosBr().then(setLista).catch(e => message.error(e.message)).finally(() => setCarregando(false));
  };
  const achadas = useMemo(() => filtrarCidades(lista, texto), [lista, texto]);

  const irPara = async (c: MunicipioBr) => {
    setIndo(true);
    try { onCidade(await obrasApi.localMunicipio(c.geocodigo)); setTexto(`${c.nome}/${c.uf}`); }
    catch (e) { message.error(e instanceof Error ? e.message : 'Erro ao achar a cidade no mapa.'); }
    finally { setIndo(false); }
  };
  /** Enter: com cidades na lista, quem escolhe é a própria lista (a primeira vem marcada); aqui só coordenada ou aviso. */
  const confirmar = (pelaLupa: boolean) => {
    const gps = lerGpsTexto(texto);
    if (gps) { onCoordenada(gps); return; }
    if (achadas.length) { if (pelaLupa) irPara(achadas[0]); return; }
    message.warning(texto.trim().length < 2 ? 'Digite o nome da cidade ou cole uma coordenada.' : 'Nenhuma cidade com esse nome. Confira a escrita ou cole a coordenada.');
  };

  return (
    <AutoComplete style={{ width }} value={texto} onChange={setTexto} onFocus={carregarLista} popupMatchSelectWidth={false}
      options={achadas.map(c => ({ value: String(c.geocodigo), label: `${c.nome}/${c.uf}` }))}
      onSelect={(v: string) => { const c = achadas.find(x => String(x.geocodigo) === v); if (c) { setTexto(`${c.nome}/${c.uf}`); irPara(c); } }}
      notFoundContent={carregando ? 'Carregando as cidades…' : texto.trim().length >= 2 && !lerGpsTexto(texto) ? 'Nenhuma cidade' : null}>
      <Input size="small" allowClear placeholder="Cidade ou coordenada" onPressEnter={() => confirmar(false)}
        suffix={<SearchOutlined onClick={() => confirmar(true)} style={{ cursor: 'pointer', color: indo ? '#1677ff' : undefined }} />} />
    </AutoComplete>
  );
};

export default BuscaCidade;
