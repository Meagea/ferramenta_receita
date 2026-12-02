import {DatabaseSync,backup} from 'node:sqlite';
import {existsSync,mkdirSync,chmodSync} from 'node:fs';
import {resolve,dirname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const source=resolve(process.argv[2]||'var/rtc.sqlite');
const target=resolve(process.argv[3]||`backups/rtc-${new Date().toISOString().replace(/[:.]/g,'-')}.sqlite`);
const dist=fileURLToPath(new URL('../dist/',import.meta.url));
if(!existsSync(source)||existsSync(target)||target.startsWith(dist)||source===target)throw new Error('Origem deve existir; destino deve ser novo e fora da pasta pública.');
process.umask(0o077);mkdirSync(dirname(target),{recursive:true,mode:0o700});
const db=new DatabaseSync(source,{readOnly:true});
try{if(db.prepare('PRAGMA quick_check').get().quick_check!=='ok')throw new Error('Banco não passou na verificação de integridade.');await backup(db,target);if(process.platform!=='win32')chmodSync(target,0o600);console.log('Backup consistente concluído. Proteja e teste a restauração antes de uso real.');}finally{db.close();}
