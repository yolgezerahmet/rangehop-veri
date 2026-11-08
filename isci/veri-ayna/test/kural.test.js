import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AYNA, aynaAnahtari, yazilmaliMi, aynayaDus, aynaBasliklari } from '../src/kural.js';

test('aynaAnahtari: veri dosyaları ve küçük döşemeler aynalanır', () => {
  assert.equal(aynaAnahtari('/veri/sila-sarj.geojson'), 'veri/sila-sarj.geojson');
  assert.equal(aynaAnahtari('/veri/hava/son.json'), 'veri/hava/son.json');
  assert.equal(aynaAnahtari('/veri/hiz-karo2/12/2451/1572.json'), 'veri/hiz-karo2/12/2451/1572.json');
});

test('aynaAnahtari: büyük döşeme kümeleri, dizinler ve kaçış yolları aynalanmaz', () => {
  for (const y of ['/veri/uydu/2026q3/12/1/1.webp', '/veri/bina-ml/v1/14/1/1.mvt', '/veri/arazi-ortu/x.png',
    '/veri/', '/veri/hava/', '/veri/../etc/passwd', '/veri//a.json', '/veri/./a.json', '/status', '/geo/api', null])
    assert.equal(aynaAnahtari(y), null, String(y));
});

test('yazilmaliMi: yalnız tam 200, sınırın altında, 10 dakikada bir', () => {
  const simdi = 1e12;
  assert.equal(yazilmaliMi({ durum: 200, uzunluk: 1000, aralik: false, son: null, simdi }), true);
  assert.equal(yazilmaliMi({ durum: 200, uzunluk: 1000, aralik: false, son: simdi - 9 * 60e3, simdi }), false);
  assert.equal(yazilmaliMi({ durum: 200, uzunluk: 1000, aralik: false, son: simdi - 10 * 60e3, simdi }), true);
  for (const d of [206, 304, 404, 500]) assert.equal(yazilmaliMi({ durum: d, uzunluk: 1, aralik: false, son: null, simdi }), false);
  assert.equal(yazilmaliMi({ durum: 200, uzunluk: 1, aralik: true, son: null, simdi }), false);
  assert.equal(yazilmaliMi({ durum: 200, uzunluk: AYNA.enBuyukBayt + 1, aralik: false, son: null, simdi }), false);
  assert.equal(yazilmaliMi({ durum: 200, uzunluk: NaN, aralik: false, son: null, simdi }), true);   // uzunluk bilinmiyor: gövdede denetlenir
});

test('aynayaDus: bağlantı hatası ve 5xx aynaya düşer, 4xx düşmez', () => {
  assert.equal(aynayaDus(null), true);
  assert.equal(aynayaDus(undefined), true);
  for (const d of [500, 502, 503, 520, 522, 524]) assert.equal(aynayaDus(d), true);
  for (const d of [200, 304, 404, 429]) assert.equal(aynayaDus(d), false);
});

test('aynaBasliklari: kaynağı ve zamanı söyler, kısa önbellek', () => {
  const b = aynaBasliklari({ icerikTuru: 'application/geo+json', yuklenme: new Date('2026-11-08T13:00:00Z') });
  assert.equal(b['X-Ayna'], 'r2');
  assert.equal(b['X-Ayna-Zaman'], '2026-11-08T13:00:00.000Z');
  assert.equal(b['Content-Type'], 'application/geo+json');
  assert.match(b['Cache-Control'], /max-age=60$/);
});
