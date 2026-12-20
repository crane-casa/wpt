// META: title=A shared worker whose only owner is cached uses no registration while it is suspended: a newer version activates without waiting for its page
// META: timeout=long
// META: script=/common/dispatcher/dispatcher.js
// META: script=/common/utils.js
// META: script=/html/browsers/browsing-the-web/remote-context-helper/resources/remote-context-helper.js
// META: script=/html/browsers/browsing-the-web/back-forward-cache/resources/rc-helper.js

// Lane bfw2 (GitHub #632). A shared worker none of whose owner Documents is
// fully active - its only owner is in the back/forward cache - is suspended
// (HTML "run a worker" step 8). From its suspension to its resumption Crane
// keeps its service worker client as it keeps a cached page's clients: it
// is not "using" its registration, so a newer version activates and an
// unregistered registration is cleared without waiting for the page, which
// is not evicted; shown again, the worker has the new version and hears
// controllerchange. Safari 27.3 activates the newer version the same way;
// Chrome 159 and Firefox 161 keep it waiting until the page leaves the cache
// (measured 2026-12-19; docs/deviations.md, Service Workers "using").
'use strict';

const scope = '/crane/resources/bfw2-scope/';

function activated(registration, ms) {
  return new Promise(resolve => {
    const worker = registration.installing || registration.waiting || registration.active;
    if (worker.state === 'activated') return resolve(true);
    worker.addEventListener('statechange', () => { if (worker.state === 'activated') resolve(true); });
    setTimeout(() => resolve(false), ms);
  });
}

promise_test(async t => {
  const v1 = await navigator.serviceWorker.register('/crane/resources/bfw2-sw.js?v=1', {scope});
  t.add_cleanup(async () => {
    const registration = await navigator.serviceWorker.getRegistration(scope);
    if (registration) await registration.unregister();
  });
  assert_true(await activated(v1, 5000), 'v1 activates');

  const helper = new RemoteContextHelper();
  const rc1 = await helper.addWindow(/*config=*/ null, /*options=*/ {features: 'noopener'});
  const before = await rc1.executeScript(async scope => {
    window.shared = new SharedWorker(scope + 'shared-worker.js');
    window.state = () => new Promise(resolve => {
      shared.port.onmessage = e => resolve(e.data);
      shared.port.postMessage('state');
    });
    return state();
  }, [scope]);
  assert_object_equals(before, {controller: 'v=1', events: '', ping: 'v1'}, 'the shared worker is controlled by v1');

  await prepareForBFCache(rc1);
  const rc2 = await rc1.navigateToNew();
  // The next page runs: this one is in the back/forward cache now - navigateToNew
  // returns once the navigation has started, not once it has committed (GitHub #670).
  await rc2.executeScript(() => 1);
  // Its only owner is cached: the shared worker is suspended, and uses no
  // registration.
  await new Promise(resolve => t.step_timeout(resolve, 500));
  const v2 = await navigator.serviceWorker.register('/crane/resources/bfw2-sw.js?v=2', {scope});
  assert_true(await activated(v2, 5000), 'v2 activates while the page is cached');

  await rc2.historyBack();
  assert_true(await getBeforeBFCache(rc1), 'the page was restored from the back/forward cache');
  const after = await rc1.executeScript(async () => {
    let s;
    for (let i = 0; i < 100; i++) {
      s = await state();
      if (s.controller === 'v=2') break;
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    return s;
  });
  assert_object_equals(after, {controller: 'v=2', events: 'controllerchange:v=2', ping: 'v2'},
                       'shown again, the shared worker has v2 and heard controllerchange');
}, 'a newer version activates while a cached page\'s only shared worker is suspended');
