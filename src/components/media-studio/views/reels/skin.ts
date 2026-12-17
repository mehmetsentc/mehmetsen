/**
 * Sosyal Medya ile ortak paylaşım parçaları (hesap seçici, TikTok gönderi formu) değiştirilmeden stüdyo
 * ölçü ve renklerine oturtulur: en küçük yazı 12 px, dokunma yüksekliği, mavi/siyah vurgu yerine stüdyo renkleri.
 */
export const SHARE_SKIN = [
  'text-[14px]',
  '[&_:is(p,li,label,span,button,legend,a,textarea)]:!text-[13px] [&_:is(p,li,label,span,button,legend,a)]:!leading-snug',
  '[&_select]:!h-10 [&_select]:!text-[14px]',
  '[&_legend]:!normal-case [&_legend]:!tracking-normal [&_legend]:!mb-1',
  '[&_input[type=checkbox]]:h-4 [&_input[type=checkbox]]:w-4 [&_input[type=checkbox]]:shrink-0 [&_input[type=checkbox]]:accent-[rgb(var(--color-brand))]',
  '[&_input[type=radio]]:h-4 [&_input[type=radio]]:w-4 [&_input[type=radio]]:shrink-0 [&_input[type=radio]]:accent-[rgb(var(--color-brand))]',
  '[&_label]:min-h-8',
  '[&_button.bg-blue-600]:!h-8 [&_button.bg-blue-600]:!rounded-lg [&_button.bg-blue-600]:!border [&_button.bg-blue-600]:!border-[rgb(var(--border-strong))] [&_button.bg-blue-600]:!bg-[rgb(var(--color-card))] [&_button.bg-blue-600]:!px-3 [&_button.bg-blue-600]:!font-semibold [&_button.bg-blue-600]:!text-[rgb(var(--color-text))]',
  '[&_.text-blue-700]:!text-[rgb(var(--color-text))]',
  '[&_.bg-blue-50]:!bg-[rgb(var(--st-brand-soft))]',
  '[&_button.bg-black]:!h-10 [&_button.bg-black]:!bg-[rgb(var(--color-brand))]',
].join(' ')
