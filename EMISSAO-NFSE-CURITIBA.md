# NFS-e B2B em Curitiba · acesso A1, A3 e gov.br

## Entrega desta versão

O protótipo permite cadastrar empresas clientes (tomadores), escolher A1/A3/gov.br, preparar a prestação, discriminar valores e retenções, conferir a ficha e preservar uma revisão. Na VM, esses registros ficam no SQLite; no Pages, somente em memória com dados fictícios.

**Esta entrega ainda não transmite DPS, não assina XML e não recebe autorização fiscal por API.** O acesso assistido abre o Emissor Nacional em outra aba. Os dados não são preenchidos automaticamente no portal. A emissão efetiva, o download do XML autorizado e do DANFSe ocorrem no ambiente oficial. O aplicativo não afirma que uma nota foi emitida porque o usuário abriu o portal ou revisou uma ficha.

Curitiba migrou a emissão de NFS-e para o Emissor Nacional. O guia municipal indica ingresso dos optantes do Simples em 01/11/2025 e dos demais contribuintes em 01/01/2026. Fontes consultadas em 01/12/2026:

- [Prefeitura: guia de migração](https://lp.curitiba.pr.gov.br/notanacional/).
- [Prefeitura: acesso e emissão de NFS-e](https://servicos.curitiba.pr.gov.br/iss-curitiba-acesso-ao-sistema-emissao-da-nota-curitibana-nfs-e/601).
- [Portal Nacional: perguntas de acesso, certificado e representação](https://www.gov.br/nfse/pt-br/perguntas-frequentes/teste-do-perguntas).
- [Documentação de produção da NFS-e](https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual).

## Como usar agora

1. Cadastrar o prestador e os serviços conferidos em Cadastro da empresa e Serviços e anexos.
2. Em Empresas clientes, cadastrar o CNPJ do tomador, razão social, endereço e município/IBGE. O sistema verifica formato e DV do CNPJ, inclusive alfanumérico; não consulta existência, situação cadastral nem correspondência entre nome/endereço/CNPJ. O revisor precisa conferir esses dados.
3. Em Preparar NFS-e, criar a prestação com referência interna, modalidade A1/A3/gov.br, tomador, serviço, data, código nacional de seis dígitos, descrição, valor e retenções conferidas. O código interno do serviço e o código nacional são campos distintos. Não escolher códigos por aproximação.
4. Conferir a ficha, registrar o responsável e baixar o JSON se necessário. O JSON é uma ficha interna, não uma DPS, não um XML autorizado e não deve ser importado como nota em outro sistema.
5. Abrir o emissor oficial, autenticar e selecionar o CNPJ autorizado. Preencher os dados e demais campos exigidos pelo emissor, revisar e emitir no portal. O rascunho não cobre todos os campos e exceções fiscais.
6. Guardar o XML autorizado e o DANFSe na pasta fiscal controlada da empresa. Em Notas e recebíveis, registrar a nota efetivamente emitida uma única vez. O rascunho não gera receita nem recebível automaticamente, evitando confusão e dupla contagem.

## Modalidades de acesso

| Modalidade | Uso nesta versão | Integração futura |
| --- | --- | --- |
| A1 | Portal oficial, utilizando o certificado instalado e aceito pelo emissor | Assinatura da DPS e comunicação autenticada no servidor interno, após implementação e homologação |
| A3 | Portal oficial, com o dispositivo ou serviço de assinatura compatível e componentes do fornecedor | Adaptador específico para token/cartão/nuvem; a VM não lê automaticamente o certificado do computador do usuário |
| gov.br | Portal oficial, conta prata/ouro, login por CPF e seleção do perfil do CNPJ representado/autorizado | Fluxo assistido; eventual integração gov.br para login próprio exige análise e autorização separadas e não substitui a assinatura fiscal |

Não há campos de upload de certificado, senha, PIN, código MFA ou credencial gov.br no aplicativo. Ele não recebe nem reutiliza cookies do emissor. O certificado e a sessão fiscal do titular ficam nos mecanismos próprios de cada modalidade. Abrir um link do portal não faz login nem concede representação sobre um CNPJ.

## Plano para emissão direta A1 — implementação pendente

O A1 informado pelo responsável permite projetar a integração automática, mas a existência do arquivo não ativa o conector. A implementação deve contemplar:

1. **Configuração local por Projetos.** Identificar CNPJ prestador, inscrição municipal, código IBGE 4106902, regime de apuração, representante/autorização e parâmetros municipais. Definir série e sequência de DPS sem colisão com outros emissores. Guardar A1 e segredo fora de `dist`, Git e banco; restringir ACLs ao serviço. Não enviar certificado/senha por chat.
2. **Homologação separada.** Consultar as especificações e XSD vigentes no portal oficial. Instalar versões fixadas das bibliotecas escolhidas para XMLDSig e leitura segura de certificado; validar dependências. Não implementar canonicalização XML ou criptografia de assinatura manualmente. Confirmar validade, titularidade, cadeia e usos do certificado.
3. **DPS validada.** Mapear os campos reais do formulário para o leiaute oficial, incluindo os campos que o rascunho simplificado não possui. Validar XSD, regime, enquadramento, parâmetros municipais, retenções e particularidades. Conferir com Contabilidade o tratamento fiscal antes de liberar cada serviço.
4. **Assinatura e transmissão.** Assinar a DPS no servidor, usar HTTPS com autenticação exigida pelo serviço e validar TLS. Endereços oficiais por ambiente, sem URLs arbitrárias vindas do navegador. Não usar certificados de teste em produção nem desligar a validação de TLS.
5. **Fila fiscal durável.** Reservar o número e o identificador da DPS uma única vez. Persistir estados preparado, assinado, enviado, autorizado, rejeitado e resultado desconhecido. Não segurar uma transação SQLite enquanto aguarda rede. Após timeout, consultar a DPS antes de retransmitir; nunca criar uma nova sequência só para tentar de novo.
6. **Resposta fiscal.** Conferir identidade, valores, competência e chave do retorno. Guardar XML, protocolo e hash em armazenamento privado. Somente uma autorização de produção validada pode gerar a nota/recebível; homologação deve ter estados e dados separados. Disponibilizar download autenticado, sem URL pública de XML.
7. **Entrada em produção.** Testar assinatura, rejeição, timeout, recuperação por DPS, concorrência, certificado vencido, download, duplicidade e restauração. Homologar com Contabilidade. A integração de produção depende dessa implementação, configuração e aceite dos testes; não basta definir uma variável de ambiente.

## Plano A3 — integração local pendente

Inicialmente, usar o portal oficial. Para automatizar dentro do aplicativo, Projetos deve levantar se o A3 é token, cartão ou nuvem, o fornecedor, o sistema operacional e o middleware/SDK suportado. O componente apropriado pode ser PKCS#11, repositório nativo ou API do fornecedor; não existe um único adaptador universal incluído nesta entrega.

Um eventual assinador local deve exigir presença/autorização do titular, origem permitida, desafio único, validade curta e vínculo ao hash exato da prestação revisada. Validar a assinatura e o certificado no servidor antes da transmissão. Não usar um serviço localhost com CORS aberto, nem pedir ao usuário para exportar a chave privada ou desativar a proteção do token. Definir separadamente a autenticação do canal fiscal de transmissão: assinar com A3 não resolve por si só o certificado TLS do servidor.

## Plano gov.br

Manter o login e as confirmações no domínio oficial. O titular acessa o emissor com CPF e seleciona o perfil de pessoa jurídica que pode representar. A ferramenta não deve solicitar senha gov.br, capturar sessão, automatizar MFA ou apresentar conta gov.br como certificado para a API fiscal.

O login interno já controlado por Projetos permanece como definido: SSO/MFA próprios do aplicativo são recomendações de evolução, não exigências acrescentadas a esta entrega. Esse login interno é independente da autenticação necessária no emissor fiscal.

## Banco e preservação

O esquema sobe de versão 1 para 2, adicionando `recipients` e `invoice_drafts`, sem excluir os dados anteriores. Faça backup consistente antes de atualizar a instalação interna. Cada prestação preserva uma fotografia do prestador, do tomador, do serviço, dos valores e da modalidade; editar o cadastro do cliente não altera o rascunho anterior. Para corrigir o conteúdo, descarte justificadamente o rascunho e crie outro com nova referência. Fechamento gerencial bloqueia criação, revisão e descarte na competência; reabra o período com motivo antes da correção.

Revisão, descarte e abertura do portal não geram eventos fiscais. Esta versão não dispõe de estado `autorizada` que possa ser atribuído pelo navegador. Identidades de revisores continuam declaradas, não autenticadas pelo aplicativo.
