# Haberde çoklu video → tek reel — Uygulama Planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Editör Düzenle penceresinde bir habere en çok 4 video ekler, sıralar; reel motoru bunları (istenirse fotoğraflarla serpiştirerek) geçişlerle tek videoda birleştirir.

**Architecture:** Veri modeli değişmez: videolar zaten `mediaItems[type=video]` olarak taşınır ve `videoFilesFromDoc` onları okur. Değişen üç yer: (1) kayıt API'si ve medya listesi kurucusu çoklu video alır, ilkini geri uyumluluk için `videoUrl`'e yazar; (2) Düzenle penceresi video listesi tutar; (3) sahne listesi haberin `reelMixPhotos` ayarına göre fotoğrafları videoların arasına serpiştirir ve yeniden üretim anahtarı bütün videoları + ayarı içerir.

**Tech Stack:** Next.js 15 / React, Firestore (admin), vitest, ffmpeg tabanlı reel motoru (`src/lib/reels`).

**Spec:** `docs/superpowers/specs/2026-12-27-coklu-video-reel-design.md`

## Global Constraints

- En çok **4** video (`videoFilesFromDoc` sınırı); fotoğraf serpiştirmede en çok **6** fotoğraf.
- `videoUrl` alanı her zaman **ilk video** (sıra 0); eski istemciler yalnız `videoUrl` gönderirse davranış bugünkü gibi.
- Kırpma (`videoTrim`) yalnız ilk videoya uygulanır; ilk video değişince kırpma sıfırlanır (mevcut davranış).
- `reelMixPhotos` varsayılan **kapalı**; kapalıyken bugünkü kural (video varsa fotoğraf yok) aynen kalır.
- DB şeması, migration, yayın motoru, OAuth, publish scheduler değişmez. Push/deploy yok; yerel commit.
- Metinler Türkçe; yeni bileşen «Ek Görseller» kartlarıyla aynı görsel dil.
- Her commit `git -c core.hooksPath=/dev/null commit` ile, sonunda `Co-Authored-By: Claude Fable 5.1 <noreply@anthropic.com>`.

## Komutlar

- Tip: `/Users/user/nahaber/.claude/worktrees/nahaber-dev-continuation-ff3327/node_modules/.bin/tsc -p tsconfig.json --noEmit --incremental false` (bilinen ortam hataları: `@napi-rs/canvas`, `ffmpeg-static`, `@anthropic-ai/sdk`, `directorLlm.ts(68)`).
- Test: scratch kopya — `S=/private/tmp/claude-501/s/290021731476/scratchpad; rsync -a --exclude node_modules --exclude .git --exclude .next --exclude docs --exclude .tmp ./ $S/p1/ && ln -sfn /Users/user/nahaber/.claude/worktrees/nahaber-dev-continuation-ff3327/node_modules $S/p1/node_modules && cd $S/p1 && ./node_modules/.bin/vitest run <yollar>`

## Review Focus

1. Aynı videonun iki kez eklenmesi (aynı adres, farklı sorgu) → listede bir kez (Task 1 testi: tekilleştirme).
2. YouTube/oynatıcı sayfası adresi listede → reel için dosya sayılmaz; kaydedilir ama `videoFilesFromDoc` atlar (mevcut davranış; Task 2 testinde bir YouTube adresiyle doğrulanır).
3. Ana video silinince kırpma eski videoya ait kalır → ilk video değişince `videoTrim` sıfırlanır (Task 4, mevcut `if (url !== videoUrl) setVideoTrim(null)` liste için korunur).
4. `reelMixPhotos` açık ama haberde fotoğraf yok → yalnız videolar (Task 3 testi: boş fotoğraf listesi).
5. Ayar değişti ama video adresleri aynı → eski reel paylaşılmamalı (Task 2 testi: anahtar `#mix` ile farklı).

---

### Task 1: Kayıt tarafı — çoklu video medya listesi

**Files:**
- Modify: `src/lib/adminNewsMedia.ts` (`buildEditorMediaItems`)
- Modify: `src/lib/news/newsImageEdit.ts` (`postPatchFromImages`)
- Modify: `src/app/api/admin/news/[id]/route.ts` (gövde tipi + `videoUrls`, `reelMixPhotos`)
- Test: `src/lib/adminNewsMedia.test.ts` (yeni), `src/lib/news/newsImageEdit.test.ts`

