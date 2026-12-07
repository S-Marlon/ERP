# Plano: certificado digital A1 (e-CNPJ)

Combinado em 2026-12-07. O sistema funciona sem certificado; as funções que conversam com a SEFAZ ficam
bloqueadas até termos o A1 e desenvolvermos cada uma.

- **Situação do certificado:** `GET /api/fiscal/certificado` (`Backend/src/areas/fiscal/certificado/`). Lê só o `.env`
  (`FISCAL_CERTIFICADO_ARQUIVO`, `FISCAL_CERTIFICADO_SENHA`); nunca devolve caminho nem senha. O `.pfx` fica em
  `Backend/certificado/` (o Git ignora `*.pfx`/`*.p12`).
- **Plano (cards):** `Front/App/src/shared/core/certificado/recursosCertificado.ts`, mostrado em
  Configurações › Certificado digital. Cada recurso tem prioridade, onde vai ficar, serviço da SEFAZ e o que desenvolver.
- **Botões bloqueados:** `<ExigeCertificado recurso="CODIGO">` envolve o botão. Sem certificado: cadeado e
  "Certificado digital A1 necessário". Com certificado e função ainda `PLANEJADO`: "Em desenvolvimento".
  Ao terminar uma função, marcar `situacao: 'PRONTO'` no recurso.
- **Ordem:** Base (ler o .pfx, conexão com a SEFAZ, assinatura) e validade → XML pela chave, notas contra o CNPJ,
  manifestação → situação da nota, emissão direta → CC-e, inutilização, consulta de IE, CT-e.

Onde os botões já estão: Entrada de NF e Patrimônio (XML pela chave), Notas de entrada (buscar na SEFAZ, conferir,
manifestar), Notas de saída (inutilizar, CC-e), cadastro de Clientes (consultar IE).
