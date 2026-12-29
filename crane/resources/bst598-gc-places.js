// A garbage collection comes at every place of a read or a call of the platform's, one after the other, and nothing is lost by it (crane-casa/crane#1652).
//
// The engine collects where something is allocated and no room is left: in the middle of any native step, once in millions of its calls. What such a step
// holds by a handle that keeps nothing, or has stored where the collector does not look yet, is gone then: an object that a page put a mark on is another
// one, a callback is called by nobody. No test meets that by chance. So `TestUtils.collectAt(place, full)` names the place, counted from the call on: the
// first at which the step asks the engine for memory, the second, until it has no more (it answers how many places were left to the one named before).
//
// Each attribute of the objects below whose value is an object is read, the value gets a mark, everything is collected, and the next read has to give the
// marked one. New attributes come by themselves. Each call has its own question. Each is done once a place in a frame of its own, with a full collection
// and with a young one, as the first of its kind in the frame and as the second.
//
// A build that names no places (every one but the bug-finding run's) answers 0: there each is done once, with a collection after it.
//
// A file has a part of the attributes, or one of the calls (`data-what`): a call has up to 150 places, and with a full collection at each of them it takes as long
// as many attributes. So none is near its end where 32 others run beside it.
//
// A frame's document in which no script runs has no JavaScript realm until something asks for one (crane-casa/crane#1981), and a read that makes one has hundreds
// of places. That is a question of its own (`realms`, crane-casa/crane#2269): each of its files takes every so many of the places, so that together they have all.
// Where a file asks for the read alone, the frame has its realm before.
'use strict';
const { slice, of, what } = document.currentScript.dataset;
const named = (TestUtils.collectAt(1000, false), TestUtils.collectAt(0, false) !== 0);
// (Where places are named, a collection at one is the shorter way to have everything collected: gc() has several come.)
const collectAll = (w) => { for (let k = 0; k < 2; k++) if (named) { TestUtils.collectAt(1, true); w.document.createElement('i'); TestUtils.collectAt(0, false); } else TestUtils.gc(); };
const frame = () => { const f = document.createElement('iframe'); document.body.append(f); return f; };
const el = (name, html = '') => (w) => { const e = w.document.createElement(name); e.innerHTML = html; w.document.body.append(e); return e; };
const sheet = (w) => { const s = w.document.createElement('style'); s.textContent = '@import url("data:text/css,b{}"); a { color: red } @media print { b { top: 0 } } @font-face { font-family: x; src: url(data:,) } @keyframes k { from { top: 0 } }'; w.document.head.append(s); return s.sheet; };
const roots = {
  window: (w) => w, document: (w) => w.document, navigator: (w) => w.navigator, screen: (w) => w.screen, performance: (w) => w.performance, history: (w) => w.history, location: (w) => w.location, navigation: (w) => w.navigation, crypto: (w) => w.crypto, visualViewport: (w) => w.visualViewport,
  div: el('div', '<b>x</b>'), a: el('a'), form: el('form', '<input name=a><button>b</button>'), select: el('select', '<option selected>1<option>2'), input: el('input'), file: (w) => { const e = el('input')(w); e.type = 'file'; return e; }, textarea: el('textarea'), table: el('table', '<caption>c</caption><thead><tr><td>1</thead><tbody><tr><td>2</tbody><tfoot><tr><td>3</tfoot>'), template: el('template', '<p>x</p>'), video: el('video'), iframe: (w) => { const e = el('iframe')(w); w[w.length - 1].Object; return e; }, object: el('object'), output: el('output'), label: el('label', '<input>'), fieldset: el('fieldset', '<input>'), datalist: el('datalist', '<option>1'), map: el('map', '<area>'), link: el('link'), img: el('img'), button: el('button'), slot: el('slot'), meter: el('meter'),
  row: (w) => el('table', '<tbody><tr><td>2')(w).rows[0], body: (w) => w.document.body, attr: (w) => { const e = el('div')(w); e.setAttribute('x', '1'); return e.attributes[0]; },
  svg: (w) => { const e = el('div', '<svg viewBox="0 0 1 1" width="1"><rect width="1" x="1" transform="scale(1)"/><text x="1">t</text><path d="M0 0"/></svg>')(w); return e.firstChild; }, rect: (w) => roots.svg(w).firstChild, svgText: (w) => roots.svg(w).children[1],
  sheet, importRule: (w) => sheet(w).cssRules[0], styleRule: (w) => sheet(w).cssRules[1], mediaRule: (w) => sheet(w).cssRules[2], fontFaceRule: (w) => sheet(w).cssRules[3], keyframesRule: (w) => sheet(w).cssRules[4], keyframeRule: (w) => sheet(w).cssRules[4].cssRules[0], newSheet: (w) => new w.CSSStyleSheet(),
  AbortController: (w) => new w.AbortController(), Response: (w) => new w.Response('x', { headers: { a: 'b' } }), Request: (w) => new w.Request('http://a.b/', { method: 'POST', body: 'x', headers: { a: 'b' } }), URL: (w) => new w.URL('http://a.b/?c=d'), MessageChannel: (w) => new w.MessageChannel(), DataTransfer: (w) => new w.DataTransfer(), TransformStream: (w) => new w.TransformStream(), TextDecoderStream: (w) => new w.TextDecoderStream(), TextEncoderStream: (w) => new w.TextEncoderStream(), CompressionStream: (w) => new w.CompressionStream('gzip'),
  animation: (w) => new w.Animation(new w.KeyframeEffect(w.document.body, { opacity: [0, 1] }, 1000), w.document.timeline), effect: (w) => new w.KeyframeEffect(w.document.body, { opacity: [0, 1] }, 1000), FontFace: (w) => new w.FontFace('a', 'url(data:,)'), fonts: (w) => w.document.fonts, range: (w) => w.document.createRange(), selection: (w) => w.getSelection(), walker: (w) => w.document.createTreeWalker(w.document, 1, () => 1), iterator: (w) => w.document.createNodeIterator(w.document, 1, () => 1), IntersectionObserver: (w) => new w.IntersectionObserver(() => {}), xhr: (w) => new w.XMLHttpRequest(), xhrSent: (w) => { const x = new w.XMLHttpRequest(); x.open('GET', 'data:text/xml,<a/>', false); x.send(); return x; }, FormDataEvent: (w) => new w.FormDataEvent('formdata', { formData: new w.FormData() }), CustomEvent: (w) => new w.CustomEvent('x', { detail: {} }), MessageEvent: (w) => new w.MessageEvent('x', { ports: [new w.MessageChannel().port1], data: {} }), DOMMatrix: (w) => new w.DOMMatrix(), shadow: (w) => el('div')(w).attachShadow({ mode: 'open' }), DOMParser: (w) => new w.DOMParser().parseFromString('<p>x', 'text/html'), AudioContext: (w) => new w.AudioContext(), OfflineAudioContext: (w) => new w.OfflineAudioContext(1, 1, 44100), PerformanceObserver: (w) => new w.PerformanceObserver(() => {}), VTTCue: (w) => new w.VTTCue(0, 1, 'x'), track: (w) => el('video')(w).addTextTrack('captions'), elementInternals: (w) => { const name = 'x-i' + (w.names = (w.names ?? 0) + 1); w.customElements.define(name, w.eval('(class extends HTMLElement { static formAssociated = true })')); const e = w.document.createElement(name); w.document.body.append(e); return e.attachInternals(); },
};
let databases = 0;
const calls = {
  'customElements.define': { once: true, call: (w) => w.customElements.define('x-a', w.eval('(class extends HTMLElement { constructor() { super(); this.made = 1; } connectedCallback() { this.came = 1; } attributeChangedCallback() { this.changed = 1; } static observedAttributes = ["b"]; })')), right: (w) => { const e = w.document.createElement('x-a'); w.document.body.append(e); e.setAttribute('b', '1'); return e.made === 1 && e.came === 1 && e.changed === 1; } },
  'customElements.define, a customized one': { once: true, call: (w) => w.customElements.define('x-b', w.eval('(class extends HTMLButtonElement { constructor() { super(); this.made = 1; } })'), { extends: 'button' }), right: (w) => w.document.createElement('button', { is: 'x-b' }).made === 1 },
  'new CustomElementRegistry': { once: true, call: (w) => { const r = new w.CustomElementRegistry(); r.define('x-c', w.eval('(class extends HTMLElement { constructor() { super(); this.made = 1; } })')); w.document.body.attachShadow({ mode: 'open', customElementRegistry: r }); }, right: (w) => { const s = w.document.body.shadowRoot; s.innerHTML = '<x-c></x-c>'; return s.firstChild.made === 1; } },
  'define, upgraded': { once: true, make: (w) => { w.document.body.innerHTML = '<x-d></x-d><x-d></x-d>'; }, call: (w) => w.customElements.define('x-d', w.eval('(class extends HTMLElement { constructor() { super(); this.made = 1; } })')), right: (w) => [...w.document.body.children].every((e) => e.made === 1) && w.document.createElement('x-d').made === 1 },
  addEventListener: { once: true, call: (w) => { w.count = 0; w.document.body.addEventListener('x', w.eval('(() => { count++; })')); }, right: (w) => { w.document.body.dispatchEvent(new w.Event('x')); return w.count === 1; } },
  'addEventListener, an object': { once: true, call: (w) => { w.count = 0; w.document.body.addEventListener('x', w.eval('({ handleEvent() { count++; } })')); }, right: (w) => { w.document.body.dispatchEvent(new w.Event('x')); return w.count === 1; } },
  'an event handler': { call: (w) => { w.count = 0; w.document.body.onclick = w.eval('(() => { count++; })'); }, right: (w) => { w.document.body.click(); return w.count === 1; } },
  'a handler in an attribute': { call: (w) => { w.count = 0; w.document.body.setAttribute('onclick', 'count++'); w.document.body.click(); }, right: (w) => { w.document.body.click(); return w.count === 2; } },
  attachShadow: { once: true, call: (w) => { const s = w.document.body.attachShadow({ mode: 'open' }); s.mark = 1; }, right: (w) => w.document.body.shadowRoot.mark === 1 },
  'attachShadow, slotted': { once: true, call: (w) => { const s = w.document.body.attachShadow({ mode: 'closed' }); s.innerHTML = '<slot></slot>'; s.firstChild.mark = 1; const t = w.document.createElement('b'); w.document.body.append(t); s.addEventListener('x', w.eval('(() => { count = 1; })')); t.dispatchEvent(new w.Event('x', { bubbles: true, composed: true })); }, right: (w) => w.count === 1 },
  'a child kept by its parent': { call: (w) => { const e = w.document.createElement('b'); w.document.body.append(e); e.mark = 1; }, right: (w) => w.document.body.lastChild.mark === 1 },
  'an attribute node': { call: (w) => { const a = w.document.createAttribute('q'); a.value = '1'; w.document.body.setAttributeNode(a); a.mark = 1; }, right: (w) => w.document.body.getAttributeNode('q').mark === 1 && w.document.body.getAttribute('q') === '1' },
  'a click and its event': { call: (w) => { w.document.body.addEventListener('click', w.eval('((e) => { globalThis.good = e.target === document.body && e.view === window && !e.isTrusted; e.mark = 1; })')); w.document.body.addEventListener('click', w.eval('((e) => { good = good && e.mark === 1; })')); w.document.body.click(); }, right: (w) => w.good === true },
  'a click on a label': { once: true, make: (w) => { w.document.body.innerHTML = '<label>a<input type=checkbox></label>'; w.seen = ''; w.document.body.addEventListener('click', w.eval('((e) => { seen += e.target.localName + (e.mark ?? "") + " "; e.mark = "!"; })')); }, call: (w) => w.document.body.firstChild.click(), right: (w) => w.seen === 'label input ' && w.document.querySelector('input').checked },
  'a mutation observer': { call: (w) => { const o = new w.MutationObserver(w.eval('(() => {})')); o.observe(w.document.body, { attributes: true }); w.document.body.setAttribute('z', '1'); w.records = o.takeRecords(); }, right: (w) => w.records.length === 1 && w.records[0].target === w.document.body && w.records[0].attributeName === 'z' },
  'AbortSignal.abort': { call: (w) => { w.signal = w.AbortSignal.abort({ mark: 1 }); }, right: (w) => w.signal.aborted && w.signal.reason.mark === 1 },
  'AbortSignal.any': { call: (w) => { const c = new w.AbortController(); w.signal = w.AbortSignal.any([c.signal]); w.signal.addEventListener('abort', w.eval('(() => { count = 1; })')); c.abort({ mark: 1 }); }, right: (w) => w.count === 1 && w.signal.reason.mark === 1 },
  structuredClone: { call: (w) => { w.copy = w.structuredClone({ a: new w.DOMRect(1, 2, 3, 4), b: new w.Map([[1, new w.Blob(['x'])]]), c: [new w.Error('e')] }); }, right: (w) => w.copy.a.width === 3 && w.copy.b.get(1).size === 1 && w.copy.c[0].message === 'e' },
  'innerHTML and a query': { call: (w) => { w.document.body.innerHTML = '<p id=p class="a b">x<i>y</i></p>'; w.found = w.document.querySelectorAll('.a, i'); w.list = w.document.getElementsByClassName('a'); w.list.mark = 1; }, right: (w) => w.found.length === 2 && w.found[0].id === 'p' && w.document.getElementsByClassName('a').mark === 1 },
  getComputedStyle: { call: (w) => { w.style = w.getComputedStyle(w.document.body); w.shown = w.style.display + w.style.getPropertyValue('display'); }, right: (w) => w.shown === 'blockblock' && w.style.display === 'block' },
  'new Response of a stream': { call: (w) => { w.r = new w.Response(new w.ReadableStream({ start(c) { c.enqueue(new w.Uint8Array([97])); c.close(); } }), { headers: [['a', 'b']] }); w.b = w.r.body; w.reader = w.b.getReader(); }, right: (w) => w.r.headers.get('a') === 'b' && w.r.body === w.b && w.b.locked },
  'postMessage to itself': { call: (w) => { w.postMessage({ a: 1 }, '*'); w.onmessage = w.eval('((e) => { count = e.data.a; })'); }, right: () => true },
  'history.pushState': { call: (w) => { w.history.pushState({ mark: 1 }, ''); }, right: (w) => w.history.state.mark === 1 },
  'a form and its data': { make: (w) => { w.document.body.innerHTML = '<form><input name=a value=b></form>'; w.document.forms[0].onformdata = w.eval('((e) => { globalThis.data = e.formData; data.mark = 1; })'); }, call: (w) => { new w.FormData(w.document.forms[0]); }, right: (w) => w.data.get('a') === 'b' && w.data.mark === 1 },
  'a range and a selection': { call: (w) => { const r = w.document.createRange(); r.selectNodeContents(w.document.body); r.mark = 1; w.getSelection().addRange(r); }, right: (w) => w.getSelection().getRangeAt(0).mark === 1 },
  'a rule that is inserted': { make: (w) => { w.document.head.innerHTML = '<style>a {}</style>'; }, call: (w) => { const s = w.document.styleSheets[0]; s.mark = 1; s.insertRule('b { color: red }', 0); s.cssRules[0].mark = 2; s.cssRules[0].style.mark = 3; }, right: (w) => { const s = w.document.styleSheets[0]; return s.mark === 1 && s.cssRules[0].mark === 2 && s.cssRules[0].style.mark === 3; } },
  adoptedStyleSheets: { call: (w) => { const s = new w.CSSStyleSheet(); s.mark = 1; s.replaceSync('body { color: red }'); w.document.adoptedStyleSheets = [s]; w.document.adoptedStyleSheets.push(new w.CSSStyleSheet()); }, right: (w) => w.document.adoptedStyleSheets.length === 2 && w.document.adoptedStyleSheets[0].mark === 1 },
  'document.fonts.add': { call: (w) => { const f = new w.FontFace('a', 'url(data:,)'); f.mark = 1; w.document.fonts.add(f); }, right: (w) => [...w.document.fonts][0].mark === 1 },
  'a worker': { call: (w) => { const k = new w.Worker('data:text/javascript,'); k.mark = 1; w.k = k; k.terminate(); }, right: (w) => w.k.mark === 1 },
  'new MutationObserver': { call: (w) => { new w.MutationObserver(w.eval('(() => { count = 1; })')).observe(w.document.body, { attributes: true }); w.document.body.setAttribute('z', '1'); }, right: async (w) => { await null; return w.count === 1; } },
  'new IntersectionObserver': { call: (w) => { new w.IntersectionObserver(w.eval('(() => { count = 1; })')).observe(w.document.body); }, right: async (w) => { await seen(w, 'count', 40); return w.count === 1; } },
  'new ResizeObserver': { call: (w) => { new w.ResizeObserver(w.eval('(() => { count = 1; })')).observe(w.document.body); }, right: async (w) => { await seen(w, 'count', 40); return w.count === 1; } },
  'new PerformanceObserver': { call: (w) => { new w.PerformanceObserver(w.eval('(() => { count = 1; })')).observe({ entryTypes: ['mark'] }); w.performance.mark('x'); }, right: async (w) => { await seen(w, 'count', 40); return w.count === 1; } },
  setTimeout: { call: (w) => { w.setTimeout(w.eval('(() => { count = 1; })'), 0); }, right: async (w) => { await seen(w, 'count', 20); return w.count === 1; } },
  queueMicrotask: { call: (w) => { w.queueMicrotask(w.eval('(() => { count = 1; })')); }, right: async (w) => { await null; return w.count === 1; } },
  requestAnimationFrame: { call: (w) => { w.requestAnimationFrame(w.eval('(() => { count = 1; })')); }, right: async (w) => { await seen(w, 'count', 40); return w.count === 1; } },
  requestIdleCallback: { call: (w) => { w.requestIdleCallback(w.eval('(() => { count = 1; })')); }, right: async (w) => { await seen(w, 'count', 40); return w.count === 1; } },
  'fetch of a data URL': { call: (w) => { w.fetch('data:,x').then(w.eval('((r) => r.text().then((t) => { count = t; }))')); }, right: async (w) => { await seen(w, 'count', 40); return w.count === 'x'; } },
  'a reader and its promise': { call: (w) => { w.eval(`{ const r = new ReadableStream({ start(c) { globalThis.c = c; } }).getReader(); r.closed.mark = 1; globalThis.reader = r; r.read().then((x) => { count = x.value; }); }`); }, right: async (w) => { const mark = w.reader.closed.mark; w.c.enqueue(7); await seen(w, 'count', 20); return mark === 1 && w.count === 7; } },
  'a writer and its promises': { call: (w) => { w.eval(`{ const r = new WritableStream({ write(x) { globalThis.count = x; } }).getWriter(); r.closed.mark = 1; r.ready.mark = 2; globalThis.writer = r; }`); }, right: async (w) => { const mark = w.writer.closed.mark; w.writer.write(8); await seen(w, 'count', 20); return mark === 1 && w.count === 8; } },
  'the functions of a source': { call: (w) => { w.eval(`globalThis.stream = new ReadableStream({ pull(c) { c.enqueue(9); }, cancel() { globalThis.count = 1; } }, { size() { return 1; }, highWaterMark: 0 })`); }, right: async (w) => { const r = w.stream.getReader(), x = await r.read(); await r.cancel(); return x.value === 9 && w.count === 1; } },
  'the functions of a transformer': { call: (w) => { w.eval(`globalThis.stream = new TransformStream({ transform(x, c) { c.enqueue(x + 1); }, flush(c) { c.enqueue('end'); } })`); }, right: async (w) => { const o = w.stream.writable.getWriter(), r = w.stream.readable.getReader(); o.write(1); o.close(); const a = await r.read(), b = await r.read(); return a.value === 2 && b.value === 'end'; } },
  'the functions of a sink': { call: (w) => { w.eval(`globalThis.stream = new WritableStream({ write(x) { globalThis.count = x; }, close() { globalThis.sinkClosed = 1; } })`); }, right: async (w) => { const o = w.stream.getWriter(); await o.write(5); await o.close(); return w.count === 5 && w.sinkClosed === 1; } },
  'a tee and a pipe': { call: (w) => { w.eval(`{ const [a, b] = new ReadableStream({ start(c) { c.enqueue('q'); c.close(); } }).tee(); a.pipeTo(new WritableStream({ write(x) { globalThis.count = x; } })); globalThis.other = b; }`); }, right: async (w) => { await seen(w, 'count', 20); const x = await w.other.getReader().read(); return w.count === 'q' && x.value === 'q'; } },
  'element.animate': { call: (w) => { const a = w.document.body.animate({ opacity: [0, 1] }, 1e6); a.mark = 1; a.effect.mark = 2; a.ready.mark = 3; }, right: (w) => { const a = w.document.getAnimations()[0]; return a.mark === 1 && a.effect.mark === 2; } },
  'a popover and its events': { make: (w) => { w.document.body.innerHTML = '<div popover>x</div>'; w.document.body.firstChild.addEventListener('beforetoggle', w.eval('((e) => { count = e.newState; })')); }, call: (w) => w.document.body.firstChild.showPopover(), right: (w) => w.count === 'open' },
  'indexedDB.open': { call: (w) => { const r = w.indexedDB.open(w.db = 'gc-places-' + databases++); r.onupgradeneeded = w.eval('((e) => { count = e.target.result.createObjectStore("s").name; })'); r.onsuccess = w.eval('((e) => { e.target.result.close(); opened = 1; })'); }, right: async (w) => { await seen(w, 'opened', 60); await new Promise((r) => { const d = w.indexedDB.deleteDatabase(w.db); d.onsuccess = d.onerror = d.onblocked = r; }); return w.count === 's'; } },
  'a WebAssembly module and its instance': { call: (w) => { w.m = new w.WebAssembly.Module(new w.Uint8Array([0, 97, 115, 109, 1, 0, 0, 0])); w.i = new w.WebAssembly.Instance(w.m); }, right: (w) => w.i instanceof w.WebAssembly.Instance },
  'two observers, one after the other': { call: (w) => { w.eval(`{ globalThis.order = []; const p = document.createElement('div'), q = document.createElement('div'), a = new MutationObserver(() => order.push('first')), b = new MutationObserver(() => order.push('second')); a.observe(p, { attributes: true }); b.observe(q, { attributes: true }); q.setAttribute('z', ''); p.setAttribute('z', ''); }`); }, right: async (w) => { await null; return w.order.join() === 'first,second'; } },
  'an observer of a subtree, and its child gone': { call: (w) => { w.eval(`{ globalThis.order = []; const p = document.createElement('div'), c = p.appendChild(document.createElement('div')), a = new MutationObserver(() => order.push('first')), b = new MutationObserver(() => order.push('second')); a.observe(p, { childList: true }); b.observe(p, { attributes: true, subtree: true }); c.remove(); c.setAttribute('z', ''); }`); }, right: async (w) => { await null; return w.order.join() === 'first,second'; } },
  'a request with an aborted signal': { call: (w) => { const c = new w.AbortController(); c.abort(); w.r = new w.Request('http://a.b/', { signal: c.signal }); }, right: (w) => w.r.signal.aborted && w.r.signal.reason?.name === 'AbortError' },
  'a request whose signal is aborted later': { call: (w) => { const c = new w.AbortController(); w.r = new w.Request('http://a.b/', { signal: c.signal }); c.abort(); }, right: (w) => w.r.signal.aborted && w.r.signal.reason?.name === 'AbortError' },
  'a copy of such a request': { call: (w) => { const c = new w.AbortController(); w.r = new w.Request(new w.Request('http://a.b/', { signal: c.signal })).clone(); c.abort({ mark: 1 }); }, right: (w) => w.r.signal.aborted && w.r.signal.reason?.mark === 1 },
  'a fetch with an aborted signal': { call: (w) => { const c = new w.AbortController(); c.abort(); w.fetch('data:,x', { signal: c.signal }).catch(w.eval('((e) => { count = String(e?.name); })')); }, right: async (w) => { await seen(w, 'count', 40); return w.count === 'AbortError'; } },
  'a fetch that is aborted': { call: (w) => { const c = new w.AbortController(); w.fetch('/slow', { signal: c.signal }).catch(w.eval('((e) => { count = e?.mark; })')); c.abort({ mark: 1 }); }, right: async (w) => { await seen(w, 'count', 40); return w.count === 1; } },
  'cache.add of an aborted request': { make: (w) => { w.ready = w.caches.open('gc').then((k) => { w.k = k; }); }, call: (w) => { const c = new w.AbortController(); c.abort(); w.p = w.k.add(new w.Request('/x', { signal: c.signal })); w.p.catch(w.eval('((e) => { count = String(e?.name); })')); }, right: async (w) => { await seen(w, 'count', 40); return w.count === 'AbortError'; } },
  'AbortSignal.any of an aborted one': { call: (w) => { const c = new w.AbortController(); c.abort({ mark: 1 }); w.s = w.AbortSignal.any([c.signal]); }, right: (w) => w.s.aborted && w.s.reason?.mark === 1 },
  'a node that is imported': { call: (w) => { const d = w.document.implementation.createHTMLDocument('t'); const e = w.document.importNode(d.createElement('b'), true); e.mark = 1; w.document.body.append(e); }, right: (w) => w.document.body.lastChild.mark === 1 && w.document.body.lastChild.ownerDocument === w.document },
  'a node that is adopted': { call: (w) => { const d = w.document.implementation.createHTMLDocument('t'); const e = d.createElement('b'); e.mark = 1; w.document.body.append(w.document.adoptNode(e)); }, right: (w) => w.document.body.lastChild.mark === 1 && w.document.body.lastChild.ownerDocument === w.document },
};
/// What makes the realm of a frame's document, which has none before: `page` is the document's, if it is not the first one. `call` gives the object that gets a mark,
/// which nothing here keeps, and `there` finds it again.
const realms = {
  contentDocument: { call: (f) => f.contentDocument, there: (f) => f.contentDocument },
  contentWindow: { call: (f) => f.contentWindow, there: (f) => f.contentWindow },
  'a window by its index': { call: (f) => window[[...document.querySelectorAll('iframe')].indexOf(f)], there: (f) => f.contentWindow },
  'a node that is moved into its document': { make: (f) => { const b = f.node = document.createElement('b'); b.append(document.createElement('i')); b.firstChild.mark = 1; }, call: (f) => { const b = f.node; f.node = null; f.contentDocument.body.append(b); return b; }, there: (f) => { const b = f.contentDocument.body.lastChild; return b.ownerDocument === f.contentDocument && b.firstChild.mark === 1 ? b : {}; } },
  'the document of a page': { page: '<!doctype html><style>@keyframes k { to { opacity: 0 } } p { animation: k 9s }</style><form><input name=a value=b></form><p>x</p><img src="data:,"><select><option>1</select>', call: (f) => f.contentDocument, there: (f) => { const d = f.contentDocument; return d.forms[0].elements.a.value === 'b' && d.styleSheets[0].cssRules.length === 2 && d.querySelector('option').selected && d.getAnimations().length === 1 ? d : {}; } },
};
/// What a window and its document have one of, as long as they live. While a realm waits, what keeps these is written down, and drawn when it is made.
const keptBy = (f) => {
  const w = f.contentWindow, d = f.contentDocument;
  return { window: w, document: d, customElements: w.customElements, customElementRegistry: d.body.customElementRegistry, navigator: w.navigator, performance: w.performance, history: w.history, location: w.location, screen: w.screen, visualViewport: w.visualViewport, navigation: w.navigation, crypto: w.crypto,
    fonts: d.fonts, timeline: d.timeline, implementation: d.implementation, styleSheets: d.styleSheets, forms: d.forms, body: d.body, sheet: d.styleSheets[0], rule: d.styleSheets[0]?.cssRules[0], form: d.forms[0], option: d.querySelector('option'), animation: d.getAnimations()[0] };
};
/// What is wrong with the realm of a frame, which was made with a collection in the midst of it, or nothing.
const wrongRealm = (f) => {
  const w = f.contentWindow, d = f.contentDocument, wrong = [], is = (what, good) => { if (!good) wrong.push(what); };
  is('its document', w.document === d && d.defaultView === w && w.eval('document') === d); is('its place', w.frameElement === f && w.parent === window && w.eval('this') === w);
  is('its interfaces', d instanceof w.Document && !(d instanceof Document) && d.body instanceof w.HTMLBodyElement && Object.getPrototypeOf(w) === w.Window.prototype && w.eval('new Event("x")') instanceof w.Event);
  is('its tree', d.documentElement.contains(d.body) && d.body.appendChild(d.createElement('b')) === d.body.lastChild && d.body.lastChild instanceof w.HTMLElement);
  is('its events', (() => { let n = 0; w.addEventListener('x', () => { n++; }); w.dispatchEvent(new w.Event('x')); return n === 1; })()); is('its global', w.eval('var q = 1; q + globalThis.q') === 2 && w.location.href.startsWith('about:'));
  return wrong;
};
const seen = async (w, name, tries) => { for (let i = 0; i < tries && w[name] === undefined; i++) await new Promise((r) => setTimeout(r, 5)); };
const own = (o, w) => { const keys = new Map; for (let p = o; p && p !== w.Object.prototype; p = Object.getPrototypeOf(p)) for (const key of Reflect.ownKeys(p)) if (typeof key === 'string' && !keys.has(key)) { const d = Object.getOwnPropertyDescriptor(p, key); if (d.get) keys.set(key, d.get); } return keys; };
const read = (o, key) => { try { return o[key]; } catch { return null; } };
// (What a page writes to a Storage or a dataset is no property of the object's: a table has the mark of such a one.)
const marks = new WeakMap(), mark = (v, place) => { if (/Storage|StringMap/.test(Object.prototype.toString.call(v))) marks.set(v, place); else v.mark = place; }, marked = (v) => marks.has(v) ? marks.get(v) : v.mark;

