import { BrowserRouter } from "react-router-dom";
import { UIProvider } from '../shared/context/UIContext';
import { ListaTrabalhoProvider } from '../shared/core/listaTrabalho/ListaTrabalhoContext';
import { ConfiguracoesProvider } from '../shared/core/configuracoes/ConfiguracoesContext';
import { TemaDaEmpresa } from '../shared/core/tema/TemaDaEmpresa';
import { NotificacoesProvider } from '../shared/core/notificacoes/NotificacoesContext';
import AppLayout from './AppLayout';
import { ConfigProvider } from 'antd';
import ptBR from 'antd/locale/pt_BR';
import dayjs from 'dayjs';
import 'dayjs/locale/pt-br';

// Sistema todo em português: calendário (meses, dias, "Hoje"), textos padrão dos componentes e datas do dayjs
dayjs.locale('pt-br');

export default function App() {
  return (
    <ConfigProvider locale={ptBR}>
    <UIProvider>
      {/* Lista de trabalho global (etiquetar, comprar, conferir...): vale em todas as telas */}
      <ConfiguracoesProvider>
      {/* Cor do menu e dos botões da empresa aberta (Configurações › Dados da Empresa) */}
      <TemaDaEmpresa>
        {/* Notificações calculadas dos dados (notas, estoque, PIM, preços) para o sino do cabeçalho */}
        <NotificacoesProvider>
          <ListaTrabalhoProvider>
            <BrowserRouter>
              <AppLayout />
            </BrowserRouter>
          </ListaTrabalhoProvider>
        </NotificacoesProvider>
      </TemaDaEmpresa>
      </ConfiguracoesProvider>
    </UIProvider>
    </ConfigProvider>
  );
}
