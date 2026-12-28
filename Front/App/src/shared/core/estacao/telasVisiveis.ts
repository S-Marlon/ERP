// Telas que aparecem agora: as do computador (perfil balcão) e, por cima, o cargo "só PDV" do usuário escolhido.
// Menu, busca de telas e rotas usam este hook. Regra pura em estacao.ts (telasVisiveis).
import { useSoPdv } from '../usuarios/usuarioStore';
import { telasVisiveis } from './estacao';
import { useEstacao } from './estacaoStore';

export const useTelasVisiveis = (): string[] | null => {
  const { telas } = useEstacao();
  const soPdv = useSoPdv();
  return telasVisiveis(telas, soPdv);
};
