// A garbage collection comes at every place of a read or a call in a worker, one after the other, and nothing is lost by it: bst598-gc-places.js says how and why
// (crane-casa/crane#1652). Each item is done as the first of its kind and as the second, with a full collection and with a young one.
'use strict';
importScripts('/resources/testharness.js');
const query = new URLSearchParams(location.search), slice = +query.get('slice'), of = +query.get('of');
const named = (TestUtils.collectAt(1000, false), TestUtils.collectAt(0, false) !== 0);
const collectAll = () => { for (let k = 0; k < 2; k++) if (named) { TestUtils.collectAt(1, true); new Event('x'); new Headers(); TestUtils.collectAt(0, false); } else TestUtils.gc(); };
const young = () => { TestUtils.collectAt(1, false); new Event('x'); new Headers(); TestUtils.collectAt(0, false); };
// (A frozen array takes no mark: a table has it.)
const marks = new WeakMap(), mark = (v, n) => { if (Object.isExtensible(v)) v.mark = n; else marks.set(v, n); }, marked = (v) => v.mark ?? marks.get(v);
const read = (o, k) => { try { const v = o[k]; return typeof v === 'object' || typeof v === 'function' ? v : null; } catch { return null; } };
const db = () => new Promise((r) => { const q = indexedDB.open('g' + Math.random(), 1); q.onupgradeneeded = () => { q.result.createObjectStore('s', { keyPath: 'k' }).createIndex('i', 'v'); }; q.onsuccess = () => r(q.result); });
const roots = {
  self: () => self, navigator: () => navigator, performance: () => performance, crypto: () => crypto, location: () => location, AbortController: () => new AbortController(), Response: () => new Response('x', { headers: { a: 'b' } }),
  Request: () => new Request('http://a.b/', { method: 'POST', body: 'x', headers: { a: 'b' } }), URL: () => new URL('http://a.b/?c=d'), MessageChannel: () => new MessageChannel(), TransformStream: () => new TransformStream(), ReadableStream: () => new ReadableStream(), WritableStream: () => new WritableStream(),
  TextDecoderStream: () => new TextDecoderStream(), CompressionStream: () => new CompressionStream('gzip'), FormData: () => new FormData(), Blob: () => new Blob(['x']), File: () => new File(['x'], 'y'), XMLHttpRequest: () => new XMLHttpRequest(), CustomEvent: () => new CustomEvent('x', { detail: { a: 1 } }), MessageEvent: () => new MessageEvent('x', { data: { a: 1 }, ports: [new MessageChannel().port1] }),
  ErrorEvent: () => new ErrorEvent('x', { error: { a: 1 } }), EventSource: () => new EventSource('/no'), WebSocket: () => { const s = new WebSocket('ws://127.0.0.1:1/'); s.close(); return s; }, OffscreenCanvas: () => new OffscreenCanvas(1, 1), FontFace: () => new FontFace('a', 'url(data:,)'), DOMQuad: () => new DOMQuad(), DOMRect: () => new DOMRect(), DOMMatrix: () => new DOMMatrix(), DOMException: () => new DOMException('a', 'AbortError'), URLPattern: () => new URLPattern({ pathname: '/:a' }),
};
const calls = {
  addEventListener: { call: (s) => { s.t = new EventTarget(); s.n = 0; s.t.addEventListener('x', () => { s.n++; }); }, right: (s) => { s.t.dispatchEvent(new Event('x')); return s.n === 1; } },
  'an event handler': { call: (s) => { s.n = 0; s.c = new AbortController(); s.c.signal.onabort = () => { s.n++; }; }, right: (s) => { s.c.abort(); return s.n === 1; } },
  'a detail': { call: (s) => { s.e = new CustomEvent('x', { detail: { a: 1 } }); }, right: (s) => s.e.detail?.a === 1 },
  'a message event': { call: (s) => { s.e = new MessageEvent('x', { data: { a: 1 }, ports: [new MessageChannel().port1] }); }, right: (s) => s.e.data?.a === 1 && s.e.ports?.[0] instanceof MessagePort },
  'an aborted request': { call: (s) => { const c = new AbortController(); c.abort({ a: 1 }); s.r = new Request('http://a.b/', { signal: c.signal }); }, right: (s) => s.r.signal.reason?.a === 1 },
  'a clone of an aborted request': { call: (s) => { const c = new AbortController(); c.abort({ a: 1 }); s.r = new Request('http://a.b/', { signal: c.signal }).clone(); }, right: (s) => s.r.signal.reason?.a === 1 },
  'AbortSignal.any': { call: (s) => { const c = new AbortController(); s.s = AbortSignal.any([c.signal]); s.n = 0; s.s.addEventListener('abort', () => { s.n = 1; }); c.abort({ a: 1 }); }, right: (s) => s.s.reason?.a === 1 && s.n === 1 },
  'AbortSignal.timeout': { call: (s) => { s.n = 0; AbortSignal.timeout(1).addEventListener('abort', () => { s.n = 1; }); }, right: async (s) => { await seen(s); return s.n === 1; } },
  'a stream with a source': { call: (s) => { s.n = 0; s.r = new ReadableStream({ pull(c) { s.n++; c.enqueue({ a: 1 }); c.close(); }, cancel() {} }, { highWaterMark: 0, size: () => 1 }); }, right: async (s) => { const v = await s.r.getReader().read(); return v.value?.a === 1 && s.n === 1; } },
  'a stream with a sink': { call: (s) => { s.n = 0; s.w = new WritableStream({ write(v) { s.n = v.a; } }, { size: () => 1 }); }, right: async (s) => { const w = s.w.getWriter(); await w.write({ a: 1 }); return s.n === 1; } },
  'a transformer': { call: (s) => { s.t = new TransformStream({ transform(v, c) { c.enqueue({ b: v.a }); } }); }, right: async (s) => { const w = s.t.writable.getWriter(); w.write({ a: 1 }); const v = await s.t.readable.getReader().read(); return v.value?.b === 1; } },
  'a tee': { call: (s) => { const [a, b] = new ReadableStream({ start(c) { c.enqueue({ a: 1 }); c.close(); } }).tee(); s.a = a; s.b = b; }, right: async (s) => { const a = await s.a.getReader().read(), b = await s.b.getReader().read(); return a.value?.a === 1 && b.value?.a === 1; } },
  'a pipe': { call: (s) => { s.n = 0; s.p = new ReadableStream({ start(c) { c.enqueue({ a: 1 }); c.close(); } }).pipeTo(new WritableStream({ write(v) { s.n = v.a; } })); }, right: async (s) => { await s.p; return s.n === 1; } },
  'a stream of bytes': { call: (s) => { s.r = new ReadableStream({ type: 'bytes', pull(c) { c.enqueue(new Uint8Array([7])); c.close(); } }); }, right: async (s) => { const v = await s.r.getReader({ mode: 'byob' }).read(new Uint8Array(1)); return v.value?.[0] === 7; } },
  'from an iterable': { call: (s) => { s.r = ReadableStream.from([{ a: 1 }]); }, right: async (s) => (await s.r.getReader().read()).value?.a === 1 },
  structuredClone: { call: (s) => { s.v = structuredClone({ a: { b: new Map([[1, { c: 2 }]]) }, d: new Date(5), e: new Error('x'), f: new Blob(['x']) }); }, right: (s) => s.v.a.b.get(1).c === 2 && +s.v.d === 5 && s.v.e.message === 'x' && s.v.f.size === 1 },
  'structuredClone, a port': { call: (s) => { const c = new MessageChannel(); s.p = structuredClone({ p: c.port1 }, { transfer: [c.port1] }).p; s.q = c.port2; s.n = 0; s.p.onmessage = (e) => { s.n = e.data.a; }; s.q.postMessage({ a: 1 }); }, right: async (s) => { await seen(s); s.p.close(); return s.n === 1; } },
  'a message': { call: (s) => { const c = new MessageChannel(); s.n = 0; c.port1.onmessage = (e) => { s.n = e.data.a; c.port1.close(); }; c.port2.postMessage({ a: 1 }); }, right: async (s) => { await seen(s); return s.n === 1; } },
  'a broadcast': { call: (s) => { const a = new BroadcastChannel('q'), b = new BroadcastChannel('q'); s.n = 0; b.onmessage = (e) => { s.n = e.data.a; a.close(); b.close(); }; a.postMessage({ a: 1 }); }, right: async (s) => { await seen(s); return s.n === 1; } },
  setTimeout: { call: (s) => { s.n = 0; setTimeout((a) => { s.n = a.a; }, 0, { a: 1 }); }, right: async (s) => { await seen(s); return s.n === 1; } },
  queueMicrotask: { call: (s) => { s.n = 0; queueMicrotask(() => { s.n = 1; }); }, right: async (s) => { await null; return s.n === 1; } },
  'fetch, aborted': { call: (s) => { const c = new AbortController(); s.n = 0; fetch('/slow', { signal: c.signal }).catch((e) => { s.n = e?.a; }); c.abort({ a: 1 }); }, right: async (s) => { await seen(s); return s.n === 1; } },
  'fetch, of data': { call: (s) => { s.p = fetch('data:,hello'); }, right: async (s) => await (await s.p).text() === 'hello' },
  'a response\'s json': { call: (s) => { s.p = new Response('{"a":1}').json(); }, right: async (s) => (await s.p).a === 1 },
  'a response\'s form': { call: (s) => { const f = new FormData(); f.append('a', new File(['x'], 'y')); s.p = new Response(f).formData(); }, right: async (s) => (await s.p).get('a').name === 'y' },
  'a blob\'s text': { call: (s) => { s.p = new Blob(['x']).text(); }, right: async (s) => await s.p === 'x' },
  'a file reader': { call: (s) => { const f = new FileReader(); s.n = 0; f.onload = () => { s.n = f.result === 'x' ? 1 : 2; }; f.readAsText(new Blob(['x'])); }, right: async (s) => { await seen(s); return s.n === 1; } },
  'a digest': { call: (s) => { s.p = crypto.subtle?.digest('SHA-256', new Uint8Array(1)) ?? Promise.resolve(new ArrayBuffer(32)); }, right: async (s) => (await s.p).byteLength === 32 },
  'a database': { call: (s) => { s.p = db(); }, right: async (s) => { const d = await s.p; const t = d.transaction('s', 'readwrite'), o = t.objectStore('s'); o.put({ k: 1, v: { w: 2 } }); await new Promise((r) => { t.oncomplete = r; }); const g = await new Promise((r) => { const q = d.transaction('s').objectStore('s').get(1); q.onsuccess = () => r(q.result); }); d.close(); return g?.v.w === 2; } },
  'a cursor': { make: async (s) => { s.d = await db(); const t = s.d.transaction('s', 'readwrite'); t.objectStore('s').put({ k: 1, v: 5 }); await new Promise((r) => { t.oncomplete = r; }); }, call: (s) => { s.n = 0; const q = s.d.transaction('s').objectStore('s').index('i').openCursor(); q.onsuccess = () => { s.n = q.result?.value.v; }; }, right: async (s) => { await seen(s); s.d.close(); return s.n === 5; } },
  'a performance observer': { call: (s) => { s.n = 0; s.o = new PerformanceObserver(() => { s.n++; }); s.o.observe({ entryTypes: ['mark'] }); performance.mark('m', { detail: { a: 1 } }); }, right: async (s) => { await seen(s); s.o.disconnect(); return s.n > 0; } },
  'a mark': { call: (s) => { s.m = performance.mark('m', { detail: { a: 1 } }); }, right: (s) => s.m.detail?.a === 1 && performance.getEntriesByName('m').at(-1).detail?.a === 1 },
  'a reporting observer': { call: (s) => { s.o = new ReportingObserver(() => {}); s.o.observe(); }, right: (s) => { s.o.disconnect(); return true; } },
  'a lock': { call: (s) => { s.n = 0; s.p = navigator.locks?.request('l', () => { s.n = 1; return { a: 1 }; }) ?? Promise.resolve({ a: 1 }); }, right: async (s) => (await s.p)?.a === 1 },
  'a cache': { make: async (s) => { s.k = self.caches ? await caches.open('w') : null; }, call: (s) => { s.p = s.k ? s.k.put('/x', new Response('y')).then(() => s.k.match('/x')) : Promise.resolve(new Response('y')); }, right: async (s) => await (await s.p).text() === 'y' },
  'cache.add of an aborted request': { make: async (s) => { s.k = self.caches ? await caches.open('w') : null; }, call: (s) => { const c = new AbortController(); c.abort({ a: 1 }); s.p = s.k ? s.k.add(new Request('/x', { signal: c.signal })) : Promise.reject({ a: 1 }); s.p.catch(() => {}); }, right: async (s) => { try { await s.p; return false; } catch (e) { return e?.a === 1; } } },
  'a url\'s parameters': { call: (s) => { s.u = new URL('http://a.b/?c=d'); s.u.searchParams.mark = 1; }, right: (s) => s.u.searchParams.mark === 1 && s.u.searchParams.get('c') === 'd' },
  'a scheduler task': { call: (s) => { s.p = self.scheduler ? scheduler.postTask(() => ({ a: 1 })) : Promise.resolve({ a: 1 }); }, right: async (s) => (await s.p)?.a === 1 },
  'a decoder\'s stream': { call: (s) => { s.p = new Response(new Blob(['hello']).stream().pipeThrough(new TextDecoderStream())); s.r = new Blob(['hello']).stream().pipeThrough(new TextDecoderStream()).getReader(); }, right: async (s) => (await s.r.read()).value === 'hello' },
  'a compressed stream': { call: (s) => { s.p = new Response(new Blob(['hello']).stream().pipeThrough(new CompressionStream('gzip')).pipeThrough(new DecompressionStream('gzip'))).text(); }, right: async (s) => await s.p === 'hello' },
  'a worker in it': { call: (s) => { s.n = 0; s.w = new Worker(URL.createObjectURL(new Blob(['postMessage({ a: 1 })']))); s.w.onmessage = (e) => { s.n = e.data.a; }; }, right: async (s) => { await seen(s, 200); s.w.terminate(); return s.n === 1; } },
  'a font\'s load': { call: (s) => { s.p = self.FontFace ? new FontFace('q', 'url(data:,)').load().then(() => 0, (e) => e.name) : Promise.resolve('x'); }, right: async (s) => typeof await s.p === 'string' },
};
const seen = async (s, most = 60) => { for (let i = 0; i < most && !s.n; i++) await new Promise((r) => setTimeout(r, 2)); };
const list = [], missing = [];
for (const [name, make] of Object.entries(roots)) { let o; try { o = make(); } catch (e) { missing.push(`${name}: ${e}`); continue; } const keys = new Set(); for (let p = o; p && p !== Object.prototype; p = Object.getPrototypeOf(p)) for (const k of Object.getOwnPropertyNames(p)) { const d = Object.getOwnPropertyDescriptor(p, k); if (d.get && read(o, k) && read(o, k) === read(o, k)) keys.add(k); } for (const k of keys) list.push([name, k]); }
for (const name of Object.keys(calls)) list.push([name]);

