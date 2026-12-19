// Lane bfw2 (GitHub #633): counts the messages on the BroadcastChannel its
// URL names (?channel=) and on a port it is given; answers {op: 'count'}
// with both, and {op: 'port'} once the port it carries listens.
const name = new URL(location.href).searchParams.get('channel');
let bc = 0;
let port = 0;
new BroadcastChannel(name).onmessage = () => { bc++; };
onmessage = e => {
  if (!e.data) return;
  if (e.data.op === 'count') {
    postMessage({id: e.data.id, bc, port});
  } else if (e.data.op === 'port') {
    e.ports[0].onmessage = () => { port++; };
    postMessage({id: e.data.id});
  }
};
