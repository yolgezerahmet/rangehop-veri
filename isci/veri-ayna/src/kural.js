// /veri aynasının saf kuralları (8 Kas 2026). Hangi yol aynalanır, ne zaman yeniden yazılır, R2'den hangi başlıklarla
// sunulur. Ağ ve R2 erişimi index.js'te; burada yalnız karar (test: test/kural.test.js).

// Büyük döşeme kümeleri aynalanmaz: R2 maliyetini şişirir, zaten uzun süre (30 gün) Cloudflare önbelleğinde durur ve
// sunucu düştüğünde rota/plan için gerekli değil. Sunucuda ölçüldü (8 Kas): üst düzeyde en büyük dosya 9 MB.
const HARIC = [/^uydu\//, /^bina-ml\//, /^arazi-ortu\//];
export const AYNA = {
  enBuyukBayt: 30 * 1024 * 1024,   // bunun üstü aynalanmaz (tek seferde belleğe alınır)
  yenidenYazDk: 10,                // aynı dosya en çok 10 dakikada bir yeniden yazılır (R2 yazma sayısı sınırlı kalsın)
  kaynakZamanAsimiMs: 4000,        // sunucu bu sürede yanıt vermezse aynadan sunulur
  aynaOnbellekSn: 60,              // aynadan verilen yanıt kısa önbelleklenir: sunucu dönünce hemen tazesi gelsin
};

/** URL yolundan R2 anahtarı ('veri/…') ya da aynalanmayacaksa null. */
export function aynaAnahtari(yol) {
  if (typeof yol !== 'string' || !yol.startsWith('/veri/')) return null;
  const ic = yol.slice('/veri/'.length);
  if (!ic || ic.endsWith('/') || ic.split('/').some(p => p === '..' || p === '.' || p === '')) return null;
  if (HARIC.some(r => r.test(ic))) return null;
  return `veri/${ic}`;
}

/** Sunucu yanıtı aynaya yazılmalı mı. son: R2'deki kopyanın yüklenme zamanı (ms) ya da null. */
export function yazilmaliMi({ durum, uzunluk, aralik, son, simdi }) {
  if (durum !== 200 || aralik) return false;                       // 206/304/404 ve kısmi yanıt yazılmaz
  if (Number.isFinite(uzunluk) && uzunluk > AYNA.enBuyukBayt) return false;
  return son == null || simdi - son >= AYNA.yenidenYazDk * 60e3;
}

/** Sunucu yanıtı yerine ayna mı sunulmalı: bağlantı hatası, zaman aşımı ya da 5xx (Cloudflare 52x dahil). */
export const aynayaDus = (durum) => durum == null || durum >= 500;

/** Aynadan sunulan yanıtın başlıkları. */
export function aynaBasliklari({ icerikTuru, yuklenme }) {
  return {
    'Content-Type': icerikTuru || 'application/octet-stream',
    'Cache-Control': `public, max-age=${AYNA.aynaOnbellekSn}`,
    'Access-Control-Allow-Origin': '*',
    'X-Ayna': 'r2',
    'X-Ayna-Zaman': new Date(yuklenme).toISOString(),
  };
}