**Interfaces:**
- Produces: `buildEditorMediaItems(input & { videoUrls?: string[] })` — `videoUrls` verilirse her biri sırayla `type:'video'` öğesi (tekilleştirilmiş, boşlar atılır, en çok 4); verilmezse `videoUrl` tek öğe. İlk videonun `thumbnailUrl` = thumb.
- Produces: `postPatchFromImages(list, videoUrls: string | string[], prevMedia)` — `prevMedia`'daki bütün video öğeleri, `videoUrls` sırasına göre korunur.
- Produces: API PATCH gövdesi `videoUrls?: string[]`, `reelMixPhotos?: boolean`. Sunucu: `videoUrls ?? (videoUrl ? [videoUrl] : [])`; `update.videoUrl = ilk ?? ''`; `update.reelMixPhotos = body.reelMixPhotos === true` (false → `FieldValue.delete()`), yalnız gövdede varsa.

- [ ] **Step 1: Failing test** `src/lib/adminNewsMedia.test.ts`:
  - `videoUrls: ['https://a/1.mp4','https://a/1.mp4?x=1','', 'https://a/2.mp4']` → 2 video öğesi (1.mp4, 2.mp4), order 0 ve 1, sonra görseller.
  - 5 video → 4 öğe.
  - yalnız `videoUrl` → bugünkü tek öğe (geri uyumluluk).
- [ ] **Step 2: Run** → FAIL (`videoUrls` yok sayılır).
- [ ] **Step 3: Implement** — `videoUrls` tekilleştirme anahtarı `url.split('?')[0]`.
- [ ] **Step 4: Failing test** `newsImageEdit.test.ts`: `prevMedia` iki videolu, `postPatchFromImages(list, ['v2','v1'], prev)` → mediaItems başı v2, v1 sırasıyla; `postPatchFromImages(list, 'v1', prev)` → yalnız v1.
- [ ] **Step 5: Implement**, run → PASS.
- [ ] **Step 6: API route**: gövde tipine `videoUrls?: string[]`, `reelMixPhotos?: boolean`; `buildEditorMediaItems({... videoUrls })`; `distributionMeta` çağrısında `videoUrls`; `update.videoUrl` ilk video; `reelMixPhotos` yazımı. Koşul `Array.isArray(body.additionalImages) || thumbnail || videoUrl || Array.isArray(body.videoUrls)`.
- [ ] **Step 7: tsc + iki test dosyası → PASS. Commit** `feat(haber): kayıtta birden çok video (mediaItems) ve reelMixPhotos ayarı`.

### Task 2: Reel kaynağı — `mixPhotos` ve yeniden üretim anahtarı

**Files:**
- Modify: `src/lib/reels/reelService.ts` (`ReelSource`, `reelSourceFromDoc`, `videoSourceKey`, `needsVideoRebuild`)
- Test: `src/lib/reels/videoFirst.test.ts`

**Interfaces:**
- Produces: `ReelSource.mixPhotos: boolean` (= `d.reelMixPhotos === true`).
- Produces: `videoSourceKey(src: Pick<ReelSource,'videoUrl'|'videoTrim'> & { videoFiles?: ReelSource['videoFiles']; mixPhotos?: boolean })` → `${ilk adres}[#t=…][+N:kısa hash(diğer adresler)][#mix]`; toplam 500 karakteri aşmaz.
- `needsVideoRebuild`: `meta.media === 'video'` iken anahtar farklıysa (ek video / mix değişti) `true`.

- [ ] **Step 1: Failing tests** (`videoFirst.test.ts`): (a) aynı `videoUrl`, biri `videoFiles` iki adresli → anahtarlar farklı; (b) aynı videolar, `mixPhotos: true` vs `false` → farklı; (c) `media:'video'`, meta eski anahtar, src ikinci video eklenmiş → `needsVideoRebuild` true; (d) `reelSourceFromDoc({ ..., reelMixPhotos: true })` → `mixPhotos` true, yoksa false; videoFiles'ta YouTube adresi yok.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement**; hash için `createHash('sha1')…slice(0,8)` (dosyada zaten içe aktarılmış).
- [ ] **Step 4: Run** `videoFirst.test.ts`, `reels.test.ts`, `reels4.test.ts` → PASS (anahtar biçimi değiştiği için eski beklenen dizeler varsa güncelle, davranış değil).
- [ ] **Step 5: Commit** `feat(reels): yeniden üretim anahtarı bütün videoları ve fotoğraf karışımı ayarını tanır`.

### Task 3: Sahne listesi — fotoğrafları videoların arasına serpiştir

**Files:**
- Create: `src/lib/reels/sceneMix.ts`
- Modify: `src/lib/reels/reelService.ts` (`sceneMediaFor`)
- Test: `src/lib/reels/sceneMix.test.ts`

