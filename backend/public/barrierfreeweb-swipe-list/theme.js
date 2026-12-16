// The reader's light or dark choice, set before the page is drawn. Its own
// file because the service sends script-src 'self', which blocks inline scripts.
try {
  var t = localStorage.getItem("bfw-theme");
  if (t === "dark" || t === "light") document.documentElement.dataset.theme = t;
} catch (e) {}
