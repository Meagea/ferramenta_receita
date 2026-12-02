'use strict';
(() => {
  const DEMO = window.RTC_DEMO;
  const routes = new Set(['inicio', 'regular', 'simples', 'danfse', 'seguranca']);
  const names = { inicio: 'Visão geral', regular: 'Regime Regular', simples: 'Simples Nacional', danfse: 'Gerador DANFSe', seguranca: 'Segurança e versões' };
  const state = { route: 'inicio', scenarios: { regular: 'complete', simples: 'complete' }, results: {}, busy: null, history: [], xmlLoaded: false, xmlError: '', preview: false, menu: false };
  let operationToken = 0;
  let sequence = 0;
  let toastTimer;
  const iconPaths = {
    chart: '<path d="M4 19h16M7 15V9m5 6V5m5 10v-7"/>',
    home: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    calculator: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M8 6h8M8 11h1m6 0h1M8 15h1m6 0h1M8 19h1m6 0h1"/>',
    briefcase: '<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v3M3 12c5 3 13 3 18 0M10 13v3h4v-3"/>',
    document: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 12h8m-8 4h6"/>',
    shield: '<path d="m12 2 8 3v6c0 5-4 9-8 11-4-2-8-6-8-11V5z"/><path d="m8 12 3 3 5-6"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    chevron: '<path d="m9 5 7 7-7 7"/>',
    book: '<path d="M12 5c-3-2-7-2-10 0v15c3-2 7-2 10 0 3-2 7-2 10 0V5c-3-2-7-2-10 0zM12 5v15"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4M12 14v3"/>',
    download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
    upload: '<path d="M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4"/>',
    folder: '<path d="M3 7V5a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    user: '<circle cx="12" cy="8" r="3"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    back: '<path d="m14 6-6 6 6 6"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    alert: '<path d="m12 3 10 18H2zM12 9v5m0 3h.01"/>',
    layers: '<path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/>',
    refresh: '<path d="M20 7v5h-5M4 17v-5h5M6.1 6a8 8 0 0 1 13 1M4.9 17a8 8 0 0 0 13 1"/>',
    external: '<path d="M14 3h7v7m0-7L10 14M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5"/>',
    filecheck: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6m-12 7 3 3 5-6"/>'
  };
  function icon(name, size = 20) { return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name] || iconPaths.info}</svg>`; }
  function esc(value) { return String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
  function money(value) { return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value); }
  function toast(message) { const el = document.querySelector('#toast'); clearTimeout(toastTimer); el.textContent = message; el.classList.add('show'); toastTimer = setTimeout(() => el.classList.remove('show'), 4300); }
  function navItem(route, name, glyph) { return `<a href="#${route}" class="nav-item ${state.route === route ? 'active' : ''}" ${state.route === route ? 'aria-current="page"' : ''}>${icon(glyph, 19)}<span>${name}</span><span class="nav-active"></span></a>`; }
  function shell(content) {
    return `<div class="shell ${state.menu ? 'menu-open' : ''}">
      <div class="mobile-overlay" data-action="close-menu"></div>
      <aside class="sidebar" aria-label="Menu principal">
        <a class="brand" href="#inicio" aria-label="RTC, visão geral"><span class="brand-mark">${icon('chart', 28)}</span><span><span class="brand-name">RTC</span><span class="brand-caption">espaço contábil</span></span></a>
        <nav aria-label="Navegação"><div class="nav-label">ÁREA DE TRABALHO</div>${navItem('inicio', 'Visão geral', 'home')}<a href="./gestao.html" class="nav-item">Gestão da empresa · novo</a><div class="nav-label">FERRAMENTAS</div>${navItem('regular', 'Regime Regular', 'calculator')}${navItem('simples', 'Simples Nacional', 'briefcase')}${navItem('danfse', 'Gerador DANFSe', 'document')}<div class="nav-label">SOBRE O AMBIENTE</div>${navItem('seguranca', 'Segurança e versões', 'shield')}</nav>
        <div class="sidebar-bottom"><div class="sidebar-note">${icon('layers', 19)}<strong class="gap-top">Um primeiro olhar.</strong>Explore a experiência antes da integração com os motores fiscais.</div><div class="sidebar-footer"><span>Protótipo ${DEMO.version}</span><span>Sem integração</span></div></div>
      </aside>
      <div class="workspace"><header class="topbar"><button class="menu-button" data-action="menu" aria-label="Abrir menu" aria-expanded="${state.menu}">${icon('menu', 23)}</button><div class="breadcrumb"><span class="crumb-prefix">Área de trabalho</span><span class="crumb-prefix">${icon('chevron', 13)}</span><strong>${names[state.route]}</strong></div><div class="topbar-right"><span class="top-tag">DEMONSTRAÇÃO</span><div class="profile"><span class="avatar">${icon('user', 17)}</span><span>Equipe contábil</span></div></div></header>
      <main id="main" class="main" tabindex="-1"><div class="demo-strip">${icon('info', 18)}<span><strong>Ambiente demonstrativo.</strong> <span class="strip-detail">Somente dados fictícios. Os motores da Receita não estão conectados.</span></span><a href="#seguranca">Entenda o ambiente</a></div>${content}<footer class="footer"><div class="footer-left">${icon('shield', 14)}<span>Protótipo independente · Sem valor fiscal</span></div><div class="footer-right"><a href="#seguranca">Dados e privacidade</a><span>v${DEMO.version}</span></div></footer></main></div></div>`;
  }
  function head(kicker, title, subtitle, actions = '') {
    return `<div class="page-head"><div><span class="eyebrow">${kicker}</span><h1>${title}</h1><p>${subtitle}</p></div>${actions ? `<div class="head-actions">${actions}</div>` : ''}</div>`;
  }
  function tools() {
    return `<section class="section-block" aria-labelledby="tools-title"><div class="section-title"><h2 id="tools-title">Por onde vamos começar?</h2><span>Escolha uma ferramenta para explorar</span></div><div class="tool-grid">
      <article class="tool-card"><div class="tool-icon">${icon('calculator', 26)}</div><div class="tool-kicker">CÁLCULO TRIBUTÁRIO</div><h3>Regime Regular</h3><p>Explore a conferência de CBS e IBS, com resultados organizados por item.</p><a href="#regular" class="button secondary">Explorar ferramenta ${icon('calculator', 17)}</a></article>
      <article class="tool-card"><div class="tool-icon blue">${icon('briefcase', 26)}</div><div class="tool-kicker">CÁLCULO TRIBUTÁRIO</div><h3>Simples Nacional</h3><p>Conheça o fluxo de consulta e a apresentação das operações do Simples.</p><a href="#simples" class="button secondary">Explorar ferramenta ${icon('briefcase', 17)}</a></article>
      <article class="tool-card"><div class="tool-icon sand">${icon('document', 26)}</div><div class="tool-kicker">DOCUMENTO AUXILIAR</div><h3>Gerador DANFSe</h3><p>Experimente o envio de um XML fictício e a prévia do documento em PDF.</p><a href="#danfse" class="button secondary">Explorar ferramenta ${icon('document', 17)}</a></article>
    </div></section>`;
  }
  function home() {
    return head('SEU ESPAÇO DE CONFERÊNCIA', 'Clareza em cada etapa.', 'Três ferramentas, um só lugar para explorar os novos fluxos da rotina contábil.', `<button class="button secondary" data-action="guide">${icon('book', 18)} Guia de avaliação</button>`)
      + `<section class="overview-summary" aria-label="Sobre este protótipo"><div class="summary-item"><div class="summary-icon">${icon('layers', 23)}</div><div><strong>3 ferramentas</strong><span>Em uma experiência integrada</span></div></div><div class="summary-item"><div class="summary-icon">${icon('eye', 23)}</div><div><strong>Dados fictícios</strong><span>Cenários prontos para explorar</span></div></div><div class="summary-item"><div class="summary-icon">${icon('shield', 23)}</div><div><strong>Sem envio externo</strong><span>Processamento neste navegador</span></div></div></section>`
      + tools()
      + `<div class="lower-grid"><section class="panel" aria-labelledby="activity-title"><div class="panel-head"><div><h2 id="activity-title">Nesta sessão</h2><p>Suas demonstrações aparecem por aqui.</p></div><span class="subtle-badge">Não é salvo</span></div>${activity()}</section><section class="panel" aria-labelledby="flow-title"><div class="panel-head"><h2 id="flow-title">Da entrada à conferência</h2></div><ul class="timeline"><li><span class="step-icon">${icon('folder', 15)}</span><div><strong>Escolha um exemplo</strong><p>Comece com um cenário fictício pronto.</p></div></li><li><span class="step-icon">${icon('eye', 15)}</span><div><strong>Explore o retorno</strong><p>Veja valores ilustrativos e erros por item.</p></div></li><li><span class="step-icon">${icon('check', 15)}</span><div><strong>Avalie com a equipe</strong><p>Valide o fluxo antes da integração real.</p></div></li></ul></section></div>`;
  }
  function activity() {
    if (!state.history.length) return `<div class="empty-state"><span class="empty-icon">${icon('clock', 24)}</span><div><strong>Ainda não há demonstrações.</strong><p>Abra uma ferramenta para conhecer o fluxo.</p></div></div>`;
    return `<ul class="activity-list">${state.history.slice(0, 3).map(item => `<li><span class="empty-icon">${icon(item.route === 'danfse' ? 'document' : 'calculator', 20)}</span><div class="activity-text"><strong>${names[item.route]}</strong><span>${item.partial ? 'Retorno parcial de exemplo' : 'Demonstração visualizada'} · ${esc(item.time)}</span></div><a href="#${item.route}" class="button small secondary">Abrir</a></li>`).join('')}</ul>`;
  }
  function record(route, partial = false) {
    state.history.unshift({ route, partial, time: new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(new Date()) });
    state.history = state.history.slice(0, 6);
  }
  function field(label, value, opts = {}) { return `<label class="field ${opts.wide ? 'wide' : ''}"><span>${label}</span><input class="input ${opts.mono ? 'mono' : ''}" value="${esc(value)}" readonly aria-readonly="true">${opts.help ? `<small>${opts.help}</small>` : ''}</label>`; }
  function workflow(route) {
    const simple = route === 'simples';
    const fixture = DEMO[route][state.scenarios[route]];
    const result = state.results[route];
    const sum = fixture.rows.reduce((a, r) => a + r.base, 0);
    return head('FERRAMENTAS / CÁLCULO TRIBUTÁRIO', names[route], simple ? 'Explore a entrada e a conferência de operações do Simples Nacional.' : 'Explore a entrada de operações e o retorno organizado por item.')
      + `<div class="step-tabs" aria-label="Etapas da demonstração"><span class="step-tab ${result ? '' : 'active'}"><span class="step-circle">1</span> Cenário de exemplo</span><span class="step-tab ${result ? 'active' : ''}"><span class="step-circle">2</span> Retorno ilustrativo</span></div>
      <div class="workflow-grid"><section class="panel form-panel"><div class="form-header"><div class="tool-icon ${simple ? 'blue' : ''}">${icon(simple ? 'briefcase' : 'calculator', 24)}</div><div><h2>Dados da demonstração</h2><p>Selecione um cenário para conhecer a experiência.</p></div></div><form id="scenario-form" data-route="${route}"><div class="fields"><label class="field wide"><span>Cenário fictício</span><select id="scenario-select" name="scenario"><option value="complete" ${state.scenarios[route] === 'complete' ? 'selected' : ''}>${DEMO[route].complete.title}</option><option value="partial" ${state.scenarios[route] === 'partial' ? 'selected' : ''}>${DEMO[route].partial.title}</option></select><small>O segundo cenário demonstra um retorno com erro por item.</small></label>${field('Documento de referência', fixture.document)}${field('Data do exemplo', '01/12/2026')}${simple ? field('Atividade de exemplo', fixture.activity, { wide: true }) : ''}${field('Referência do lote', fixture.reference, { mono: true })}${field('Classificação fictícia', fixture.classification, { mono: true, help: 'Identificador de exemplo. Não é um código tributário válido.' })}${field('Valor total do exemplo', money(sum))}${field('Itens no cenário', String(fixture.rows.length).padStart(2, '0'))}</div><div class="notice notice-blue gap-top">${icon('info', 17)}<span>Os campos são exemplos fixos. Os valores do retorno já estão definidos e não resultam de um cálculo fiscal.</span></div><div class="form-actions"><button type="button" class="button secondary" data-action="reset" data-route="${route}" ${state.busy === route ? 'disabled' : ''}>${icon('refresh', 16)} Reiniciar</button><button class="button primary" type="submit" ${state.busy === route ? 'disabled' : ''}>${icon('eye', 18)} ${state.busy === route ? 'Preparando exemplo…' : 'Visualizar demonstração'}</button></div>${state.busy === route ? '<div class="loading-line" role="status" aria-label="Preparando retorno demonstrativo"></div>' : ''}</form></section><aside class="aside-note">${icon('shield', 25)}<h3>Um ambiente para explorar</h3><p>Este protótipo ajuda a avaliar as telas e o fluxo antes da implantação interna.</p><ul><li>Sem chamadas às APIs da Receita.</li><li>Sem regras tributárias implementadas.</li><li>Sem histórico persistente no navegador.</li></ul><p class="muted">Na versão integrada, os motores da VM produzirão os resultados e a Contabilidade homologará os cenários de uso.</p></aside></div>${result ? resultView(route, result) : ''}`;
  }
  function resultView(route, result) {
    const fixture = DEMO[route][result.scenario];
    const bad = fixture.rows.filter(r => r.error).length;
    const good = fixture.rows.filter(r => !r.error);
    const totals = good.reduce((a, r) => ({ base: a.base + r.base, cbs: a.cbs + r.cbs, ibs: a.ibs + r.ibs }), { base: 0, cbs: 0, ibs: 0 });
    return `<section class="panel result-panel" id="result" aria-labelledby="result-heading" tabindex="-1"><div class="panel-head"><div><div class="result-title"><h2 id="result-heading">Retorno ilustrativo</h2><span class="chip ${bad ? 'amber' : 'green'}">${icon(bad ? 'alert' : 'check', 14)} ${bad ? 'Exemplo parcial' : 'Fluxo demonstrado'}</span></div><p>${good.length} ${good.length === 1 ? 'item sem erro' : 'itens sem erro'}${bad ? ` e ${bad} com pendência` : ''} no cenário fictício.</p></div><span class="subtle-badge">SEM VALOR FISCAL</span></div>${bad ? `<div class="notice notice-amber">${icon('alert', 18)}<span><strong>Este lote tem uma pendência de exemplo.</strong> Os totais abaixo consideram somente os itens sem erro. O lote inteiro não está aprovado.</span></div>` : ''}<div class="result-metrics"><div class="metric"><span>${bad ? 'Base dos itens sem erro' : 'Base ilustrativa'}</span><strong>${money(totals.base)}</strong></div><div class="metric"><span>CBS ilustrativa</span><strong>${money(totals.cbs)}</strong></div><div class="metric"><span>IBS ilustrativo</span><strong>${money(totals.ibs)}</strong></div><div class="metric accent"><span>${bad ? 'Subtotal ilustrativo' : 'Total ilustrativo de tributos'}</span><strong>${money(totals.cbs + totals.ibs)}</strong></div></div><div class="table-scroll" role="region" aria-label="Itens do retorno demonstrativo" tabindex="0"><table><thead><tr><th>Item / descrição</th><th class="number">Base ilustrativa</th><th class="number">CBS</th><th class="number">IBS</th><th>Situação</th></tr></thead><tbody>${fixture.rows.map(row => `<tr><td><strong>${esc(row.description)}</strong><span class="row-label">Item ${row.id}</span></td><td class="number">${money(row.base)}</td><td class="number">${row.error ? '—' : money(row.cbs)}</td><td class="number">${row.error ? '—' : money(row.ibs)}</td><td><span class="row-status ${row.error ? 'bad' : ''}">${icon(row.error ? 'alert' : 'check', 14)}${row.error ? 'Pendência' : 'Sem erro no exemplo'}</span></td></tr>${row.error ? `<tr class="error-detail"><td colspan="5">${icon('info', 14)} ${esc(row.error)}</td></tr>` : ''}`).join('')}</tbody></table></div><div class="result-bottom"><div><p>Valores fixos e fictícios, sem alíquotas ou regras oficiais. Não representam cálculo, validação ou aprovação da Receita.</p><span class="request-id">${esc(result.id)} · Protótipo ${DEMO.version}</span></div><button class="button secondary" data-action="export" data-route="${route}">${icon('download', 17)} Exportar exemplo JSON</button></div></section>`;
  }
  function danfse() {
    return head('FERRAMENTAS / DOCUMENTO AUXILIAR', 'Gerador DANFSe', 'Conheça o fluxo de envio de XML e a apresentação de um documento demonstrativo.')
      + `<div class="workflow-grid"><section class="panel form-panel"><div class="form-header"><div class="tool-icon sand">${icon('document', 24)}</div><div><h2>Documento de exemplo</h2><p>Use a amostra fictícia disponibilizada neste protótipo.</p></div></div><div class="upload-zone" id="dropzone"><div class="upload-icon">${icon('upload', 27)}</div><h3>Comece com um XML fictício.</h3><p>Carregue a amostra pronta ou selecione o arquivo de exemplo.<br>Documentos reais não são aceitos nesta etapa.</p><div class="upload-actions"><button class="button primary" data-action="load-xml">${icon('filecheck', 17)} Usar XML de exemplo</button><label class="button secondary" for="xml-file">Selecionar amostra XML</label><input type="file" id="xml-file" class="file-input" accept=".xml,application/xml,text/xml" aria-label="Selecionar arquivo XML de exemplo"></div></div>${state.xmlLoaded ? `<div class="file-status">${icon('filecheck', 25)}<div><strong>nfse-exemplo-demonstrativo.xml</strong><small>Amostra fictícia carregada · Somente nesta sessão</small></div><button class="icon-button" data-action="remove-xml" aria-label="Remover amostra">×</button></div>` : ''}${state.xmlError ? `<div class="notice notice-red data-error" id="xml-error" role="alert">${icon('alert', 17)}<span>${esc(state.xmlError)}</span></div>` : ''}<div class="fields gap-top">${field('Situação no exemplo', 'Demonstração · Sem consulta fiscal')}${field('Valor do serviço fictício', money(4800))}</div><div class="form-actions"><button class="button secondary" data-action="download-xml">${icon('download', 17)} Baixar XML de exemplo</button><button class="button primary" data-action="preview">${icon('eye', 17)} Visualizar prévia</button></div></section><aside class="aside-note">${icon('info', 25)}<h3>Prévia de apresentação</h3><p>O documento demonstra o fluxo. Não foi gerado pelo serviço oficial e não segue necessariamente seu layout final.</p><ul><li>Não é uma nota fiscal emitida.</li><li>Não comprova autenticidade ou autorização.</li><li>Não consulta a situação da nota.</li></ul><p class="muted">A integração com o gerador oficial acontecerá na VM interna, após os testes técnicos.</p></aside></div>${state.preview ? invoice() : ''}`;
  }
  function invoice() {
    return `<section class="panel result-panel document-preview" id="document-preview" tabindex="-1" aria-labelledby="document-title"><div class="panel-head"><div><h2 id="document-title">Prévia demonstrativa</h2><p>Representação fixa da amostra fictícia.</p></div><a class="button secondary" href="./amostras/danfse-demonstrativo.pdf" download="DANFSe-DEMONSTRACAO-SEM-VALOR-FISCAL.pdf">${icon('download', 17)} Baixar PDF de exemplo</a></div><div class="invoice"><div class="invoice-banner">DEMONSTRAÇÃO · SEM VALOR FISCAL</div><div class="invoice-heading"><div><strong>DANFSe</strong><p>Documento auxiliar de exemplo</p></div><span>AMOSTRA DEMO-001<br>01/12/2026</span></div><h4>Prestador fictício</h4><p>EMPRESA FICTÍCIA DE EXEMPLO</p><h4>Tomador fictício</h4><p>CLIENTE FICTÍCIO DE EXEMPLO</p><h4>Descrição do serviço</h4><p>Prestação de serviço exclusivamente demonstrativa.</p><h4>Valor do serviço de exemplo</h4><p class="invoice-money">${money(4800)}</p><div class="invoice-footer">Documento ilustrativo. Não é uma NFS-e autorizada, não possui assinatura fiscal e não foi gerado pelo motor oficial.</div></div></section>`;
  }
  function security() {
    const sources = [
      ['Regime Regular', 'calculator', '', 'calculadora-rtc-regime-regular', '0d4b073da96db8d015e50736d1552bbc7623224e'],
      ['Simples Nacional', 'briefcase', 'blue', 'calculadora-rtc-simples-nacional', 'a926d5a76095ac0295a6612a9a54db7ffead2396'],
      ['Gerador DANFSe', 'document', 'sand', 'calculadora-rtc-gerador-danfse', '8d79e6b2f7fad6375340afcb51c85ed370c64a14']
    ];
    return head('SOBRE O AMBIENTE', 'Transparência desde o início.', 'O que este protótipo faz, quais dados utiliza e o que muda na próxima etapa.')
      + `<div class="two-columns"><section class="panel"><div class="panel-head"><div><h2>Seus dados neste ambiente</h2><p>Uma experiência demonstrativa, com limites claros.</p></div>${icon('shield', 24)}</div><ul class="security-list"><li>${icon('check', 18)}<span>Somente cenários e arquivos fictícios fornecidos pelo protótipo.</span></li><li>${icon('check', 18)}<span>Sem chamadas às APIs, analytics, serviços externos ou inteligência artificial.</span></li><li>${icon('check', 18)}<span>Sem cookies, armazenamento local ou histórico persistente do aplicativo.</span></li><li>${icon('check', 18)}<span>Recarregar a página limpa os resultados da sessão.</span></li><li>${icon('info', 18)}<span>Arquivos que você baixar permanecem no seu computador.</span></li></ul></section><section class="panel"><div class="panel-head"><div><h2>Estado da versão</h2><p>As integrações abaixo ainda não estão ativas.</p></div><span class="badge-outline">PROTÓTIPO</span></div><div class="version-list"><div class="version-row"><span>Interface demonstrativa</span><strong>${DEMO.version}</strong></div><div class="version-row"><span>Motores de cálculo</span><strong>Não conectados</strong></div><div class="version-row"><span>Base tributária</span><strong>Não carregada</strong></div><div class="version-row"><span>Resultados</span><strong>Fixtures fictícias</strong></div><div class="version-row"><span>Referência dos exemplos</span><strong>01/12/2026</strong></div></div><p class="tagline">Este aplicativo é um protótipo independente. Não é um serviço oficial da Receita Federal.</p></section></div>
      <section class="section-block"><div class="section-title"><h2>Integrações previstas</h2><span>Fontes de referência do blueprint</span></div><div class="integrations-grid">${sources.map(([name, glyph, color, repo, sha]) => `<article class="source-card"><div class="tool-icon ${color}">${icon(glyph, 24)}</div><h3>${name}</h3><span class="subtle-badge">Integração pendente</span><p>Revisão examinada no blueprint; não é uma conexão ativa.</p><code>Referência: ${sha.slice(0, 12)}</code><a href="https://github.com/ReceitaFederal/${repo}/tree/${sha}" target="_blank" rel="noopener noreferrer">Consultar código de referência</a></article>`).join('')}</div></section><section class="panel section-block"><h2>Próxima etapa: operação na VM interna</h2><p>O portal será conectado aos três motores por um servidor intermediário, com validação das entradas, limites de uso e proteção dos dados. Projetos mantém o controle de acesso existente; login adicional, SSO e MFA ficam como recomendações futuras.</p><div class="notice notice-amber">${icon('alert', 18)}<span>Antes de usar documentos reais, a implantação precisa passar pelos testes técnicos e pela homologação fiscal da Contabilidade.</span></div></section>`;
  }
  function render(focus = false) {
    const views = { inicio: home, regular: () => workflow('regular'), simples: () => workflow('simples'), danfse, seguranca: security };
    document.getElementById('app').innerHTML = shell(views[state.route]());
    document.title = `${names[state.route]} · RTC Espaço contábil`;
    if (focus) document.querySelector('#main').focus({ preventScroll: true });
    bindUpload();
  }
  function setRoute() {
    const requested = location.hash.slice(1).split('?')[0];
    const route = routes.has(requested) ? requested : 'inicio';
    if (requested && !routes.has(requested)) history.replaceState(null, '', '#inicio');
    state.route = route; state.menu = false;
    render(true); window.scrollTo(0, 0);
  }
  function download(name, content, type) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  function exportExample(route) {
    const result = state.results[route]; if (!result) return;
    const fixture = DEMO[route][result.scenario];
    const exported = { ambiente: 'DEMONSTRACAO', sem_valor_fiscal: true, origem_dos_valores: 'Fixture fixa, não calculada pelos motores da Receita', prototipo: DEMO.version, id_demonstracao: result.id, ferramenta: names[route], data_exemplo: DEMO.date, resultado_parcial: fixture.rows.some(r => r.error), referencia: fixture.reference, itens: fixture.rows, aviso: 'Arquivo demonstrativo. Não representa apuração, aprovação fiscal ou resultado oficial.' };
    download(`RTC-DEMO-${route}-${result.scenario}.json`, JSON.stringify(exported, null, 2), 'application/json;charset=utf-8');
    toast('Exemplo JSON exportado com a identificação de demonstração.');
  }
  function bindUpload() {
    const zone = document.getElementById('dropzone');
    const input = document.getElementById('xml-file');
    if (!zone || !input) return;
    input.addEventListener('change', () => { if (input.files[0]) acceptFile(input.files[0]); });
    zone.addEventListener('dragover', event => { event.preventDefault(); zone.classList.add('dragging'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('dragging'));
    zone.addEventListener('drop', event => { event.preventDefault(); zone.classList.remove('dragging'); if (event.dataTransfer.files[0]) acceptFile(event.dataTransfer.files[0]); });
  }
  async function acceptFile(file) {
    state.xmlLoaded = false; state.preview = false;
    if (file.size > 20 * 1024) { state.xmlError = 'Nesta demonstração, use somente a amostra XML disponibilizada, com até 20 KB.'; render(); return; }
    try {
      const content = (await file.text()).replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim();
      if (content !== DEMO.xml.trim()) {
        state.xmlError = 'Arquivo não aceito. Use “Baixar XML de exemplo” ou “Usar XML de exemplo”. Documentos reais e outros XMLs não são processados neste protótipo.';
      } else { state.xmlLoaded = true; state.xmlError = ''; toast('Amostra fictícia carregada para demonstração.'); }
    } catch { state.xmlError = 'Não foi possível ler o arquivo. Use a amostra fictícia disponível.'; }
    if (state.route === 'danfse') render();
  }
  function guide() { document.getElementById('guide-dialog').showModal(); }
  document.getElementById('close-guide').addEventListener('click', () => document.getElementById('guide-dialog').close());
  document.getElementById('start-guide').addEventListener('click', () => document.getElementById('guide-dialog').close());
  document.getElementById('guide-dialog').addEventListener('click', event => { if (event.target === event.currentTarget) { const rect = event.currentTarget.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) event.currentTarget.close(); } });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && state.menu) { state.menu = false; render(); document.querySelector('[data-action="menu"]').focus(); } });
  document.addEventListener('click', event => {
    if (event.target.closest('.skip-link')) { event.preventDefault(); document.getElementById('main').focus(); return; }
    const el = event.target.closest('[data-action]'); if (!el || el.disabled) return;
    const action = el.dataset.action;
    if (action === 'guide') guide();
    if (action === 'menu' || action === 'close-menu') { state.menu = action === 'menu' ? !state.menu : false; render(); }
    if (action === 'reset') { const route = el.dataset.route; operationToken++; state.busy = null; state.scenarios[route] = 'complete'; delete state.results[route]; render(); toast('Cenário restaurado para o exemplo inicial.'); }
    if (action === 'export') exportExample(el.dataset.route);
    if (action === 'load-xml') { state.xmlLoaded = true; state.xmlError = ''; state.preview = false; render(); toast('Amostra fictícia carregada. Você já pode abrir a prévia.'); }
    if (action === 'remove-xml') { state.xmlLoaded = false; state.preview = false; state.xmlError = ''; render(); }
    if (action === 'download-xml') { download('nfse-exemplo-demonstrativo.xml', DEMO.xml, 'application/xml;charset=utf-8'); toast('Amostra XML fictícia disponível para download.'); }
    if (action === 'preview') {
      if (!state.xmlLoaded) { state.xmlError = 'Carregue a amostra fictícia antes de visualizar a prévia.'; render(); return; }
      const wasPreview = state.preview; state.preview = true; state.xmlError = ''; if (!wasPreview) record('danfse'); render();
      document.getElementById('document-preview').focus({ preventScroll: true }); document.getElementById('document-preview').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
  document.addEventListener('change', event => {
    if (event.target.id === 'scenario-select') {
      const route = state.route; if (!['regular', 'simples'].includes(route)) return;
      operationToken++; state.busy = null;
      state.scenarios[route] = event.target.value === 'partial' ? 'partial' : 'complete'; delete state.results[route]; render(); document.getElementById('scenario-select').focus();
    }
  });
  document.addEventListener('submit', event => {
    if (event.target.id !== 'scenario-form') return;
    event.preventDefault();
    const route = event.target.dataset.route; if (state.busy) return;
    const scenario = state.scenarios[route]; const token = ++operationToken; state.busy = route; render();
    setTimeout(() => {
      if (token !== operationToken) return;
      state.busy = null;
      const id = `DEMO-${route === 'regular' ? 'REG' : 'SN'}-${String(++sequence).padStart(3, '0')}`;
      state.results[route] = { scenario, id }; record(route, scenario === 'partial');
      if (state.route === route) { render(); const result = document.getElementById('result'); result.focus({ preventScroll: true }); result.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
      toast('Retorno fictício preparado. Nenhuma API foi consultada.');
    }, 650);
  });
  window.addEventListener('hashchange', setRoute);
  setRoute();
})();
