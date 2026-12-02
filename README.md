# RTC · Espaço contábil

**Abrir protótipo:** [meagea.github.io/ferramenta_receita](https://meagea.github.io/ferramenta_receita/)

Repositório público por autorização do responsável. Contém demonstrações com dados fictícios e o código do servidor interno; não contém banco de dados da empresa.

A versão 0.3 acrescenta cadastro de tomadores e preparação de NFS-e B2B com escolha A1, A3 ou gov.br. O [guia de emissão de Curitiba](EMISSAO-NFSE-CURITIBA.md) distingue o fluxo assistido no portal oficial da integração automática ainda pendente. A versão 0.2 acrescentou **gestão persistente em SQLite para VM interna**. Consulte o [guia de execução e homologação](GUIA-VM-SQLITE.md). Abra a [demonstração de gestão](https://meagea.github.io/ferramenta_receita/gestao.html) para explorar os módulos sem persistência. Para o servidor: Node.js 24.19.0 ou superior da linha 24, `npm test` e `npm start`; acesso inicial em `http://127.0.0.1:4174`. Login próprio permanece fora do escopo; Projetos mantém o controle de acesso existente.

Os módulos legados abaixo são um protótipo navegável para avaliar os fluxos de Regime Regular, Simples Nacional e DANFSe. Usa somente fixtures fictícias, sem cálculo tributário e sem conexão com as APIs da Receita. Não é um produto oficial da Receita Federal.

## Explorar localmente

A pasta `dist` já contém o aplicativo pronto. Abra `dist/index.html` num navegador moderno. Não é necessário instalar dependências. Para uma prévia HTTP com Node.js 24.19.0 ou superior da linha 24:

```sh
npm run check
npm run dev
```

Abra o endereço exibido, normalmente `http://127.0.0.1:4173`. O servidor de desenvolvimento aceita somente conexões locais. `Ctrl+C` encerra a prévia. Não use esse servidor como servidor de produção.

## O que está funcionando

- Navegação entre visão geral, dois regimes, DANFSe e segurança/versões.
- Cenários fictícios completos e parciais, com pendência por item.
- Exportação JSON que mantém o aviso de demonstração e os erros do cenário.
- Download de XML fictício; carregamento somente dessa amostra e prévia demonstrativa.
- PDF de exemplo identificado como SEM VALOR FISCAL. O arquivo é fixo e não foi gerado pelo serviço oficial.
- Atividade apenas em memória durante a sessão; recarregar limpa os resultados.
- Layout responsivo, navegação por teclado e guia de avaliação.

Os valores são fixos. Selecionar um cenário não executa regras legais, alíquotas oficiais ou cálculo fiscal. Os códigos DEMO não são classificações tributárias reais. Nesta etapa não há campo para carregar dados fiscais reais. Outros XMLs são rejeitados localmente, sem envio de conteúdo.

## Publicar em github.io

A publicação é acionada manualmente pelo workflow e está ativa no repositório Meagea/ferramenta_receita. Não contém endereço de API interna, credenciais nem dados da empresa.

1. Projetos cria um repositório próprio, por exemplo `rtc-prototipo`, na conta/organização escolhida. Não alterar os repositórios da Receita.
2. Enviar o conteúdo desta pasta, incluindo `dist`, `scripts`, `package.json` e `.github/workflows/pages.yml`. O ZIP de entrega preserva a pasta oculta `.github`; o upload web costuma ocultá-la. Para esse caso, usar Git ou criar o arquivo de workflow pela interface.
3. Em **Settings → Pages → Build and deployment**, escolher **GitHub Actions**.
4. Em **Actions → Publicar protótipo no GitHub Pages → Run workflow**, executar a publicação a partir da branch que contém os arquivos.
5. Abrir o endereço retornado pelo job. Num repositório de projeto, normalmente será `https://CONTA.github.io/rtc-prototipo/`.

O workflow é manual: um push não publica sozinho. As Actions estão fixadas nos commits oficiais consultados em 01/12/2026. Não há build de dependências ou token pessoal necessário. As permissões de publicação são limitadas ao job.

Também é possível publicar apenas o conteúdo de `dist` usando uma branch de publicação já mantida por Projetos. Os caminhos de recursos são relativos e a navegação usa fragmentos (`#regular`, por exemplo), para funcionar em subpastas sem regra de redirecionamento.

O Pages pode ser público mesmo quando o código está num repositório privado; publicação privada depende de GitHub Enterprise Cloud. Validar a audiência com Projetos. Não incluir documentos reais, marca interna sensível ou credenciais no protótipo.

Documentação oficial:
- https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages
- https://docs.github.com/en/enterprise-cloud@latest/pages/getting-started-with-github-pages/changing-the-visibility-of-your-github-pages-site

## Decisões técnicas

HTML, CSS e JavaScript locais, sem framework ou etapa de instalação. Essa escolha simplifica a demonstração e a publicação em Pages. Não foram adicionados CDN, analytics, fontes remotas, armazenamento local ou service worker. A CSP do HTML bloqueia conexões de dados (`connect-src 'none'`). Os links de fontes, quando acionados, abrem o GitHub. A hospedagem ainda pode registrar metadados de acesso; “sem envio externo” na interface se refere ao processamento dos cenários, não aos logs do provedor de hospedagem.

O login da fase inicial continua fora do escopo do protótipo, conforme definido: o controle do ambiente operacional ficará com Projetos. SSO e MFA são recomendações futuras.

## Próxima etapa de integração

Manter o desenho do blueprint da VM: navegador → gateway HTTPS → portal/BFF → motores privados. Substituir fixtures por contratos de API validados somente nessa etapa, com tratamento de erro, limites, revisão da CSP/CORS e homologação fiscal. Uma mudança para React/TypeScript é possível se o time preferir, mas não é necessária para avaliar o protótipo.

Fontes de referência, ainda não conectadas:
- ReceitaFederal/calculadora-rtc-regime-regular, revisão `0d4b073da96db8d015e50736d1552bbc7623224e`.
- ReceitaFederal/calculadora-rtc-simples-nacional, revisão `a926d5a76095ac0295a6612a9a54db7ffead2396`.
- ReceitaFederal/calculadora-rtc-gerador-danfse, revisão `8d79e6b2f7fad6375340afcb51c85ed370c64a14`.

## Roteiro de avaliação

1. Explorar os três acessos na visão geral.
2. Abrir Regime Regular, visualizar o cenário completo, depois o cenário com erro e exportar o JSON.
3. Repetir no Simples Nacional; conferir a mensagem de subtotal no cenário parcial.
4. No DANFSe, testar “Visualizar prévia” sem arquivo, carregar o exemplo e baixar o PDF.
5. Baixar e selecionar a amostra XML; outro XML deve ser rejeitado.
6. Conferir o uso em celular e por teclado.
7. Recarregar a página: a atividade e os resultados da sessão devem desaparecer.

O comportamento do protótipo não valida segurança da implantação futura ou correção tributária. Os testes técnicos e fiscais do blueprint continuam necessários antes de dados reais.
