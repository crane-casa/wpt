import json
from cookies.resources import helpers

from wptserve.utils import isomorphic_decode

# A worker's or service worker's script, for crane/ss473-cross-site-ancestor-
# requests.https.html: it records the names of the cookies its own request
# carried under `label` in self._ss473 and, with `import`, importScripts() a
# second copy whose request does the same under "<label>-import". A script
# that is not an import reports self._ss473 to whoever asks: a dedicated
# worker posts it at once, a shared worker to each connection, a service
# worker to each message's source.
REPORT = u"""
if (typeof ServiceWorkerGlobalScope !== 'undefined' && self instanceof ServiceWorkerGlobalScope)
  self.addEventListener('message', e => e.source.postMessage(self._ss473));
else if (typeof SharedWorkerGlobalScope !== 'undefined' && self instanceof SharedWorkerGlobalScope)
  self.onconnect = e => e.ports[0].postMessage(self._ss473);
else
  postMessage(self._ss473);
"""

# With `html`, a document instead: it posts the cookie names its own request
# carried to its top-level window as {type: 'ss473', id: <label>, names}.
def main(request, response):
    headers = helpers.setNoCacheAndCORSHeaders(request, response)
    headers[0] = (b"Content-Type", b"text/javascript")
    names = sorted(isomorphic_decode(key) for key in helpers.readCookies(request).keys())
    label = isomorphic_decode(request.GET.first(b"label", b"script"))
    if request.GET.first(b"html", None) is not None:
        headers[0] = (b"Content-Type", b"text/html; charset=utf-8")
        return headers, u"<!doctype html><script>window.top.postMessage({{type: 'ss473', id: {label}, names: {names}}}, '*');</script>".format(
            label=json.dumps(label), names=json.dumps(names))
    body = u"self._ss473 = self._ss473 || {{}};\nself._ss473[{label}] = {names};\n".format(
        label=json.dumps(label), names=json.dumps(names))
    if request.GET.first(b"import", None) is not None:
        body += u"importScripts('/crane/ss473-cookie-script.py?label=' + encodeURIComponent({label} + '-import'));\n".format(
            label=json.dumps(label))
    if not label.endswith(u"-import"):
        body += REPORT
    return headers, body
