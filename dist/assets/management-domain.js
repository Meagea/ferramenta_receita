export class DomainError extends Error {
  constructor(message, status = 422) { super(message); this.status = status; }
}
export function ensure(condition, message, status = 422) { if (!condition) throw new DomainError(message, status); }
export function text(value, name, max = 160, required = true) {
  ensure(typeof value === 'string', `${name}: informe um texto.`);
  const result = value.trim();
  ensure((!required || result.length > 0) && result.length <= max && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(result), `${name}: conteúdo inválido.`);
  return result;
}
export function cents(value, name = 'Valor', allowZero = false) {
  ensure(Number.isSafeInteger(value) && value >= (allowZero ? 0 : 1) && value <= 100_000_000_000, `${name}: use um valor inteiro em centavos, dentro do limite.`);
  return value;
}
export function period(value) { ensure(typeof value === 'string' && /^20\d{2}-(0[1-9]|1[0-2])$/.test(value), 'Competência inválida. Use AAAA-MM.'); return value; }
export function date(value) {
  ensure(typeof value === 'string' && /^20\d{2}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value, 'Data inválida.');
  return value;
}
export function identifier(value) { ensure(Number.isSafeInteger(value) && value > 0, 'Identificador inválido.'); return value; }
export function previousMonths(value, count = 12) {
  period(value); const [year, month] = value.split('-').map(Number);
  return Array.from({ length: count }, (_, i) => { const d = new Date(Date.UTC(year, month - count - 1 + i, 1)); return d.toISOString().slice(0, 7); });
}
export function roundedRatio(numerator, denominator) { return Number((BigInt(numerator) + BigInt(denominator) / 2n) / BigInt(denominator)); }

// Escopo fechado de prévia, não transmissão: serviços comuns, mercado interno,
// competência, ano 2026, empresa com 12 meses completos, RBT12 até R$ 1,8 milhão.
// A faixa mais alta admitida também evita particularidades de repartição do ISS.
// Fonte: LC 123/2006, anexos III, IV e V. Não adicionar vigências por suposição.
export const TAX_RULES = Object.freeze({
  version: 'SN-SERVICOS-COMPETENCIA-2026-v1',
  source: 'https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp123.htm',
  maxRbtCents: 180_000_000,
  tables: {
    III: [[18_000_000, 600, 0], [36_000_000, 1120, 936_000], [72_000_000, 1350, 1_764_000], [180_000_000, 1600, 3_564_000]],
    IV: [[18_000_000, 450, 0], [36_000_000, 900, 810_000], [72_000_000, 1020, 1_242_000], [180_000_000, 1400, 3_978_000]],
    V: [[18_000_000, 1550, 0], [36_000_000, 1800, 450_000], [72_000_000, 1950, 990_000], [180_000_000, 2050, 1_710_000]]
  }
});
export function previewTax({ company, services, documents, history }, month) {
  period(month);
  const blockers = [], warnings = ['Prévia assistida. Não substitui PGDAS-D, DAS, escrituração formal ou revisão contábil.'];
  const active = documents.filter(d => d.competence === month && !d.cancelled);
  const revenue = active.reduce((sum, d) => sum + d.gross_cents, 0);
  if (!month.startsWith('2026-')) blockers.push('As regras desta versão estão limitadas a competências de 2026. Atualização e homologação necessárias para outros anos.');
  if (!company?.reviewed_by) blockers.push('Confirme o cadastro tributário e registre o responsável pela revisão.');
  if (company?.revenue_method !== 'competencia') blockers.push('A prévia desta versão suporta somente regime de competência. O regime informado exige revisão externa.');
  const months = previousMonths(month);
  const records = months.map(m => history.find(row => row.month === m));
  const missing = months.filter((_, i) => !records[i]);
  if (missing.length) blockers.push(`Histórico de receitas incompleto: ${missing.join(', ')}. Registre inclusive os meses sem movimento.`);
  if (!company?.start_date || company.start_date > `${months[0]}-01`) blockers.push('Empresa em início de atividade ou sem 12 meses completos: cálculo proporcional exige tratamento não implementado.');
  const rbt = records.reduce((sum, row) => sum + (row?.revenue_cents || 0), 0);
  const payrollKnown = records.every(row => row && Number.isSafeInteger(row.payroll_cents));
  const payroll = records.reduce((sum, row) => sum + (row?.payroll_cents || 0), 0);
  if (rbt <= 0 && revenue > 0) blockers.push('RBT12 igual a zero: revisar regras de início de atividade/receita antes de calcular.');
  if (rbt > TAX_RULES.maxRbtCents) blockers.push('RBT12 acima de R$ 1,8 milhão: faixas e particularidades fora do escopo homologável desta versão.');
  const factor = payrollKnown && rbt > 0 ? payroll / rbt : null;
  const grouped = new Map();
  for (const doc of active) {
    const service = services.find(row => row.id === doc.service_id);
    if (!service?.reviewed_by || service.valid_from > doc.issue_date || (service.valid_to && service.valid_to < doc.issue_date)) { blockers.push(`Documento ${doc.number}: serviço sem classificação revisada e vigente.`); continue; }
    if (doc.special_case) blockers.push(`Documento ${doc.number}: operação especial exige tratamento externo.`);
    if (doc.retained_cents > 0) blockers.push(`Documento ${doc.number}: retenções registradas; validar seu tratamento antes da apuração. Não há abatimento automático do DAS.`);
    let annex = service.annex;
    if (annex === 'FATOR_R') {
      if (!payrollKnown) { blockers.push(`Documento ${doc.number}: histórico de folha/encargos incompleto para o fator R.`); continue; }
      annex = BigInt(payroll) * 100n >= BigInt(rbt) * 28n ? 'III' : 'V';
    }
    if (!TAX_RULES.tables[annex]) { blockers.push(`Documento ${doc.number}: anexo não suportado.`); continue; }
    grouped.set(annex, (grouped.get(annex) || 0) + doc.gross_cents);
  }
  if (grouped.has('IV')) warnings.push('Anexo IV: a contribuição previdenciária patronal não integra esta estimativa de DAS e deve ser tratada separadamente.');
  const groups = [];
  if (!blockers.length && revenue > 0) {
    for (const [annex, base] of grouped) {
      const [, nominalBp, deduction] = TAX_RULES.tables[annex].find(row => rbt <= row[0]);
      const numerator = BigInt(rbt) * BigInt(nominalBp) - BigInt(deduction) * 10_000n;
      const denominator = BigInt(rbt) * 10_000n;
      const amount = Number((BigInt(base) * numerator + denominator / 2n) / denominator);
      groups.push({ annex, base_cents: base, nominal_bp: nominalBp, deduction_cents: deduction, effective_rate: Number(numerator) / Number(denominator), estimated_cents: amount });
    }
  }
  return { period: month, rule_version: TAX_RULES.version, source: TAX_RULES.source, status: blockers.length ? 'pending' : 'preview', blockers: [...new Set(blockers)], warnings, revenue_cents: revenue, rbt12_cents: rbt, payroll12_cents: payrollKnown ? payroll : null, factor_r: factor, groups, estimated_das_cents: blockers.length ? null : groups.reduce((sum, row) => sum + row.estimated_cents, 0), transmitted: false };
}
