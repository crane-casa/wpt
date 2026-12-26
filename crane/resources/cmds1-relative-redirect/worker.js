// cmds1-service-worker-relative-redirect.https.html: each answer is a redirect that this script makes.
const redirect = (status, headers) => new Response(null, { status, headers });
const answers = {
  "deep/rooted": () => redirect(302, { location: "/images/green-256x256.png" }),
  "deep/beside": () => redirect(307, { location: "page.html?beside" }),
  "deep/chain": () => redirect(301, { location: "../second" }),
  "second": () => redirect(308, { location: "page.html?end" }),
  "nowhere": () => redirect(302),
  "broken": () => redirect(302, { location: "http://[" }),
};
self.addEventListener("fetch", e => {
  const answer = answers[new URL(e.request.url).pathname.split("/cmds1-relative-redirect/")[1]];
  if (answer) e.respondWith(answer());
});
