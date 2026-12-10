/* Motion stays within the artwork. Both illustrations work as still images without JS. */
(function () {
  'use strict';

  const motionPreference = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: true };
  const scriptUrl = document.currentScript.src;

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
  const asset = file => new URL('assets/' + file, scriptUrl).href;
  const columns = 23;
  const rows = 8;
  const textureWidth = 600;
  const textureHeight = 400;
  const mix = (a, b, t) => a + (b - a) * t;
  const point = (x, y) => ({ x, y });
  const interpolate = (a, b, t) => point(mix(a.x, b.x, t), mix(a.y, b.y, t));

  // Each top and bottom edge is fitted to the existing watercolor.
  const right = [
    [point(476, 363), point(513, 285), point(641, 286), point(746, 312)],
    [point(667, 543), point(727, 456), point(876, 432), point(993, 454)]
  ];
  const left = [
    [point(476, 363), point(397, 285), point(296, 329), point(149, 380)],
    [point(667, 543), point(560, 447), point(415, 489), point(258, 548)]
  ];

  function bezier([a, b, c, d], t) {
    return interpolate(interpolate(interpolate(a,b,t),interpolate(b,c,t),t),
      interpolate(interpolate(b,c,t),interpolate(c,d,t),t),t);
  }
  function rest(page, u, v) {
    return interpolate(bezier(page[0], u), bezier(page[1], u), v);
  }

  function curved(u, v, progress) {
    const start = rest(right, u, v);
    const end = rest(left, u, v);
    const easing = Math.sin(progress * Math.PI);
    // Pull the bottom corner first. The bend travels inward as the sheet turns.
    const angle = Math.PI * progress + easing * (.85 * u + .42 * v - .54);
    const travel = (1 - Math.cos(angle)) / 2;
    const lift = u * Math.sin(angle);
    return {
      x: mix(start.x, end.x, travel) + 25 * lift * (v - .4),
      y: mix(start.y, end.y, travel) - 155 * lift + 24 * easing * u * v,
      depth: lift
    };
  }

  function trace(ctx, points) {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (const vertex of points.slice(1)) ctx.lineTo(vertex.x, vertex.y);
    ctx.closePath();
  }

  function triangle(ctx, bitmap, source, target) {
    const [a,b,c] = source;
    const [p,q,r] = target;
    const sx = b.x-a.x, sy = b.y-a.y, tx = c.x-a.x, ty = c.y-a.y;
    const det = sx*ty - sy*tx;
    const ax = ((q.x-p.x)*ty - (r.x-p.x)*sy)/det;
    const bx = ((r.x-p.x)*sx - (q.x-p.x)*tx)/det;
    const ay = ((q.y-p.y)*ty - (r.y-p.y)*sy)/det;
    const by = ((r.y-p.y)*sx - (q.y-p.y)*tx)/det;
    const center = point((p.x+q.x+r.x)/3, (p.y+q.y+r.y)/3);
    ctx.save();
    // A small overlap prevents hairline gaps between the paper triangles.
    trace(ctx,target.map(vertex => interpolate(center,vertex,1.065)));
    ctx.clip();
    ctx.transform(ax,ay,bx,by,p.x-ax*a.x-bx*a.y,p.y-ay*a.x-by*a.y);
    ctx.drawImage(bitmap,0,0);
    ctx.restore();
  }

  function surface(ctx, geometry, front, back, moving = false) {
    const grid = Array.from({length: columns+1}, (_,x) => Array.from({length:rows+1},
      (_,y) => geometry(x/columns,y/rows)));
    const edge = [...grid.map(strip=>strip[0]), ...grid[columns].slice(1),
      ...grid.slice(0,-1).reverse().map(strip=>strip[rows]), ...grid[0].slice(1,-1).reverse()];
    const strips = Array.from({length:columns},(_,x)=>x);
    if (moving) strips.sort((a,b) => grid[a][4].depth-grid[b][4].depth);

    ctx.save();
    trace(ctx,edge);
    ctx.clip();
    for (const x of strips) {
      for (let y=0; y<rows; y++) {
        const a=grid[x][y], b=grid[x+1][y], c=grid[x+1][y+1], d=grid[x][y+1];
        const reverse = (b.x-a.x)*(d.y-a.y) - (b.y-a.y)*(d.x-a.x) < 0;
        const bitmap = reverse ? back : front;
        const px = fraction => textureWidth*(reverse ? 1-fraction : fraction);
        const u0=px(x/columns), u1=px((x+1)/columns);
        const v0=textureHeight*y/rows, v1=textureHeight*(y+1)/rows;
        const A=point(u0,v0), B=point(u1,v0), C=point(u1,v1), D=point(u0,v1);
        triangle(ctx,bitmap,[A,B,C],[a,b,c]);
        triangle(ctx,bitmap,[A,C,D],[a,c,d]);
        if (moving) {
          const lift = (a.depth+b.depth+c.depth+d.depth)/4;
          const width = Math.hypot(b.x-a.x,b.y-a.y);
          const shade = Math.max(0, .27 - width*.013) * Math.min(1,Math.abs(lift)*4);
          trace(ctx,[a,b,c,d]);
          ctx.fillStyle = 'rgba(45,32,13,'+shade+')';
          ctx.fill();
        }
      }
    }
    ctx.restore();
    if (moving) {
      trace(ctx,edge);
      ctx.lineWidth=1.2;
      ctx.strokeStyle='rgba(90,62,35,.48)';
      ctx.stroke();
    }
    return edge;
  }

  const rwLines = {
    'A look inside': ['Menya iri shuri','Lycée de Kigali'],
    'A good question': ['Ikibazo cyiza','kigufasha kumenya.'],
    'Ordinary Level': ['Icyiciro rusange','Icyiciro cyisumbuye'],
    '50 years': ['Imyaka 50','1974–2024'],
    'Strive to': ['Duharanire','gukora neza.'],
    'The LDK gymnasium': ['Inzu y’imikino','ya LDK'],
    'Basketball at LDK': ['Basketball','kuri LDK'],
    'Rooted in Rwanda': ['Dushingiye','ku Rwanda']
  };
  const pictures = new Map();

  function pageTexture(story, photo, kinyarwanda) {
    const canvas = document.createElement('canvas');
    canvas.width=textureWidth;
    canvas.height=textureHeight;
    const ctx=canvas.getContext('2d');
    const paper=ctx.createLinearGradient(30,0,450,400);
    paper.addColorStop(0,'#f9efd4');
    paper.addColorStop(.65,'#f2e7ca');
    paper.addColorStop(1,'#e6d7b5');
    ctx.fillStyle=paper;
    ctx.fillRect(0,0,textureWidth,textureHeight);
    if (photo?.naturalWidth) {
      const zoom = Math.max(textureWidth/photo.naturalWidth,textureHeight/photo.naturalHeight);
      const width=photo.naturalWidth*zoom, height=photo.naturalHeight*zoom;
      ctx.drawImage(photo,(textureWidth-width)/2,(textureHeight-height)/2,width,height);
    } else {
      const lines = (kinyarwanda && rwLines[story.lines?.[0] || story.title]) || story.lines || [story.title];
      ctx.fillStyle='#234234';
      ctx.font='bold 56px Georgia,serif';
      ctx.textAlign='center';
      ctx.textBaseline='middle';
      lines.forEach((line,index) => ctx.fillText(line,300,200+(index-(lines.length-1)/2)*69,490));
      ctx.fillStyle='#9b6830';
      ctx.fillRect(265,300,70,3);
    }
    return canvas;
  }
  function preparePageTurn(figure) {
    const image=figure.querySelector('img');
    if (!image) return;
    const canvas=document.createElement('canvas');
    canvas.width=1200;
    canvas.height=800;
    canvas.className='book-story-art';
    canvas.setAttribute('aria-hidden','true');
    const context=canvas.getContext('2d');
    if (!context) return;
    const stage=document.createElement('div');
    stage.className='book-stage';
    image.replaceWith(stage);
    stage.append(image,canvas);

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

    let page=0, previous=null, paused=false, visible=false, transition=null, drag=null, timer, animation;
    const textureCache=new Map();
    const following=()=> (page+1)%stories.length;
    const automatic=()=>visible && !paused && !motionPreference.matches && !document.hidden;
    const redraw=()=>draw(drag?.progress ?? transition?.progress);

    function loadPicture(index) {
      const file=stories[index].image;
      if (!file) return;
      if (pictures.has(file)) {
        const cached=pictures.get(file);
        if (!cached.complete) cached.addEventListener('load',redraw,{once:true});
        return;
      }
      const photo=new Image();
      photo.addEventListener('load',redraw,{once:true});
      pictures.set(file,photo);
      photo.src=asset(file);
    }

    function texture(index) {
      const story=stories[index];
      const photo=pictures.get(story.image);
      const rw=document.documentElement.lang==='rw';
      const ready=Boolean(photo?.naturalWidth);
      const key=index+':'+rw+':'+ready;
      if (!textureCache.has(key)) textureCache.set(key,pageTexture(story,photo,rw));
      return textureCache.get(key);
    }

    const background=document.createElement('canvas');
    background.width=canvas.width;
    background.height=canvas.height;
    const backgroundContext=background.getContext('2d');
    function draw(progress) {
      const inMotion=progress!==undefined && progress>0 && progress<1;
      const rightIndex=inMotion ? following() : page;
      const leftTexture=previous===null ? null : texture(previous);
      const rightTexture=texture(rightIndex);
      if (leftTexture!==draw.left || rightTexture!==draw.right) {
        backgroundContext.clearRect(0,0,canvas.width,canvas.height);
        if (leftTexture) surface(backgroundContext,(u,v)=>rest(left,u,v),leftTexture,leftTexture);
        surface(backgroundContext,(u,v)=>rest(right,u,v),rightTexture,rightTexture);
        draw.left=leftTexture;
        draw.right=rightTexture;
      }
      context.clearRect(0,0,canvas.width,canvas.height);
      context.drawImage(background,0,0);
      if (!inMotion) return;
      const geometry=(u,v)=>curved(u,v,progress);
      const silhouette=Array.from({length:columns+1},(_,i)=>geometry(i/columns,0))
        .concat(Array.from({length:columns+1},(_,i)=>geometry(1-i/columns,1)));
      context.save();
      context.translate(8,16);
      trace(context,silhouette);
      context.shadowColor='rgba(45,29,10,.42)';
      context.shadowBlur=30;
      context.fillStyle='rgba(45,29,10,'+(Math.sin(progress*Math.PI)*.24)+')';
      context.fill();
      context.restore();
      const printed=texture(page);
      surface(context,geometry,printed,printed,true);
    }

    function showCaption() {
      title.textContent=stories[page].title;
      description.textContent=stories[page].description;
      position.textContent=(page+1)+' / '+stories.length;
    }
    function schedule() {
      clearTimeout(timer);
      if (automatic() && !transition && !drag) timer=setTimeout(()=>turn(false),turnInterval);
    }
    function finish(advance,manual) {
      cancelAnimationFrame(animation);
      animation=0;
      transition=null;
      next.removeAttribute('aria-disabled');
      if (advance) {
        previous=page;
        page=following();
        showCaption();
        if (manual) status.textContent=title.textContent+' · '+position.textContent;
      }
      draw();
      if (visible) loadPicture(following());
      schedule();
    }
    function animate(from,to,manual) {
      transition={progress:from,advance:to===1,manual};
      next.setAttribute('aria-disabled','true');
      const started=performance.now();
      const duration=Math.max(240,turnDuration*Math.abs(to-from));
      function frame(now) {
        const time=Math.min(1,(now-started)/duration);
        if (time>=1) {finish(to===1,manual);return;}
        transition.progress=mix(from,to,time*time*(3-2*time));
        draw(transition.progress);
        animation=requestAnimationFrame(frame);
      }
      animation=requestAnimationFrame(frame);
    }
    function turn(manual) {
      if (transition || drag || (!manual && !automatic())) return;
      clearTimeout(timer);
      loadPicture(following());
      if (motionPreference.matches) finish(true,manual);
      else animate(0,1,manual);
    }

    function sync() {
      pause.hidden=motionPreference.matches || !('IntersectionObserver' in window);
      pause.textContent=paused ? 'Resume page turns' : 'Pause page turns';
      if (transition && (motionPreference.matches || !visible || document.hidden)) {
        finish(transition.advance,transition.manual);
      }
      schedule();
    }

    stage.addEventListener('pointerdown',event=>{
      if (!event.isPrimary || event.button!==0 || transition || motionPreference.matches) return;
      const bounds=stage.getBoundingClientRect();
      const x=(event.clientX-bounds.left)/bounds.width;
      const y=(event.clientY-bounds.top)/bounds.height;
      if (x<.63 || x>.86 || y<.38 || y>.63) return;
      drag={id:event.pointerId,start:event.clientX,distance:bounds.width*.43,progress:0};
      clearTimeout(timer);
      loadPicture(following());
      stage.setPointerCapture(event.pointerId);
    });
    stage.addEventListener('pointermove',event=>{
      if (!drag || event.pointerId!==drag.id) return;
      drag.progress=Math.max(0,Math.min(.96,(drag.start-event.clientX)/drag.distance));
      if (!animation) animation=requestAnimationFrame(()=>{
        animation=0;
        if(drag) draw(drag.progress);
      });
    });
    function endDrag(event,allowTurn) {
      if (!drag || event.pointerId!==drag.id) return;
      const progress=drag.progress;
      drag=null;
      cancelAnimationFrame(animation);
      animation=0;
      if (progress<.01) finish(false,true);
      else animate(progress,allowTurn && progress>.26 ? 1 : 0,true);
    }
    stage.addEventListener('pointerup',event=>endDrag(event,true));
    stage.addEventListener('pointercancel',event=>endDrag(event,false));
    next.addEventListener('click',()=>turn(true));
    pause.addEventListener('click',()=>{paused=!paused;sync();});
    document.addEventListener('visibilitychange',sync);
    if (motionPreference.addEventListener) motionPreference.addEventListener('change',sync);
    else if (motionPreference.addListener) motionPreference.addListener(sync);
    if (typeof MutationObserver==='function') {
      new MutationObserver(redraw).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
    }
    if ('IntersectionObserver' in window) {
      const watch=new IntersectionObserver(([entry])=>{
        const inView=entry.isIntersecting && entry.intersectionRatio>=.25;
        if (visible===inView) return;
        visible=inView;
        if (visible) loadPicture(following());
        sync();
      },{threshold:.25});
      watch.observe(stage);
    }
    showCaption();
    draw();
    sync();

  }

  document.querySelectorAll('.hero-art').forEach(prepareBranch);
  document.querySelectorAll('.academic-art').forEach(preparePageTurn);
})();

