(function () {
  var top = document.querySelector("[data-top]");
  var hero = document.querySelector("[data-hero]");
  if (!top || !hero) return;
  function update() {
    var over = hero.getBoundingClientRect().bottom > top.offsetHeight;
    top.classList.toggle("is-over-hero", over);
  }
  update();
  window.addEventListener("scroll", update, { passive: true });
  window.addEventListener("resize", update);
})();
