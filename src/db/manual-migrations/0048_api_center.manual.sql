-- API Merkezi (20 Ara 2026): sağlayıcı kataloğu, anahtar kasası, kota, kullanım defteri.
--
-- Elle çalıştırılır (bkz. 0036: bu depoda drizzle-kit generate kullanılamıyor). Otomatik uygulanmaz.
-- Yalnız ekler: yeni tablolar, api_center_* fonksiyonları ve kategori listesi. Mevcut tabloya dokunmaz.
-- Tekrar çalıştırmak güvenlidir. Anahtar / sır içermez.
-- API_CENTER_* bayrakları açılana kadar hiçbir kod bu tabloları okumaz veya yazmaz.
--
-- Geri alma: 0048_api_center.rollback.sql

BEGIN;

CREATE TABLE IF NOT EXISTS "api_alerts" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"dedupe_key" varchar(200) NOT NULL,
	"type" varchar(40) NOT NULL,
	"severity" varchar(12) NOT NULL,
	"message" varchar(400) NOT NULL,
	"provider_id" varchar(64),
	"resource_id" varchar(64),
	"status" varchar(12) DEFAULT 'OPEN' NOT NULL,
	"count" integer DEFAULT 1 NOT NULL,
	"acknowledged_by" varchar(128),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE IF NOT EXISTS "api_audit_events" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"actor" varchar(128) NOT NULL,
	"actor_type" varchar(12) NOT NULL,
	"action" varchar(64) NOT NULL,
	"resource_type" varchar(32) NOT NULL,
	"resource_id" varchar(128) NOT NULL,
	"environment" varchar(16),
	"before" jsonb,
	"after" jsonb,
	"outcome" varchar(16) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE IF NOT EXISTS "api_categories" (
	"slug" varchar(48) PRIMARY KEY NOT NULL,
	"name" varchar(120) NOT NULL,
	"units" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"sensitive" boolean DEFAULT false NOT NULL,
	"builtin" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE IF NOT EXISTS "api_center_settings" (
	"key" varchar(64) PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_by" varchar(128) NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE IF NOT EXISTS "api_connected_services" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"name" varchar(120) NOT NULL,
	"type" varchar(32) NOT NULL,
	"environment" varchar(16) NOT NULL,
	"status" varchar(16) DEFAULT 'ACTIVE' NOT NULL,
	"secret_sealed" text,
	"secret_hint" varchar(24),
	"secret_version" integer DEFAULT 1 NOT NULL,
	"previous_secret_sealed" text,
	"previous_valid_until" timestamp with time zone,
	"allowed_categories" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"allowed_providers" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"allowed_models" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"allowed_operations" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"last_seen_at" timestamp with time zone,
	"last_success_at" timestamp with time zone,
	"created_by" varchar(128) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "api_connected_services_env_ck" CHECK ("api_connected_services"."environment" IN ('production','preview','development','test')),
	CONSTRAINT "api_connected_services_sealed_ck" CHECK (("api_connected_services"."secret_sealed" IS NULL OR "api_connected_services"."secret_sealed" LIKE 'nhv1.%') AND ("api_connected_services"."previous_secret_sealed" IS NULL OR "api_connected_services"."previous_secret_sealed" LIKE 'nhv1.%'))
);
CREATE TABLE IF NOT EXISTS "api_credential_versions" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"credential_id" varchar(64) NOT NULL,
	"version" integer NOT NULL,
	"state" varchar(16) DEFAULT 'STAGED' NOT NULL,
	"secret_sealed" text,
	"kek_id" varchar(32) NOT NULL,
	"fingerprint" varchar(32) NOT NULL,
	"masked_hint" varchar(24) NOT NULL,
	"verify_status" varchar(32) DEFAULT 'NOT_TESTED' NOT NULL,
	"verified_at" timestamp with time zone,
	"activated_at" timestamp with time zone,
	"retired_at" timestamp with time zone,
	"created_by" varchar(128) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "api_credential_versions_sealed_ck" CHECK ("api_credential_versions"."secret_sealed" IS NULL OR "api_credential_versions"."secret_sealed" LIKE 'nhv1.%')
);
CREATE TABLE IF NOT EXISTS "api_credentials" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"account_id" varchar(64) NOT NULL,
	"environment" varchar(16) NOT NULL,
	"label" varchar(120) NOT NULL,
	"purpose" varchar(240),
	"scopes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" varchar(24) DEFAULT 'PENDING' NOT NULL,
	"expires_at" timestamp with time zone,
	"last_used_at" timestamp with time zone,
	"created_by" varchar(128) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE IF NOT EXISTS "api_credit_balances" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"account_id" varchar(64) NOT NULL,
	"kind" varchar(16) NOT NULL,
	"unit" varchar(24) NOT NULL,
	"granted" numeric(24, 8),
	"remaining" numeric(24, 8),
	"recurring" boolean,
	"renews_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"subscription_fee" numeric(24, 8),
	"fee_currency" varchar(3),
	"auto_reload" varchar(8) DEFAULT 'UNKNOWN' NOT NULL,
	"billing_status" varchar(24) DEFAULT 'UNKNOWN' NOT NULL,
	"source" varchar(24) NOT NULL,
	"observed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" varchar(128) NOT NULL
);
CREATE TABLE IF NOT EXISTS "api_gateway_requests" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"service_id" varchar(64) NOT NULL,
	"idempotency_key" varchar(128) NOT NULL,
	"request_hash" varchar(64) NOT NULL,
	"operation" varchar(48) NOT NULL,
	"status" varchar(16) DEFAULT 'RUNNING' NOT NULL,
	"result" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE IF NOT EXISTS "api_health_checks" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"account_id" varchar(64) NOT NULL,
	"kind" varchar(24) NOT NULL,
	"status" varchar(32) NOT NULL,
	"http_status" integer,
	"latency_ms" integer,
	"detail" varchar(240),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE IF NOT EXISTS "api_media_cache" (
	"cache_key" varchar(64) PRIMARY KEY NOT NULL,
	"tenant" varchar(64) NOT NULL,
	"environment" varchar(16) NOT NULL,
	"provider_id" varchar(64) NOT NULL,
	"model_id" varchar(160) NOT NULL,
	"voice_id" varchar(200) NOT NULL,
	"storage_key" text NOT NULL,
	"content_type" varchar(64) NOT NULL,
	"bytes" integer NOT NULL,
	"unit" varchar(24) NOT NULL,
	"units" numeric(24, 8) NOT NULL,
	"hits" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_hit_at" timestamp with time zone
);
CREATE TABLE IF NOT EXISTS "api_models" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"provider_id" varchar(64) NOT NULL,
	"model_id" varchar(160) NOT NULL,
	"name" varchar(160) NOT NULL,
	"version" varchar(64),
	"category" varchar(48) NOT NULL,
	"operation" varchar(48) DEFAULT 'tts.synthesize' NOT NULL,
	"languages" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"features" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"input_limit" integer,
	"output_limit" integer,
	"billing_unit" varchar(24) NOT NULL,
	"units_per_char" numeric(24, 8),
	"free_status" varchar(16) DEFAULT 'UNKNOWN' NOT NULL,
	"commercial_use" varchar(16) DEFAULT 'INHERIT' NOT NULL,
	"quality_score" integer,
	"status" varchar(16) DEFAULT 'ACTIVE' NOT NULL,
	"source" varchar(24) DEFAULT 'MANUAL' NOT NULL,
	"verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE IF NOT EXISTS "api_pricing_versions" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"provider_id" varchar(64) NOT NULL,
	"model_id" varchar(160),
	"unit" varchar(24) NOT NULL,
	"unit_price" numeric(24, 8) NOT NULL,
	"currency" varchar(3) NOT NULL,
	"effective_from" timestamp with time zone DEFAULT now() NOT NULL,
	"source" varchar(24) NOT NULL,
	"source_url" text,
	"created_by" varchar(128) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE IF NOT EXISTS "api_provider_accounts" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"provider_id" varchar(64) NOT NULL,
	"environment" varchar(16) NOT NULL,
	"label" varchar(120) NOT NULL,
	"owner_label" varchar(160),
	"config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"timeout_ms" integer DEFAULT 30000 NOT NULL,
	"max_retries" integer DEFAULT 0 NOT NULL,
	"plan_type" varchar(24) DEFAULT 'UNKNOWN' NOT NULL,
	"commercial_use" varchar(16) DEFAULT 'UNKNOWN' NOT NULL,
	"commercial_source" text,
	"overage" varchar(16) DEFAULT 'UNKNOWN' NOT NULL,
	"free_only" boolean DEFAULT true NOT NULL,
	"automatic_use" boolean DEFAULT false NOT NULL,
	"fallback_allowed" boolean DEFAULT false NOT NULL,
	"priority" integer DEFAULT 100 NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"health_interval_minutes" integer DEFAULT 0 NOT NULL,
	"last_health_status" varchar(32),
	"last_health_at" timestamp with time zone,
	"circuit_failures" integer DEFAULT 0 NOT NULL,
	"circuit_open_until" timestamp with time zone,
	"avg_latency_ms" integer,
	"last_used_at" timestamp with time zone,
	"last_success_at" timestamp with time zone,
	"created_by" varchar(128) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "api_provider_accounts_env_ck" CHECK ("api_provider_accounts"."environment" IN ('production','preview','development','test'))
);
CREATE TABLE IF NOT EXISTS "api_providers" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"name" varchar(160) NOT NULL,
	"category" varchar(48) NOT NULL,
	"description" text,
	"logo_url" text,
	"links" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"auth_type" varchar(24) NOT NULL,
	"auth_header" varchar(64),
	"base_url" text,
	"allowed_hosts" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"adapter_id" varchar(64),
	"adapter_verified_at" timestamp with time zone,
	"turkish_support" varchar(16) DEFAULT 'UNKNOWN' NOT NULL,
	"docs_status" varchar(24) DEFAULT 'NOT_VERIFIED' NOT NULL,
	"docs_checked_at" date,
	"notes" text,
	"enabled" boolean DEFAULT false NOT NULL,
	"created_by" varchar(128) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE IF NOT EXISTS "api_quota_counters" (
	"policy_id" varchar(64) NOT NULL,
	"period_key" varchar(40) NOT NULL,
	"period_start" timestamp with time zone,
	"period_end" timestamp with time zone,
	"used" numeric(24, 8) DEFAULT 0 NOT NULL,
	"reserved" numeric(24, 8) DEFAULT 0 NOT NULL,
	"external_used" numeric(24, 8),
	"external_local_used" numeric(24, 8),
	"external_source" varchar(24),
	"external_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "api_quota_counters_policy_id_period_key_pk" PRIMARY KEY("policy_id","period_key"),
	CONSTRAINT "api_quota_counters_nonneg_ck" CHECK ("api_quota_counters"."used" >= 0 AND "api_quota_counters"."reserved" >= 0)
);
CREATE TABLE IF NOT EXISTS "api_quota_policies" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"name" varchar(160) NOT NULL,
	"scope" varchar(16) NOT NULL,
	"provider_id" varchar(64),
	"account_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"credential_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"model_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"service_id" varchar(64),
	"metric" varchar(24) NOT NULL,
	"period" varchar(16) NOT NULL,
	"timezone" varchar(64) DEFAULT 'UTC' NOT NULL,
	"anchor_at" timestamp with time zone,
	"window_seconds" integer,
	"limit_amount" numeric(24, 8) NOT NULL,
	"hard" boolean DEFAULT true NOT NULL,
	"valid_until" timestamp with time zone,
	"source" varchar(24) DEFAULT 'MANUAL' NOT NULL,
	"source_url" text,
	"verified_at" timestamp with time zone,
	"manual_override" boolean DEFAULT false NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"created_by" varchar(128) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "api_quota_policies_limit_ck" CHECK ("api_quota_policies"."limit_amount" >= 0),
	CONSTRAINT "api_quota_policies_target_ck" CHECK (("api_quota_policies"."provider_id" IS NULL) <> ("api_quota_policies"."service_id" IS NULL)),
	CONSTRAINT "api_quota_policies_window_ck" CHECK ("api_quota_policies"."period" NOT IN ('ROLLING','CUSTOM') OR "api_quota_policies"."window_seconds" > 0)
);
CREATE TABLE IF NOT EXISTS "api_quota_reservations" (
	"event_id" varchar(64) NOT NULL,
	"policy_id" varchar(64) NOT NULL,
	"period_key" varchar(40) NOT NULL,
	"metric" varchar(24) NOT NULL,
	"amount" numeric(24, 8) NOT NULL,
	"actual" numeric(24, 8),
	"state" varchar(12) DEFAULT 'HELD' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "api_quota_reservations_event_id_policy_id_pk" PRIMARY KEY("event_id","policy_id")
);
CREATE TABLE IF NOT EXISTS "api_routing_policies" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"environment" varchar(16) NOT NULL,
	"operation" varchar(48) NOT NULL,
	"mode" varchar(48) DEFAULT 'FREE_ONLY' NOT NULL,
	"provider_order" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"allow_voice_change" boolean DEFAULT false NOT NULL,
	"max_attempts" integer DEFAULT 2 NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"updated_by" varchar(128) NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE IF NOT EXISTS "api_service_nonces" (
	"service_id" varchar(64) NOT NULL,
	"nonce" varchar(64) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "api_service_nonces_service_id_nonce_pk" PRIMARY KEY("service_id","nonce")
);
CREATE TABLE IF NOT EXISTS "api_usage_daily" (
	"day" date NOT NULL,
	"environment" varchar(16) NOT NULL,
	"provider_id" varchar(64) NOT NULL,
	"account_id" varchar(64) NOT NULL,
	"model_id" varchar(160) NOT NULL,
	"service_id" varchar(64) NOT NULL,
	"category" varchar(48) NOT NULL,
	"unit" varchar(24) NOT NULL,
	"currency" varchar(3) NOT NULL,
	"is_free" boolean NOT NULL,
	"is_test" boolean NOT NULL,
	"requests" integer DEFAULT 0 NOT NULL,
	"succeeded" integer DEFAULT 0 NOT NULL,
	"failed" integer DEFAULT 0 NOT NULL,
	"denied" integer DEFAULT 0 NOT NULL,
	"rate_limited" integer DEFAULT 0 NOT NULL,
	"auth_errors" integer DEFAULT 0 NOT NULL,
	"cache_hits" integer DEFAULT 0 NOT NULL,
	"units_actual" numeric(24, 8) DEFAULT 0 NOT NULL,
	"units_estimated" numeric(24, 8) DEFAULT 0 NOT NULL,
	"units_saved" numeric(24, 8) DEFAULT 0 NOT NULL,
	"cost_actual" numeric(24, 8) DEFAULT 0 NOT NULL,
	"cost_estimated" numeric(24, 8) DEFAULT 0 NOT NULL,
	"latency_ms_sum" numeric(20, 0) DEFAULT 0 NOT NULL,
	"latency_count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "api_usage_daily_pk" PRIMARY KEY("day","environment","provider_id","account_id","model_id","service_id","category","unit","currency","is_free","is_test")
);
CREATE TABLE IF NOT EXISTS "api_usage_events" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"request_id" varchar(64) NOT NULL,
	"attempt" integer NOT NULL,
	"environment" varchar(16) NOT NULL,
	"service_id" varchar(64) NOT NULL,
	"purpose" varchar(48),
	"is_test" boolean DEFAULT false NOT NULL,
	"category" varchar(48) NOT NULL,
	"operation" varchar(48) NOT NULL,
	"provider_id" varchar(64),
	"account_id" varchar(64),
	"credential_id" varchar(64),
	"model_id" varchar(160),
	"voice_id" varchar(200),
	"input_size" integer,
	"output_size" integer,
	"unit" varchar(24),
	"units_estimated" numeric(24, 8),
	"units_actual" numeric(24, 8),
	"cost_estimated" numeric(24, 8),
	"cost_actual" numeric(24, 8),
	"currency" varchar(3),
	"pricing_version_id" varchar(64),
	"is_free" boolean,
	"status" varchar(16) NOT NULL,
	"http_status" integer,
	"error_category" varchar(32),
	"latency_ms" integer,
	"upstream_request_id" varchar(128),
	"cache_hit" boolean DEFAULT false NOT NULL,
	"fallback_from" varchar(64),
	"lease_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
