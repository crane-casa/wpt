// META: title=What a cached page's dedicated worker holds is bounded: a few messages wait for the restore, a flood past the budget evicts the page, saying masked
// META: timeout=long
// META: script=/common/dispatcher/dispatcher.js
// META: script=/common/utils.js
// META: script=/html/browsers/browsing-the-web/remote-context-helper/resources/remote-context-helper.js
// META: script=/html/browsers/browsing-the-web/back-forward-cache/resources/rc-helper.js

// Lane bfw2 (GitHub #633). A worker whose page the back/forward cache keeps
// is suspended (HTML "run a worker" step 8), and what other threads send it
// waits in its loop until the page is shown again. Crane bounds what it
// holds: a byte budget per suspended worker (1 MiB; 256 B an item plus its
// payload) over every source - BroadcastChannel, a MessagePort, a service
// worker. Past it, the page is evicted, saying "masked". No browser bounds
// it (Chrome 159, Firefox 161 and Safari 27.3 delivered 10,000 x 1,000 B
// and 2 x 16 MiB at the restore, 2026-12-19): a stated departure, in
// docs/deviations.md. Below it, messages are delivered at the restore, the
// case of back-forward-cache/broadcastchannel/dedicatedworker.tentative.window.js.
//
// The order (GitHub #670): every message is sent once the page is in the
// back/forward cache - once the next page runs a script. Sent while the page
// is still leaving, it reaches a worker that is still running, which runs
// it: nothing is held, and the page is restored. Chrome 159, Firefox 161
// and Safari 27.3 do the same (a flood 200 ms into a one-second redirect
// was run by the worker before pagehide, 2026-12-20), and the upstream
// back-forward-cache BroadcastChannel tests wait the same way
// (assertSimplestScriptRuns on the new page before they post). The page
// leaves through a one-second redirect, so a message sent before the next
// page runs would always arrive first: the order is the test's, not the
// timing's.
'use strict';

// A window with a dedicated worker counting the messages on BroadcastChannel
// `name` and, with `port`, on a port whose other end the relay shared worker
// /crane/resources/bfw2-relay-worker.js?<name> holds; then cached: it leaves
// through a one-second redirect, and this returns once the next page runs.
async function cachedPageWithWorker(name, port) {
  const helper = new RemoteContextHelper();
  const rc1 = await helper.addWindow(/*config=*/ null, /*options=*/ {features: 'noopener'});
  await rc1.executeScript(async (name, port) => {
    window.worker = new Worker('/crane/resources/bfw2-counting-worker.js?channel=' + name);
    window.ask = data => new Promise(resolve => {
      const id = Math.random();
      const listener = e => {
        if (e.data && e.data.id === id) {
          worker.removeEventListener('message', listener);
          resolve(e.data);
        }
      };
      worker.addEventListener('message', listener);
      worker.postMessage({...data, id}, data.transfer || []);
    });
    await ask({op: 'count'});
    if (!port) return;
    const channel = new MessageChannel();
    await ask({op: 'port', transfer: [channel.port1]});
    window.relay = new SharedWorker('/crane/resources/bfw2-relay-worker.js?' + name);
    await new Promise(resolve => {
      relay.port.onmessage = e => { if (e.data.kind === 'held') resolve(); };
      relay.port.postMessage({type: 'hold'}, [channel.port2]);
    });
  }, [name, port]);
  await prepareForBFCache(rc1);
  const rc2 = await rc1.helper.createContext({
    executorCreator: url => rc1.navigateTo('/common/slow-redirect.py?delay=1&location=' + encodeURIComponent(url)),
  });
  // The next page runs: this one is in the back/forward cache, its worker
  // suspended.
  assert_equals(await rc2.executeScript(() => 1), 1, 'the next page runs');
  return {rc1, rc2};
}

function broadcast(name, n, size) {
  const channel = new BroadcastChannel(name);
  const payload = 'x'.repeat(size);
  for (let i = 0; i < n; i++) channel.postMessage(payload);
  channel.close();
}

function floodPort(name, n, size) {
  const relay = new SharedWorker('/crane/resources/bfw2-relay-worker.js?' + name);
  return new Promise(resolve => {
    relay.port.onmessage = e => { if (e.data.kind === 'flooded') resolve(); };
    relay.port.postMessage({type: 'flood', n, size});
  });
}

// The restored page's worker counts, once they reach `expected` (or after
// two seconds).
function countsOnceShown(rc1, expected) {
  return rc1.executeScript(async expected => {
    let counts;
    for (let i = 0; i < 100; i++) {
      counts = await ask({op: 'count'});
      if (counts.bc === expected.bc && counts.port === expected.port) break;
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    return {bc: counts.bc, port: counts.port};
  }, [expected]);
}

promise_test(async t => {
  const name = 'bfw2-few-' + token();
  const {rc1, rc2} = await cachedPageWithWorker(name, false);
  broadcast(name, 3, 100);
  await new Promise(resolve => t.step_timeout(resolve, 500));
  await rc2.historyBack();
  assert_true(await getBeforeBFCache(rc1), 'the page was restored from the back/forward cache');
  assert_object_equals(await countsOnceShown(rc1, {bc: 3, port: 0}), {bc: 3, port: 0},
                       'the messages waited for the restore');
}, 'a few BroadcastChannel messages to a cached page\'s dedicated worker are delivered once it is shown again');

promise_test(async t => {
  const name = 'bfw2-bcflood-' + token();
  const {rc1, rc2} = await cachedPageWithWorker(name, false);
  // 5,000 x 100 B: under 1 MiB of payload, past it with 256 B an item.
  broadcast(name, 5000, 100);
  await new Promise(resolve => t.step_timeout(resolve, 1000));
  await rc2.historyBack();
  await assertNotRestoredFromBFCache(rc1, ['masked']);
}, 'a BroadcastChannel flood past the budget to a cached page\'s dedicated worker evicts the page, saying masked');

promise_test(async t => {
  const name = 'bfw2-portfew-' + token();
  const {rc1, rc2} = await cachedPageWithWorker(name, true);
  await floodPort(name, 3, 100);
  await new Promise(resolve => t.step_timeout(resolve, 500));
  await rc2.historyBack();
  assert_true(await getBeforeBFCache(rc1), 'the page was restored from the back/forward cache');
  assert_object_equals(await countsOnceShown(rc1, {bc: 0, port: 3}), {bc: 0, port: 3},
                       'the messages waited for the restore');
}, 'a few port messages to a cached page\'s dedicated worker are delivered once it is shown again');

promise_test(async t => {
  const name = 'bfw2-portflood-' + token();
  const {rc1, rc2} = await cachedPageWithWorker(name, true);
  // Two messages: their bytes wait in the port's queue, behind one task.
  await floodPort(name, 2, 600 * 1024);
  await new Promise(resolve => t.step_timeout(resolve, 1000));
  await rc2.historyBack();
  await assertNotRestoredFromBFCache(rc1, ['masked']);
}, 'a port flood past the budget to a cached page\'s dedicated worker evicts the page, saying masked');
