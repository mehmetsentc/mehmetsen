-- FinOps 13 Dec 2026 (Firebase exit G2): partial indexes for the mirror feed reads
-- (featured / breaking lists). Applied by hand in the Neon SQL editor on 13 Dec.
create index concurrently if not exists news_read_mirror_featured_pub_idx
  on news_read_mirror (published_at desc)
  where status = 'published' and doc->'featured' = 'true'::jsonb;
create index concurrently if not exists news_read_mirror_breaking_pub_idx
  on news_read_mirror (published_at desc)
  where status = 'published' and doc->'isBreaking' = 'true'::jsonb;