CREATE TABLE IF NOT EXISTS "api_voices" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"provider_id" varchar(64) NOT NULL,
	"model_id" varchar(160),
	"voice_id" varchar(200) NOT NULL,
	"name" varchar(160) NOT NULL,
	"languages" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"accent" varchar(80),
	"gender" varchar(12) DEFAULT 'UNKNOWN' NOT NULL,
	"styles" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"news_suitable" boolean,
	"features" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"source" varchar(24) DEFAULT 'MANUAL' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
DO $$ BEGIN ALTER TABLE "api_credential_versions" ADD CONSTRAINT "api_credential_versions_credential_id_api_credentials_id_fk" FOREIGN KEY ("credential_id") REFERENCES "api_credentials"("id") ON DELETE no action ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "api_credentials" ADD CONSTRAINT "api_credentials_account_id_api_provider_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "api_provider_accounts"("id") ON DELETE no action ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "api_credit_balances" ADD CONSTRAINT "api_credit_balances_account_id_api_provider_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "api_provider_accounts"("id") ON DELETE no action ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "api_health_checks" ADD CONSTRAINT "api_health_checks_account_id_api_provider_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "api_provider_accounts"("id") ON DELETE no action ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "api_models" ADD CONSTRAINT "api_models_provider_id_api_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "api_providers"("id") ON DELETE no action ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "api_pricing_versions" ADD CONSTRAINT "api_pricing_versions_provider_id_api_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "api_providers"("id") ON DELETE no action ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "api_provider_accounts" ADD CONSTRAINT "api_provider_accounts_provider_id_api_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "api_providers"("id") ON DELETE no action ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "api_providers" ADD CONSTRAINT "api_providers_category_api_categories_slug_fk" FOREIGN KEY ("category") REFERENCES "api_categories"("slug") ON DELETE no action ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "api_quota_counters" ADD CONSTRAINT "api_quota_counters_policy_id_api_quota_policies_id_fk" FOREIGN KEY ("policy_id") REFERENCES "api_quota_policies"("id") ON DELETE no action ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "api_quota_policies" ADD CONSTRAINT "api_quota_policies_provider_id_api_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "api_providers"("id") ON DELETE no action ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "api_quota_policies" ADD CONSTRAINT "api_quota_policies_service_id_api_connected_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "api_connected_services"("id") ON DELETE no action ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "api_quota_reservations" ADD CONSTRAINT "api_quota_reservations_event_id_api_usage_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "api_usage_events"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "api_quota_reservations" ADD CONSTRAINT "api_quota_reservations_policy_id_api_quota_policies_id_fk" FOREIGN KEY ("policy_id") REFERENCES "api_quota_policies"("id") ON DELETE no action ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "api_voices" ADD CONSTRAINT "api_voices_provider_id_api_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "api_providers"("id") ON DELETE no action ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE UNIQUE INDEX IF NOT EXISTS "api_alerts_dedupe_uidx" ON "api_alerts" USING btree ("dedupe_key");
CREATE INDEX IF NOT EXISTS "api_alerts_status_idx" ON "api_alerts" USING btree ("status","updated_at");
CREATE INDEX IF NOT EXISTS "api_audit_events_created_idx" ON "api_audit_events" USING btree ("created_at");
CREATE INDEX IF NOT EXISTS "api_audit_events_resource_idx" ON "api_audit_events" USING btree ("resource_type","resource_id");
CREATE UNIQUE INDEX IF NOT EXISTS "api_connected_services_name_uidx" ON "api_connected_services" USING btree ("environment","name");
CREATE UNIQUE INDEX IF NOT EXISTS "api_credential_versions_no_uidx" ON "api_credential_versions" USING btree ("credential_id","version");
CREATE UNIQUE INDEX IF NOT EXISTS "api_credential_versions_active_uidx" ON "api_credential_versions" USING btree ("credential_id") WHERE state = 'ACTIVE';
CREATE UNIQUE INDEX IF NOT EXISTS "api_credentials_label_uidx" ON "api_credentials" USING btree ("account_id","label");
CREATE INDEX IF NOT EXISTS "api_credit_balances_account_idx" ON "api_credit_balances" USING btree ("account_id","observed_at");
CREATE UNIQUE INDEX IF NOT EXISTS "api_gateway_requests_idem_uidx" ON "api_gateway_requests" USING btree ("service_id","idempotency_key");
CREATE INDEX IF NOT EXISTS "api_gateway_requests_created_idx" ON "api_gateway_requests" USING btree ("created_at");
CREATE INDEX IF NOT EXISTS "api_health_checks_account_idx" ON "api_health_checks" USING btree ("account_id","created_at");
CREATE INDEX IF NOT EXISTS "api_media_cache_created_idx" ON "api_media_cache" USING btree ("created_at");
CREATE UNIQUE INDEX IF NOT EXISTS "api_models_provider_model_uidx" ON "api_models" USING btree ("provider_id","model_id");
CREATE INDEX IF NOT EXISTS "api_pricing_versions_lookup_idx" ON "api_pricing_versions" USING btree ("provider_id","model_id","effective_from");
CREATE UNIQUE INDEX IF NOT EXISTS "api_provider_accounts_label_uidx" ON "api_provider_accounts" USING btree ("provider_id","environment","label");
CREATE INDEX IF NOT EXISTS "api_provider_accounts_env_idx" ON "api_provider_accounts" USING btree ("environment","enabled");
CREATE INDEX IF NOT EXISTS "api_providers_category_idx" ON "api_providers" USING btree ("category");
CREATE INDEX IF NOT EXISTS "api_quota_policies_provider_idx" ON "api_quota_policies" USING btree ("provider_id");
CREATE INDEX IF NOT EXISTS "api_quota_policies_service_idx" ON "api_quota_policies" USING btree ("service_id");
CREATE INDEX IF NOT EXISTS "api_quota_reservations_window_idx" ON "api_quota_reservations" USING btree ("policy_id","created_at");
CREATE UNIQUE INDEX IF NOT EXISTS "api_routing_policies_op_uidx" ON "api_routing_policies" USING btree ("environment","operation");
CREATE INDEX IF NOT EXISTS "api_service_nonces_exp_idx" ON "api_service_nonces" USING btree ("expires_at");
CREATE UNIQUE INDEX IF NOT EXISTS "api_usage_events_attempt_uidx" ON "api_usage_events" USING btree ("request_id","attempt");
CREATE INDEX IF NOT EXISTS "api_usage_events_created_idx" ON "api_usage_events" USING btree ("created_at");
CREATE INDEX IF NOT EXISTS "api_usage_events_provider_idx" ON "api_usage_events" USING btree ("provider_id","created_at");
CREATE INDEX IF NOT EXISTS "api_usage_events_service_idx" ON "api_usage_events" USING btree ("service_id","created_at");
CREATE INDEX IF NOT EXISTS "api_usage_events_open_idx" ON "api_usage_events" USING btree ("status","lease_until") WHERE status IN ('RESERVED','UNCERTAIN');
CREATE UNIQUE INDEX IF NOT EXISTS "api_voices_provider_voice_uidx" ON "api_voices" USING btree ("provider_id","voice_id");