// What there is to look at: [root, attribute], or [call].
const list = [], missing = [];
if (what === 'calls') for (const name in calls) list.push([name]); else if (!what) { const f = frame(), w = f.contentWindow;
  for (const name in roots) { w.document.body.replaceChildren(); let o; try { o = roots[name](w); } catch (e) { missing.push(`${name}: ${e}`); continue; } if (!o) { missing.push(name); continue; }
    for (const key of own(o, w).keys()) { const v = read(o, key); if (v && typeof v === 'object' && v !== w && v !== window && v !== o && !Array.isArray(v) && Object.isExtensible(v) && read(o, key) === v) list.push([name, key]); } }
  f.remove(); }

/// A young collection that is over: what is due once after one is due.
const young = (w) => { TestUtils.collectAt(1, false); w.document.createElement('i'); TestUtils.collectAt(0, false); };

/// The item at every place of its: how many it has, and those at which something was lost. `warm`: the frame has done it before, so that the engine takes the
/// ways that it has learned, and a young collection came right before the call: what it does first after one it does in the call (crane-casa/crane#1671).
async function everyPlace([name, key], full, warm) {
  const lost = [], c = calls[name];
  for (let place = 1; place < 1000;) {
    // (Some places at a time, each in a frame of its own: a collection of everything takes longer than all the rest.)
    const some = []; let left;
    do {
      const f = frame(), w = f.contentWindow, one = { f, w, place, said: '' }; some.push(one);
      if (key) {
        if (warm) read(roots[name](w), key);
        const o = one.o = roots[name](w); if (warm) young(w);
        left = (() => { TestUtils.collectAt(place, full); const v = read(o, key), l = TestUtils.collectAt(0, false); if (v) mark(v, place); else one.said = 'no value'; return l; })();
      } else {
        const ready = async () => { if (c.make) c.make(w); if (w.ready) await w.ready; };
        if (warm) { await ready(); c.call(w); }
        await ready(); if (warm) young(w);
        left = (() => { TestUtils.collectAt(place, full); try { c.call(w); } catch (e) { one.said = String(e); } return TestUtils.collectAt(0, false); })();
      }
    } while (++place % 8 !== 1 && !left && named);
    collectAll(some[0].w);
    for (const { f, w, place, said, o } of some) {
      let good = false, why = said; try { const again = key ? read(o, key) : null; good = key ? !!again && marked(again) === place : await c.right(w); } catch (e) { why += ' ' + e; }
      if (!good) lost.push(place + (why && ` (${why})`));
      f.remove();
    }
    if (!named || left) return { places: place - 2, lost };
  }
  throw new Error('no end of its places');
}

