/* 지도 앱 잠금 풀기(브라우저 쪽) — PC 쪽 짝은 `지도앱\tools\lockbox.py`. 화면(DOM)을 건드리지 않는다 → node 로도 시험한다.
   순서: meta.json(사이트 소금·반복 횟수) → 내 칸 이름 = SHA-256(소금+ID) 앞 32글자 → 조각 k/<앞2글자>.json 에서 내 칸
        → PW 에서 뽑은 열쇠(PBKDF2-SHA256)로 내 칸 풀기(AES-256-GCM) → 공용 열쇠 + 내 기본값 → feed.enc 풀기 → 압축 풀기.
   get(path) 는 그 경로의 바이트(Uint8Array)를 돌려주는 함수(브라우저는 fetch, 시험은 파일 읽기). */
(function (root) {
  'use strict';
  var enc = new TextEncoder(), dec = new TextDecoder();
  var subtle = root.crypto.subtle;

  function unb64(s) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  function b64(u) { var s = ''; for (var i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s); }
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  function normId(s) { return String(s || '').trim().toLowerCase().normalize('NFC'); }
  function normPw(s) { return String(s || '').replace(/[\s-]/g, '').toLowerCase(); }
  function json(u) { return JSON.parse(dec.decode(u)); }

  async function slotOf(site, id) {
    var a = unb64(site), b = enc.encode(normId(id)), c = new Uint8Array(a.length + b.length);
    c.set(a); c.set(b, a.length);
    return hex(await subtle.digest('SHA-256', c)).slice(0, 32);
  }
  async function deriveKek(pw, salt, iter) {
    var km = await subtle.importKey('raw', enc.encode(normPw(pw)), 'PBKDF2', false, ['deriveBits']);
    return new Uint8Array(await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt, iterations: iter }, km, 256));
  }
  async function unseal(keyBytes, blob, aad) {
    var key = await subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['decrypt']);
    return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: blob.subarray(0, 12), additionalData: enc.encode(aad) }, key, blob.subarray(12)));
  }
  async function inflate(u) {
    var stream = new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  function fail(code) { var e = new Error(code); e.code = code; return e; }

  async function entryOf(slot, get) {
    var shard;
    try { shard = json(await get('data/k/' + slot.slice(0, 2) + '.json')); } catch (e) { throw fail('network'); }
    if (!shard[slot]) throw fail('denied');
    return shard[slot];
  }
  /* 내 칸을 열쇠(kek)로 풀고 데이터까지 연다. 틀린 열쇠·지워진 계정이면 code='denied'. */
  async function openWith(kek, slot, entry, get) {
    var me, raw;
    try { me = json(await unseal(kek, unb64(entry.c), slot)); } catch (e) { throw fail('denied'); }
    try { raw = await get('data/feed.enc'); } catch (e) { throw fail('network'); }
    if (dec.decode(raw.subarray(0, 3)) !== 'GM1') throw fail('format');
    var feed;
    try { feed = json(await inflate(await unseal(unb64(me.k), raw.subarray(3), 'feed'))); } catch (e) { throw fail('stale'); }
    return { feed: feed, defaults: me.d || {}, id: me.id, slot: slot, kek: b64(kek) };
  }
  async function login(id, pw, get) {
    var meta;
    try { meta = json(await get('data/meta.json')); } catch (e) { throw fail('network'); }
    var slot = await slotOf(meta.site, id);
    var entry = await entryOf(slot, get);
    return openWith(await deriveKek(pw, unb64(entry.s), meta.iter), slot, entry, get);
  }
  /* '로그인 유지'로 기억해 둔 열쇠로 다시 열기 — PW 를 다시 묻지 않는다. 재발급·삭제됐으면 denied. */
  async function resume(saved, get) {
    return openWith(unb64(saved.kek), saved.slot, await entryOf(saved.slot, get), get);
  }

  root.Lock = { login: login, resume: resume };
})(typeof window !== 'undefined' ? window : globalThis);