-- ── Atomik kota / kullanım fonksiyonları ────────────────────────────────────
-- Uygulama neon-http kullanır (etkileşimli işlem yok); bu yüzden "oku-karşılaştır-yaz"
-- adımları tek SQL ifadesiyle çağrılan fonksiyonlardadır.

CREATE OR REPLACE FUNCTION api_center_period(
  p_period text, p_tz text, p_anchor timestamptz, p_window int, p_at timestamptz
) RETURNS TABLE(period_key text, period_start timestamptz, period_end timestamptz)
LANGUAGE plpgsql STABLE AS $$
DECLARE
  l timestamp := p_at AT TIME ZONE p_tz;
  a timestamp := p_anchor AT TIME ZONE p_tz;
  u text;
  n bigint;
BEGIN
  IF p_period IN ('SECOND','MINUTE','HOUR') THEN
    u := lower(p_period);
    period_start := date_trunc(u, p_at);
    period_end := period_start + ('1 ' || u)::interval;
  ELSIF p_period IN ('DAY','WEEK','MONTH','YEAR') THEN
    u := lower(p_period);
    period_start := date_trunc(u, l) AT TIME ZONE p_tz;
    period_end := (date_trunc(u, l) + ('1 ' || u)::interval) AT TIME ZONE p_tz;
  ELSIF p_period = 'SUBSCRIPTION' THEN
    IF p_anchor IS NULL THEN RAISE EXCEPTION 'anchor_at gerekli' USING ERRCODE = 'AC002'; END IF;
    n := (extract(year FROM l) - extract(year FROM a)) * 12 + (extract(month FROM l) - extract(month FROM a));
    IF a + (n || ' months')::interval > l THEN n := n - 1; END IF;
    period_start := (a + (n || ' months')::interval) AT TIME ZONE p_tz;
    period_end := (a + ((n + 1) || ' months')::interval) AT TIME ZONE p_tz;
  ELSIF p_period = 'CUSTOM' THEN
    IF p_anchor IS NULL THEN RAISE EXCEPTION 'anchor_at gerekli' USING ERRCODE = 'AC002'; END IF;
    n := floor(extract(epoch FROM (p_at - p_anchor)) / p_window);
    period_start := p_anchor + make_interval(secs => n * p_window);
    period_end := period_start + make_interval(secs => p_window);
  ELSIF p_period IN ('ONE_TIME','ROLLING','CONCURRENT') THEN
    period_key := p_period;
    RETURN NEXT;
    RETURN;
  ELSE
    RAISE EXCEPTION 'bilinmeyen dönem %', p_period USING ERRCODE = 'AC002';
  END IF;
  period_key := p_period || ':' || to_char(period_start AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
  RETURN NEXT;
END $$;

-- Bir politikanın şu anki durumu. Yerel sayaç ile sağlayıcının bildirdiği değer ayrı döner;
-- effective_used karar için kullanılır (ikisinden yüksek olan).
CREATE OR REPLACE FUNCTION api_center_quota_state(p_policy_id text, p_at timestamptz DEFAULT clock_timestamp())
RETURNS TABLE(period_key text, period_start timestamptz, period_end timestamptz, used numeric, reserved numeric,
              external_used numeric, external_at timestamptz, external_source text, effective_used numeric)
LANGUAGE plpgsql STABLE AS $$
DECLARE
  p api_quota_policies;
  c api_quota_counters;
BEGIN
  SELECT * INTO p FROM api_quota_policies WHERE id = p_policy_id;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT x.period_key, x.period_start, x.period_end INTO period_key, period_start, period_end
    FROM api_center_period(p.period, p.timezone, p.anchor_at, p.window_seconds, p_at) x;
  SELECT * INTO c FROM api_quota_counters q WHERE q.policy_id = p_policy_id AND q.period_key = api_center_quota_state.period_key;
  IF p.period = 'ROLLING' THEN
    SELECT coalesce(sum(r.actual) FILTER (WHERE r.state = 'SETTLED'), 0), coalesce(sum(r.amount) FILTER (WHERE r.state = 'HELD'), 0)
      INTO used, reserved
      FROM api_quota_reservations r
     WHERE r.policy_id = p_policy_id AND r.created_at > p_at - make_interval(secs => p.window_seconds);
  ELSE
    used := coalesce(c.used, 0);
    reserved := coalesce(c.reserved, 0);
  END IF;
  external_used := c.external_used;
  external_at := c.external_at;
  external_source := c.external_source;
  effective_used := used;
  IF c.external_used IS NOT NULL AND p.period <> 'ROLLING' THEN
    effective_used := greatest(used, c.external_used + greatest(used - coalesce(c.external_local_used, 0), 0));
  END IF;
  RETURN NEXT;
END $$;

-- Rezervasyon: ya bütün limitler tutulur ya hiçbiri. Dönüş: {ok:true} | {ok:false, reason, policyId, ...}
CREATE OR REPLACE FUNCTION api_center_reserve(p_event jsonb, p_items jsonb, p_ttl_seconds int)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  e api_usage_events := jsonb_populate_record(NULL::api_usage_events, p_event);
  it record;
  p api_quota_policies;
  s record;
  k text;
  v_detail text;
BEGIN
  IF p_ttl_seconds IS NULL OR p_ttl_seconds <= 0 THEN RAISE EXCEPTION 'ttl gerekli' USING ERRCODE = 'AC002'; END IF;
  e.status := 'RESERVED';
  e.created_at := clock_timestamp();
  e.lease_until := e.created_at + make_interval(secs => p_ttl_seconds);
  e.finished_at := NULL;
  e.is_test := coalesce(e.is_test, false);
  e.cache_hit := false;
  BEGIN
    INSERT INTO api_usage_events SELECT e.* ON CONFLICT DO NOTHING;
    IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'DUPLICATE'); END IF;

    -- Sabit kilit sırası (politika kimliği): eşzamanlı isteklerde kilitlenme olmaz.
    FOR it IN
      SELECT x."policyId" AS policy_id, sum(x.amount) AS amount
        FROM jsonb_to_recordset(p_items) AS x("policyId" text, amount numeric)
       GROUP BY 1 ORDER BY 1
    LOOP
      IF it.amount IS NULL OR it.amount < 0 THEN RAISE EXCEPTION 'geçersiz miktar' USING ERRCODE = 'AC002'; END IF;
      SELECT * INTO p FROM api_quota_policies WHERE id = it.policy_id;
      IF NOT FOUND OR NOT p.enabled THEN
        RAISE EXCEPTION 'x' USING ERRCODE = 'AC001', DETAIL = jsonb_build_object('reason', 'POLICY_CHANGED', 'policyId', it.policy_id)::text;
      END IF;
      IF p.valid_until IS NOT NULL AND p.valid_until <= clock_timestamp() THEN
        RAISE EXCEPTION 'x' USING ERRCODE = 'AC001', DETAIL = jsonb_build_object('reason', 'QUOTA_EXPIRED', 'policyId', p.id)::text;
      END IF;
      SELECT x.period_key, x.period_start, x.period_end INTO s
        FROM api_center_period(p.period, p.timezone, p.anchor_at, p.window_seconds, clock_timestamp()) x;
      k := s.period_key;
      INSERT INTO api_quota_counters(policy_id, period_key, period_start, period_end)
        VALUES (p.id, k, s.period_start, s.period_end) ON CONFLICT DO NOTHING;
      PERFORM 1 FROM api_quota_counters WHERE policy_id = p.id AND period_key = k FOR UPDATE;
      SELECT q.* INTO s FROM api_center_quota_state(p.id, clock_timestamp()) q;
      IF s.period_key <> k THEN
        -- Dönem tam kilit beklerken değişti: güvenli taraf, çağıran yeniden dener.
        RAISE EXCEPTION 'x' USING ERRCODE = 'AC001', DETAIL = jsonb_build_object('reason', 'POLICY_CHANGED', 'policyId', p.id)::text;
      END IF;
      IF p.hard AND s.effective_used + s.reserved + it.amount > p.limit_amount THEN
        RAISE EXCEPTION 'x' USING ERRCODE = 'AC001', DETAIL = jsonb_build_object(
          'reason', CASE WHEN p.period = 'CONCURRENT' THEN 'CONCURRENCY_LIMIT'
                         WHEN p.period IN ('SECOND','MINUTE') THEN 'RATE_LIMITED'
                         ELSE 'QUOTA_EXHAUSTED' END,
          'policyId', p.id, 'metric', p.metric, 'limit', p.limit_amount, 'used', s.effective_used,
          'reserved', s.reserved, 'resetsAt', s.period_end)::text;
      END IF;
      UPDATE api_quota_counters SET reserved = api_quota_counters.reserved + it.amount, updated_at = clock_timestamp()
       WHERE policy_id = p.id AND period_key = k;
      INSERT INTO api_quota_reservations(event_id, policy_id, period_key, metric, amount, created_at)
        VALUES (e.id, p.id, k, p.metric, it.amount, clock_timestamp());
    END LOOP;
  EXCEPTION WHEN SQLSTATE 'AC001' THEN
    -- Alt işlem geri alındı: olay satırı ve önceki sayaç artışları da yok.
    GET STACKED DIAGNOSTICS v_detail = PG_EXCEPTION_DETAIL;
    RETURN jsonb_build_object('ok', false) || v_detail::jsonb;
  END;
  RETURN jsonb_build_object('ok', true);
