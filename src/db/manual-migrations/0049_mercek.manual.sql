-- NaHaber MERCEK (24 Ara 2026): araştırma dosyaları, kaynaklar, iddialar, ilişkiler, içerikler, ayrı anahtar ve bütçe.
--
-- Elle çalıştırılır (bkz. 0036: bu depoda drizzle-kit generate kullanılamıyor). Otomatik uygulanmaz.
-- Yalnız ekler: mercek_* tabloları ve fonksiyonları. Mevcut tabloya dokunmaz. Tekrar çalıştırmak güvenlidir.
-- Anahtar / sır içermez. MERCEK_ENABLED açılana kadar hiçbir kod bu tabloları okumaz veya yazmaz.
--
-- Geri alma: 0049_mercek.rollback.sql

BEGIN;

CREATE TABLE IF NOT EXISTS mercek_settings (
	key varchar(64) PRIMARY KEY,
	value jsonb NOT NULL,
	updated_by varchar(128) NOT NULL,
	updated_at timestamptz NOT NULL DEFAULT now()
);

-- Claude anahtarları. Düz metin yok: `sealed` yalnız kasa çıktısıdır; iptalde silinir.
CREATE TABLE IF NOT EXISTS mercek_keys (
	id varchar(64) PRIMARY KEY,
	label varchar(80) NOT NULL,
	state varchar(12) NOT NULL DEFAULT 'STANDBY' CHECK (state IN ('ACTIVE','STANDBY','INVALID','EXHAUSTED','REVOKED')),
	version integer NOT NULL DEFAULT 1,
	environment varchar(16) NOT NULL,
	sealed text CHECK (sealed IS NULL OR sealed LIKE 'nhv1.%'),
	kek_id varchar(32),
	hint varchar(12) NOT NULL,
	fingerprint varchar(32) NOT NULL,
	allowance_usd numeric(10,2) NOT NULL CHECK (allowance_usd >= 0),
	reset_day integer NOT NULL DEFAULT 1 CHECK (reset_day BETWEEN 1 AND 28),
	-- Console'da görülen harcama elle yazılırsa sayaç o andan itibaren bunun üstüne sayar.
	synced_spent_usd numeric(12,6),
	synced_at timestamptz,
	last_test_at timestamptz,
	last_test varchar(40),
	created_by varchar(128) NOT NULL,
	created_at timestamptz NOT NULL DEFAULT now(),
	updated_at timestamptz NOT NULL DEFAULT now(),
	CHECK ((state = 'REVOKED') = (sealed IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS mercek_keys_one_active ON mercek_keys ((true)) WHERE state = 'ACTIVE';
CREATE UNIQUE INDEX IF NOT EXISTS mercek_keys_fingerprint ON mercek_keys (fingerprint) WHERE state <> 'REVOKED';

CREATE TABLE IF NOT EXISTS mercek_research (
	id varchar(64) PRIMARY KEY,
	title varchar(240) NOT NULL,
	question text NOT NULL,
	purpose text NOT NULL DEFAULT '',
	start_kind varchar(24) NOT NULL,
	input jsonb NOT NULL DEFAULT '{}'::jsonb,
	depth varchar(16) NOT NULL,
	profile varchar(32) NOT NULL,
	web_search boolean NOT NULL DEFAULT true,
	limits jsonb NOT NULL,
	state varchar(24) NOT NULL DEFAULT 'DRAFT' CHECK (state IN ('DRAFT','RESEARCHING','RESEARCH_COMPLETE','PAUSED','NEEDS_SOURCES','FAILED','ARCHIVED')),
	state_before_archive varchar(24),
	state_reason text,
	plan jsonb,
	plan_approved_by varchar(128),
	plan_approved_at timestamptz,
	summary text NOT NULL DEFAULT '',
	run jsonb NOT NULL DEFAULT '{}'::jsonb,
	lease_token varchar(64),
	lease_until timestamptz,
	created_by varchar(128) NOT NULL,
	created_at timestamptz NOT NULL DEFAULT now(),
	updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mercek_research_updated ON mercek_research (updated_at DESC);

CREATE TABLE IF NOT EXISTS mercek_documents (
	id varchar(64) PRIMARY KEY,
	research_id varchar(64) NOT NULL REFERENCES mercek_research(id) ON DELETE RESTRICT,
	name varchar(200) NOT NULL,
	mime varchar(80) NOT NULL,
	size integer NOT NULL,
	sha256 varchar(64) NOT NULL,
	storage_path varchar(300) NOT NULL,
	flags jsonb NOT NULL DEFAULT '[]'::jsonb,
	status varchar(16) NOT NULL DEFAULT 'UPLOADED' CHECK (status IN ('UPLOADED','ANALYZED','FAILED')),
	text_content text,
	analysis jsonb,
	uploaded_by varchar(128) NOT NULL,
	created_at timestamptz NOT NULL DEFAULT now(),
	UNIQUE (research_id, sha256)
);

CREATE TABLE IF NOT EXISTS mercek_sources (
	id varchar(64) PRIMARY KEY,
	research_id varchar(64) NOT NULL REFERENCES mercek_research(id) ON DELETE RESTRICT,
	kind varchar(24) NOT NULL,
	origin varchar(16) NOT NULL CHECK (origin IN ('USER','ARCHIVE','WEB_SEARCH','WATCH','DOCUMENT')),
	name varchar(300) NOT NULL,
	url text,
	dedupe varchar(64) NOT NULL,
	document_id varchar(64) REFERENCES mercek_documents(id) ON DELETE RESTRICT,
	published_at timestamptz,
	accessed_at timestamptz,
	finding text NOT NULL DEFAULT '',
	quote text NOT NULL DEFAULT '',
	location varchar(200) NOT NULL DEFAULT '',
	excerpt text NOT NULL DEFAULT '',
	-- READ: sayfa / belge sunucuda okundu. QUOTE_OK: alıntı okunan metinde birebir bulundu. CONFIRMED: editör onayladı.
	verification varchar(16) NOT NULL DEFAULT 'UNREAD' CHECK (verification IN ('UNREAD','READ','QUOTE_OK','UNREACHABLE','CONFIRMED','REJECTED')),
	verification_note varchar(300),
	suspicious boolean NOT NULL DEFAULT false,
	created_by varchar(128) NOT NULL,
	created_at timestamptz NOT NULL DEFAULT now(),
	UNIQUE (research_id, dedupe)
);

CREATE TABLE IF NOT EXISTS mercek_claims (
	id varchar(64) PRIMARY KEY,
	research_id varchar(64) NOT NULL REFERENCES mercek_research(id) ON DELETE RESTRICT,
	text text NOT NULL,
	kind varchar(12) NOT NULL CHECK (kind IN ('FACT','CLAIM','OPINION')),
	main boolean NOT NULL DEFAULT false,
	status varchar(12) NOT NULL DEFAULT 'UNVERIFIED' CHECK (status IN ('VERIFIED','UNVERIFIED','DISPUTED','REFUTED')),
	source_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
	note text NOT NULL DEFAULT '',
	origin varchar(8) NOT NULL DEFAULT 'AI' CHECK (origin IN ('AI','USER')),
	reviewed_by varchar(128),
	reviewed_at timestamptz,
	created_at timestamptz NOT NULL DEFAULT now(),
	-- Kaynaksız iddia hiçbir yoldan "doğrulandı" olamaz.
	CHECK (status <> 'VERIFIED' OR jsonb_array_length(source_ids) > 0)
);
CREATE INDEX IF NOT EXISTS mercek_claims_research ON mercek_claims (research_id);

CREATE TABLE IF NOT EXISTS mercek_entities (
	id varchar(64) PRIMARY KEY,
	research_id varchar(64) NOT NULL REFERENCES mercek_research(id) ON DELETE RESTRICT,
	type varchar(16) NOT NULL CHECK (type IN ('PERSON','INSTITUTION','COMPANY','TENDER','EVENT','DOCUMENT','STATEMENT','OFFICE')),
	name varchar(200) NOT NULL,
	name_key varchar(200) NOT NULL,
	note text NOT NULL DEFAULT '',
	origin varchar(8) NOT NULL DEFAULT 'AI',
	created_at timestamptz NOT NULL DEFAULT now(),
	UNIQUE (research_id, type, name_key)
);

CREATE TABLE IF NOT EXISTS mercek_links (
	id varchar(64) PRIMARY KEY,
	research_id varchar(64) NOT NULL REFERENCES mercek_research(id) ON DELETE RESTRICT,
	from_id varchar(64) NOT NULL REFERENCES mercek_entities(id) ON DELETE CASCADE,
	to_id varchar(64) NOT NULL REFERENCES mercek_entities(id) ON DELETE CASCADE,
	label varchar(160) NOT NULL,
	source_id varchar(64) REFERENCES mercek_sources(id) ON DELETE RESTRICT,
	verified boolean NOT NULL DEFAULT false,
	reviewed_by varchar(128),
	origin varchar(8) NOT NULL DEFAULT 'AI',
	created_at timestamptz NOT NULL DEFAULT now(),
	CHECK (from_id <> to_id),
	CHECK (NOT verified OR source_id IS NOT NULL),
	UNIQUE (research_id, from_id, to_id, label)
);

CREATE TABLE IF NOT EXISTS mercek_events (
	id varchar(64) PRIMARY KEY,
	research_id varchar(64) NOT NULL REFERENCES mercek_research(id) ON DELETE RESTRICT,
	date_text varchar(60) NOT NULL,
	date_sort date,
	title varchar(240) NOT NULL,
	detail text NOT NULL DEFAULT '',
	source_id varchar(64) REFERENCES mercek_sources(id) ON DELETE RESTRICT,
	origin varchar(8) NOT NULL DEFAULT 'AI',
	created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mercek_events_research ON mercek_events (research_id, date_sort);

CREATE TABLE IF NOT EXISTS mercek_notes (
	id varchar(64) PRIMARY KEY,
	research_id varchar(64) NOT NULL REFERENCES mercek_research(id) ON DELETE RESTRICT,
	kind varchar(16) NOT NULL CHECK (kind IN ('NOTE','OPEN_QUESTION','CONTRADICTION','COUNTERVIEW','CHAT_USER','CHAT_AI')),
	body text NOT NULL,
	source_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
	resolved boolean NOT NULL DEFAULT false,
	origin varchar(8) NOT NULL,
	created_by varchar(128) NOT NULL,
	created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mercek_notes_research ON mercek_notes (research_id, created_at);

CREATE TABLE IF NOT EXISTS mercek_contents (
	id varchar(64) PRIMARY KEY,
	research_id varchar(64) NOT NULL REFERENCES mercek_research(id) ON DELETE RESTRICT,
	type varchar(32) NOT NULL,
	label varchar(12) NOT NULL CHECK (label IN ('ARASTIRMA','ANALIZ','YORUM')),
	state varchar(24) NOT NULL DEFAULT 'DRAFT' CHECK (state IN ('DRAFT','FACT_CHECK','EDITORIAL_REVIEW','APPROVED','PUBLISHED','NEEDS_SOURCES','NEEDS_RESPONSE','REJECTED','ARCHIVED')),
	state_reason text,
	title varchar(240) NOT NULL,
	spot text NOT NULL DEFAULT '',
	body text NOT NULL,
	meta jsonb NOT NULL DEFAULT '{}'::jsonb,
	checks jsonb NOT NULL DEFAULT '{}'::jsonb,
	revision integer NOT NULL DEFAULT 1,
	-- Onay tek bir sürüme verilir; metin değişirse onay düşer.
	approved_revision integer,
	approved_by varchar(128),
	approved_at timestamptz,
	news_id varchar(128),
	project_id varchar(64),
	voice jsonb,
	created_by varchar(128) NOT NULL,
	created_at timestamptz NOT NULL DEFAULT now(),
	updated_at timestamptz NOT NULL DEFAULT now(),
	CHECK (state NOT IN ('APPROVED','PUBLISHED') OR (approved_by IS NOT NULL AND approved_revision = revision))
);
CREATE INDEX IF NOT EXISTS mercek_contents_research ON mercek_contents (research_id);

CREATE TABLE IF NOT EXISTS mercek_content_revisions (
	content_id varchar(64) NOT NULL REFERENCES mercek_contents(id) ON DELETE RESTRICT,
	revision integer NOT NULL,
	title varchar(240) NOT NULL,
	spot text NOT NULL,
	body text NOT NULL,
	meta jsonb NOT NULL,
	created_by varchar(128) NOT NULL,
	created_at timestamptz NOT NULL DEFAULT now(),
	PRIMARY KEY (content_id, revision)
);

-- Ücretli her Claude çağrısı önce burada yer ayırır. İstem ve yanıt metni yazılmaz.
CREATE TABLE IF NOT EXISTS mercek_usage (
	id varchar(64) PRIMARY KEY,
	research_id varchar(64) REFERENCES mercek_research(id) ON DELETE RESTRICT,
	key_id varchar(64) NOT NULL REFERENCES mercek_keys(id) ON DELETE RESTRICT,
	uid varchar(128) NOT NULL,
	operation varchar(24) NOT NULL,
	model varchar(64) NOT NULL,
	status varchar(12) NOT NULL DEFAULT 'RESERVED' CHECK (status IN ('RESERVED','SUCCEEDED','FAILED','UNCERTAIN')),
	reserved_usd numeric(12,6) NOT NULL,
	cost_usd numeric(12,6) NOT NULL DEFAULT 0,
	input_tokens integer NOT NULL DEFAULT 0,
	output_tokens integer NOT NULL DEFAULT 0,
	cache_read_tokens integer NOT NULL DEFAULT 0,
	cache_write_tokens integer NOT NULL DEFAULT 0,
	web_searches integer NOT NULL DEFAULT 0,
	error_code varchar(48),
	request_id varchar(80),
	duration_ms integer,
	created_at timestamptz NOT NULL DEFAULT now(),
	finished_at timestamptz
);
CREATE INDEX IF NOT EXISTS mercek_usage_time ON mercek_usage (created_at DESC);
CREATE INDEX IF NOT EXISTS mercek_usage_research ON mercek_usage (research_id);

CREATE TABLE IF NOT EXISTS mercek_audit (
	id varchar(64) PRIMARY KEY,
	actor varchar(128) NOT NULL,
	action varchar(64) NOT NULL,
	resource_type varchar(24) NOT NULL,
	resource_id varchar(128) NOT NULL,
	research_id varchar(64),
	detail jsonb NOT NULL DEFAULT '{}'::jsonb,
	created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mercek_audit_time ON mercek_audit (created_at DESC);
CREATE INDEX IF NOT EXISTS mercek_audit_research ON mercek_audit (research_id, created_at DESC);

CREATE TABLE IF NOT EXISTS mercek_watch_pages (
	id varchar(64) PRIMARY KEY,
	name varchar(160) NOT NULL,
	url text NOT NULL,
	url_hash varchar(64) NOT NULL UNIQUE,
	hours jsonb NOT NULL DEFAULT '[]'::jsonb,
	take_media boolean NOT NULL DEFAULT false,
	active boolean NOT NULL DEFAULT true,
	baseline_at timestamptz,
	checked_at timestamptz,
	checked_slot varchar(16),
	last_error varchar(200),
	created_by varchar(128) NOT NULL,
	created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS mercek_watch_items (
	id varchar(64) PRIMARY KEY,
	page_id varchar(64) NOT NULL REFERENCES mercek_watch_pages(id) ON DELETE CASCADE,
	url text NOT NULL,
	url_hash varchar(64) NOT NULL,
	title varchar(300) NOT NULL DEFAULT '',
	summary text NOT NULL DEFAULT '',
	image_url text,
	published_at timestamptz,
	state varchar(12) NOT NULL DEFAULT 'NEW' CHECK (state IN ('BASELINE','NEW','TAKEN','DISMISSED')),
	research_id varchar(64) REFERENCES mercek_research(id) ON DELETE SET NULL,
	first_seen_at timestamptz NOT NULL DEFAULT now(),
	UNIQUE (page_id, url_hash)
);

-- Anahtarın içinde bulunduğu dönemin başlangıcı (Türkiye saati, sıfırlama günü 1-28).
CREATE OR REPLACE FUNCTION mercek_key_period(p_reset int, p_now timestamptz DEFAULT now()) RETURNS timestamptz LANGUAGE sql STABLE AS $$
	SELECT ((date_trunc('month', l - make_interval(days => p_reset - 1)) + make_interval(days => p_reset - 1)) AT TIME ZONE 'Europe/Istanbul')
	FROM (SELECT p_now AT TIME ZONE 'Europe/Istanbul' AS l) x
$$;

-- Bitmemiş ve sonucu belirsiz çağrılar ayrılan tutarın tamamıyla sayılır: bütçe hiçbir zaman eksik hesaplanmaz.
CREATE OR REPLACE FUNCTION mercek_spent(u mercek_usage) RETURNS numeric LANGUAGE sql IMMUTABLE AS $$
	SELECT CASE WHEN u.status IN ('RESERVED','UNCERTAIN') THEN GREATEST(u.reserved_usd, u.cost_usd) ELSE u.cost_usd END
$$;

CREATE OR REPLACE FUNCTION mercek_key_spent(p_key text) RETURNS numeric LANGUAGE sql STABLE AS $$
	SELECT CASE WHEN k.synced_at >= mercek_key_period(k.reset_day) THEN COALESCE(k.synced_spent_usd, 0) ELSE 0 END
		+ COALESCE((SELECT sum(mercek_spent(u)) FROM mercek_usage u WHERE u.key_id = k.id
			AND u.created_at >= GREATEST(mercek_key_period(k.reset_day), COALESCE(k.synced_at, '-infinity'::timestamptz))), 0)
	FROM mercek_keys k WHERE k.id = p_key
$$;

-- Tek kapı: çağrı ancak bütün sınırların içindeyse yer ayırır. Eşzamanlı istekler kilitle sıraya girer.
CREATE OR REPLACE FUNCTION mercek_reserve(p jsonb) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
	s jsonb; k mercek_keys; amount numeric := (p->>'usd')::numeric; rid text := p->>'researchId'; cap numeric;
	day0 timestamptz := date_trunc('day', now() AT TIME ZONE 'Europe/Istanbul') AT TIME ZONE 'Europe/Istanbul';
	month0 timestamptz := date_trunc('month', now() AT TIME ZONE 'Europe/Istanbul') AT TIME ZONE 'Europe/Istanbul';
BEGIN
	PERFORM pg_advisory_xact_lock(hashtext('mercek_budget'));
	SELECT value INTO s FROM mercek_settings WHERE key = 'general';
	IF s IS NULL OR NOT COALESCE((s->>'activated')::boolean, false) THEN RETURN 'NOT_ACTIVATED'; END IF;
	IF COALESCE((s->>'emergencyStop')::boolean, false) THEN RETURN 'EMERGENCY_STOP'; END IF;
	IF COALESCE((s->>'dailyLimitUsd')::numeric, 0) <= 0 OR COALESCE((s->>'monthlyLimitUsd')::numeric, 0) <= 0 OR COALESCE((s->>'perResearchLimitUsd')::numeric, 0) <= 0 THEN RETURN 'BUDGET_NOT_SET'; END IF;
	SELECT * INTO k FROM mercek_keys WHERE id = p->>'keyId' AND state = 'ACTIVE';
	IF NOT FOUND THEN RETURN 'KEY_NOT_ACTIVE'; END IF;
	IF COALESCE((SELECT sum(mercek_spent(u)) FROM mercek_usage u WHERE u.created_at >= day0), 0) + amount > (s->>'dailyLimitUsd')::numeric THEN RETURN 'DAILY_LIMIT'; END IF;
	IF COALESCE((SELECT sum(mercek_spent(u)) FROM mercek_usage u WHERE u.created_at >= month0), 0) + amount > (s->>'monthlyLimitUsd')::numeric THEN RETURN 'MONTHLY_LIMIT'; END IF;
	IF mercek_key_spent(k.id) + amount > k.allowance_usd THEN RETURN 'KEY_ALLOWANCE'; END IF;
	IF rid IS NOT NULL THEN
		SELECT LEAST((s->>'perResearchLimitUsd')::numeric, (r.limits->>'maxCostUsd')::numeric) INTO cap FROM mercek_research r WHERE r.id = rid;
		IF cap IS NULL THEN RETURN 'RESEARCH_NOT_FOUND'; END IF;
		IF COALESCE((SELECT sum(mercek_spent(u)) FROM mercek_usage u WHERE u.research_id = rid), 0) + amount > cap THEN RETURN 'RESEARCH_LIMIT'; END IF;
	END IF;
	INSERT INTO mercek_usage (id, research_id, key_id, uid, operation, model, reserved_usd) VALUES (p->>'id', rid, k.id, p->>'uid', p->>'operation', p->>'model', amount);
	RETURN 'OK';
END $$;

COMMIT;
