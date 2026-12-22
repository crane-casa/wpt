// META: global=window,dedicatedworker
// META: title=A Response script dropped does not end its transfer
// META: script=/common/utils.js
// META: script=/common/gc.js
// META: script=/common/get-host-info.sub.js
// META: timeout=long
//
// GitHub #739. The page keeps nothing of a fetch whose body is still arriving:
// the Response is collected, and the server's connection stays open until the
// fetch is aborted. Chrome, Firefox and Safari behave so.

const held = "/crane/resources/fetch739-held-body.py";
const state = key => fetch(`${held}?key=${key}&ask`).then(r => r.text());
const wait = ms => new Promise(resolve => step_timeout(resolve, ms));

// Starts the fetch and gives back only a weak reference to its Response.
async function start(origin, key, init) {
  return new WeakRef(await fetch(`${origin}${held}?key=${key}`, init));
}

async function collected(ref) {
  for (let i = 0; i < 50 && ref.deref(); i++) {
    // deref() keeps the Response until its task ends: collect in a later one.
    await wait(10);
    await garbageCollect();
  }
  return ref.deref() === undefined;
}

async function closes(key) {
  for (let i = 0; i < 300; i++) {
    if (await state(key) === "closed") return true;
    await wait(20);
  }
  return false;
}

for (const [name, origin, mode] of [
  ["same-origin", "", "cors"],
  ["opaque", get_host_info().HTTP_REMOTE_ORIGIN, "no-cors"],
]) {
  promise_test(async () => {
    const key = token(), controller = new AbortController();
    const ref = await start(origin, key, { mode, signal: controller.signal });
    assert_true(await collected(ref), "the Response is collected");
    // The server writes every 20 ms, so it knows of a close by now.
    await wait(300);
    assert_equals(await state(key), "open", "after the collection");
    controller.abort();
    assert_true(await closes(key), "an abort still ends the transfer");
  }, `${name}: a collected Response's connection stays open until the fetch is aborted`);
}

promise_test(async () => {
  const key = token();
  const response = await fetch(`${held}?key=${key}`);
  await response.body.cancel();
  assert_true(await closes(key));
}, "a cancelled body's connection closes");
