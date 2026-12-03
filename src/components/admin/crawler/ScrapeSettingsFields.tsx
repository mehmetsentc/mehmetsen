'use client'

/** Kaynak kazıma ayarları: görsel sayısı ve haber videosu. Kaynak eklerken ve sonradan değiştirilir. */
import { cn } from '@/lib/utils'

export type ScrapeForm = { images: 0 | 1 | 2 | 3; video: boolean; textCards?: boolean }

export function ScrapeSettingsFields({ value, onChange }: { value: ScrapeForm; onChange: (v: ScrapeForm) => void }) {
  return (
    <div className="space-y-2 text-xs">
      <div>
        <p className="mb-1 font-semibold">Habere eklenecek görsel</p>
        <div className="flex gap-1">
          {([[1, '1'], [2, '2'], [3, '3'], [0, 'Ne kadar varsa']] as const).map(([n, l]) => (
            <button key={n} type="button" onClick={() => onChange({ ...value, images: n })} className={cn('flex-1 rounded-md border px-2 py-1.5 font-semibold', value.images === n ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300' : 'border-[rgb(var(--color-border))]')}>
              {l}
            </button>
          ))}
        </div>
      </div>
      <label className="flex items-start gap-2">
        <input type="checkbox" checked={value.video} onChange={(e) => onChange({ ...value, video: e.target.checked })} className="mt-0.5" />
        <span>
          <b>Haberdeki videoyu ekle</b> — kaynak sayfada video varsa bağlantısı habere eklenir; video dosyasıysa haberde «Videoyu düzenle» ile kesilip kırpılabilir.
          <span className="block text-[rgb(var(--color-muted))]">Yalnız videosunu yayımlama hakkınız olan kaynaklarda açın (ajans aboneliği, izinli kaynak).</span>
        </span>
      </label>
      <label className="flex items-start gap-2">
        <input type="checkbox" checked={!!value.textCards} onChange={(e) => onChange({ ...value, textCards: e.target.checked })} className="mt-0.5" />
        <span>
          <b>Görseller yazılı haber kartı</b> — bu kaynağın görselleri içinde başlık ve madde yazılı hazır kart. Videoda görsel kırpılmaz, bizim başlığımız kartın üstüne binmez.
        </span>
      </label>
    </div>
  )
}