**Interfaces:**
- Produces: `mixScenes<V, I>(videos: V[], images: I[], maxImages = 6): Array<V | I>` — saf. Kural: ilk öğe her zaman video; fotoğraflar videolar arasındaki boşluklara ve sona sırayla, tur tur dağıtılır (3 video, 5 foto → V I V I V I I I değil: V I V I V I, sonra kalanlar sondan başa tek tek eklenir → V I I V I I V I); `videos` boşsa `images` döner; `images` boşsa `videos`.
- `sceneMediaFor`: video sahneleri bulunduktan sonra `src.mixPhotos` ise fotoğraflar (mevcut image dalındaki aynı kaynaklardan, en çok 6) indirilir ve `list = mixScenes(videoList, imageList)`; değilse bugünkü gibi yalnız videolar.

- [ ] **Step 1: Failing tests** (`sceneMix.test.ts`): yukarıdaki üç örnek + `maxImages` kesimi + ilk öğe video.
- [ ] **Step 2: Run** → FAIL (modül yok).
- [ ] **Step 3: Implement `sceneMix.ts`.** Run → PASS.
- [ ] **Step 4: `sceneMediaFor` bağla** (fotoğraf indirme kodunu mevcut daldan küçük bir iç fonksiyona al, iki yerden çağır).
- [ ] **Step 5: tsc; commit** `feat(reels): «fotoğrafları da kullan» — fotoğraflar video sahnelerinin arasına girer`.

### Task 4: Düzenle penceresi — video listesi ve anahtar

**Files:**
- Modify: `src/components/admin/EditMediaSection.tsx`
- Modify: `src/components/admin/AdminNewsEditor.tsx`
- Modify: `src/lib/adminMediaLink.ts` (yalnız gerekirse; `MediaLinkPatch.videoUrl` aynen kalır, çağıran listeye ekler)

**Interfaces:**
- `EditMediaSectionProps`: `videoUrl: string` → `videoUrls: string[]`; `onVideoUrlChange` → `onVideoUrlsChange(urls: string[])`; yeni `mixPhotos: boolean`, `onMixPhotosChange(v: boolean)`.
- `AdminNewsEditor`: durum `videoUrls` (`post.mediaItems.filter(type==='video').map(url)`), `videoUrl = videoUrls[0] ?? ''` türetilir; `reelMixPhotos` durumu (`post.reelMixPhotos === true`, `/api/admin/news/:id` GET'ten de okunur, `videoTrim` gibi). `buildPayload`: `videoUrl`, `videoUrls`, `reelMixPhotos`. Satır güncellemesinde `buildEditorMediaItems({ videoUrls })`.

- [ ] **Step 1: Video bölümü** — başlıkta sayaç rozeti (Ek Görseller gibi) ve «Video ekle» düğmesi; her video için kart: oynatıcı (ilk kart kırpma paneliyle), sol üstte `#1 · Ana video`/`#2`, sağ üstte «Yukarı» «Aşağı» «Ana yap» «Kaldır». YouTube kartı iframe. En çok 4; dolunca düğme pasif ve «En çok 4 video» notu.
- [ ] **Step 2: Yükleme** — `handleFiles`: video + görsel karışık seçim serbest; videolar sırayla `uploadPostVideo` ile yüklenip listeye eklenir (`onVideoUrlsChange([...videoUrls, url])`), 4'ü aşan atlanır ve `toast` uyarır; görseller eski akış. «Çoklu yüklemede yalnızca görsel seçin» hatası kaldırılır.
- [ ] **Step 3: URL'den ekleme** — `patch.videoUrl` gelince listeye ekle (tekilleştir), üzerine yazma.
- [ ] **Step 4: Anahtar** — Video bölümünün altında `videoUrls.length > 0` iken onay kutusu: «Videolarla birlikte fotoğrafları da kullan» + bir satır açıklama «Kapalıyken video varsa reel yalnız videolardan kurulur.»
- [ ] **Step 5: AdminNewsEditor** — durum, payload, satır patch'i, kırpma sıfırlama (`urls[0] !== videoUrls[0]` ise `setVideoTrim(null)`).
- [ ] **Step 6: tsc; `src/components/admin` altındaki mevcut testler (ör. `videoEditor.ssr.test.ts`) → PASS. Commit** `feat(haber-duzenle): birden çok video, sıralama ve «fotoğrafları da kullan» anahtarı`.

### Task 5: Uçtan uca yerel doğrulama

- [ ] Yerel örnek: `localOut` yoluyla (ücretsiz, paylaşımsız) iki videolu + fotoğraflı bir haber belgesiyle `buildReelForNews` çalıştırılıp çıktının video sahnelerini içerdiği ve `mixPhotos` açıkken fotoğraf sahnesi girdiği `ffprobe` süresiyle doğrulanır — **yalnız koordinatörün verdiği slotta** (render kuralı). Slot yoksa «denenmedi» raporlanır.
- [ ] Rapor: değiştirilen dosyalar, test sonuçları, denenmeyenler.
