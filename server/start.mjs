import {resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {Store} from './store.mjs';
import {createApplication} from './http.mjs';
import {ensure} from './domain.mjs';

process.umask(0o077);
ensure(Number(process.versions.node.split('.')[0])===24,'Use Node.js 24 LTS atualizado. O runtime embarcado deve ter SQLite 3.51.3 ou superior.',500);
const root=fileURLToPath(new URL('../',import.meta.url));
const port=Number(process.env.PORT||4174),host=process.env.RTC_BIND_IP||'127.0.0.1';
ensure(Number.isInteger(port)&&port>=1024&&port<=65535,'Porta inválida.',500);
ensure(host==='127.0.0.1'||host==='::1'||/^10\./.test(host)||/^192\.168\./.test(host)||/^172\.(1[6-9]|2\d|3[01])\./.test(host),'Use IP de loopback ou privado; a aplicação não deve escutar em todas as interfaces.',500);
const filename=resolve(process.env.RTC_DB_PATH||resolve(root,'var','rtc.sqlite'));
ensure(!filename.startsWith(resolve(root,'dist')+sep),'O banco não pode ficar na pasta pública dist.',500);
const origin=process.env.RTC_PUBLIC_ORIGIN||`http://${host==='::1'?'[::1]':host}:${port}`;
const store=new Store(filename),server=createApplication(store,{origin});
server.listen(port,host,()=>console.log(`RTC gestão 0.2.0: ${origin}/ (SQLite local; integrações fiscais pendentes)`));
let stopping=false;const stop=()=>{if(stopping)return;stopping=true;server.close(()=>{store.close();process.exit(0);});setTimeout(()=>{server.closeAllConnections();},5000).unref();};
process.on('SIGINT',stop);process.on('SIGTERM',stop);