END $$;

CREATE OR REPLACE FUNCTION api_center_daily_add(e api_usage_events) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO api_usage_daily AS d (
    day, environment, provider_id, account_id, model_id, service_id, category, unit, currency, is_free, is_test,
    requests, succeeded, failed, denied, rate_limited, auth_errors, cache_hits,
    units_actual, units_estimated, units_saved, cost_actual, cost_estimated, latency_ms_sum, latency_count
  ) VALUES (
    (e.created_at AT TIME ZONE 'Europe/Istanbul')::date, e.environment, coalesce(e.provider_id, ''), coalesce(e.account_id, ''),
    coalesce(e.model_id, ''), e.service_id, e.category, coalesce(e.unit, ''), coalesce(e.currency, ''), coalesce(e.is_free, false), e.is_test,
    1, (e.status = 'SUCCEEDED')::int, (e.status = 'FAILED')::int, (e.status = 'DENIED')::int,
    (coalesce(e.error_category, '') = 'RATE_LIMITED' AND e.status = 'FAILED')::int,
    (coalesce(e.error_category, '') IN ('INVALID_CREDENTIAL','UNAUTHORIZED','FORBIDDEN') AND e.status = 'FAILED')::int,
    (e.status = 'CACHE_HIT')::int,
    coalesce(e.units_actual, 0),
    CASE WHEN e.status = 'SUCCEEDED' THEN coalesce(e.units_estimated, 0) ELSE 0 END,
    CASE WHEN e.status = 'CACHE_HIT' THEN coalesce(e.units_estimated, 0) ELSE 0 END,
    coalesce(e.cost_actual, 0),
    CASE WHEN e.status = 'SUCCEEDED' THEN coalesce(e.cost_estimated, 0) ELSE 0 END,
    CASE WHEN e.status = 'SUCCEEDED' THEN coalesce(e.latency_ms, 0) ELSE 0 END,
    (e.status = 'SUCCEEDED' AND e.latency_ms IS NOT NULL)::int
  )
  ON CONFLICT ON CONSTRAINT api_usage_daily_pk DO UPDATE SET
    requests = d.requests + 1,
    succeeded = d.succeeded + EXCLUDED.succeeded,
    failed = d.failed + EXCLUDED.failed,
    denied = d.denied + EXCLUDED.denied,
    rate_limited = d.rate_limited + EXCLUDED.rate_limited,
    auth_errors = d.auth_errors + EXCLUDED.auth_errors,
    cache_hits = d.cache_hits + EXCLUDED.cache_hits,
    units_actual = d.units_actual + EXCLUDED.units_actual,
    units_estimated = d.units_estimated + EXCLUDED.units_estimated,
    units_saved = d.units_saved + EXCLUDED.units_saved,
    cost_actual = d.cost_actual + EXCLUDED.cost_actual,
    cost_estimated = d.cost_estimated + EXCLUDED.cost_estimated,
    latency_ms_sum = d.latency_ms_sum + EXCLUDED.latency_ms_sum,
    latency_count = d.latency_count + EXCLUDED.latency_count;
