export const TRANSLATE_LANGS = [
  { code: 'off', label: 'Off' },
  { code: 'ur', label: 'Urdu' },
  { code: 'hi', label: 'Hindi' },
  { code: 'en', label: 'English' },
  { code: 'ar', label: 'Arabic' },
  { code: 'es', label: 'Spanish' },
  { code: 'fr', label: 'French' },
] as const;

const translateCache = new Map<string, string>();

export async function translateMessageText(
  text: string,
  targetLang: string
): Promise<string> {
  const trimmed = text.trim();
  if (!trimmed || !targetLang || targetLang === 'off') return text;

  const cacheKey = `${targetLang}::${trimmed}`;
  const cached = translateCache.get(cacheKey);
  if (cached) return cached;

  // Try backend /api/translate first (web preview / full-stack server)
  try {
    const res = await fetch('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: trimmed.slice(0, 3000), targetLang }),
    });
    const ct = res.headers.get('content-type') || '';
    if (res.ok && ct.includes('application/json')) {
      const json = (await res.json()) as { translatedText?: string };
      if (json.translatedText) {
        translateCache.set(cacheKey, json.translatedText);
        return json.translatedText;
      }
    }
  } catch {
    // Fallback below for offline/bundled APK origin
  }

  // Fallback for standalone APK WebView where Express /api routes are not hosted
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(
      targetLang
    )}&dt=t&q=${encodeURIComponent(trimmed.slice(0, 3000))}`;
    const upstream = await fetch(url);
    if (upstream.ok) {
      const data = (await upstream.json()) as unknown;
      if (Array.isArray(data) && Array.isArray(data[0])) {
        const parts: string[] = [];
        for (const chunk of data[0]) {
          if (Array.isArray(chunk) && typeof chunk[0] === 'string') {
            parts.push(chunk[0]);
          }
        }
        if (parts.length > 0) {
          const result = parts.join('');
          translateCache.set(cacheKey, result);
          return result;
        }
      }
    }
  } catch {
    // Try secondary provider below
  }

  const mmUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
    trimmed.slice(0, 500)
  )}&langpair=${encodeURIComponent(`Autodetect|${targetLang}`)}`;
  const mmRes = await fetch(mmUrl);
  if (!mmRes.ok) {
    throw new Error('Unable to translate right now.');
  }
  const mmData = (await mmRes.json()) as {
    responseData?: { translatedText?: string };
  };
  const result = mmData.responseData?.translatedText || trimmed;
  translateCache.set(cacheKey, result);
  return result;
}
