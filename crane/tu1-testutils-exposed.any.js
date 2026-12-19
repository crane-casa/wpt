// META: global=window,dedicatedworker,sharedworker,serviceworker
// META: title=TestUtils is exposed in every global of a Browser launched for testing
//
// The TestUtils Standard section 3: its interfaces "must not be enabled in
// the default shipping configuration of user agents", only in testing
// configurations. Crane's switch is the Browser's launch option
// (BrowserConfig.enable_test_utils, crane --enable-test-utils, GitHub #601),
// which the WPT runner turns on - as Firefox's WPT profile sets
// dom.testing.testutils.enabled and Chromium's WPT runs pass
// --js-flags=--expose-gc. So under the runner every global [Exposed] names
// (Window and Worker) has it - a window's, a dedicated, shared and service
// worker's - and common/gc.js reaches TestUtils.gc() in each.

test(() => {
  assert_equals(typeof TestUtils, "object", "TestUtils is exposed");
  assert_equals(typeof TestUtils.gc, "function");
  const descriptor = Object.getOwnPropertyDescriptor(self, "TestUtils");
  assert_true(descriptor.writable, "writable");
  assert_false(descriptor.enumerable, "not enumerable");
  assert_true(descriptor.configurable, "configurable");
}, "TestUtils is a namespace object of this global");

promise_test(async () => {
  const p = TestUtils.gc();
  assert_true(p instanceof Promise, "a Promise of this realm");
  assert_equals(await p, undefined);
}, "TestUtils.gc() resolves with undefined");
