/* Motion stays within the artwork. Both illustrations work as still images without JS. */
(function () {
  'use strict';

  const motionPreference = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: true };
  const scriptUrl = document.currentScript.src;
  const svgNamespace = 'http://www.w3.org/2000/svg';

  function prepareBranch(figure) {
    const art = figure.querySelector('img');
    if (!art || !('IntersectionObserver' in window)) return;
    const patch = document.createElement('canvas');
    patch.width = 400;
    patch.height = 330;
    patch.className = 'branch-wind';
    patch.setAttribute('aria-hidden', 'true');
    patch.hidden = true;
    const context = patch.getContext('2d', { alpha: false });
    if (!context) return;

    // Use illustration coordinates independently of the responsive image size.
    const source = document.createElement('canvas');
    source.width = patch.width;
    source.height = patch.height;
    const sourceContext = source.getContext('2d');
    if (!sourceContext) return;

    const control = document.createElement('button');
    control.type = 'button';
    control.className = 'book-toggle branch-toggle';
    art.after(patch);
    figure.append(control);

    let visible = false, paused = false, ready = false, animation;
    let previous = 0;
    const playing = () => ready && visible && !paused && !document.hidden && !motionPreference.matches;

    function paint(now) {
      if (!playing()) return;
      if (!previous || now - previous >= 32) {
        previous = now;
        const breeze = 17 * Math.sin(now / 760) + 8 * Math.sin(now / 1480);
        const {width, height} = patch;
        const bend = 222;
        const fade = 310;
        // The trunk and paper stay still. Narrow strips let the tips rise and fall.
        for (let x = 0; x < width; x += 4) {
          const leverage = Math.min(1, x / 235, (width - x - 4) / 48);
          const crest = bend + Math.round(leverage * (breeze + 4 * Math.sin(now / 490 - x / 125)));
          context.drawImage(source, x, 0, 4, bend, x, 0, 4, crest);
          context.drawImage(source, x, bend, 4, fade - bend, x, crest, 4, fade - crest);
        }
        patch.hidden = false;
      }
      animation = requestAnimationFrame(paint);
    }

    function sync() {
      cancelAnimationFrame(animation);
      previous = 0;
      patch.hidden = true;
      control.hidden = !ready || motionPreference.matches;
      control.textContent = paused ? 'Resume the breeze' : 'Pause the breeze';
      if (playing()) animation = requestAnimationFrame(paint);
    }

    function loadArt() {
      if (!art.naturalWidth) return;
      sourceContext.clearRect(0, 0, source.width, source.height);
      sourceContext.drawImage(art, 0, 0, 1200, 800);
      context.drawImage(source, 0, 0);
      ready = true;
      sync();
    }

    control.addEventListener('click', () => { paused = !paused; sync(); });
    document.addEventListener('visibilitychange', sync);
    if (motionPreference.addEventListener) motionPreference.addEventListener('change', sync);
    else if (motionPreference.addListener) motionPreference.addListener(sync);
    const watch = new IntersectionObserver(([entry]) => {
      const inView = entry.isIntersecting && entry.intersectionRatio >= .18;
      if (visible !== inView) { visible = inView; sync(); }
    }, { threshold: .18 });
    watch.observe(figure);
    art.addEventListener('load', loadArt);
    if (art.complete) loadArt();
    sync();
  }

  const turnInterval = 5500;
  const turnDuration = 1120;
  const stories = [
    { title: 'A look inside LDK', description: 'Turn the page to explore school life, learning and Kigali.', lines: ['A look inside', 'Lycée de Kigali'] },
    { title: 'The LDK gymnasium', description: 'An indoor space for practice and competition.', image: 'ldk-gymnasium-english.webp' },
    { title: 'A thought for learners', description: 'A good question is often the first step toward understanding.', lines: ['A good question', 'opens a door.'] },
    { title: 'Basketball at LDK', description: 'On the court, students practise making decisions together.', image: 'basketball-action-retouched.webp' },
    { title: 'Ordinary and Advanced Level', description: 'At LDK, students build broad foundations before moving to focused study.', lines: ['Ordinary Level', 'Advanced Level'] },
    { title: 'Rooted in Rwanda', description: 'Lycée de Kigali is part of Kigali’s story.', image: 'kigali-convention.webp' },
    { title: 'Fifty years of LDK', description: 'Students, alumni and families celebrated the school’s golden jubilee in 2024.', lines: ['50 years', '1974–2024'] },
    { title: 'Strive to Excel', description: 'The school motto is a reminder to keep learning and improving.', lines: ['Strive to', 'Excel'] }
  ];
  // Corresponding control points follow the printed side, the curl and the verso.
  const poses = [
    [476,367, 514,288,633,283,748,311, 994,452, 982,449,962,450,951,450, 860,420,746,418,667,544],
    [476,367, 472,268,568,234,629,264, 811,412, 765,382,748,395,747,422, 718,415,689,458,667,544],
    [476,367, 435,259,420,248,455,268, 646,365, 607,371,604,391,623,420, 647,437,664,491,667,544],
    [476,367, 403,307,325,310,264,332, 153,357, 223,437,265,506,270,568, 412,510,558,467,667,544],
  ];

  function drawPage(points) {
    const values = points.map(value => Math.round(value * 10) / 10);
    return 'M' + values.slice(0, 2).join(',') + ' C' + values.slice(2, 8).join(' ') +
      ' L' + values.slice(8, 10).join(',') + ' C' + values.slice(10, 16).join(' ') +
      ' C' + values.slice(16).join(' ') + ' Z';
  }

  const asset = file => new URL('assets/' + file, scriptUrl).href;
  function svg(tag, attributes = {}) {
    const node = document.createElementNS(svgNamespace, tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    return node;
  }
  function card() {
    const node = svg('g');
    const picture = svg('image', { x: 0, y: 0, width: 248, height: 102, preserveAspectRatio: 'xMidYMid slice' });
    const paper = svg('rect', { width: 248, height: 102, rx: 5, fill: '#eae3ca' });
    const rule = svg('path', { d: 'M102 82 H146', stroke: '#9a703a', 'stroke-width': 2 });
    const top = svg('text', { x: 124, y: 38 });
    const bottom = svg('text', { x: 124, y: 65 });
    node.setAttribute('class', 'book-printed-card');
    node.append(paper, picture, top, bottom, rule);
    return {
      node,
      show(story) {
        picture.style.display = story.image ? '' : 'none';
        if (story.image) picture.setAttribute('href', asset(story.image));
        top.textContent = story.lines?.[0] || '';
        bottom.textContent = story.lines?.[1] || '';
        rule.style.display = story.image ? 'none' : '';
      }
    };
  }

  function preparePageTurn(figure, index) {
    const image = figure.querySelector('img');
    if (!image) return;
    const stage = document.createElement('div');
    stage.className = 'book-stage';
    image.replaceWith(stage);
    stage.append(image);

    const art = svg('svg', { viewBox: '0 0 1200 800', 'aria-hidden': 'true', class: 'book-story-art' });
    const paperId = 'book-paper-' + index;
    const clipId = 'book-curl-' + index;
    const definitions = svg('defs');
    const gradient = svg('linearGradient', { id: paperId, x1: '0%', y1: '65%', x2: '100%', y2: '35%' });
    for (const [offset, color] of [[0,'#a2936e'],[.27,'#f3e5bf'],[.6,'#fff8e6'],[.83,'#decca2'],[1,'#faf0d4']]) {
      gradient.append(svg('stop', { offset, 'stop-color': color }));
    }
    const clip = svg('clipPath', { id: clipId });
    const curl = svg('path');
    clip.append(curl);
    definitions.append(gradient, clip);
    const currentCard = card();
    currentCard.node.setAttribute('transform', 'matrix(.98 .31 -.44 .77 629 335)');
    const movingCard = card();
    const movingContent = svg('g', { 'clip-path': 'url(#' + clipId + ')' });
    movingContent.append(movingCard.node);
    const fold = svg('g', { class: 'book-fold' });
    const shadow = svg('path', { class: 'book-shadow', fill: '#604e2e' });
    const sheet = svg('path', { fill: 'url(#' + paperId + ')', stroke: '#8b7953', 'stroke-width': 1.15 });
    fold.append(shadow, sheet, movingContent);
    art.append(definitions, currentCard.node, fold);
    stage.append(art);

    const caption = document.createElement('figcaption');
    caption.className = 'book-caption';
    const title = document.createElement('strong');
    const description = document.createElement('span');
    const position = document.createElement('span');
    position.className = 'book-position';
    caption.append(title, description, position);
    const controls = document.createElement('div');
    controls.className = 'book-controls';
    const next = document.createElement('button');
    const pause = document.createElement('button');
    for (const control of [next, pause]) {
      control.type = 'button';
      control.className = 'book-toggle';
      controls.append(control);
    }
    next.textContent = 'Next page';
    pause.classList.add('book-autoplay');
    const status = document.createElement('p');
    status.className = 'ai-sr-only';
    status.setAttribute('role', 'status');
    figure.append(caption, controls, status);

    let page = 0, paused = false, visible = false, turning = false, timer, animation;
    const readyImages = new Set();
    const following = () => (page + 1) % stories.length;
    const automatic = () => visible && !paused && !motionPreference.matches && !document.hidden;
    function preload() {
      const file = stories[following()].image;
      if (!file || readyImages.has(file)) return;
      readyImages.add(file);
      const picture = new Image();
      picture.src = asset(file);
    }
    function showCaption() {
      title.textContent = stories[page].title;
      description.textContent = stories[page].description;
      position.textContent = (page + 1) + ' / ' + stories.length;
    }
    function settle() {
      cancelAnimationFrame(animation);
      fold.style.opacity = '0';
      next.removeAttribute('aria-disabled');
      turning = false;
      showCaption();
      if (visible) preload();
    }
    function schedule() {
      clearTimeout(timer);
      if (automatic()) timer = setTimeout(() => turn(false), turnInterval);
    }
    function turn(manual) {
      if (turning || (!manual && !automatic())) return;
      clearTimeout(timer);
      movingCard.show(stories[page]);
      page = following();
      currentCard.show(stories[page]);
      preload();
      if (manual) status.textContent = (page + 1) + ' / ' + stories.length;
      if (motionPreference.matches) { settle(); schedule(); return; }

      turning = true;
      next.setAttribute('aria-disabled', 'true');
      const started = performance.now();
      function frame(now) {
        const time = Math.min(1, (now - started) / turnDuration);
        if (time >= 1) { settle(); schedule(); return; }
        const travel = time * time * (3 - 2 * time);
        const segment = Math.min(poses.length - 2, Math.floor(travel * (poses.length - 1)));
        const step = travel * (poses.length - 1) - segment;
        const path = drawPage(poses[segment].map((point, i) => point + (poses[segment + 1][i] - point) * step));
        const lift = Math.sin(time * Math.PI);
        sheet.setAttribute('d', path);
        curl.setAttribute('d', path);
        shadow.setAttribute('d', path);
        shadow.setAttribute('transform', 'translate(' + (5 + lift * 15) + ' ' + (4 + lift * 18) + ')');
        shadow.setAttribute('opacity', String(lift * .37));
        const lighting = 50 - 50 * Math.cos(time * Math.PI);
        gradient.setAttribute('x1', lighting + '%');
        gradient.setAttribute('x2', (100 - lighting) + '%');
        const front = Math.max(0, 1 - travel * 2.05);
        movingContent.setAttribute('opacity', Math.min(1, front * 2));
        movingCard.node.setAttribute('transform',
          'matrix(' + [.98 * front, .31 * front, -.44, .77, 629 - travel * 170, 335 - lift * 42].join(' ') + ')');
        fold.style.opacity = String(Math.min(1, time * 25, (1 - time) * 15));
        animation = requestAnimationFrame(frame);
      }
      animation = requestAnimationFrame(frame);
    }

    function sync() {
      pause.hidden = motionPreference.matches || !('IntersectionObserver' in window);
      pause.textContent = paused ? 'Resume page turns' : 'Pause page turns';
      if (!automatic() && turning) settle();
      schedule();
    }
    next.addEventListener('click', () => turn(true));
    pause.addEventListener('click', () => { paused = !paused; sync(); });
    document.addEventListener('visibilitychange', sync);
    if (motionPreference.addEventListener) motionPreference.addEventListener('change', sync);
    else if (motionPreference.addListener) motionPreference.addListener(sync);
    if ('IntersectionObserver' in window) {
      const watch = new IntersectionObserver(([entry]) => {
        const inView = entry.isIntersecting && entry.intersectionRatio >= .25;
        if (visible === inView) return;
        visible = inView;
        if (visible) preload();
        sync();
      }, { threshold: .25 });
      watch.observe(stage);
    }
    currentCard.show(stories[page]);
    showCaption();
    sync();
  }

  document.querySelectorAll('.hero-art').forEach(prepareBranch);
  document.querySelectorAll('.academic-art').forEach(preparePageTurn);
})();