END $$;

-- Kapanış. Aynı olay için ikinci kesin kapanış etkisizdir (çift sayım olmaz).
-- p_actual: metrik → gerçek miktar. SUCCEEDED'da eksik metrik rezervasyon kadar sayılır,
-- FAILED'da eksik metrik serbest bırakılır. UNCERTAIN: istek gitmiş olabilir, rezervasyon tutulur.
CREATE OR REPLACE FUNCTION api_center_finalize(p_event_id text, p_status text, p_actual jsonb, p_fields jsonb)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  e api_usage_events;
  f api_usage_events := jsonb_populate_record(NULL::api_usage_events, coalesce(p_fields, '{}'::jsonb));
  r record;
  v numeric;
BEGIN
  IF p_status NOT IN ('SUCCEEDED','FAILED','UNCERTAIN') THEN RAISE EXCEPTION 'geçersiz durum' USING ERRCODE = 'AC002'; END IF;
  SELECT * INTO e FROM api_usage_events WHERE id = p_event_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'NOT_FOUND'); END IF;
  IF e.status NOT IN ('RESERVED','UNCERTAIN') OR e.status = p_status THEN
    RETURN jsonb_build_object('ok', true, 'applied', false, 'status', e.status);
  END IF;

  FOR r IN
    SELECT q.*, p.period FROM api_quota_reservations q JOIN api_quota_policies p ON p.id = q.policy_id
     WHERE q.event_id = p_event_id AND q.state = 'HELD' ORDER BY q.policy_id
  LOOP
    IF r.period = 'CONCURRENT' THEN
      v := NULL;
    ELSIF p_status = 'UNCERTAIN' THEN
      CONTINUE;
    ELSIF p_actual ? r.metric THEN
      v := greatest((p_actual ->> r.metric)::numeric, 0);
    ELSIF p_status = 'SUCCEEDED' THEN
      v := r.amount;
    ELSE
      v := NULL;
    END IF;
    UPDATE api_quota_counters SET reserved = greatest(reserved - r.amount, 0), used = used + coalesce(v, 0), updated_at = clock_timestamp()
     WHERE policy_id = r.policy_id AND period_key = r.period_key;
    UPDATE api_quota_reservations SET state = CASE WHEN v IS NULL THEN 'RELEASED' ELSE 'SETTLED' END, actual = v
     WHERE event_id = p_event_id AND policy_id = r.policy_id;
  END LOOP;

  UPDATE api_usage_events SET
    status = p_status,
    units_actual = coalesce(f.units_actual, units_actual),
    cost_actual = coalesce(f.cost_actual, cost_actual),
    output_size = coalesce(f.output_size, output_size),
    http_status = coalesce(f.http_status, http_status),
    error_category = CASE WHEN p_status = 'SUCCEEDED' THEN NULL ELSE coalesce(f.error_category, error_category) END,
    latency_ms = coalesce(f.latency_ms, latency_ms),
    upstream_request_id = coalesce(f.upstream_request_id, upstream_request_id),
    lease_until = NULL,
    finished_at = clock_timestamp()
  WHERE id = p_event_id RETURNING * INTO e;

  IF p_status <> 'UNCERTAIN' THEN PERFORM api_center_daily_add(e); END IF;
  RETURN jsonb_build_object('ok', true, 'applied', true, 'status', p_status);
