export function moneyCents(value, signed=false) {
  const raw=String(value).trim();
  if(!new RegExp(signed?'^-?\\d+(?:[.,]\\d{1,2})?$':'^\\d+(?:[.,]\\d{1,2})?$').test(raw))throw new Error('Use valores sem separador de milhar, por exemplo 1234,56.');
  const [whole,fraction='']=raw.replace(',','.').split('.');
  const amount=Number(whole)*100+(raw.startsWith('-')?-1:1)*Number(fraction.padEnd(2,'0'));
  if(!Number.isSafeInteger(amount)||Math.abs(amount)>100_000_000_000)throw new Error('Valor fora do limite.');return amount;
}
export function parseStatement(source) {
  if(source.length>200_000)throw new Error('Arquivo acima do limite de 200 mil caracteres.');
  const lines=source.replace(/^\uFEFF/,'').trim().split(/\r?\n/);
  if(lines.shift()!=='id;data;descricao;valor')throw new Error('Cabeçalho esperado: id;data;descricao;valor');
  if(!lines.length||lines.length>200)throw new Error('Informe de 1 a 200 linhas.');
  return lines.map((line,index)=>{const fields=line.split(';');if(fields.length!==4||fields.some(v=>!v.trim())||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(fields[1]))throw new Error(`Linha ${index+2} inválida. Use quatro campos, data AAAA-MM-DD e nenhum ponto e vírgula no conteúdo.`);const amount=moneyCents(fields[3],true);if(!amount)throw new Error('Movimento bancário não pode ter valor zero.');return {external_id:fields[0].trim(),date:fields[1],description:fields[2].trim(),amount_cents:amount};});
}