/// One of `realms` at every place that is this file's: how many there are in all, and those at which something was lost. `after`: right behind a young collection.
async function realmPlaces({ page, make, call, there }, full, after) {
  const lost = [];
  for (let place = +slice + 1; place < 5000;) {
    const some = []; let left;
    for (let k = 0; k < 8; k++) { const f = document.createElement('iframe'); if (page) f.srcdoc = page; const came = page && new Promise((r) => { f.onload = r; }); document.body.append(f); await came; make?.(f); some.push({ f }); }
    for (const one of some) {
      if (left || (!named && some[0].place)) break;
      one.place = place; place += +of; if (after) young(window);
      left = (() => { TestUtils.collectAt(one.place, full); let o; try { o = call(one.f); } catch (e) { one.said = String(e); } const l = TestUtils.collectAt(0, false); if (o) o.mark = one.place; return l; })();
    }
    collectAll(window);
    for (const { f, place, said } of some) {
      if (place) { let wrong = said ? [said] : []; try { if (there(f).mark !== place) wrong.push('its mark'); wrong.push(...wrongRealm(f)); const all = keptBy(f); for (const name in all) if (all[name]) all[name].kept = place; } catch (e) { wrong.push(String(e)); } if (wrong.length) lost.push(`${place} (${wrong.join(', ')})`); }
    }
    collectAll(window);
    for (const { f, place } of some) {
      if (place) { const all = keptBy(f), gone = Object.keys(all).filter((name) => all[name] && all[name].kept !== place); if (gone.length) lost.push(`${place} (gone: ${gone.join(', ')})`); }
      f.remove();
    }
    if (!named || left) return { places: some.findLast((one) => one.place).place - left, lost };
  }
  throw new Error('no end of its places');
}
if (what === 'realms') for (const name in realms) promise_test(async () => {
  for (const [full, after] of named ? [[true, false], [false, false], [false, true]] : [[true, false]]) {
    const { places, lost } = await realmPlaces(realms[name], full, after);
    assert_equals(lost.join(' '), '', `lost with a ${full ? 'full' : 'young'} collection${after ? ' behind another' : ''} at these of its ${places} places`);
    if (named) assert_greater_than(places, 30, 'places: the realm is made by what is asked here');
  }
}, `A realm that is made by ${name}`);

if (slice === '0' && !what) test(() => assert_equals(missing.join('; '), ''), 'Every object to look at is there');
list.forEach((item, i) => { if (i % of === +slice) promise_test(async () => {
  for (const warm of calls[item[0]]?.once && !item[1] ? [false] : [false, true]) for (const full of named ? [true, false] : [true]) {
    const { places, lost } = await everyPlace(item, full, warm);
    assert_equals(lost.join(' '), '', `lost ${warm ? 'the second time ' : ''}with a ${full ? 'full' : 'young'} collection at these of its ${places} places`);
  }
}, item.join('.')); });
