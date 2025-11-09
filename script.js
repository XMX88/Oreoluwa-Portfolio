// Minimal JS for small interactions
document.addEventListener('DOMContentLoaded', ()=>{
  // Smooth scroll for in-page links
  document.querySelectorAll('a[href^="#"]').forEach(a=>{
    a.addEventListener('click', e=>{
      const href = a.getAttribute('href');
      if(href.length>1){
        e.preventDefault();
        const el = document.querySelector(href);
        if(el) el.scrollIntoView({behavior:'smooth',block:'start'});
      }
    })
  })

  // Reduce motion if user prefers
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(prefersReduced) document.documentElement.style.scrollBehavior = 'auto';

  // Pause badge animations on focus/hover for accessibility
  const badges = document.querySelectorAll('.badge');
  badges.forEach(b => {
    const ring = b.querySelector('.badge-ring');
    if(!ring) return;
    const setPaused = paused => {
      if(paused) ring.style.animationPlayState = 'paused';
      else ring.style.animationPlayState = 'running';
    }
    b.addEventListener('focus', ()=> setPaused(true));
    b.addEventListener('blur', ()=> setPaused(false));
    b.addEventListener('mouseenter', ()=> setPaused(true));
    b.addEventListener('mouseleave', ()=> setPaused(false));
    // ensure reduced-motion users don't get animations
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){
      setPaused(true);
    }
  })

  // Morphing icon animation (square -> triangle -> star -> kite) using point interpolation
  (function(){
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const poly = document.getElementById('morph-poly');
    if(!poly) return;
    if(prefersReduced){
      // keep a pleasant static shape for reduced-motion users
      poly.setAttribute('points','0,-70 35,-35 70,0 35,35 0,70 -35,35 -70,0 -35,-35');
      return;
    }

  const N = 16; // number of points to sample/interpolate (higher = smoother/more distinct shapes)

    // utility helpers
    const lerp = (a,b,t)=> a + (b-a)*t;
    const ease = t => t<0.5 ? 4*t*t*t : 1 - Math.pow(-2*t+2,3)/2; // easeInOutCubic

    function samplePolygonVerts(verts, samples){
      // verts: [[x,y],...] closed implicitly
      // compute edge lengths
      const edges = [];
      let perimeter = 0;
      for(let i=0;i<verts.length;i++){
        const a = verts[i];
        const b = verts[(i+1)%verts.length];
        const dx = b[0]-a[0];
        const dy = b[1]-a[1];
        const len = Math.hypot(dx,dy);
        edges.push({a,b,len});
        perimeter += len;
      }
      const out = [];
      for(let s=0;s<samples;s++){
        const d = (s / samples) * perimeter;
        // find which edge
        let acc = 0; let eIdx = 0;
        while(eIdx < edges.length && acc + edges[eIdx].len < d){ acc += edges[eIdx].len; eIdx++; }
        const edge = edges[eIdx % edges.length];
        const local = (d - acc) / edge.len;
        const x = lerp(edge.a[0], edge.b[0], local);
        const y = lerp(edge.a[1], edge.b[1], local);
        out.push([x,y]);
      }
      return out;
    }

  // star: generate alternating radii
    function makeStar(points, outer, inner){
      const out = [];
      const step = Math.PI*2 / points;
      for(let i=0;i<points;i++){
        const angle = -Math.PI/2 + i*step;
        const r = (i%2===0) ? outer : inner;
        out.push([Math.cos(angle)*r, Math.sin(angle)*r]);
      }
      return out;
    }

    // Build the requested shape cycle: star -> circle -> box (square) -> rectangle
    // Circle is approximated by sampling a high-resolution polygon around the circumference
    function makeCircle(samples, r){
      const pts = [];
      for(let i=0;i<samples;i++){
        const a = -Math.PI/2 + (i/samples) * Math.PI * 2;
        pts.push([Math.cos(a)*r, Math.sin(a)*r]);
      }
      return pts;
    }

    const square = [[-50,-50],[50,-50],[50,50],[-50,50]];
    const rectangle = [[-70,-45],[70,-45],[70,45],[-70,45]];
    const star = makeStar(N, 70, 30);
    const circle = makeCircle(N, 60);

    const shapes = [
      star,
      circle,
      samplePolygonVerts(square, N),
      samplePolygonVerts(rectangle, N)
    ];

    let current = 0;
    let next = 1;
    const duration = 1600; // ms per morph
    let start = null;
    let raf = null;
    let paused = false;

    function pointsToAttr(points){
      return points.map(p => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(' ');
    }

    function step(ts){
      if(paused){ raf = requestAnimationFrame(step); return; }
      if(!start) start = ts;
      const elapsed = ts - start;
      let t = Math.min(elapsed / duration, 1);
      t = ease(t);

      const a = shapes[current];
      const b = shapes[next];
      const pts = [];
      for(let i=0;i<N;i++){
        const x = lerp(a[i][0], b[i][0], t);
        const y = lerp(a[i][1], b[i][1], t);
        pts.push([x,y]);
      }
      poly.setAttribute('points', pointsToAttr(pts));

      // subtle 3D rotation for an organic, camera-like tilt
      const svg = document.getElementById('morph-svg');
      if(svg){
        const t = (Date.now() % 6000) / 6000; // 0..1
        // stronger 3D: larger rotations and deeper translateZ
        const rot = Math.sin(t * Math.PI * 2) * 12; // -12..12 deg
        const rx = Math.sin(t * Math.PI * 2 + 0.3) * 18; // -18..18 deg
        const ry = Math.cos(t * Math.PI * 2 + 0.7) * 18; // -18..18 deg
        // translateZ larger to emphasise depth
        const tz = 12 + Math.sin(t * Math.PI * 2) * 8; // 4..20 px
        svg.style.transform = `translateZ(${tz}px) rotateX(${rx}deg) rotateY(${ry}deg) rotate(${rot}deg)`;

        // dynamic shadow offset so shadow appears to move with rotation
        const wrap = document.querySelector('.morph-icon');
        if(wrap){
          const sx = Math.round(ry * 0.6); // shadow x offset correlates with ry
          const sy = Math.round(rx * 0.6 + 10); // shadow y offset correlates with rx
          const blur = Math.round(20 + Math.abs(rx)*0.6 + Math.abs(ry)*0.4);
          wrap.style.setProperty('--shadow-x', `${sx}px`);
          wrap.style.setProperty('--shadow-y', `${sy}px`);
          wrap.style.setProperty('--shadow-blur', `${blur}px`);
        }
      }

      if(elapsed >= duration){
        // advance
        current = next;
        next = (next + 1) % shapes.length;
        start = ts;
      }
      raf = requestAnimationFrame(step);
    }

    // pause on hover / focus for accessibility
    const wrap = document.querySelector('.morph-icon');
    if(wrap){
      wrap.addEventListener('mouseenter', ()=> paused = true);
      wrap.addEventListener('mouseleave', ()=> paused = false);
      wrap.addEventListener('focus', ()=> paused = true);
      wrap.addEventListener('blur', ()=> paused = false);
    }

    // start state
    poly.setAttribute('points', pointsToAttr(shapes[0]));
    raf = requestAnimationFrame(step);

    // expose a small API to stop if needed (not used now)
    // window.__morphStop = ()=>{ cancelAnimationFrame(raf); };
  })();

  // Theme toggle: persist preference and respect system setting
  (function(){
    const storageKey = 'site-theme';
    const btn = document.getElementById('theme-btn');
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;

    function applyTheme(theme){
      if(theme === 'light') document.documentElement.classList.add('light-theme');
      else document.documentElement.classList.remove('light-theme');
      if(btn) btn.setAttribute('aria-pressed', theme === 'light' ? 'true' : 'false');
      if(btn) btn.textContent = theme === 'light' ? '☀️' : '🌙';
    }

    // init from storage or system
    let theme = localStorage.getItem(storageKey);
    if(!theme) theme = prefersDark ? 'dark' : 'light';
    applyTheme(theme);

    if(btn){
      btn.addEventListener('click', ()=>{
        theme = document.documentElement.classList.contains('light-theme') ? 'dark' : 'light';
        localStorage.setItem(storageKey, theme);
        applyTheme(theme);
      })
    }
  })();
});
