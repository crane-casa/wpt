// Lane bfw2 (GitHub #632): a shared worker in the service worker's scope; it
// answers 'state' with its controller's script, the controllerchange events
// it heard, and what a fetch through its controller answers.
const events = [];
const controller = () => navigator.serviceWorker.controller ? navigator.serviceWorker.controller.scriptURL.split('?')[1] : 'none';
navigator.serviceWorker.addEventListener('controllerchange', () => events.push('controllerchange:' + controller()));
onconnect = e => {
  const port = e.ports[0];
  port.onmessage = async m => {
    if (m.data !== 'state') return;
    let ping;
    try { ping = await (await fetch('ping', {cache: 'no-store'})).text(); } catch (err) { ping = 'error'; }
    port.postMessage({controller: controller(), events: events.join(), ping});
  };
};
