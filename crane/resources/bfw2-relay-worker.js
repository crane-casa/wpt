// Lane bfw2 (GitHub #633): a shared worker that holds the port its first
// client hands it ({type: 'hold'}), and floods it when a client asks
// ({type: 'flood', n, size}): n messages of size characters.
let held = null;
onconnect = e => {
  const p = e.ports[0];
  p.onmessage = m => {
    if (m.data && m.data.type === 'hold') {
      held = m.ports[0];
      p.postMessage({kind: 'held'});
    } else if (m.data && m.data.type === 'flood') {
      const payload = 'x'.repeat(m.data.size);
      for (let i = 0; i < m.data.n; i++) held.postMessage(payload);
      p.postMessage({kind: 'flooded'});
    }
  };
};
