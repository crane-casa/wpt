// A test of web-platform-tests that measures letters of the web font Ahem while its page is parsed, and does not wait for the font (web-platform-tests/wpt#67254, crane-casa/crane#2326), with the
// font awaited: the file itself, as it stands now, in a frame, where its scripts run once the font has loaded and not before. What the file finds is found here, under the same names. So a row that
// fails there and passes here had no font yet, and a row that fails here too is one that is lost.
//
// <script>awaitedAhem('/css/some/test.html');</script>
function awaitedAhem(path) {
  setup({ explicit_done: true });
  const sheet = '<link rel="stylesheet" href="/fonts/ahem.css">', report = '<script src="/resources/testharnessreport.js"></' + 'script>', inline = '<script>';
  promise_test(async () => {
    const text = await (await fetch(path)).text();
    for (const once of [sheet, report]) assert_equals(text.split(once).length, 2, `the file has ${once} once, as it did`);
    assert_true(text.includes(inline), 'the file has a script of its own');
    const frame = document.createElement('iframe');
    frame.style.cssText = 'width: 100%; height: 600px; border: 0';
    // (This page reports what the frame finds.)
    frame.srcdoc = text.replace(report, `<base href="${path}">`).replaceAll(inline, '<script type="text/later">');
    const loaded = new Promise(resolve => frame.onload = resolve);
    document.body.append(frame);
    await loaded;
    const page = frame.contentDocument, { setup: begin, done: end } = frame.contentWindow;
    assert_equals((await page.fonts.load('20px Ahem')).length, 1, 'the font is there');
    begin({ explicit_done: true });
    fetch_tests_from_window(frame.contentWindow).then(done);
    for (const later of page.querySelectorAll('script[type="text/later"]')) {
      const script = page.createElement('script');
      script.textContent = later.textContent;
      later.replaceWith(script);
    }
    end();
  }, `${path} runs with the font there`);
}
