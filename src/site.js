(() => {
  const body = document.body;

  // photos fade in once they have loaded
  document.querySelectorAll('.ph img').forEach((img) => {
    const done = () => img.classList.add('is-loaded');
    if (img.complete && img.naturalWidth) done();
    else {
      img.addEventListener('load', done, { once: true });
      img.addEventListener('error', done, { once: true });
    }
  });

  // nav is see-through (light text) only while the hero photo is on screen
  const hero = document.querySelector('.hero');
  if (hero) {
    let ticking = false;
    const check = () => {
      body.classList.toggle('on-hero', window.scrollY < hero.offsetHeight - 70);
      ticking = false;
    };
    window.addEventListener('scroll', () => {
      if (!ticking) { ticking = true; requestAnimationFrame(check); }
    }, { passive: true });
    check();
  } else {
    body.classList.remove('on-hero');
  }

  // click a photo to see it large; arrow keys and swipe move between photos
  const links = [...document.querySelectorAll('a.ph')];
  if (!links.length) return;

  let lb, stageImg, cap, current = 0, lastFocus = null;

  function build() {
    lb = document.createElement('div');
    lb.className = 'lb';
    lb.setAttribute('role', 'dialog');
    lb.setAttribute('aria-modal', 'true');
    lb.setAttribute('aria-label', 'Photo viewer');
    lb.innerHTML =
      '<div class="lb-stage"><img alt=""></div>' +
      '<div class="lb-bar"><div class="lb-cap"></div>' +
      '<div class="lb-ctl"><button type="button" data-a="prev" aria-label="Previous photo">Prev</button>' +
      '<button type="button" data-a="next" aria-label="Next photo">Next</button>' +
      '<button type="button" data-a="close">Close</button></div></div>';
    document.body.appendChild(lb);
    stageImg = lb.querySelector('img');
    cap = lb.querySelector('.lb-cap');

    lb.addEventListener('click', (e) => {
      const a = e.target.closest('button')?.dataset.a;
      if (a === 'prev') go(-1);
      else if (a === 'next') go(1);
      else if (a === 'close' || e.target.closest('.lb-stage')) close();
    });

    let x0 = null;
    lb.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener('touchend', (e) => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0;
      x0 = null;
      if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
    });
  }

  function show(n) {
    current = (n + links.length) % links.length;
    const a = links[current];
    const thumb = a.querySelector('img');
    stageImg.alt = thumb.alt;
    stageImg.src = thumb.currentSrc || thumb.src; // instant: the size already loaded
    const big = new Image();                       // then swap to the large one
    big.onload = () => { if (links[current] === a) stageImg.src = a.href; };
    big.src = a.href;
    cap.innerHTML = '';
    cap.append(`${a.dataset.n}  ${a.dataset.title}`);
    if (a.dataset.type) {
      const s = document.createElement('span');
      s.textContent = a.dataset.type;
      cap.append(s);
    }
    new Image().src = links[(current + 1) % links.length].href; // warm the next one
  }

  function open(n) {
    if (!lb) build();
    lastFocus = document.activeElement;
    show(n);
    lb.classList.add('open');
    document.documentElement.style.overflow = 'hidden';
    lb.querySelector('[data-a="close"]').focus({ preventScroll: true });
  }

  function close() {
    lb.classList.remove('open');
    document.documentElement.style.overflow = '';
    if (lastFocus) lastFocus.focus({ preventScroll: true });
  }

  const go = (d) => show(current + d);

  links.forEach((a, n) => {
    a.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
      e.preventDefault();
      open(n);
    });
  });

  document.addEventListener('keydown', (e) => {
    if (!lb || !lb.classList.contains('open')) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowRight') go(1);
    else if (e.key === 'ArrowLeft') go(-1);
  });
})();

(function () {
  document.querySelectorAll('.slides').forEach(function (box) {
    var shots = box.querySelectorAll('.ph');
    var count = box.querySelector('.slide-count');
    var i = 0;
    function show(n) {
      shots[i].classList.remove('is-active');
      i = (n + shots.length) % shots.length;
      shots[i].classList.add('is-active');
      count.textContent = (i + 1) + ' / ' + shots.length;
    }
    box.querySelector('.prev').addEventListener('click', function () { show(i - 1); });
    box.querySelector('.next').addEventListener('click', function () { show(i + 1); });
  });
})();

(function () {
  var hero = document.querySelector('.hero');
  if (!hero || !('IntersectionObserver' in window)) {
    document.body.classList.add('past-hero');
    return;
  }
  new IntersectionObserver(function (entries) {
    document.body.classList.toggle('past-hero', !entries[0].isIntersecting);
  }, { rootMargin: '-64px 0px 0px 0px' }).observe(hero);
})();