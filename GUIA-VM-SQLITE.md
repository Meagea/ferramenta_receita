# Piloto interno com SQLite · v0.3

Esta versão implementa persistência e gestão gerencial para uma ME/EPP do Simples Nacional prestadora de serviços. É um piloto para homologação por Contabilidade e Projetos. Não é um emissor fiscal, não transmite PGDAS-D e não substitui a responsabilidade profissional contábil.

Para preparação de NFS-e e acesso A1/A3/gov.br, consulte [o guia de Curitiba](EMISSAO-NFSE-CURITIBA.md). A emissão assistida ocorre no portal oficial; a integração automática ainda não foi implementada.

## Executar na VM

Pré-requisito: Node.js 24 LTS atualizado, no mínimo 24.19.0, com SQLite embarcado 3.51.3 ou superior. A aplicação verifica a versão do SQLite ao abrir o banco. Não há pacote npm para instalar. Use disco local da VM; não coloque o banco em SMB/NFS, OneDrive ou pasta sincronizada.

No diretório do projeto:

```powershell
npm run check
npm test
npm start
```

Abra `http://127.0.0.1:4174/` na própria VM. O banco vazio é criado em `var/rtc.sqlite`. Na interface, cadastre a empresa, os serviços e o histórico. Nada é importado da demonstração pública. Um banco corresponde a um único CNPJ.

Para operação persistente, Projetos deve executar o processo como serviço com usuário dedicado e reinício controlado. Use `node server/start.mjs` como comando do serviço, diretório de trabalho do projeto e variáveis abaixo. Não execute como administrador/root.

```powershell
# Exemplo: ajuste domínio e caminhos para a VM.
$env:RTC_DB_PATH = 'C:\RTC-Dados\rtc.sqlite'
$env:RTC_PUBLIC_ORIGIN = 'https://rtc.interno.exemplo'
$env:RTC_BIND_IP = '127.0.0.1'
$env:PORT = '4174'
npm start
```

O domínio é um exemplo. Para acesso pelos computadores da equipe, o gateway de Projetos termina HTTPS e encaminha as requisições para `127.0.0.1:4174`, preservando `Host: rtc.interno.exemplo`. A origem inclui a porta caso não seja a padrão. Publicar na raiz desse domínio, sem prefixo de caminho. Não usar wildcard em CORS nem disponibilizar a porta diretamente na Internet. O padrão do servidor é loopback; um IP privado específico também é aceito se necessário.

O login já administrado por Projetos permanece fora desta implementação. A aplicação não cria usuários, senhas nem perfis. A cookie de sessão e o token CSRF protegem requisições; não identificam usuários e não equivalem a autenticação. Todos os usuários que alcançam a aplicação têm as mesmas permissões. SSO/MFA e identidade autenticada na auditoria ficam como recomendações para evolução, conforme combinado. Para uso interno, mantenha o controle de acesso existente no gateway/rede de Projetos.

## Dados e proteção

- SQL usa parâmetros preparados, chaves estrangeiras e tabelas STRICT. Valores monetários são inteiros em centavos.
- SQLite opera em WAL, com `synchronous=FULL`, transações e espera limitada para escrita. Use uma instância do servidor por banco. Mantenha `.sqlite`, `-wal` e `-shm` juntos no disco local enquanto o serviço estiver ativo.
- Restrinja a pasta de dados e backups ao usuário do serviço e aos administradores responsáveis. No Windows, configure ACLs NTFS: o `mode` de diretório do Node não substitui ACLs. Verifique essas permissões antes de inserir dados reais.
- Use a proteção de disco/volume e backups da infraestrutura. SQLite padrão não cifra o arquivo sozinho. A aplicação não recebe certificados A1/A3, senhas fiscais ou tokens externos.
- API exige mesma origem, cookie de sessão, token CSRF e chave de idempotência para alterações. Sessões expiram após oito horas; recarregar renova o contexto quando necessário. Não há CORS aberto.
- A pasta pública é somente `dist`. O banco e backups estão no `.gitignore`; nunca os adicione forçadamente ao Git nem os copie para `dist`. Logs de erro não imprimem dados fiscais.
- Conciliações são parciais e transacionais, com limite por saldo; desfazer gera estorno. Fechamentos são preservados, mesmo após reabertura justificada. A trilha local não é inviolável contra um administrador do banco; responsáveis informados são declaratórios.
- O aplicativo não restaura dados via upload nem oferece endpoint público de backup. Exportar JSON contém dados da empresa: guarde o relatório no ambiente controlado.

## Backup e restauração

Backup consistente pela API do SQLite, inclusive com o servidor ativo:

```powershell
npm run backup -- 'C:\RTC-Dados\rtc.sqlite' 'C:\RTC-Backups\rtc-2026-12-01.sqlite'
```

O destino deve ser novo e ficar fora de `dist`. O comando verifica a integridade da origem. Agende a execução pelo mecanismo de backup de Projetos; preserve múltiplas versões e uma cópia protegida em outro local. Uma exportação JSON não substitui o backup do banco.

