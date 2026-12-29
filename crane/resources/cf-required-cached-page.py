# For crane/cf-required-history-cached.html (crane-casa/crane#2279): a page that says to its parent that its script runs, and how often the server
# was asked for the pages of `key`. `policy`: the Content-Security-Policy of its own. `accepts`: it takes any that its embedder asks for
# (Allow-CSP-From). It says nothing about caches. op=count: how often it was.
# Keys are UUIDs (wptserve's stash requires them).


def main(request, response):
    key = request.GET.first(b"key")
    stash = request.server.stash
    with stash.lock:
        count = stash.take(key) or 0
        if request.GET.first(b"op", b"") == b"count":
            stash.put(key, count)
            return 200, [(b"Content-Type", b"text/plain"), (b"Cache-Control", b"no-store"), (b"Access-Control-Allow-Origin", b"*")], b"%d" % count
        stash.put(key, count + 1)
    headers = [(b"Content-Type", b"text/html")]
    if b"policy" in request.GET:
        headers.append((b"Content-Security-Policy", request.GET.first(b"policy")))
    if b"accepts" in request.GET:
        headers.append((b"Allow-CSP-From", b"*"))
    return 200, headers, b"<!doctype html><title>cached</title><script>parent.postMessage('its script runs', '*')</script>"
