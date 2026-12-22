import time


# GET ?key=<uuid>: half a body, then a byte every 20 ms until the client closes
# the connection (or 30 s pass). GET ?key=<uuid>&ask: what the server saw of
# that connection, "open" or "closed".
# The stash's lock spans each take and put: without it a poll can delete the
# value that replaced the one it read.
def main(request, response):
    key = request.GET.first(b"key")
    stash = request.server.stash
    if b"ask" in request.GET:
        with stash.lock:
            state = stash.take(key)
            if state is not None:
                stash.put(key, state)
        return [(b"Content-Type", b"text/plain"), (b"Cache-Control", b"no-store")], state or b"unknown"

    with stash.lock:
        stash.put(key, b"open")
    # A type opaque response blocking lets through without reading the body.
    response.headers.set(b"Content-Type", b"text/css")
    response.headers.set(b"Cache-Control", b"no-store")
    response.write_status_headers()
    response.writer.write(b"." * 2048)
    deadline = time.time() + 30
    while time.time() < deadline and response.writer.write(b"."):
        time.sleep(0.02)
    with stash.lock:
        stash.take(key)
        stash.put(key, b"closed")
