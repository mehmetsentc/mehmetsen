-- 0048_api_center geri alma. DİKKAT: kasadaki anahtarlar ve kullanım geçmişi de silinir.
-- Kod tarafını kapatmak için bu dosya gerekmez; API_CENTER_* bayraklarını kapatmak yeter.
BEGIN;
DROP FUNCTION IF EXISTS api_center_sweep(int);
DROP FUNCTION IF EXISTS api_center_record(jsonb);
DROP FUNCTION IF EXISTS api_center_finalize(text, text, jsonb, jsonb);
DROP FUNCTION IF EXISTS api_center_daily_add(api_usage_events);
DROP FUNCTION IF EXISTS api_center_reserve(jsonb, jsonb, int);
DROP FUNCTION IF EXISTS api_center_quota_state(text, timestamptz);
DROP FUNCTION IF EXISTS api_center_period(text, text, timestamptz, int, timestamptz);
DROP TABLE IF EXISTS
  api_alerts,
  api_audit_events,
  api_categories,
  api_center_settings,
  api_connected_services,
  api_credential_versions,
  api_credentials,
  api_credit_balances,
  api_gateway_requests,
  api_health_checks,
  api_media_cache,
  api_models,
  api_pricing_versions,
  api_provider_accounts,
  api_providers,
  api_quota_counters,
  api_quota_policies,
  api_quota_reservations,
  api_routing_policies,
  api_service_nonces,
  api_usage_daily,
  api_usage_events,
  api_voices;
COMMIT;
