import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {once} from 'node:events';
import {Store} from '../server/store.mjs';
import {createApplication} from '../server/http.mjs';

test('API: sessão, origem, CSRF, idempotência, isolamento de arquivos e persistência',async()=>{
  const store=new Store(),server=createApplication(store,{origin:'http://rtc.internal'});
  server.listen(0,'127.0.0.1');await once(server,'listening');
  function call(path,method='GET',headers={},data){return new Promise((resolve,reject)=>{const req=http.request({hostname:'127.0.0.1',port:server.address().port,path,method,headers:{Host:'rtc.internal',...headers}},res=>{let body='';res.setEncoding('utf8');res.on('data',c=>body+=c);res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body}));});req.on('error',reject);req.end(data===undefined?undefined:JSON.stringify(data));});}
  try{
    assert.equal((await call('/api/state?period=2026-12')).status,403);
    assert.equal((await call('/api/health','GET',{Host:'evil.example'})).status,403);
    const runtime=await call('/assets/runtime.js');assert.equal(runtime.status,200);
    assert.match(runtime.headers['set-cookie'][0],/HttpOnly; SameSite=Strict/);
    const cookie=runtime.headers['set-cookie'][0].split(';')[0],csrf=JSON.parse(runtime.body.replace('window.RTC_RUNTIME=','').replace(/;$/,'')).csrf;
    const input={name:'Empresa de teste',cnpj:'00000000000000',municipality:'Exemplo',state:'SP',start_date:'2020-01-01',revenue_method:'competencia',reviewed_by:'Teste'};
    const headers={Cookie:cookie,Origin:'http://rtc.internal','X-CSRF-Token':csrf,'Content-Type':'application/json','Idempotency-Key':'00000000-0000-4000-8000-000000000001'};
    assert.equal((await call('/api/company','POST',{...headers,Origin:'https://evil.example'},input)).status,403);
    assert.equal((await call('/api/company','POST',{...headers,'X-CSRF-Token':'wrong'},input)).status,403);
    assert.equal((await call('/api/company','POST',headers,input)).status,200);
    assert.equal((await call('/api/company','POST',headers,input)).status,200);
    assert.equal(store.db.prepare('SELECT COUNT(*) n FROM audit').get().n,1);
    assert.equal((await call('/api/company','POST',headers,{...input,name:'Alterada'})).status,409);
    const operationHeaders=number=>({...headers,'Idempotency-Key':`00000000-0000-4000-8000-${String(number).padStart(12,'0')}`});
    const recipient={name:'Cliente fictício',cnpj:'12345678000195',municipality:'Curitiba',state:'PR',ibge_code:'4106902',postal_code:'80000000',street:'Rua fictícia',number:'1',district:'Exemplo'};
    assert.equal((await call('/api/recipients','POST',operationHeaders(2),recipient)).status,200);
    assert.equal((await call('/api/services','POST',operationHeaders(3),{code:'TESTE',name:'Serviço fictício',annex:'III',valid_from:'2026-01-01',reviewed_by:'Revisor'})).status,200);
    const draft={reference:'TESTE-API',recipient_id:1,service_id:1,service_date:'2026-12-01',competence:'2026-12',due_date:'2026-12-20',national_code:'010101',description:'Teste fictício',gross_cents:10000,access_method:'A3',status:'authorized'};
    assert.equal((await call('/api/invoice-drafts','POST',operationHeaders(4),draft)).status,200);
    const fiscalState=JSON.parse((await call('/api/state?period=2026-12','GET',{Cookie:cookie})).body);
    assert.equal(fiscalState.drafts[0].payload.access_method,'A3');assert.equal(fiscalState.drafts[0].status,'draft');assert.equal(fiscalState.summary.revenue_cents,0);
    assert.equal((await call('/api/invoice-drafts/1/transmit','POST',operationHeaders(5),{})).status,404);
    const state=await call('/api/state?period=2026-12','GET',{Cookie:cookie});assert.equal(JSON.parse(state.body).company.name,input.name);
    for(const path of ['/server/schema.sql','/.env','/var/rtc.sqlite','/../server/store.mjs'])assert.equal((await call(path)).status,404);
    assert.equal((await call('/assets/runtime.js','GET',{'Sec-Fetch-Site':'cross-site'})).status,403);
    assert.equal((await call('/api/company','PUT',headers,input)).status,405);
    assert.match(state.headers['content-security-policy'],/frame-ancestors 'none'/);
  }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));store.close();}
});
