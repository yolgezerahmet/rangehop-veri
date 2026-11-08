// yol.rangehop.com/veri/* önünde ayna (Cloudflare Worker, 8 Kas 2026; kullanıcı: "birden fazla sunucuya hazır olalım").
// Normalde istek sunucuya (rh-izmir-01) gider, yanıt olduğu gibi döner ve en çok 10 dakikada bir R2'ye kopyalanır.
// Sunucu yanıt vermezse ya da 5xx dönerse R2'deki son kopya sunulur (X-Ayna: r2, X-Ayna-Zaman). Böylece veri dosyaları
// sunucudan bağımsız dağıtılır ve ileride ikinci bir sunucu aynı kopyadan beslenebilir. Kural kararları kural.js'te.
// Sınama: "X-Ayna-Sina: 1" başlığıyla istek doğrudan aynadan döner (veri zaten herkese açık).
import { AYNA, aynaAnahtari, yazilmaliMi, aynayaDus, aynaBasliklari } from './kural.js';

async function aynadan(env, anahtar) {
  const o = await env.KOVA.get(anahtar);
  if (!o) return null;
  return new Response(o.body, { status: 200, headers: aynaBasliklari({ icerikTuru: o.httpMetadata?.contentType, yuklenme: o.uploaded }) });
}

async function aynayaYaz(env, anahtar, yanit) {
  const son = (await env.KOVA.head(anahtar))?.uploaded?.getTime() ?? null;
  const uzunluk = Number(yanit.headers.get('Content-Length'));
  if (!yazilmaliMi({ durum: yanit.status, uzunluk, aralik: yanit.headers.has('Content-Range'), son, simdi: Date.now() })) return;
  const veri = await yanit.arrayBuffer();
  if (veri.byteLength > AYNA.enBuyukBayt) return;
  await env.KOVA.put(anahtar, veri, { httpMetadata: { contentType: yanit.headers.get('Content-Type') || undefined } });
}

export default {
  async fetch(istek, env, ctx) {
    const url = new URL(istek.url);
    const anahtar = (istek.method === 'GET' || istek.method === 'HEAD') ? aynaAnahtari(url.pathname) : null;
    if (!anahtar) return fetch(istek);                       // aynalanmayan yol: olduğu gibi sunucuya
    if (istek.headers.get('X-Ayna-Sina') === '1') return (await aynadan(env, anahtar)) ?? new Response('aynada yok', { status: 404 });
    let yanit = null;
    try {
      yanit = await fetch(istek, { signal: AbortSignal.timeout(AYNA.kaynakZamanAsimiMs) });
    } catch { /* bağlantı hatası ya da zaman aşımı: aynaya düşülür */ }
    if (aynayaDus(yanit?.status)) return (await aynadan(env, anahtar)) ?? yanit ?? new Response('sunucuya ulaşılamadı', { status: 502 });
    if (istek.method === 'GET' && !istek.headers.has('Range')) ctx.waitUntil(aynayaYaz(env, anahtar, yanit.clone()).catch(() => {}));
    return yanit;
  },
};
