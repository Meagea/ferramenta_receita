import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { ensure, DomainError, period } from './domain.mjs';

const DIST=fileURLToPath(new URL('../dist/',import.meta.url));
const TYPES={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.pdf':'application/pdf','.xml':'application/xml; charset=utf-8'};
export function createApplication(store,{origin='http://127.0.0.1:4174',secureCookie=new URL(origin).protocol==='https:'}={}) {
  const expected=new URL(origin);ensure(expected.origin===origin,'RTC_PUBLIC_ORIGIN deve conter somente protocolo, host e porta, sem caminho.',500);
  const sessions=new Map();const secureEqual=(a,b)=>typeof a==='string'&&/^[a-f0-9]{64}$/.test(a)&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
  const sessionFor=(req,res,create=false)=>{
    const id=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('rtc_session='))?.slice(12);
    const old=sessions.get(id);if(old&&old.expires>Date.now())return old;
    if(!create)return null;
    for(const [key,value]of sessions)if(value.expires<Date.now())sessions.delete(key);
    ensure(sessions.size<256,'Limite de sessões atingido. Tente novamente mais tarde.',429);
    const key=randomBytes(24).toString('hex'),session={token:randomBytes(32).toString('hex'),expires:Date.now()+8*60*60*1000};sessions.set(key,session);
    res.setHeader('Set-Cookie',`rtc_session=${key}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${secureCookie?'; Secure':''}`);return session;
  };
  const json=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data));};
  const body=async req=>{ensure(req.headers['content-type']?.split(';')[0]==='application/json','Envie application/json.',415);let size=0,chunks=[];for await(const chunk of req){size+=chunk.length;ensure(size<=1024*1024,'Corpo acima do limite de 1 MiB.',413);chunks.push(chunk);}let value;try{value=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new DomainError('JSON inválido.',400);}ensure(value&&typeof value==='object'&&!Array.isArray(value),'Objeto JSON obrigatório.',400);return value;};
  const handler=async(req,res)=>{
    res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'; worker-src 'none'");
    try {
      ensure(req.headers.host===expected.host,'Host não autorizado.',403);
      ensure(req.url?.startsWith('/')&&!req.url.startsWith('//'),'Caminho inválido.',400);
      const url=new URL(req.url,origin),path=decodeURIComponent(url.pathname);
      ensure(!path.includes('\\')&&!path.includes('\0'),'Caminho inválido.',400);
      if(path==='/assets/runtime.js'&&req.method==='GET'){
        ensure(!['cross-site','same-site'].includes(req.headers['sec-fetch-site']),'Acesso somente pela origem interna.',403);
        const session=sessionFor(req,res,true);res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});return res.end(`window.RTC_RUNTIME=${JSON.stringify({mode:'server',csrf:session.token,version:'0.3.0'})};`);
      }
      if(path==='/api/health'&&req.method==='GET')return json(res,200,{status:'ok',version:'0.3.0',storage:'sqlite',fiscal_integration:false});
      if(path.startsWith('/api/')) {
        ensure(sessionFor(req,res),'Sessão expirada. Recarregue o aplicativo.',403);
        if(req.method==='GET'){
          if(path==='/api/state')return json(res,200,store.snapshot(period(url.searchParams.get('period'))));
          if(path==='/api/export'){const data=store.snapshot(period(url.searchParams.get('period')));res.setHeader('Content-Disposition',`attachment; filename="rtc-fechamento-gerencial-${data.period}.json"`);return json(res,200,{...data,disclaimer:'Relatório gerencial. Não comprova transmissão fiscal ou escrituração formal aprovada.'});}
          const closed=path.match(/^\/api\/closures\/(\d+)\/export$/);if(closed){res.setHeader('Content-Disposition','attachment; filename="rtc-snapshot-fechamento.json"');return json(res,200,store.closedSnapshot(Number(closed[1])));}
          throw new DomainError('Recurso não encontrado.',404);
        }
        ensure(req.method==='POST','Método não permitido.',405);
        ensure(req.headers.origin===origin&&!['cross-site','same-site'].includes(req.headers['sec-fetch-site']),'Origem não autorizada.',403);
        ensure(secureEqual(req.headers['x-csrf-token'],sessionFor(req,res).token),'Token de proteção inválido. Recarregue a página.',403);
        const key=req.headers['idempotency-key'];ensure(typeof key==='string'&&/^[a-f0-9-]{20,80}$/i.test(key),'Identificador único de operação obrigatório.',400);
        const input=await body(req);const digest=createHash('sha256').update(`${path}\n${JSON.stringify(input)}`).digest('hex');
        const actions={
          '/api/recipients':()=>store.saveRecipient(input),'/api/invoice-drafts':()=>store.addDraft(input),
          '/api/company':()=>store.saveCompany(input),'/api/services':()=>store.addService(input),'/api/history':()=>store.saveHistory(input),
          '/api/documents':()=>store.addDocument(input),'/api/expenses':()=>store.addExpense(input),'/api/bank/import':()=>store.importBank(input),
          '/api/allocations':()=>store.allocate(input),'/api/journals':()=>store.addJournal(input),'/api/obligations':()=>store.obligation(input),
          '/api/period/close':()=>store.closePeriod(input),'/api/period/reopen':()=>store.reopen(input)
        };
        let action=actions[path];const cancel=path.match(/^\/api\/documents\/(\d+)\/cancel$/),undo=path.match(/^\/api\/allocations\/(\d+)\/reverse$/);
        const review=path.match(/^\/api\/invoice-drafts\/(\d+)\/review$/),discard=path.match(/^\/api\/invoice-drafts\/(\d+)\/discard$/);
        if(review)action=()=>store.reviewDraft(Number(review[1]),input);if(discard)action=()=>store.discardDraft(Number(discard[1]),input);
        if(cancel)action=()=>store.cancelDocument(Number(cancel[1]),input);if(undo)action=()=>store.unallocate(Number(undo[1]),input);
        ensure(action,'Recurso não encontrado.',404);return json(res,200,store.execute(key,digest,action));
      }
      ensure(['GET','HEAD'].includes(req.method),'Método não permitido.',405);
      const relative=path==='/'?'gestao.html':path.replace(/^\//,'');const target=resolve(DIST,relative);
      ensure(target.startsWith(resolve(DIST)+sep)&&TYPES[extname(target)]&&!relative.split('/').some(x=>x.startsWith('.')),'Arquivo não encontrado.',404);
      let bytes;try{bytes=await readFile(target);}catch{throw new DomainError('Arquivo não encontrado.',404);}
      res.writeHead(200,{'Content-Type':TYPES[extname(target)],'Content-Length':bytes.length});res.end(req.method==='HEAD'?undefined:bytes);
    }catch(error){if(res.headersSent)return res.destroy();const status=error instanceof DomainError?error.status:500;json(res,status,{error:status===500?'Falha interna. Nenhum detalhe fiscal foi registrado no log.':error.message});if(status===500)console.error('rtc_request_failed');}
  };
  const server=http.createServer({maxHeaderSize:16*1024,requestTimeout:20_000,headersTimeout:10_000,keepAliveTimeout:5000},handler);
  server.maxRequestsPerSocket=100;server.maxConnections=64;
  return server;
}