Para testar restauração, pare uma instância de homologação e escolha **um caminho novo**, em pasta vazia. Copie o arquivo de backup consistente para esse caminho, configure `RTC_DB_PATH` e inicie a instância. Confira cadastro, saldos, diário e fotografia de fechamento. Nunca copie um `.sqlite` ativo isoladamente ou misture o arquivo restaurado com `-wal`/`-shm` de outro banco. Preserve o banco anterior; a restauração operacional deve ocorrer com o serviço parado e após teste em homologação.

O conjunto de testes cobre persistência, reabertura do banco e restauração de backup; isso não substitui o teste periódico com o procedimento da VM.

## Roteiro de homologação contábil

1. Cadastrar empresa e regime de reconhecimento. O formato do CNPJ é conferido, mas situação cadastral e dígitos verificadores não são consultados nem homologados automaticamente.
2. Cadastrar serviço, anexo, vigência e revisor. O sistema não infere enquadramento legal a partir de CNAE.
3. Registrar receitas históricas dos 12 meses anteriores e folha/encargos elegíveis ao fator R. Zero e dado desconhecido são distintos. O histórico é informado manualmente: confira sua consistência com os documentos e com a escrituração oficial a cada competência.
4. Emitir NFS-e no emissor autorizado, guardar XML e DANFSe no repositório fiscal da empresa e registrar aqui referência, bruto e retenções conferidas. Esta versão não importa, guarda ou valida XML oficial.
5. Registrar despesas. Importar extrato normalizado de até 200 movimentos por lote no formato `id;data;descricao;valor`. Data `AAAA-MM-DD`, valores sem milhar, saída negativa. IDs devem ser únicos e estáveis no banco inteiro; use prefixo de conta se houver mais de uma. Sem ponto e vírgula/quebra de linha dentro de campo. Não há conexão bancária automática.
6. Vincular entradas a recebíveis e saídas a despesas, conferindo pagamentos parciais. Movimentos sem contrapartida prevista, transferências, juros e abertura de saldo exigem análise externa; não force um vínculo para fechar o mês. O cadastro de um lançamento manual não concilia o extrato.
7. Revisar diário e balancete gerenciais. Notas, despesas e conciliações geram partidas; lançamentos manuais simples permitem ajustes balanceados. O plano é simplificado, sem centros de custo e sem escrituração societária completa.
8. Conferir a prévia com o PGDAS-D oficial e os documentos da competência. Registrar obrigações/protocolos manualmente; a aplicação não confirma transmissão ou pagamento em fontes oficiais.
9. Fechar gerencialmente após conferir o extrato. Pendências fiscais podem continuar existentes: fechamento gerencial não comprova quitação nem regularidade fiscal. A reabertura exige responsável e motivo e preserva a fotografia anterior.

## Escopo da prévia tributária

Esta prévia é uma implementação própria assistida; **não executa os motores dos três repositórios da Receita**. Os módulos legados continuam demonstrações por fixtures. Não confundir a calculadora de IBS/CBS da reforma com a apuração integral do Simples Nacional.

Regras implementadas: competências de 2026, regime de competência, empresa com 12 meses completos anteriores à competência, operações comuns de serviços nacionais e RBT12 até R$ 1,8 milhão. Anexos III/IV/V e seleção III/V pelo fator R de 28%, conforme classificação explicitamente revisada. Alíquota efetiva calculada a partir das faixas incluídas e arredondamento em centavos. Fonte de referência: [LC 123 e anexos](https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp123.htm).

Faltando histórico, revisão ou vigência, ou havendo retenções, operação especial, início de atividade, regime de caixa, outra competência anual ou faixa fora do escopo, a prévia retorna **pendente**, sem um DAS estimado. Não transforma dados ausentes em imposto zero. Em 2027, exige atualização e homologação antes de calcular.

Retenções são registradas para controle de bruto/líquido; não são calculadas nem abatidas automaticamente do DAS. CPP do Anexo IV, folha, pró-labore, tributos fora do DAS, segregações especiais, sublimites, exportação, benefícios, obrigações municipais e federais completas não estão implementados. A aplicação não decide se um caso é especial: o responsável precisa identificá-lo e sinalizá-lo. A validade das regras para cada empresa depende de homologação contábil.

## GitHub Pages

`gestao.html` usa um adaptador de demonstração em memória. Recarregar descarta as alterações. Use somente dados fictícios. Não há SQLite executando no Pages, banco no navegador ou conexão com a VM. O workflow publica **apenas `dist`**, após verificações e testes. O código do servidor é público, mas não é executado pelo Pages.

## Referências técnicas

- [Node.js 24: SQLite e backup](https://nodejs.org/docs/latest-v24.x/api/sqlite.html)
- [Quando usar SQLite](https://www.sqlite.org/whentouse.html)
- [WAL, arquivos auxiliares e correção de corrupção](https://www.sqlite.org/wal.html)
