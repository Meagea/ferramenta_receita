import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,sep} from 'node:path';
import {Store} from '../server/store.mjs';

test('migração da versão 1 preserva empresa e diário e acrescenta tomadores sem recriar dados',()=>{
  const directory=mkdtempSync(join(tmpdir(),'rtc-migration-')),filename=join(directory,'old.sqlite');let s;
  try{
    s=new Store(filename);s.saveCompany({name:'Empresa anterior fictícia',cnpj:'00000000000000',municipality:'Curitiba',state:'PR',start_date:'2020-01-01',revenue_method:'competencia',reviewed_by:'Revisor'});
    s.addJournal({date:'2026-12-01',competence:'2026-12',description:'Saldo de abertura fictício',lines:[{account:'1.1.01',debit_cents:10000,credit_cents:0},{account:'5.1.01',debit_cents:0,credit_cents:10000}]});
    s.db.exec('DROP TABLE invoice_drafts; DROP TABLE recipients; PRAGMA user_version=1;');s.close();s=null;
    s=new Store(filename);const state=s.snapshot('2026-12');assert.equal(state.company.name,'Empresa anterior fictícia');assert.equal(state.journals.length,2);assert.deepEqual(state.recipients,[]);assert.deepEqual(state.drafts,[]);assert.equal(s.db.prepare('PRAGMA user_version').get().user_version,2);
  }finally{if(s)s.close();assert(resolve(directory).startsWith(resolve(tmpdir())+sep));assert(directory.includes('rtc-migration-'));rmSync(directory,{recursive:true,force:true});}
});
