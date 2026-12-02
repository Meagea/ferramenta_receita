import { DatabaseSync, backup } from 'node:sqlite';
import { readFileSync, mkdirSync, chmodSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DomainError, ensure, text, cents, period, date, identifier, previewTax } from './domain.mjs';
import {cnpj,recipientInput,draftInput,ISSUANCE_INFO} from '../dist/assets/issuance-domain.js';

const now = () => new Date().toISOString();
export class Store {
  constructor(filename = ':memory:') {
    this.filename = filename;
    if (filename !== ':memory:') { mkdirSync(dirname(resolve(filename)), { recursive: true, mode: 0o700 }); }
    this.db = new DatabaseSync(filename, { enableForeignKeyConstraints: true, enableDoubleQuotedStringLiterals: false });
    const version = this.db.prepare('SELECT sqlite_version() value').get().value.split('.').map(Number);
    ensure(version[0] > 3 || (version[0] === 3 && (version[1] > 51 || (version[1] === 51 && version[2] >= 3))), 'Atualize o runtime: SQLite 3.51.3 ou superior é obrigatório para WAL.', 500);
    this.db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; PRAGMA trusted_schema=OFF;');
    const schema = this.db.prepare('PRAGMA user_version').get().user_version;
    ensure(schema <= 2, 'Banco de uma versão mais nova. Não executar downgrade.', 500);
    this.db.exec('BEGIN IMMEDIATE');
    try { this.db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8')); this.db.exec('PRAGMA user_version=2; COMMIT'); }
    catch (error) { this.db.exec('ROLLBACK'); throw error; }
    if (filename !== ':memory:' && process.platform !== 'win32') chmodSync(filename, 0o600);
  }
  close() { this.db.close(); }
  tx(fn) {
    if (this.db.isTransaction) return fn();
    this.db.exec('BEGIN IMMEDIATE');
    try { const value = fn(); this.db.exec('COMMIT'); return value; }
    catch (error) { this.db.exec('ROLLBACK'); if (error instanceof DomainError) throw error; if (/UNIQUE constraint/.test(error.message)) throw new DomainError('Já existe um registro com essa referência. Nenhum dado foi duplicado.', 409); throw error; }
  }
  execute(key,digest,fn) {
    return this.tx(()=>{const old=this.db.prepare('SELECT * FROM mutation_receipts WHERE key=?').get(key);if(old){ensure(old.digest===digest,'Identificador de operação reutilizado com dados diferentes.',409);return JSON.parse(old.result_json);}const result=fn();this.db.prepare('INSERT INTO mutation_receipts VALUES(?,?,?,?)').run(key,digest,JSON.stringify(result),now());return result;});
  }
  row(table, id) {
    ensure(['services','documents','expenses','bank_transactions','allocations','journals','recipients','invoice_drafts'].includes(table), 'Tabela não permitida.', 500);
    const row = this.db.prepare(`SELECT * FROM ${table} WHERE id=?`).get(identifier(id));
    ensure(row, 'Registro não encontrado.', 404); return row;
  }
  audit(action, entity, id = '', actor = 'operador do ambiente interno', reason = '') {
    this.db.prepare('INSERT INTO audit(action,entity,entity_id,actor,reason,created_at) VALUES(?,?,?,?,?,?)').run(action, entity, String(id), actor, reason, now());
  }
  assertOpen(month) { period(month); ensure(!this.db.prepare('SELECT id FROM closures WHERE month=? AND active=1').get(month), 'Competência encerrada. Reabra com justificativa antes de alterar os registros.', 409); }
  company() { return this.db.prepare('SELECT * FROM company WHERE id=1').get() || null; }
  saveRecipient(input){
    const value=recipientInput(input),keys=Object.keys(value);
    return this.tx(()=>{let id;if(input.id){id=identifier(input.id);ensure(this.row('recipients',id).cnpj===value.cnpj,'Para outro CNPJ, cadastre um novo tomador.');this.db.prepare(`UPDATE recipients SET ${keys.map(k=>`${k}=?`).join(',')},updated_at=? WHERE id=?`).run(...Object.values(value),now(),id);}else{id=Number(this.db.prepare(`INSERT INTO recipients(${keys.join(',')},created_at,updated_at) VALUES(${keys.map(()=>'?').join(',')},?,?)`).run(...Object.values(value),now(),now()).lastInsertRowid);}this.audit('tomador PJ salvo','recipients',id);return this.row('recipients',id);});
  }
  addDraft(input){
    const value=draftInput(input),company=this.company();ensure(company,'Cadastre a empresa prestadora primeiro.');
    const recipient=this.row('recipients',value.recipient_id),service=this.row('services',value.service_id);
    ensure(company.cnpj!==recipient.cnpj,'Este fluxo atende prestação para outra empresa.');
    return this.tx(()=>{this.assertOpen(value.competence);const payload={...value,company,recipient,service,provider:ISSUANCE_INFO.provider,fiscal_status:'not_issued',authorized_xml:null};const id=Number(this.db.prepare('INSERT INTO invoice_drafts(reference,recipient_id,service_id,competence,payload_json,created_at) VALUES(?,?,?,?,?,?)').run(value.reference,recipient.id,service.id,value.competence,JSON.stringify(payload),now()).lastInsertRowid);this.audit('rascunho B2B criado, sem emissão fiscal','invoice_drafts',id);return this.row('invoice_drafts',id);});
  }
  reviewDraft(id,input){
    const reviewer=text(input.reviewer,'Responsável pela revisão',100);ensure(input.confirmed===true,'Confirme a conferência dos dados e do tratamento tributário.');
    return this.tx(()=>{const row=this.row('invoice_drafts',id),payload=JSON.parse(row.payload_json);this.assertOpen(row.competence);ensure(row.status==='draft','Somente rascunhos abertos podem ser revisados.',409);cnpj(payload.company.cnpj);ensure(payload.company.reviewed_by,'O cadastro do prestador precisa estar conferido.');ensure(payload.service.reviewed_by&&payload.service.annex!=='PENDENTE','Classificação do serviço pendente de revisão.');ensure(payload.service.valid_from<=payload.service_date&&(!payload.service.valid_to||payload.service.valid_to>=payload.service_date),'Serviço fora da vigência.');this.db.prepare('UPDATE invoice_drafts SET status=\'reviewed\',reviewed_by=?,reviewed_at=? WHERE id=?').run(reviewer,now(),id);this.audit('rascunho revisado, ainda não emitido','invoice_drafts',id,reviewer);return this.row('invoice_drafts',id);});
  }
  discardDraft(id,input){return this.tx(()=>{const row=this.row('invoice_drafts',id);this.assertOpen(row.competence);ensure(row.status!=='discarded','Rascunho já descartado.',409);this.db.prepare('UPDATE invoice_drafts SET status=\'discarded\' WHERE id=?').run(id);this.audit('rascunho descartado, sem evento fiscal','invoice_drafts',id,undefined,text(input.reason,'Motivo',300));return {id};});}
  saveCompany(input) {
    const name = text(input.name, 'Razão social'), cnpj = text(input.cnpj, 'CNPJ', 18).replace(/[.\/-]/g, '').toUpperCase();
    ensure(/^[A-Z0-9]{12}\d{2}$/.test(cnpj), 'CNPJ: informe 14 posições no formato cadastral. A confirmação oficial não é feita automaticamente.');
    const municipality = text(input.municipality, 'Município', 100), state = text(input.state, 'UF', 2).toUpperCase();
    ensure(/^[A-Z]{2}$/.test(state), 'UF inválida.');
    const start = date(input.start_date), method = input.revenue_method;
    ensure(['competencia','caixa'].includes(method), 'Regime de reconhecimento inválido.');
    const reviewer = text(input.reviewed_by || '', 'Responsável pela conferência', 100, false);
    return this.tx(() => {
      const old = this.company();
      if (old) ensure(old.cnpj === cnpj, 'Este banco pertence a um único CNPJ. Use outra instalação/banco para uma empresa diferente.', 409);
      if (old && this.db.prepare('SELECT id FROM closures WHERE active=1 LIMIT 1').get()) ensure(old.start_date === start && old.revenue_method === method, 'Reabra os períodos encerrados antes de alterar parâmetros tributários históricos.', 409);
      this.db.prepare('INSERT INTO company VALUES(1,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,municipality=excluded.municipality,state=excluded.state,start_date=excluded.start_date,revenue_method=excluded.revenue_method,reviewed_by=excluded.reviewed_by,updated_at=excluded.updated_at').run(name, cnpj, municipality, state, start, method, reviewer, now());
      this.audit('cadastro atualizado','company',1,reviewer || undefined); return this.company();
    });
  }
  addService(input) {
    const code = text(input.code, 'Código', 40), name = text(input.name, 'Serviço'), annex = input.annex;
    ensure(['III','IV','V','FATOR_R','PENDENTE'].includes(annex), 'Anexo inválido.');
    const from = date(input.valid_from), to = input.valid_to ? date(input.valid_to) : '';
    ensure(!to || to >= from, 'Vigência final anterior à inicial.');
    const reviewer = text(input.reviewed_by || '', 'Responsável', 100, false);
    ensure(!reviewer || annex !== 'PENDENTE', 'Não marque uma classificação pendente como revisada.');
    return this.tx(() => {
      ensure(!this.db.prepare('SELECT id FROM services WHERE code=? AND valid_from<=? AND (valid_to=\'\' OR valid_to>=?)').get(code, to || '2099-12-31', from), 'Há uma versão deste código com vigência sobreposta. Cadastre outro código para preservar o histórico.', 409);
      const result = this.db.prepare('INSERT INTO services(code,name,annex,valid_from,valid_to,reviewed_by,created_at) VALUES(?,?,?,?,?,?,?)').run(code,name,annex,from,to,reviewer,now());
      this.audit('serviço cadastrado','services',result.lastInsertRowid,reviewer || undefined); return this.row('services',Number(result.lastInsertRowid));
    });
  }
  saveHistory(input) {
    const month = period(input.month), revenue = cents(input.revenue_cents,'Receita',true), payroll = input.payroll_cents === null ? null : cents(input.payroll_cents,'Folha/encargos',true);
    return this.tx(() => {
      this.assertOpen(month);
      ensure(!this.db.prepare('SELECT id FROM closures WHERE active=1 AND month>? AND month<=? LIMIT 1').get(month, (()=>{const d=new Date(`${month}-01`);d.setUTCMonth(d.getUTCMonth()+12);return d.toISOString().slice(0,7)})()), 'O histórico afeta uma prévia de período encerrado. Reabra os períodos afetados antes de corrigir.',409);
      this.db.prepare('INSERT INTO revenue_history VALUES(?,?,?,?) ON CONFLICT(month) DO UPDATE SET revenue_cents=excluded.revenue_cents,payroll_cents=excluded.payroll_cents,updated_at=excluded.updated_at').run(month,revenue,payroll,now()); this.audit('histórico atualizado','revenue_history',month); return {month};
    });
  }
  journal({date:day,competence,description,source_kind,source_id=null,reversal_of=null,lines}) {
    date(day); period(competence); this.assertOpen(competence);
    ensure(Array.isArray(lines) && lines.length >= 2 && lines.length <= 20,'Lançamento exige de 2 a 20 partidas.');
    let debit=0, credit=0;
    for(const line of lines){ ensure(this.db.prepare('SELECT code FROM accounts WHERE code=?').get(line.account),'Conta contábil inválida.'); cents(line.debit_cents,'Débito',true);cents(line.credit_cents,'Crédito',true);ensure((line.debit_cents>0)!==(line.credit_cents>0),'Cada partida deve ter somente débito ou crédito.');debit+=line.debit_cents;credit+=line.credit_cents; }
    ensure(debit===credit && debit>0,'Lançamento não balanceado. Débitos devem ser iguais aos créditos.');
    const result=this.db.prepare('INSERT INTO journals(date,competence,description,source_kind,source_id,reversal_of,created_at) VALUES(?,?,?,?,?,?,?)').run(day,competence,text(description,'Histórico'),source_kind,source_id,reversal_of,now());
    const insert=this.db.prepare('INSERT INTO journal_lines(journal_id,account,debit_cents,credit_cents) VALUES(?,?,?,?)');
    for(const line of lines) insert.run(result.lastInsertRowid,line.account,line.debit_cents,line.credit_cents);
    return Number(result.lastInsertRowid);
  }
  addJournal(input) { return this.tx(()=>{const id=this.journal({...input,date:date(input.date),competence:period(input.competence),source_kind:'manual',source_id:null,reversal_of:null});this.audit('lançamento manual','journals',id);return {id};}); }
  addDocument(input) {
    const number=text(input.number,'Referência da nota',60), customer=text(input.customer,'Cliente'), service_id=identifier(input.service_id), issue=date(input.issue_date), competence=period(input.competence), due=date(input.due_date), gross=cents(input.gross_cents);
    const retention={}; for(const key of ['iss','irrf','inss','pis','cofins','csll'])retention[key]=cents(input.retention?.[key]??0,key.toUpperCase(),true);
    const retained=Object.values(retention).reduce((a,b)=>a+b,0);ensure(retained<=gross,'Retenções não podem superar o valor bruto.');
    ensure(due>=issue,'Vencimento anterior à data do documento.'); ensure(!!this.company(),'Cadastre a empresa primeiro.');this.row('services',service_id);
    return this.tx(()=>{
      this.assertOpen(competence);this.assertOpen(issue.slice(0,7));
      const result=this.db.prepare('INSERT INTO documents(number,customer,service_id,issue_date,competence,due_date,gross_cents,retained_cents,retention_json,special_case,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(number,customer,service_id,issue,competence,due,gross,retained,JSON.stringify(retention),input.special_case?1:0,now());
      const id=Number(result.lastInsertRowid), lines=[];
      if(gross>retained)lines.push({account:'1.1.02',debit_cents:gross-retained,credit_cents:0});
      if(retained)lines.push({account:'1.1.03',debit_cents:retained,credit_cents:0});
      lines.push({account:'3.1.01',debit_cents:0,credit_cents:gross});
      this.journal({date:issue,competence,description:`Serviço: ${number}`,source_kind:'document',source_id:id,lines});
      this.audit('documento registrado (emissão não realizada)','documents',id);return this.row('documents',id);
    });
  }
  reverseJournal(journalId,description) {
    const original=this.row('journals',journalId);const lines=this.db.prepare('SELECT account,credit_cents AS debit_cents,debit_cents AS credit_cents FROM journal_lines WHERE journal_id=?').all(journalId);
    return this.journal({date:original.date,competence:original.competence,description,source_kind:'reversal',source_id:original.source_id,reversal_of:journalId,lines});
  }
  cancelDocument(id,input) {
    const reason=text(input.reason,'Justificativa',300);
    return this.tx(()=>{const doc=this.row('documents',id);this.assertOpen(doc.competence);this.assertOpen(doc.issue_date.slice(0,7));ensure(!doc.cancelled,'Registro já cancelado.',409);ensure(!this.db.prepare('SELECT id FROM allocations WHERE document_id=? AND active=1').get(id),'Desfaça a conciliação antes de cancelar o registro.',409);const journal=this.db.prepare('SELECT id FROM journals WHERE source_kind=\'document\' AND source_id=?').get(id);this.reverseJournal(journal.id,`Estorno interno: ${doc.number}`);this.db.prepare('UPDATE documents SET cancelled=1 WHERE id=?').run(id);this.audit('registro interno cancelado, sem evento fiscal','documents',id,undefined,reason);return {id};});
  }
  addExpense(input) {
    const reference=text(input.reference,'Referência',60),supplier=text(input.supplier,'Fornecedor'),description=text(input.description,'Descrição'),month=period(input.competence),day=date(input.date),due=date(input.due_date),amount=cents(input.amount_cents);
    ensure(due>=day,'Vencimento anterior à data da despesa.');ensure(!!this.company(),'Cadastre a empresa primeiro.');
    return this.tx(()=>{this.assertOpen(month);this.assertOpen(day.slice(0,7));const result=this.db.prepare('INSERT INTO expenses(reference,supplier,description,competence,date,due_date,amount_cents,created_at) VALUES(?,?,?,?,?,?,?,?)').run(reference,supplier,description,month,day,due,amount,now());const id=Number(result.lastInsertRowid);this.journal({date:day,competence:month,description:`Despesa: ${reference}`,source_kind:'expense',source_id:id,lines:[{account:'4.1.01',debit_cents:amount,credit_cents:0},{account:'2.1.01',debit_cents:0,credit_cents:amount}]});this.audit('despesa registrada','expenses',id);return this.row('expenses',id);});
  }
  importBank(input) {
    ensure(Array.isArray(input.rows)&&input.rows.length>0&&input.rows.length<=200,'Importe de 1 a 200 movimentos por arquivo.');
    const rows=input.rows.map(r=>({external_id:text(r.external_id,'Identificador bancário',100),date:date(r.date),description:text(r.description,'Descrição'),amount_cents:(ensure(Number.isSafeInteger(r.amount_cents)&&r.amount_cents!==0&&Math.abs(r.amount_cents)<=100_000_000_000,'Valor bancário inválido.'),r.amount_cents)}));
    return this.tx(()=>{let inserted=0,duplicates=0;for(const row of rows){const old=this.db.prepare('SELECT * FROM bank_transactions WHERE external_id=?').get(row.external_id);if(old){ensure(old.date===row.date&&old.amount_cents===row.amount_cents&&old.description===row.description,'O mesmo ID bancário já existe com conteúdo diferente. Confira o extrato.',409);duplicates++;continue;}this.assertOpen(row.date.slice(0,7));this.db.prepare('INSERT INTO bank_transactions(external_id,date,description,amount_cents,created_at) VALUES(?,?,?,?,?)').run(row.external_id,row.date,row.description,row.amount_cents,now());inserted++;}this.audit('extrato importado','bank_transactions','',undefined,`${inserted} incluídos; ${duplicates} já existentes`);return {inserted,duplicates};});
  }
  allocated(column,id) { ensure(['bank_id','document_id','expense_id'].includes(column),'Coluna inválida.',500);return this.db.prepare(`SELECT COALESCE(SUM(amount_cents),0) amount FROM allocations WHERE ${column}=? AND active=1`).get(id).amount; }
  allocate(input) {
    const bankId=identifier(input.bank_id),targetId=identifier(input.target_id),amount=cents(input.amount_cents);ensure(['document','expense'].includes(input.target_kind),'Tipo de vínculo inválido.');
    return this.tx(()=>{const bank=this.row('bank_transactions',bankId), isDocument=input.target_kind==='document',target=this.row(isDocument?'documents':'expenses',targetId);this.assertOpen(bank.date.slice(0,7));this.assertOpen(target.competence);this.assertOpen((isDocument?target.issue_date:target.date).slice(0,7));ensure(isDocument?bank.amount_cents>0:bank.amount_cents<0,'Entrada bancária vincula receita; saída bancária vincula despesa.');ensure(!target.cancelled,'Não é possível conciliar um registro cancelado.');ensure(this.allocated('bank_id',bankId)+amount<=Math.abs(bank.amount_cents),'Valor supera o saldo livre do movimento bancário.',409);const col=isDocument?'document_id':'expense_id',expected=isDocument?target.gross_cents-target.retained_cents:target.amount_cents;ensure(this.allocated(col,targetId)+amount<=expected,'Valor supera o saldo a receber/pagar.',409);const result=this.db.prepare('INSERT INTO allocations(bank_id,document_id,expense_id,amount_cents,created_at) VALUES(?,?,?,?,?)').run(bankId,isDocument?targetId:null,isDocument?null:targetId,amount,now());const id=Number(result.lastInsertRowid);const lines=isDocument?[{account:'1.1.01',debit_cents:amount,credit_cents:0},{account:'1.1.02',debit_cents:0,credit_cents:amount}]:[{account:'2.1.01',debit_cents:amount,credit_cents:0},{account:'1.1.01',debit_cents:0,credit_cents:amount}];this.journal({date:bank.date,competence:bank.date.slice(0,7),description:`Conciliação: ${bank.external_id}`,source_kind:'allocation',source_id:id,lines});this.audit('conciliação confirmada','allocations',id);return {id};});
  }
  unallocate(id,input) {
    const reason=text(input.reason,'Justificativa',300);
    return this.tx(()=>{const allocation=this.row('allocations',id);ensure(allocation.active,'Vínculo já estornado.',409);const bank=this.row('bank_transactions',allocation.bank_id);const target=this.row(allocation.document_id?'documents':'expenses',allocation.document_id||allocation.expense_id);this.assertOpen(bank.date.slice(0,7));this.assertOpen(target.competence);const original=this.db.prepare('SELECT id FROM journals WHERE source_kind=\'allocation\' AND source_id=?').get(id);this.reverseJournal(original.id,`Estorno de conciliação ${id}`);this.db.prepare('UPDATE allocations SET active=0 WHERE id=?').run(id);this.audit('conciliação estornada','allocations',id,undefined,reason);return {id};});
  }
  obligation(input) {
    const month=period(input.month),kind=text(input.kind,'Obrigação',60),status=input.status,evidence=text(input.evidence||'','Protocolo/comprovante',200,false);
    ensure(['pending','prepared','transmitted','paid'].includes(status),'Situação inválida.');ensure(!['transmitted','paid'].includes(status)||evidence.length>=3,'Informe o protocolo/comprovante antes de registrar transmissão ou pagamento.');
    return this.tx(()=>{this.assertOpen(month);this.db.prepare('INSERT INTO obligations(month,kind,status,evidence,created_at,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(month,kind) DO UPDATE SET status=excluded.status,evidence=excluded.evidence,updated_at=excluded.updated_at').run(month,kind,status,evidence,now(),now());this.audit('obrigação atualizada (registro declaratório)','obligations',`${month}:${kind}`,undefined,status);return {month,kind};});
  }
  snapshot(month) {
    period(month);
    const company=this.company(), services=this.db.prepare('SELECT * FROM services ORDER BY id DESC').all(), history=this.db.prepare('SELECT * FROM revenue_history ORDER BY month DESC').all();
    const documents=this.db.prepare('SELECT d.*,COALESCE((SELECT SUM(amount_cents) FROM allocations WHERE document_id=d.id AND active=1),0) paid_cents FROM documents d ORDER BY id DESC').all();
    const expenses=this.db.prepare('SELECT e.*,COALESCE((SELECT SUM(amount_cents) FROM allocations WHERE expense_id=e.id AND active=1),0) paid_cents FROM expenses e ORDER BY id DESC').all();
    const bank=this.db.prepare('SELECT b.*,COALESCE((SELECT SUM(amount_cents) FROM allocations WHERE bank_id=b.id AND active=1),0) allocated_cents FROM bank_transactions b ORDER BY date DESC,id DESC').all();
    const allocations=this.db.prepare('SELECT * FROM allocations ORDER BY id DESC').all();
    const journals=this.db.prepare('SELECT j.*,l.account,a.name account_name,l.debit_cents,l.credit_cents FROM journals j JOIN journal_lines l ON l.journal_id=j.id JOIN accounts a ON a.code=l.account WHERE j.competence=? ORDER BY j.id,l.id').all(month);
    const trial=this.db.prepare('SELECT a.code,a.name,COALESCE(SUM(l.debit_cents),0) debit_cents,COALESCE(SUM(l.credit_cents),0) credit_cents FROM accounts a LEFT JOIN journal_lines l ON a.code=l.account AND l.journal_id IN(SELECT id FROM journals WHERE competence<=?) GROUP BY a.code ORDER BY a.code').all(month);
    const currentDocs=documents.filter(d=>d.competence===month&&!d.cancelled),currentExpenses=expenses.filter(e=>e.competence===month),currentBank=bank.filter(b=>b.date.startsWith(month));
    const sum=(rows,key)=>rows.reduce((s,r)=>s+r[key],0);
    const tax=previewTax({company,services,documents,history},month);
    const closures=this.db.prepare('SELECT id,month,active,reviewer,note,created_at FROM closures ORDER BY id DESC').all();
    const obligations=this.db.prepare('SELECT * FROM obligations WHERE month=? ORDER BY kind').all(month);
    return {...this.issuanceState(),company,services,history,documents,expenses,bank,allocations,journals,trial,closures,obligations,tax,accounts:this.db.prepare('SELECT * FROM accounts ORDER BY code').all(),audit:this.db.prepare('SELECT * FROM audit ORDER BY id DESC LIMIT 100').all(),summary:{revenue_cents:sum(currentDocs,'gross_cents'),retained_cents:sum(currentDocs,'retained_cents'),expenses_cents:sum(currentExpenses,'amount_cents'),received_cents:currentBank.filter(b=>b.amount_cents>0).reduce((s,b)=>s+b.allocated_cents,0),receivable_cents:documents.filter(d=>!d.cancelled&&d.competence<=month).reduce((s,d)=>s+d.gross_cents-d.retained_cents-d.paid_cents,0),unmatched_count:currentBank.filter(b=>Math.abs(b.amount_cents)>b.allocated_cents).length,closed:closures.some(c=>c.active&&c.month===month)},period:month,version:'0.3.0',fiscal_integration:false};
  }
  closePeriod(input) {
    const month=period(input.month),reviewer=text(input.reviewer,'Responsável pela revisão',100),note=text(input.note||'','Observação',300,false);
    ensure(input.statement_reviewed===true,'Confirme que o extrato do período foi conferido.');
    return this.tx(()=>{this.assertOpen(month);const snapshot=this.snapshot(month);ensure(snapshot.company,'Cadastre a empresa.');ensure(snapshot.summary.unmatched_count===0,'Há movimentos bancários com saldo não conciliado.',409);ensure(snapshot.journals.reduce((s,r)=>s+r.debit_cents-r.credit_cents,0)===0,'O diário não está balanceado.',409);const result=this.db.prepare('INSERT INTO closures(month,reviewer,note,snapshot_json,created_at) VALUES(?,?,?,?,?)').run(month,reviewer,note,JSON.stringify(snapshot),now());this.audit('fechamento gerencial (não declaração fiscal)','closures',result.lastInsertRowid,reviewer,note);return {id:Number(result.lastInsertRowid),month};});
  }
  reopen(input) {
    const month=period(input.month),reason=text(input.reason,'Justificativa da reabertura',300),reviewer=text(input.reviewer,'Responsável',100);
    return this.tx(()=>{const old=this.db.prepare('SELECT id FROM closures WHERE month=? AND active=1').get(month);ensure(old,'Período não está encerrado.',409);this.db.prepare('UPDATE closures SET active=0 WHERE id=?').run(old.id);this.audit('competência reaberta','closures',old.id,reviewer,reason);return {month};});
  }
  async backupTo(filename) { ensure(this.filename!==':memory:','Backup exige banco persistente.');await backup(this.db,filename);return {filename}; }
  issuanceState(){return {issuance:ISSUANCE_INFO,recipients:this.db.prepare('SELECT * FROM recipients ORDER BY name,id').all(),drafts:this.db.prepare('SELECT * FROM invoice_drafts ORDER BY id DESC').all().map(row=>{const {payload_json,...metadata}=row;return {...metadata,payload:JSON.parse(payload_json)};})};}
  closedSnapshot(id) { identifier(id);const row=this.db.prepare('SELECT snapshot_json FROM closures WHERE id=?').get(id);ensure(row,'Fechamento não encontrado.',404);return JSON.parse(row.snapshot_json); }
}