END $$;

-- Dış çağrı yapılmayan sonuçlar: önbellek isabeti ve ret.
CREATE OR REPLACE FUNCTION api_center_record(p_event jsonb) RETURNS boolean
LANGUAGE plpgsql AS $$
DECLARE e api_usage_events := jsonb_populate_record(NULL::api_usage_events, p_event);
BEGIN
  IF e.status IS NULL OR e.status NOT IN ('CACHE_HIT','DENIED') THEN RAISE EXCEPTION 'geçersiz durum' USING ERRCODE = 'AC002'; END IF;
  e.created_at := clock_timestamp();
  e.finished_at := e.created_at;
  e.is_test := coalesce(e.is_test, false);
  e.cache_hit := e.status = 'CACHE_HIT';
  INSERT INTO api_usage_events SELECT e.* ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN false; END IF;
  PERFORM api_center_daily_add(e);
  RETURN true;
END $$;

-- Bakım: süresi dolan rezervasyonlar UNCERTAIN olur (kota iade edilmez), eski satırlar silinir.
CREATE OR REPLACE FUNCTION api_center_sweep(p_event_retention_days int DEFAULT 180) RETURNS jsonb
LANGUAGE plpgsql AS $$
DECLARE
  r record;
  n_uncertain int := 0; n_nonce int; n_req int; n_stale int; n_event int; n_health int;
