import time

# A text/plain body sent slowly, in `chunks` pieces `delay` ms apart (Crane
# test orb1-opaque-response-streaming.sub.html, lane orb1):
#   kind=script - a real script of about `size` bytes that, at its very end,
#                 sets window.orb1SlowScriptRan to `id`;
#   kind=json   - a JSON array of about `size` bytes (a Script, and JSON).
# Access-Control-Allow-Origin is never sent: a cross-origin load is no-cors.
def main(request, response):
    kind = request.GET.first(b"kind", b"script")
    size = int(request.GET.first(b"size", b"200000"))
    chunks = int(request.GET.first(b"chunks", b"20"))
    delay = float(request.GET.first(b"delay", b"50")) / 1000
    ident = request.GET.first(b"id", b"0").decode()

    if kind == b"json":
        item = b'{"a": [1, 2, 3], "b": "text"}, '
        body = b"[" + item * max(1, size // len(item)) + b'{"end": true}]'
    else:
        part = b"var orb1v = { a: [1, 2, 3], b: `t${1}`, c: /x+/g }; function orb1f(x) { return x * 2; }\n"
        body = part * max(1, size // len(part))
        body += ("window.orb1SlowScriptRan = %s;\n" % ident).encode()

    response.headers.set(b"Content-Type", b"text/plain")
    response.headers.set(b"Cache-Control", b"no-store")
    response.write_status_headers()
    step = max(1, len(body) // chunks)
    for start in range(0, len(body), step):
        if not response.writer.write(body[start:start + step]):
            return
        time.sleep(delay)
