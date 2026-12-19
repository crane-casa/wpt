// Lane bfw2 (GitHub #632): a service worker for /crane/resources/bfw2-scope/
// whose version is its URL's ?v=; it answers bfw2-scope/ping with it.
const version = new URL(location.href).searchParams.get('v');
self.addEventListener('fetch', e => {
  if (new URL(e.request.url).pathname.endsWith('/bfw2-scope/ping')) e.respondWith(new Response('v' + version));
});
