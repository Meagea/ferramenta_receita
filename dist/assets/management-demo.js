import {previousMonths,previewTax} from './management-domain.js';
import {recipientInput,draftInput,ISSUANCE_INFO} from './issuance-domain.js';

const clone=value=>JSON.parse(JSON.stringify(value));
export class DemoClient {
  constructor(){
    this.data={company:{id:1,name:'Empresa Fictícia de Serviços',cnpj:'DEMO0000000000',municipality:'Município de exemplo',state:'SP',start_date:'2020-01-01',revenue_method:'competencia',reviewed_by:'Equipe fictícia'},
      services:[{id:1,code:'DEMO-01',name:'Consultoria fictícia',annex:'III',valid_from:'2026-01-01',valid_to:'',reviewed_by:'Equipe fictícia'}],
      history:previousMonths('2026-12').map(month=>({month,revenue_cents:1000000,payroll_cents:500000})),
      documents:[{id:1,number:'DEMO-NOTA-001',customer:'Cliente Fictício',service_id:1,issue_date:'2026-12-01',competence:'2026-12',due_date:'2026-12-20',gross_cents:1000000,retained_cents:0,retention_json:'{}',special_case:0,cancelled:0}],
      expenses:[{id:1,reference:'DEMO-DESP-001',supplier:'Fornecedor Fictício',description:'Despesa de exemplo',date:'2026-12-01',competence:'2026-12',due_date:'2026-12-10',amount_cents:150000}],
      bank:[{id:1,external_id:'DEMO-BANCO-001',date:'2026-12-01',description:'Recebimento fictício parcial',amount_cents:600000},{id:2,external_id:'DEMO-BANCO-002',date:'2026-12-01',description:'Pagamento fictício',amount_cents:-150000}],
      allocations:[],journals:[],trial:[],closures:[],obligations:[],audit:[],accounts:[{code:'1.1.01',name:'Banco principal'},{code:'1.1.02',name:'Clientes'},{code:'1.1.03',name:'Retenções a conferir'},{code:'2.1.01',name:'Fornecedores'},{code:'2.1.02',name:'Tributos a recolher'},{code:'3.1.01',name:'Receitas de serviços'},{code:'4.1.01',name:'Despesas operacionais'},{code:'5.1.01',name:'Patrimônio / ajustes de abertura'}]};
    this.next=100;
    this.data.company={...this.data.company,cnpj:'12ABC34501DE35',municipality:'Curitiba',state:'PR'};
    this.data.issuance=ISSUANCE_INFO;
    this.data.recipients=[{id:1,cnpj:'12345678000195',name:'Cliente Fictício · Exemplo',municipality:'Curitiba',state:'PR',ibge_code:'4106902',postal_code:'80000000',street:'Rua fictícia',number:'100',district:'Bairro de exemplo',email:''}];
    this.data.drafts=[];
  }
  ledger(data,month){
    const lines=[...data.journals];let id=0;
    const post=(date,competence,description,entries)=>{id++;for(const [account,debit_cents,credit_cents]of entries)if(debit_cents||credit_cents)lines.push({id,date,competence,description,account,debit_cents,credit_cents});};
    for(const d of data.documents.filter(d=>!d.cancelled))post(d.issue_date,d.competence,`Serviço: ${d.number}`,[['1.1.02',d.gross_cents-d.retained_cents,0],['1.1.03',d.retained_cents,0],['3.1.01',0,d.gross_cents]]);
    for(const e of data.expenses)post(e.date,e.competence,`Despesa: ${e.reference}`,[['4.1.01',e.amount_cents,0],['2.1.01',0,e.amount_cents]]);
    for(const a of data.allocations.filter(a=>a.active)){const b=data.bank.find(b=>b.id===a.bank_id);post(b.date,b.date.slice(0,7),`Conciliação: ${b.external_id}`,a.document_id?[['1.1.01',a.amount_cents,0],['1.1.02',0,a.amount_cents]]:[['2.1.01',a.amount_cents,0],['1.1.01',0,a.amount_cents]]);}
    data.trial=data.accounts.map(a=>({...a,debit_cents:lines.filter(l=>l.account===a.code&&l.competence<=month).reduce((s,l)=>s+l.debit_cents,0),credit_cents:lines.filter(l=>l.account===a.code&&l.competence<=month).reduce((s,l)=>s+l.credit_cents,0)}));
    data.journals=lines.filter(l=>l.competence===month);
  }
  async load(month){const data=clone(this.data);const paid=(key,id)=>data.allocations.filter(a=>a.active&&a[key]===id).reduce((s,a)=>s+a.amount_cents,0);for(const d of data.documents)d.paid_cents=paid('document_id',d.id);for(const e of data.expenses)e.paid_cents=paid('expense_id',e.id);for(const b of data.bank)b.allocated_cents=paid('bank_id',b.id);const docs=data.documents.filter(d=>d.competence===month&&!d.cancelled),bank=data.bank.filter(b=>b.date.startsWith(month));data.summary={revenue_cents:docs.reduce((s,d)=>s+d.gross_cents,0),retained_cents:docs.reduce((s,d)=>s+d.retained_cents,0),expenses_cents:data.expenses.filter(e=>e.competence===month).reduce((s,e)=>s+e.amount_cents,0),received_cents:bank.filter(b=>b.amount_cents>0).reduce((s,b)=>s+b.allocated_cents,0),receivable_cents:data.documents.filter(d=>!d.cancelled&&d.competence<=month).reduce((s,d)=>s+d.gross_cents-d.retained_cents-d.paid_cents,0),unmatched_count:bank.filter(b=>Math.abs(b.amount_cents)!==b.allocated_cents).length,closed:data.closures.some(c=>c.active&&c.month===month)};this.ledger(data,month);data.tax=previewTax(data,month);data.period=month;return data;}
  async mutate(path,input){
    const d=this.data, id=++this.next;
    const month=input.competence||input.month||input.date?.slice(0,7);
    if(month&&d.closures.some(c=>c.active&&c.month===month)&&!path.endsWith('/reopen'))throw new Error('Competência encerrada. Reabra com justificativa.');
    if(path==='/api/recipients'){const value=recipientInput(input);if(d.recipients.some(r=>r.cnpj===value.cnpj&&r.id!==input.id))throw new Error('CNPJ já cadastrado.');if(input.id){const old=d.recipients.find(r=>r.id===input.id);if(!old||old.cnpj!==value.cnpj)throw new Error('CNPJ não pode ser alterado.');Object.assign(old,value);}else d.recipients.push({...value,id});}
    else if(path==='/api/invoice-drafts'){const value=draftInput(input);if(d.drafts.some(row=>row.reference===value.reference))throw new Error('Referência já cadastrada.');const recipient=d.recipients.find(r=>r.id===value.recipient_id),service=d.services.find(s=>s.id===value.service_id);if(!recipient||!service)throw new Error('Cadastre cliente e serviço.');d.drafts.unshift({id,reference:value.reference,competence:value.competence,status:'draft',reviewed_by:'',payload:clone({...value,company:d.company,recipient,service,fiscal_status:'not_issued',authorized_xml:null})});}
    else if(path.match(/^\/api\/invoice-drafts\/\d+\/(review|discard)$/)){const row=d.drafts.find(r=>r.id===Number(path.split('/')[3]));if(!row)throw new Error('Rascunho não encontrado.');if(d.closures.some(c=>c.active&&c.month===row.competence))throw new Error('Competência encerrada.');if(path.endsWith('/review')){if(row.status!=='draft'||!input.confirmed||!input.reviewer)throw new Error('Confirme os dados e o responsável pelo rascunho.');row.status='reviewed';row.reviewed_by=input.reviewer;}else{if(!input.reason)throw new Error('Informe o motivo.');row.status='discarded';}}
    else if(path==='/api/company')d.company={...input,id:1};
    else if(path==='/api/services')d.services.unshift({...input,id});
    else if(path==='/api/history'){d.history=d.history.filter(h=>h.month!==input.month);d.history.push(input);}
    else if(path==='/api/documents'){if(d.documents.some(row=>row.number===input.number))throw new Error('Referência já cadastrada.');const retained=Object.values(input.retention).reduce((s,v)=>s+v,0);if(retained>input.gross_cents)throw new Error('Retenções superiores ao valor bruto.');d.documents.unshift({...input,id,retained_cents:retained,cancelled:0,paid_cents:0});}
    else if(path==='/api/expenses'){if(d.expenses.some(row=>row.reference===input.reference))throw new Error('Referência já cadastrada.');d.expenses.unshift({...input,id,paid_cents:0});}
    else if(path==='/api/bank/import'){for(const row of input.rows){if(!d.bank.some(b=>b.external_id===row.external_id))d.bank.unshift({...row,id:++this.next});}}
    else if(path==='/api/allocations'){
      const bank=d.bank.find(b=>b.id===input.bank_id),isDoc=input.target_kind==='document',target=(isDoc?d.documents:d.expenses).find(t=>t.id===input.target_id);
      if(!bank||!target||target.cancelled||((bank.amount_cents>0)!==isDoc))throw new Error('Escolha entrada para receita ou saída para despesa.');
      const current=await this.load(bank.date.slice(0,7)),b=current.bank.find(r=>r.id===bank.id),t=(isDoc?current.documents:current.expenses).find(r=>r.id===target.id),remaining=isDoc?t.gross_cents-t.retained_cents-t.paid_cents:t.amount_cents-t.paid_cents;
      if(input.amount_cents>Math.abs(b.amount_cents)-b.allocated_cents||input.amount_cents>remaining)throw new Error('Valor supera o saldo disponível.');
      d.allocations.unshift({id,bank_id:bank.id,document_id:isDoc?target.id:null,expense_id:isDoc?null:target.id,amount_cents:input.amount_cents,active:1});
    }
    else if(path.match(/^\/api\/allocations\/\d+\/reverse$/)){const a=d.allocations.find(a=>a.id===Number(path.split('/')[3]));if(a)a.active=0;}
    else if(path.match(/^\/api\/documents\/\d+\/cancel$/)){const doc=d.documents.find(r=>r.id===Number(path.split('/')[3]));if(d.allocations.some(a=>a.active&&a.document_id===doc.id))throw new Error('Desfaça a conciliação antes de cancelar.');doc.cancelled=1;}
    else if(path==='/api/obligations'){const old=d.obligations.find(o=>o.month===input.month&&o.kind===input.kind);if(['transmitted','paid'].includes(input.status)&&!input.evidence)throw new Error('Informe um protocolo ou comprovante.');if(old)Object.assign(old,input);else d.obligations.push({...input,id});}
    else if(path==='/api/journals'){for(const line of input.lines)d.journals.push({...input,...line,id});}
    else if(path==='/api/period/close'){const s=await this.load(input.month);if(s.summary.unmatched_count)throw new Error('Existem movimentos bancários não conciliados.');if(!input.statement_reviewed)throw new Error('Confirme a conferência do extrato.');d.closures.push({...input,id,active:1,month:input.month,snapshot:s});}
    else if(path==='/api/period/reopen'){for(const c of d.closures)if(c.month===input.month)c.active=0;}
    else throw new Error('Ação não disponível na demonstração.');
    d.audit.unshift({id,action:'Operação demonstrativa',entity:path.replace('/api/',''),entity_id:String(id),actor:'Usuário da demonstração',reason:'Somente nesta sessão',created_at:new Date().toISOString()});return {id};
  }
}
