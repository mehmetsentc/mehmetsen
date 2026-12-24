-- 0049_mercek geri alma. DİKKAT: bütün araştırma dosyaları, içerikler, anahtarlar ve harcama geçmişi silinir.
-- Kod tarafını kapatmak için bu dosya gerekmez; MERCEK_ENABLED bayrağını kapatmak yeter.
BEGIN;
DROP FUNCTION IF EXISTS mercek_reserve(jsonb);
DROP FUNCTION IF EXISTS mercek_key_spent(text);
DROP FUNCTION IF EXISTS mercek_spent(mercek_usage);
DROP FUNCTION IF EXISTS mercek_key_period(int, timestamptz);
DROP TABLE IF EXISTS mercek_watch_items, mercek_watch_pages, mercek_audit, mercek_usage, mercek_content_revisions, mercek_contents,
  mercek_notes, mercek_events, mercek_links, mercek_entities, mercek_claims, mercek_sources, mercek_documents, mercek_research, mercek_keys, mercek_settings;
COMMIT;
