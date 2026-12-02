import test from 'node:test';
import assert from 'node:assert/strict';
import {moneyCents,parseStatement} from '../dist/assets/management-csv.js';
test('centavos exatos e sinais sem arredondamento silencioso',()=>{assert.equal(moneyCents('1234,56'),123456);assert.equal(moneyCents('-0,01',true),-1);assert.throws(()=>moneyCents('1.234,56'));assert.throws(()=>moneyCents('1,001'));assert.throws(()=>moneyCents('-1'));});
test('CSV limitado e sem interpretação de fórmulas',()=>{const rows=parseStatement('id;data;descricao;valor\nB1;2026-12-01;=texto;10,50\nB2;2026-12-01;Saida;-1,25');assert.equal(rows[1].amount_cents,-125);assert.equal(rows[0].description,'=texto');assert.throws(()=>parseStatement('id,data,descricao,valor\na,b,c,d'));assert.throws(()=>parseStatement('id;data;descricao;valor\nx;2026-12-01;com;separador;10'));});
