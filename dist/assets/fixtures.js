/* Fixtures ilustrativas. Não contêm regras de cálculo tributário. */
window.RTC_DEMO = Object.freeze({
  version: '0.1.0',
  date: '2026-12-01',
  regular: {
    complete: {
      title: 'Lote de exemplo · 3 itens', document: 'NF-e · demonstração', classification: 'DEMO-REG-001', reference: 'LOTE-DEMO-001',
      rows: [
        { id: '001', description: 'Serviço fictício A', base: 7500, cbs: 67.50, ibs: 12.50 },
        { id: '002', description: 'Mercadoria fictícia B', base: 3240, cbs: 30.10, ibs: 5.90 },
        { id: '003', description: 'Serviço fictício C', base: 2100, cbs: 18.60, ibs: 3.80 }
      ]
    },
    partial: {
      title: 'Lote de exemplo · 1 item com erro', document: 'NF-e · demonstração', classification: 'DEMO-REG-ERRO', reference: 'LOTE-DEMO-002',
      rows: [
        { id: '001', description: 'Serviço fictício A', base: 7500, cbs: 67.50, ibs: 12.50 },
        { id: '002', description: 'Mercadoria fictícia B', base: 3240, cbs: 30.10, ibs: 5.90 },
        { id: '003', description: 'Serviço fictício C', base: 2100, cbs: null, ibs: null, error: 'DEMO-001 · Classificação de exemplo ausente. Revise o item antes de continuar.' }
      ]
    }
  },
  simples: {
    complete: {
      title: 'Operação de exemplo · 2 itens', document: 'NFS-e · demonstração', classification: 'DEMO-SN-001', reference: 'LOTE-DEMO-003', activity: 'Atividade fictícia de prestação de serviços',
      rows: [
        { id: '001', description: 'Serviço fictício D', base: 4800, cbs: 26.40, ibs: 5.60 },
        { id: '002', description: 'Serviço fictício E', base: 1200, cbs: 6.10, ibs: 1.10 }
      ]
    },
    partial: {
      title: 'Operação de exemplo · 1 item com erro', document: 'NFS-e · demonstração', classification: 'DEMO-SN-ERRO', reference: 'LOTE-DEMO-004', activity: 'Atividade fictícia de prestação de serviços',
      rows: [
        { id: '001', description: 'Serviço fictício D', base: 4800, cbs: 26.40, ibs: 5.60 },
        { id: '002', description: 'Serviço fictício E', base: 1200, cbs: null, ibs: null, error: 'DEMO-002 · Atividade fictícia sem classificação no cenário. Revise o item.' }
      ]
    }
  },
  xml: '<?xml version="1.0" encoding="UTF-8"?>\n<NFSe ambiente="DEMONSTRACAO">\n  <identificador>AMOSTRA_RTC_DEMO_001</identificador>\n  <prestador>EMPRESA FICTICIA DE EXEMPLO</prestador>\n  <tomador>CLIENTE FICTICIO DE EXEMPLO</tomador>\n  <descricao>Prestacao de servico exclusivamente demonstrativa</descricao>\n  <valor>4800.00</valor>\n  <aviso>SEM VALOR FISCAL. NAO E UM XML FISCAL AUTORIZADO.</aviso>\n</NFSe>\n'
});
