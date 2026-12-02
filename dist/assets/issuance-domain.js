import {ensure,text,date,period,identifier,cents} from './management-domain.js';

// Validação local de DV; não consulta situação cadastral ou existência na RFB.
// Manual RFB: ASCII - 48, módulo 11, pesos 2..9 da direita para a esquerda.
export function cnpj(value){
  const result=text(value,'CNPJ',18).replace(/[.\/-]/g,'').toUpperCase();
  ensure(/^[A-Z0-9]{12}\d{2}$/.test(result)&&!/^([0-9])\1{13}$/.test(result),'CNPJ inválido. Confira as 14 posições e os dígitos verificadores.');
  const digit=base=>{let sum=0,weight=2;for(let i=base.length-1;i>=0;i--){sum+=(base.charCodeAt(i)-48)*weight;weight=weight===9?2:weight+1;}const mod=sum%11;return String(mod<2?0:11-mod);};
  const first=digit(result.slice(0,12));ensure(first===result[12]&&digit(result.slice(0,12)+first)===result[13],'CNPJ com dígitos verificadores incorretos.');return result;
}
export function recipientInput(input){
  const result={cnpj:cnpj(input.cnpj),name:text(input.name,'Razão social'),municipality:text(input.municipality,'Município',100),state:text(input.state,'UF',2).toUpperCase(),ibge_code:text(input.ibge_code,'Código IBGE',7),postal_code:text(input.postal_code,'CEP',9).replace('-',''),street:text(input.street,'Logradouro'),number:text(input.number,'Número',20),district:text(input.district,'Bairro',100),email:text(input.email||'','E-mail',160,false)};
  ensure(/^[A-Z]{2}$/.test(result.state)&&/^[1-9]\d{6}$/.test(result.ibge_code)&&/^\d{8}$/.test(result.postal_code),'Confira UF, código IBGE de 7 dígitos e CEP de 8 dígitos.');
  ensure(!result.email||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result.email),'E-mail inválido.');return result;
}
export function draftInput(input){
  const access_method=input.access_method||'A1';ensure(['A1','A3','GOVBR'].includes(access_method),'Escolha acesso A1, A3 ou gov.br.');
  const retention={};for(const key of ['iss','irrf','inss','pis','cofins','csll'])retention[key]=cents(input.retention?.[key]??0,key.toUpperCase(),true);
  const result={access_method,reference:text(input.reference,'Referência interna',60),recipient_id:identifier(input.recipient_id),service_id:identifier(input.service_id),service_date:date(input.service_date),competence:period(input.competence),due_date:date(input.due_date),description:text(input.description,'Descrição da prestação',2000),national_code:text(input.national_code,'Código nacional do serviço',6),gross_cents:cents(input.gross_cents),retention,retained_cents:Object.values(retention).reduce((s,v)=>s+v,0)};
  ensure(/^\d{6}$/.test(result.national_code),'Código nacional do serviço deve ter 6 dígitos. Confirme a classificação no emissor oficial.');
  ensure(result.competence===result.service_date.slice(0,7),'A competência deve corresponder à data da prestação neste fluxo.');
  ensure(result.due_date>=result.service_date,'Vencimento anterior à prestação.');
  ensure(result.retained_cents<=result.gross_cents,'Retenções superiores ao valor bruto.');return result;
}
export const ACCESS_METHODS=Object.freeze([
  {id:'A1',name:'Certificado A1',route:'Integração no servidor',status:'pending_integration',description:'A emissão automática depende de implementar e homologar a integração com A1 na VM. Nesta versão, a emissão ocorre no portal oficial.'},
  {id:'A3',name:'Certificado A3',route:'Portal oficial com certificado',status:'assisted_portal',description:'Use o certificado no equipamento compatível, conforme o token, cartão ou serviço em nuvem e os componentes do fornecedor. O aplicativo não solicita PIN e não acessa o dispositivo.'},
  {id:'GOVBR',name:'Conta gov.br',route:'Portal oficial com gov.br',status:'assisted_portal',description:'Entre no emissor oficial com conta prata ou ouro. Acesse com seu CPF e selecione o perfil do CNPJ representado ou autorizado. A senha e eventuais confirmações ficam no ambiente oficial.'}
]);
export const ISSUANCE_INFO=Object.freeze({provider:'Emissor Nacional NFS-e',municipality:'Curitiba',ibge_code:'4106902',state:'PR',status:'pending_integration',can_transmit:false,can_download_authorized_xml:false,access_methods:ACCESS_METHODS,portal:'https://www.nfse.gov.br/EmissorNacional',source:'https://lp.curitiba.pr.gov.br/notanacional/',access_source:'https://www.gov.br/nfse/pt-br/perguntas-frequentes/teste-do-perguntas'});
