/** Firestore collection names — shared by client and Admin SDK (no Firebase imports). */
export const Collections = {
  USERS:      'users',
  READING_STATS: 'readingStats',
  POSTS:      'posts',
  NEWS:       'news',
  NEWS_DRAFTS: 'newsDrafts',
  NEWS_ARCHIVE: 'newsArchive',
  SOURCE_FINGERPRINTS: 'sourceFingerprints',
  NEWS_QUEUE: 'newsQueue',
  VIDEOS:     'videos',
  COMMENTS:   'comments',
  LIKES:      'likes',
  SAVES:      'saved',
  FOLLOWS:    'follows',
  CATEGORIES: 'categories',
  EVENTS:     'events',
  EVENT_REVIEWS: 'eventReviews',
  /** City job board (İŞKUR / manual) — doc id: `iskur_{sourceId}` or `manual_{id}` */
  JOB_LISTINGS: 'jobListings',
  /** User-submitted employer / seeker classifieds (pending → approved) */
  JOB_CLASSIFIEDS: 'jobClassifieds',
  /** On-duty pharmacies — doc id: city slug (`canakkale` / `antalya`) or `{city}__YYYY-MM-DD` */
  DUTY_PHARMACIES: 'dutyPharmacies',
  REPORTS:         'reports',
  BLOCKS:          'blocks',
  NOTIFICATIONS:   'notifications',
  CONVERSATIONS:   'conversations',
  MESSAGES:        'messages',

  // ── AI Newsroom ────────────────────────────────────────────────────────────
  /** Multi-agent pipeline processing queue */
  AI_QUEUE:       'aiQueue',
  /** AI agent operation logs */
  AI_LOGS:        'aiLogs',
  /** Scheduled / deferred news items */
  SCHEDULED_NEWS: 'scheduledNews',
  /** Fact-check records */
  FACT_CHECKS:    'factChecks',
  /** Duplicate detection records */
  DUPLICATES:     'duplicates',
  /** Social media post tracking */
  SOCIAL_POSTS:   'socialPosts',
  /** Meta Llama rewrite audit logs */
  AI_REWRITE_LOGS: 'ai_rewrite_logs',
  /** Meta Llama rewrite cache (24h) */
  AI_REWRITE_CACHE: 'aiRewriteCache',
  /** Multi-language article translations */
  TRANSLATIONS:   'translations',
  /** RSS feed source registry */
  RSS_FEEDS:      'rssFeeds',
  /** Ingestion source metadata */
  SOURCES:        'sources',
  /** Processed-story library — cross-source duplicate gate (Admin SDK only) */
  NEWSROOM_STORY_LIBRARY: 'newsroomStoryLibrary',
  MEDIA_STUDIO_JOBS: 'mediaStudioJobs',
  MEDIA_STUDIO_WORKSPACES: 'mediaStudioWorkspaces',
  MEDIA_STUDIO_ANALYSES: 'mediaStudioAnalyses',
  MEDIA_STUDIO_SETTINGS: 'mediaStudioSettings',

  // ── AI Editorial Newsroom V2 (personas) ───────────────────────────────────
  /** Persistent AI editor identities (private config) */
  AI_EDITORS: 'aiEditors',
  /** Versioned constitution / task prompts — doc id: `${editorId}__${promptType}__v${n}` */
  AI_EDITOR_PROMPTS: 'aiEditorPrompts',
  /** Provider/model catalog (no API secrets) */
  AI_MODEL_REGISTRY: 'aiModelRegistry',
  /** Per-call usage skeleton for cost dashboards */
  AI_USAGE_EVENTS: 'aiUsageEvents',
  /** SCALE circuit breaker + rollout config (single-doc collection) */
  AI_EDITORIAL_CONFIG: 'aiEditorialConfig',

  // ── Analytics ─────────────────────────────────────────────────────────────
  /** Daily aggregated page-view counters — doc id: YYYY-MM-DD */
  ANALYTICS_DAILY: 'analyticsDaily',
  /** Per-route Core Web Vitals aggregates */
  ANALYTICS_VITALS: 'analyticsVitals',
  /** Privacy-safe individual page-view events (recommended TTL: 90 days). */
  ANALYTICS_EVENTS: 'analyticsEvents',
  /** Pseudonymous browsing sessions. */
  ANALYTICS_SESSIONS: 'analyticsSessions',
  /** One document per visitor/day, used for exact unique visitor counts. */
  ANALYTICS_UNIQUES: 'analyticsUniques',

  /** Site reklam bannerları — slotId ile eşleşir */
  AD_BANNERS: 'adBanners',

  /** İletişim formu gönderileri */
  CONTACT_SUBMISSIONS: 'contactSubmissions',

  /** E-posta bülteni aboneleri — doc id: normalize edilmiş e-posta */
  NEWSLETTER_SUBSCRIBERS: 'newsletterSubscribers',

  /** Oyun skorları / sıralama — doc id: `${gameSlug}__${userId}` */
  GAME_SCORES: 'gameScores',

  // ── NaHaber Skor (minimal Maçkolik) ───────────────────────────────────────
  SPORTS_LEAGUES: 'sportsLeagues',
  SPORTS_MATCHES: 'sportsMatches',
  SPORTS_STANDINGS: 'sportsStandings',
  SPORTS_SEASONS: 'sportsSeasons',
  SPORTS_SYNC_STATE: 'sportsSyncState',


  // ── CMS AI Newsroom OS ────────────────────────────────────────────────────
  /** Hierarchical AI agents (extends aiEditors conceptually) */
  NEWSROOM_AGENTS: 'newsroomAgents',
  AGENT_TASKS: 'agentTasks',
  AGENT_EXECUTIONS: 'agentExecutions',
  AGENT_MEMORIES: 'agentMemories',
  SHARED_MEMORIES: 'sharedNewsroomMemories',
  INSTRUCTION_SETS: 'instructionSets',
  INSTRUCTION_VERSIONS: 'instructionVersions',
  LEARNING_PROPOSALS: 'learningProposals',
  ALGORITHM_PROPOSALS: 'algorithmProposals',
  ALGORITHM_CONFIGS: 'algorithmConfigs',
  /** Social account metadata (no secrets). Admin SDK only — closed to clients in firestore.rules. */
  SOCIAL_ACCOUNTS: 'socialAccounts',
  /** Encrypted social access tokens / legacy credential references. Admin SDK only. */
  SOCIAL_ACCOUNT_SECRETS: 'socialAccountSecrets',
  /** Single-use OAuth state records for social account connections. Admin SDK only. */
  SOCIAL_OAUTH_STATES: 'socialOAuthStates',
  /** Short-lived server-side connection sessions (e.g. Facebook page selection). Admin SDK only. */
  SOCIAL_CONNECT_SESSIONS: 'socialConnectSessions',
  /** Account-scoped manual publish ledger (claim/lease, result per news+account+format). Admin SDK only. */
  SOCIAL_PUBLISH_RECORDS: 'socialPublishRecords',
  /** Account-bound automation rules (one target account each). Admin SDK only. */
  SOCIAL_AUTOMATION_RULES: 'socialAutomationRules',
  /** Per-account automation counters (daily count, last send). Admin SDK only. */
  SOCIAL_AUTOMATION_COUNTERS: 'socialAutomationCounters',
  /** Automation reconcile cursors + legacy (Onyeditivi) handoff records. Admin SDK only. */
  SOCIAL_AUTOMATION_STATE: 'socialAutomationState',
  /** Published posts whose platform engagement is read back (due-time queue). Admin SDK only. */
  SOCIAL_ENGAGEMENT_QUEUE: 'socialEngagementQueue',
  /** Per-news platform counts + approved comments shown on NaHaber. Admin SDK only. */
  SOCIAL_ENGAGEMENT: 'socialEngagement',
  /** Hesap başına günlük takipçi / görüntülenme / beğeni (lib/social/accountMetrics). Admin SDK only. */
  SOCIAL_ACCOUNT_METRICS: 'socialAccountMetrics',
  /** Comments read from platforms; pending until an editor approves. Admin SDK only. */
  SOCIAL_COMMENTS: 'socialComments',
  /** Social inbox: per-account reply / auto-reply settings. Admin SDK only. */
  SOCIAL_INBOX_SETTINGS: 'socialInboxSettings',
  /** Social inbox: one record per reply sent from NaHaber (idempotent, audited). Admin SDK only. */
  SOCIAL_REPLIES: 'socialReplies',
  /** Social inbox: direct-message conversations (Instagram / Messenger). Admin SDK only. */
  SOCIAL_CONVERSATIONS: 'socialConversations',
  /** Social inbox: direct messages (90-day retention). Admin SDK only. */
  SOCIAL_MESSAGES: 'socialMessages',
  /** Social inbox: per-account daily auto-reply counters. Admin SDK only. */
  SOCIAL_INBOX_COUNTERS: 'socialInboxCounters',
  /** Platform webhook deliveries already processed (idempotency key = body hash, 4-day expiry). Admin SDK only. */
  SOCIAL_WEBHOOK_EVENTS: 'socialWebhookEvents',
  /** Meta deauthorize / data deletion callbacks (hashed user id + hashed confirmation code). Admin SDK only. */
  SOCIAL_COMPLIANCE_REQUESTS: 'socialComplianceRequests',
  /** Faz 02 multi-tenant: explicit customer workspaces. Admin SDK only. */
  SOCIAL_WORKSPACES: 'socialWorkspaces',
  /** Workspace memberships, doc id `${workspaceId}__${uid}`. Admin SDK only. */
  SOCIAL_WORKSPACE_MEMBERS: 'socialWorkspaceMembers',
  /** Invitations, doc id = sha256(token); raw token never stored. Admin SDK only. */
  SOCIAL_WORKSPACE_INVITATIONS: 'socialWorkspaceInvitations',
  /** Brands inside a workspace. Admin SDK only. */
  SOCIAL_WORKSPACE_BRANDS: 'socialWorkspaceBrands',
  /** Workspace-scoped audit trail (membership, roles, settings, support access). Admin SDK only. */
  SOCIAL_WORKSPACE_AUDIT: 'socialWorkspaceAudit',
  /** Time-boxed, reason-bound platform support access grants. Admin SDK only. */
  SOCIAL_SUPPORT_GRANTS: 'socialSupportGrants',
  /** Faz 03: content prepared in a customer workspace (drafts + test-publish records). Admin SDK only. */
  SOCIAL_WORKSPACE_CONTENT: 'socialWorkspaceContent',
  /** Faz 03: private customer media metadata (object lives under workspaces/{ws}/media/). Admin SDK only. */
  SOCIAL_WORKSPACE_MEDIA: 'socialWorkspaceMedia',
  /** İnceleyici izin listesi (Faz 04B) — yalnız Admin SDK. */
  SOCIAL_REVIEWER_ACCESS: 'socialReviewerAccess',
  /** Webhook events whose account / workspace could not be matched safely. Admin SDK only. */
  SOCIAL_WEBHOOK_REVIEW: 'socialWebhookReview',
  SMM_QUEUE: 'smmQueue',
  SMM_MATRIX: 'smmContentMatrix',
  AUTOMATION_RULES: 'automationRules',
  PAGE_LAYOUTS: 'pageLayouts',
  PAGE_LAYOUT_VERSIONS: 'pageLayoutVersions',
  CMS_AUDIT_LOGS: 'cmsAuditLogs',
  CMS_FEATURE_FLAGS: 'cmsFeatureFlags',
  /** Global site identity / public feature toggles — doc id: `global` */
  SITE_SETTINGS: 'siteSettings',
  /** Feed V2 algorithm ops (live switch / instructions / topic boosts) — doc id: `global` */
  FEED_ALGORITHM_OPS: 'feedAlgorithmOps',
  CMS_NOTIFICATIONS: 'cmsNotifications',
  STORY_CLUSTERS: 'storyClusters',
  SOURCE_PROFILES: 'sourceProfiles',
  NEWS_CLAIMS: 'newsClaims',
  QUALITY_SCORES: 'qualityScores',
  CITY_OPS_SETTINGS: 'cityOpsSettings',
  // ── Integrations ──────────────────────────────────────────────────────────
  /** OAuth integration tokens — doc id: 'gmail_bilgi' etc. */
  INTEGRATIONS: 'integrations',
} as const

/** Primary collection for the TikTok-style video feed */
export const VIDEO_FEED_COLLECTION = Collections.NEWS