BEGIN
  IF p_event_retention_days < 35 THEN RAISE EXCEPTION 'saklama süresi en az 35 gün' USING ERRCODE = 'AC002'; END IF;
  FOR r IN SELECT id FROM api_usage_events WHERE status = 'RESERVED' AND lease_until < clock_timestamp()
            ORDER BY id LIMIT 500 FOR UPDATE SKIP LOCKED LOOP
    PERFORM api_center_finalize(r.id, 'UNCERTAIN', '{}'::jsonb, '{"error_category":"LEASE_EXPIRED"}'::jsonb);
    n_uncertain := n_uncertain + 1;
  END LOOP;
  DELETE FROM api_service_nonces WHERE expires_at < clock_timestamp();
  GET DIAGNOSTICS n_nonce = ROW_COUNT;
  UPDATE api_gateway_requests SET status = 'UNCERTAIN', updated_at = clock_timestamp()
   WHERE status = 'RUNNING' AND updated_at < clock_timestamp() - interval '15 minutes';
  GET DIAGNOSTICS n_stale = ROW_COUNT;
  DELETE FROM api_gateway_requests WHERE created_at < clock_timestamp() - interval '30 days';
  GET DIAGNOSTICS n_req = ROW_COUNT;
  DELETE FROM api_usage_events WHERE status NOT IN ('RESERVED','UNCERTAIN')
     AND created_at < clock_timestamp() - make_interval(days => p_event_retention_days);
  GET DIAGNOSTICS n_event = ROW_COUNT;
  DELETE FROM api_health_checks WHERE created_at < clock_timestamp() - interval '90 days';
  GET DIAGNOSTICS n_health = ROW_COUNT;
  RETURN jsonb_build_object('uncertain', n_uncertain, 'nonces', n_nonce, 'staleRequests', n_stale,
    'gatewayRequests', n_req, 'events', n_event, 'healthChecks', n_health);
