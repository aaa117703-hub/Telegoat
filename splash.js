(function () {
  const el = document.getElementById('splashScreen');
  if (!el) return;
  setTimeout(() => {
    el.classList.add('tg-splash-done');
    setTimeout(() => el.remove(), 450);
  }, 2580);
})();
