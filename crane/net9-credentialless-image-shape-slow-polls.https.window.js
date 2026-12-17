// META: title=Images two dispatcher popups load from their opener's host are not starved by the opener's slow polls
// META: timeout=long
// META: script=/common/get-host-info.sub.js
// META: script=/common/utils.js
// META: script=/common/dispatcher/dispatcher.js

// html/cross-origin-embedder-policy/credentialless/image.https.window.js's
// shape, with its server made slow on purpose: an opener whose six parallel
// tests each have two popups load an image - three from the opener's own
// host, the host the opener polls, three cross-origin - and then wait, by
// polling, for each image's request headers. Every dispatcher request the
// opener makes is answered 100 ms late (wptserve's trickle pipe), as a
// sweep's 32 runners can make it.
//
// The browsers hand a freed connection to the most urgent request queued
// for the host, then the oldest (Chromium's socket pool, Gecko's pending
// queue; GH #561): the images (LOWEST, RFC 9218 urgency 3) queue behind any
// poll (fetch(), MEDIUM, urgency 1) waiting when a connection frees. One
// page's polls never keep one waiting for good - dispatcher.js's limiter(6)
// holds the opener to six requests, and each next poll asks after the
// connection its predecessor freed has been handed on - so each image takes
// its turn. Lane net9's model of the six connections (slot_model.py) served
// the image in every one of 200 runs of this shape, by arrival and by
// urgency alike; crane/net9-image-while-two-pages-poll.html is the shape
// where urgency alone starves it.

const real_fetch = self.fetch;
self.fetch = (input, init) => {
  const slow = typeof input === 'string' && input.includes(dispatcher_path);
  return real_fetch(slow ? input + '&pipe=trickle(d0.1)' : input, init);
};

// As common.js's promise_test_parallel: the six tests run at once.
const promise_test_parallel = (promise, description) => {
  async_test((test) => {
    promise(test).then(() => test.done()).catch(test.step_func((error) => { throw error; }));
  }, description);
};

const same_origin = get_host_info().HTTPS_ORIGIN;
const cross_origin = get_host_info().HTTPS_REMOTE_ORIGIN;
const popups = [token(), token()].map((uuid) => {
  const popup = window.open(same_origin + `/common/dispatcher/executor.html?uuid=${uuid}`);
  add_completion_callback(() => popup.close());
  return uuid;
});

const imgTest = (description, origin, mode) => {
  promise_test_parallel(async () => {
    const tokens = [token(), token()];
    // As the upstream file does: the sends are not awaited.
    popups.forEach((uuid, i) => send(uuid, `
      let img = document.createElement("img");
      img.src = "${showRequestHeaders(origin, tokens[i])}";
      ${mode};
      document.body.appendChild(img);
    `));
    for (const reply of tokens) {
      const headers = JSON.parse(await receive(reply));
      assert_equals(typeof headers, 'object', 'the image request reached the server');
    }
  }, `image ${description}`);
};

imgTest('same-origin + undefined', same_origin, '');
imgTest('same-origin + anonymous', same_origin, 'img.crossOrigin="anonymous"');
imgTest('same-origin + use-credentials', same_origin, 'img.crossOrigin="use-credentials"');
imgTest('cross-origin + undefined', cross_origin, '');
imgTest('cross-origin + anonymous', cross_origin, 'img.crossOrigin="anonymous"');
imgTest('cross-origin + use-credentials', cross_origin, 'img.crossOrigin="use-credentials"');