END $$;

-- ── Kategoriler ─────────────────────────────────────────────────────────────
INSERT INTO api_categories(slug, name, units, sensitive, builtin) VALUES
  ('llm','LLM ve yapay zekâ metin','["INPUT_TOKEN","OUTPUT_TOKEN","REQUEST"]',false,true),
  ('tts','Text-to-Speech','["CHARACTER","BYTE","CREDIT","NEURON","AUDIO_SECOND","REQUEST","USD"]',false,true),
  ('stt','Speech-to-Text','["AUDIO_SECOND","AUDIO_MINUTE","AUDIO_HOUR","REQUEST"]',false,true),
  ('voice-cloning','Voice Cloning','["CREDIT","REQUEST","CHARACTER"]',false,true),
  ('audio','Audio Processing','["AUDIO_SECOND","REQUEST"]',false,true),
  ('image-gen','Görsel Üretimi','["IMAGE","CREDIT","NEURON","REQUEST"]',false,true),
  ('image-analysis','Görsel Analizi','["IMAGE","REQUEST","INPUT_TOKEN"]',false,true),
  ('video-gen','Video Üretimi','["VIDEO_SECOND","CREDIT","REQUEST"]',false,true),
  ('video-processing','Video İşleme','["VIDEO_SECOND","REQUEST"]',false,true),
  ('music-gen','Müzik Üretimi','["AUDIO_SECOND","CREDIT","REQUEST"]',false,true),
  ('translation','Çeviri','["CHARACTER","REQUEST"]',false,true),
  ('embedding','Embedding','["INPUT_TOKEN","REQUEST"]',false,true),
  ('reranking','Reranking','["REQUEST","INPUT_TOKEN"]',false,true),
  ('ocr','OCR','["IMAGE","REQUEST"]',false,true),
  ('social','Sosyal Medya','["REQUEST"]',true,true),
  ('news-rss','Haber ve RSS','["REQUEST"]',false,true),
  ('search','Arama Motorları','["REQUEST"]',false,true),
  ('weather','Hava Durumu','["REQUEST"]',false,true),
  ('sports','Spor Sonuçları','["REQUEST"]',false,true),
  ('maps','Harita ve Konum','["REQUEST"]',false,true),
  ('email','E-posta','["REQUEST"]',true,true),
  ('sms','SMS','["REQUEST"]',true,true),
  ('notification','Bildirim','["REQUEST"]',true,true),
  ('storage','Cloud Storage','["STORAGE_BYTE","TRANSFER_BYTE","REQUEST"]',true,true),
  ('hosting','Hosting','["REQUEST","TRANSFER_BYTE"]',true,true),
  ('gpu','GPU Servisleri','["GPU_SECOND","GPU_HOUR","USD"]',true,true),
  ('analytics','Analytics','["REQUEST"]',true,true),
  ('payments','Ödeme Sistemleri','["REQUEST"]',true,true),
  ('other','Diğer','["REQUEST"]',false,true)
ON CONFLICT (slug) DO NOTHING;

COMMIT;
