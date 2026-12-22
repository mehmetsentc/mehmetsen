import { shortenToLimit } from './director'
import { spokenWording } from './ttsNormalize'
import { VOICE_TEXT_MAX } from './voiceTextRules'

/**
 * Onaya sunulan metin: seste yapılacak sözcük değişiklikleri (nötr dil, parti tam adı, yaş) önceden uygulanır;
 * editör tam olarak okunacak sözcükleri görür, onaydan sonra metne dokunulmaz. Bu değişiklikler metni sınırın
 * üstüne taşırsa metin sondan kesilmez, önemi en düşük ara cümle çıkar.
 */
export const approvalDraft = (text: string, limit = VOICE_TEXT_MAX, title = ''): string => shortenToLimit(spokenWording(text), limit, title)
