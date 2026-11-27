// Receives HTML from the extension page and renders it inside this sandboxed document.
window.addEventListener('message', function (e) {
  var d = e.data;
  if (!d || d.type !== 'sm:html') return;
  document.open();
  document.write(d.html);
  document.close();
}, { once: true });
try { if (window.parent && window.parent !== window) window.parent.postMessage({ type: 'sm:sandbox-ready' }, '*'); } catch (e) {}
try { if (window.opener) window.opener.postMessage({ type: 'sm:sandbox-ready' }, '*'); } catch (e) {}
