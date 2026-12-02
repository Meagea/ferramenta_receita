CREATE TABLE IF NOT EXISTS company (
 id INTEGER PRIMARY KEY CHECK(id=1), name TEXT NOT NULL, cnpj TEXT NOT NULL,
 municipality TEXT NOT NULL, state TEXT NOT NULL, start_date TEXT NOT NULL,
 revenue_method TEXT NOT NULL CHECK(revenue_method IN ('competencia','caixa')),
 reviewed_by TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS services (
 id INTEGER PRIMARY KEY, code TEXT NOT NULL, name TEXT NOT NULL,
 annex TEXT NOT NULL CHECK(annex IN ('III','IV','V','FATOR_R','PENDENTE')),
 valid_from TEXT NOT NULL, valid_to TEXT NOT NULL DEFAULT '', reviewed_by TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL, UNIQUE(code,valid_from)
) STRICT;
CREATE TABLE IF NOT EXISTS revenue_history (
 month TEXT PRIMARY KEY, revenue_cents INTEGER NOT NULL CHECK(revenue_cents>=0),
 payroll_cents INTEGER CHECK(payroll_cents IS NULL OR payroll_cents>=0), updated_at TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS documents (
 id INTEGER PRIMARY KEY, number TEXT NOT NULL UNIQUE, customer TEXT NOT NULL,
 service_id INTEGER NOT NULL REFERENCES services(id), issue_date TEXT NOT NULL, competence TEXT NOT NULL,
 due_date TEXT NOT NULL, gross_cents INTEGER NOT NULL CHECK(gross_cents>0),
 retained_cents INTEGER NOT NULL CHECK(retained_cents>=0 AND retained_cents<=gross_cents),
 retention_json TEXT NOT NULL, special_case INTEGER NOT NULL CHECK(special_case IN (0,1)),
 cancelled INTEGER NOT NULL DEFAULT 0 CHECK(cancelled IN (0,1)), created_at TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS expenses (
 id INTEGER PRIMARY KEY, reference TEXT NOT NULL UNIQUE, supplier TEXT NOT NULL,
 description TEXT NOT NULL, competence TEXT NOT NULL, date TEXT NOT NULL, due_date TEXT NOT NULL,
 amount_cents INTEGER NOT NULL CHECK(amount_cents>0), created_at TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS bank_transactions (
 id INTEGER PRIMARY KEY, external_id TEXT NOT NULL UNIQUE, date TEXT NOT NULL,
 description TEXT NOT NULL, amount_cents INTEGER NOT NULL CHECK(amount_cents<>0), created_at TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS allocations (
 id INTEGER PRIMARY KEY, bank_id INTEGER NOT NULL REFERENCES bank_transactions(id),
 document_id INTEGER REFERENCES documents(id), expense_id INTEGER REFERENCES expenses(id),
 amount_cents INTEGER NOT NULL CHECK(amount_cents>0), active INTEGER NOT NULL DEFAULT 1 CHECK(active IN(0,1)),
 created_at TEXT NOT NULL, CHECK((document_id IS NULL) <> (expense_id IS NULL))
) STRICT;
CREATE TABLE IF NOT EXISTS accounts (code TEXT PRIMARY KEY,name TEXT NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS journals (
 id INTEGER PRIMARY KEY, date TEXT NOT NULL, competence TEXT NOT NULL, description TEXT NOT NULL,
 source_kind TEXT NOT NULL, source_id INTEGER, reversal_of INTEGER UNIQUE REFERENCES journals(id), created_at TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS journal_lines (
 id INTEGER PRIMARY KEY, journal_id INTEGER NOT NULL REFERENCES journals(id),
 account TEXT NOT NULL REFERENCES accounts(code), debit_cents INTEGER NOT NULL DEFAULT 0,
 credit_cents INTEGER NOT NULL DEFAULT 0,
 CHECK(debit_cents>=0 AND credit_cents>=0 AND (debit_cents=0)<>(credit_cents=0))
) STRICT;
CREATE TABLE IF NOT EXISTS closures (
 id INTEGER PRIMARY KEY, month TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1 CHECK(active IN(0,1)),
 reviewer TEXT NOT NULL, note TEXT NOT NULL, snapshot_json TEXT NOT NULL, created_at TEXT NOT NULL
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS closure_active ON closures(month) WHERE active=1;
CREATE TABLE IF NOT EXISTS obligations (
 id INTEGER PRIMARY KEY, month TEXT NOT NULL, kind TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('pending','prepared','transmitted','paid')),
 evidence TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE(month,kind)
) STRICT;
CREATE TABLE IF NOT EXISTS audit (
 id INTEGER PRIMARY KEY, action TEXT NOT NULL, entity TEXT NOT NULL, entity_id TEXT NOT NULL,
 actor TEXT NOT NULL, reason TEXT NOT NULL, created_at TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS mutation_receipts (
 key TEXT PRIMARY KEY, digest TEXT NOT NULL, result_json TEXT NOT NULL, created_at TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS recipients (
 id INTEGER PRIMARY KEY, cnpj TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
 municipality TEXT NOT NULL, state TEXT NOT NULL, ibge_code TEXT NOT NULL,
 postal_code TEXT NOT NULL, street TEXT NOT NULL, number TEXT NOT NULL,
 district TEXT NOT NULL, email TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS invoice_drafts (
 id INTEGER PRIMARY KEY, reference TEXT NOT NULL UNIQUE,
 recipient_id INTEGER NOT NULL REFERENCES recipients(id), service_id INTEGER NOT NULL REFERENCES services(id),
 competence TEXT NOT NULL, payload_json TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','reviewed','discarded')),
 reviewed_by TEXT NOT NULL DEFAULT '', reviewed_at TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS invoice_drafts_period ON invoice_drafts(competence);
CREATE INDEX IF NOT EXISTS documents_period ON documents(competence);
CREATE INDEX IF NOT EXISTS expenses_period ON expenses(competence);
CREATE INDEX IF NOT EXISTS bank_date ON bank_transactions(date);
CREATE INDEX IF NOT EXISTS allocations_bank ON allocations(bank_id,active);
CREATE INDEX IF NOT EXISTS allocations_document ON allocations(document_id,active);
CREATE INDEX IF NOT EXISTS allocations_expense ON allocations(expense_id,active);
INSERT OR IGNORE INTO accounts(code,name) VALUES
 ('1.1.01','Banco principal'),('1.1.02','Clientes'),('1.1.03','Retenções a conferir'),
 ('2.1.01','Fornecedores'),('2.1.02','Tributos a recolher'),
 ('3.1.01','Receitas de serviços'),('4.1.01','Despesas operacionais'),('5.1.01','Patrimônio / ajustes de abertura');
