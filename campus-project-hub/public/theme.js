// Runs before the page paints, so dark mode never flashes. Saved choice: 'light', 'dark' or none (follow the device).
(function () {
  try { var t = localStorage.getItem('hub.theme'); if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t); } catch (e) { /* storage blocked */ }
})();