async function everyPlace([name, key], full, warm) {
  const lost = [];
  for (let place = 1; place < 1000; place++) {
    let left, good, said = '';
    if (key) {
      if (warm) read(roots[name](), key);
      const o = roots[name](), single = o === roots[name](); if (warm) young();
      left = (() => { TestUtils.collectAt(place, full); const v = read(o, key), l = TestUtils.collectAt(0, false); if (v) mark(v, place); else said = 'no value'; return l; })();
      collectAll(); const again = read(o, key); good = !!again && marked(again) === place;
      // (One that there is once has its value from the first read on.)
      left ||= single;
    } else {
      const c = calls[name], s = {};
      if (warm) { const before = {}; if (c.make) await c.make(before); c.call(before); await c.right(before); }
      if (c.make) await c.make(s); if (warm) young();
      left = (() => { TestUtils.collectAt(place, full); try { c.call(s); } catch (e) { said = String(e); } return TestUtils.collectAt(0, false); })();
      collectAll(); try { good = await c.right(s); } catch (e) { good = false; said += ' ' + e; }
    }
    if (!good) lost.push(place + (said && ` (${said})`));
    if (!named || left) return { places: place - 1, lost };
  }
  throw new Error('no end of its places');
}

if (slice === 0) test(() => assert_equals(missing.join('; '), ''), 'Every object to look at is there');
list.forEach((item, i) => { if (i % of === slice) promise_test(async () => {
  for (const warm of [false, true]) for (const full of named ? [true, false] : [true]) {
    const { places, lost } = await everyPlace(item, full, warm);
    assert_equals(lost.join(' '), '', `lost ${warm ? 'the second time ' : ''}with a ${full ? 'full' : 'young'} collection at these of its ${places} places`);
  }
}, item.join('.')); });
done();
