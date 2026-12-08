// Mapinha do campo de GPS: mostra o ponto digitado e marca o poço com um clique (satélite ou mapa).
// Carregado sob demanda pelo CampoGps, para o leaflet não pesar nas telas que só mostram o campo.
import React, { useEffect, useRef } from 'react';
import { CircleMarker, MapContainer, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { CENTRO_PADRAO } from './mapaRegional';

type Ponto = { latitude: number; longitude: number };

/** Acompanha o ponto digitado (o clicado já está à vista) e acerta o tamanho quando o mapa abre dentro de janela. */
const Seguir: React.FC<{ ponto: Ponto | null; clicado: React.MutableRefObject<boolean> }> = ({ ponto, clicado }) => {
  const map = useMap();
  useEffect(() => { const t = setTimeout(() => map.invalidateSize(), 250); return () => clearTimeout(t); }, [map]);
  useEffect(() => {
    if (!ponto) return;
    if (clicado.current) { clicado.current = false; return; }
    map.setView([ponto.latitude, ponto.longitude], Math.max(map.getZoom(), 16));
  }, [ponto?.latitude, ponto?.longitude]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
};

const Clique: React.FC<{ onPonto: (p: Ponto) => void }> = ({ onPonto }) => {
  useMapEvents({ click: e => onPonto({ latitude: e.latlng.lat, longitude: e.latlng.lng }) });
  return null;
};

const MapaGps: React.FC<{ ponto: Ponto | null; satelite: boolean; altura: number; onPonto: (p: Ponto) => void }> = ({ ponto, satelite, altura, onPonto }) => {
  const clicado = useRef(false);
  return (
    <div style={{ height: altura, borderRadius: 8, overflow: 'hidden', border: '1px solid #e6e9ee', cursor: 'crosshair' }}>
      <MapContainer center={ponto ? [ponto.latitude, ponto.longitude] : CENTRO_PADRAO} zoom={ponto ? 16 : 10} style={{ height: '100%', width: '100%' }}>
        {satelite
          ? <TileLayer key="sat" attribution="Imagens &copy; Esri" url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}" maxZoom={19} />
          : <TileLayer key="osm" attribution="&copy; OpenStreetMap" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} />}
        <Clique onPonto={p => { clicado.current = true; onPonto(p); }} />
        <Seguir ponto={ponto} clicado={clicado} />
        {ponto && <CircleMarker center={[ponto.latitude, ponto.longitude]} radius={8} interactive={false}
          pathOptions={{ color: '#fff', weight: 2, fillColor: '#cf1322', fillOpacity: 1 }} />}
      </MapContainer>
    </div>
  );
};

export default MapaGps;
