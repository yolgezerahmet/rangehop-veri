// İşçinin uçtan uca davranışı: sahte sunucu (global fetch) ve sahte R2 (KOVA) ile.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import isci from '../src/index.js';

function sahteKova() {
  const m = new Map();
  return {
    m,
    async head(k) { return m.has(k) ? { uploaded: m.get(k).uploaded } : null; },
    async get(k) { const o = m.get(k); return o ? { body: o.veri, httpMetadata: { contentType: o.tur }, uploaded: o.uploaded } : null; },
    async put(k, veri, s) { m.set(k, { veri: new Uint8Array(veri), tur: s?.httpMetadata?.contentType, uploaded: new Date() }); },
  };
}
const ctx = () => { const bekle = []; return { waitUntil: p => bekle.push(p), bitir: () => Promise.all(bekle) }; };
const sunucu = (fn) => { globalThis.fetch = async (istek, s) => fn(istek, s); };
const istek = (yol, h = {}) => new Request(`https://yol.rangehop.com${yol}`, { headers: h });

test('sunucu ayaktayken yanıt aynen döner ve aynaya yazılır', async () => {
  const env = { KOVA: sahteKova() }, c = ctx();
  sunucu(() => new Response('{"a":1}', { status: 200, headers: { 'Content-Type': 'application/json' } }));
  const y = await isci.fetch(istek('/veri/kampanya.json'), env, c); await c.bitir();
  assert.equal(y.status, 200); assert.equal(await y.text(), '{"a":1}'); assert.equal(y.headers.get('X-Ayna'), null);
  assert.equal(new TextDecoder().decode(env.KOVA.m.get('veri/kampanya.json').veri), '{"a":1}');
});

test('sunucu düşünce (5xx ya da bağlantı hatası) aynadaki kopya döner', async () => {
  const env = { KOVA: sahteKova() }, c = ctx();
  sunucu(() => new Response('eski', { status: 200, headers: { 'Content-Type': 'application/geo+json' } }));
  await isci.fetch(istek('/veri/sila-sarj.geojson'), env, c); await c.bitir();
  for (const hata of [() => new Response('kötü ağ geçidi', { status: 522 }), () => { throw new TypeError('bağlanamadı'); }]) {
    sunucu(hata);
    const y = await isci.fetch(istek('/veri/sila-sarj.geojson'), env, ctx());
    assert.equal(y.status, 200); assert.equal(await y.text(), 'eski');
    assert.equal(y.headers.get('X-Ayna'), 'r2'); assert.equal(y.headers.get('Content-Type'), 'application/geo+json');
  }
});

test('404 aynaya düşmez; aynada olmayan dosyada sunucu hatası olduğu gibi döner', async () => {
  const env = { KOVA: sahteKova() };
  sunucu(() => new Response('yok', { status: 404 }));
  assert.equal((await isci.fetch(istek('/veri/yok.json'), env, ctx())).status, 404);
  sunucu(() => new Response('hata', { status: 503 }));
  assert.equal((await isci.fetch(istek('/veri/hic.json'), env, ctx())).status, 503);
  sunucu(() => { throw new TypeError('bağlanamadı'); });
  assert.equal((await isci.fetch(istek('/veri/hic.json'), env, ctx())).status, 502);
});

test('aynalanmayan yol (uydu) ve kısmi istek aynaya yazılmaz', async () => {
  const env = { KOVA: sahteKova() }, c = ctx();
  sunucu(() => new Response('x', { status: 200 }));
  await isci.fetch(istek('/veri/uydu/1/1/1.webp'), env, c);
  await isci.fetch(istek('/veri/a.json', { Range: 'bytes=0-10' }), env, c); await c.bitir();
  assert.equal(env.KOVA.m.size, 0);
});

test('sınama başlığı doğrudan aynadan döner', async () => {
  const env = { KOVA: sahteKova() }, c = ctx();
  sunucu(() => new Response('v1', { status: 200 }));
  await isci.fetch(istek('/veri/a.json'), env, c); await c.bitir();
  sunucu(() => { throw new Error('çağrılmamalıydı'); });
  const y = await isci.fetch(istek('/veri/a.json', { 'X-Ayna-Sina': '1' }), env, ctx());
  assert.equal(await y.text(), 'v1'); assert.equal(y.headers.get('X-Ayna'), 'r2');
});
