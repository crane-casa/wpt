# For crane/fl-xhr-timeout-after-long-task.html (crane-casa/crane#1805): requests of which the page can ask how far they are.
# op=answer sends a short answer on a connection that is not kept, and notes under `key` that the client has closed it, which it does when it has the
# whole answer. op=arrive notes that it has come. op=ask says "yes" when there is a note under `key`, and "no" until then.
# Keys are UUIDs (wptserve's stash requires them).
import time


def main(request, response):
    op = request.GET.first(b"op")
    key = request.GET.first(b"key")
    if op == b"answer":
        response.headers.set(b"Content-Type", b"text/plain")
        response.headers.set(b"Content-Length", b"6")
        response.headers.set(b"Connection", b"close")
        response.close_connection = True
        response.write_status_headers()
        response.writer.write(b"answer")
        # What is written past the answer is nobody's, and fails once the client is gone.
        while response.writer.write(b"."):
            time.sleep(0.005)
        request.server.stash.put(key, b"yes")
        return
    if op == b"arrive":
        request.server.stash.put(key, b"yes")
    noted = op == b"ask" and request.server.stash.take(key)
    return 200, [(b"Content-Type", b"text/plain"), (b"Cache-Control", b"no-store")], b"yes" if noted else b"no"
