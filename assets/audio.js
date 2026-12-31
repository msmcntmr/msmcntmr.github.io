/* ====================================================================
   vuotogeometrico — audio player (:::audio block)
   Progressive enhancement of <figure class="audio">: draws the
   precomputed waveform on a canvas and wires play/pause, click-drag
   seeking, hover time bubble, keyboard and Media Session. Without
   JavaScript the block keeps its native <audio controls> and the
   download buttons. No dependencies.
   ==================================================================== */

(() => {
  const figures = [...document.querySelectorAll('figure.audio[data-audio]')];
  if (!figures.length) return;

  const fmt = (s) => {
    s = Math.max(0, Math.floor(Number(s) || 0));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  figures.forEach(setup);

  function setup(fig){
    const audio = fig.querySelector('audio.au-native');
    const dataEl = fig.querySelector('script.au-peaks');
    const wave = fig.querySelector('.au-wave');
    const canvas = wave && wave.querySelector('canvas');
    const cursor = wave && wave.querySelector('.au-cursor');
    const bubble = wave && wave.querySelector('.au-bubble');
    const btn = fig.querySelector('.au-play');
    const curEl = fig.querySelector('[data-cur]');
    const durEl = fig.querySelector('[data-dur]');
    const status = fig.querySelector('.au-status');
    const ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
    if (!audio || !wave || !canvas || !ctx || !btn) return;

    let peaks = null;
    try { peaks = JSON.parse(dataEl.textContent); } catch { /* no peaks → native player */ }
    if (!peaks || !Array.isArray(peaks.peaks) || !peaks.peaks.length) return;
    const data = peaks.peaks.map(v => clamp(Number(v) || 0, 0, 255) / 255);
    const NB = data.length;
    let dur = Number(fig.dataset.duration) || Number(peaks.duration) || 0;

    /* ----- enhancement: swap native controls for the custom transport ----- */
    fig.classList.add('is-enhanced');

    let W = 1, H = 1, dpr = 1, bars = [], progress = 0, raf = 0, dragging = false, scrubbing = false;

    function ink(){
      const cs = getComputedStyle(fig);
      return cs.getPropertyValue('--ink').trim() || cs.color || '#111';
    }

    function measure(){
      const r = wave.getBoundingClientRect();
      W = Math.max(1, r.width);
      H = Math.max(1, r.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildBars();
    }

    // bar pitch 3px (2px bar + 1px gap). Each bar takes the loudest bucket peak in
    // its slice; when a bar spans more than ~1.5 s (long tracks) it takes the average
    // of the bucket peaks instead, rescaled to the tallest bar, so the swells stay
    // visible instead of flattening into a wall.
    function buildBars(){
      const step = 3, bw = 2;
      const n = Math.max(12, Math.floor(W / step));
      const x0 = (W - (n * step - (step - bw))) / 2;
      const maxH = H - 6;
      const useMean = dur / n > 1.5;
      const raw = [];
      for (let i = 0; i < n; i++){
        const a = Math.floor(i * NB / n), b = Math.max(a + 1, Math.floor((i + 1) * NB / n));
        let v = 0;
        if (useMean){ let s = 0; for (let k = a; k < b; k++) s += data[k]; v = s / (b - a); }
        else { for (let k = a; k < b; k++) if (data[k] > v) v = data[k]; }
        raw.push(v);
      }
      if (useMean){ const m = Math.max(...raw) || 1; for (let i = 0; i < n; i++) raw[i] /= m; }
      bars = raw.map((v, i) => ({ x: x0 + i * step, h: Math.max(1.5, Math.pow(v, 0.62) * maxH) }));
    }

    function drawBars(){
      ctx.globalAlpha = 0.2;
      for (const b of bars) ctx.fillRect(b.x, (H - b.h) / 2, 2, b.h);
    }

    function draw(){
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = ink();
      drawBars();                                   // unplayed: ink at 20 %
      if (progress > 0){
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, progress * W, H);
        ctx.clip();
        ctx.globalAlpha = 1;                        // played: full ink
        for (const b of bars) ctx.fillRect(b.x, (H - b.h) / 2, 2, b.h);
        ctx.restore();
      }
      if (progress > 0.001 && progress < 0.999){
        ctx.globalAlpha = 0.55;
        ctx.fillRect(Math.min(W - 1, Math.max(0, progress * W - 0.5)), 0, 1, H);
      }
      ctx.globalAlpha = 1;
    }

    function setProgress(p, t){
      progress = clamp(p, 0, 1);
      if (curEl) curEl.textContent = fmt(t != null ? t : progress * dur);
      wave.setAttribute('aria-valuenow', String(Math.round(progress * dur)));
      wave.setAttribute('aria-valuetext', `${fmt(progress * dur)} di ${fmt(dur)}`);
      draw();
    }

    /* ----- transport ----- */
    function tick(){
      if (!audio.paused && !scrubbing){
        const t = audio.currentTime;
        setProgress(dur ? t / dur : 0, t);
      }
      raf = requestAnimationFrame(tick);
    }
    function startTick(){ if (!raf) raf = requestAnimationFrame(tick); }
    function stopTick(){ if (raf) cancelAnimationFrame(raf); raf = 0; }

    async function toggle(){
      if (audio.paused || audio.ended){
        try { await audio.play(); }
        catch (err){ if (err && err.name !== 'AbortError') showError(); }
      } else {
        audio.pause();
      }
    }

    function showError(){
      fig.classList.add('has-error');
      if (status) status.textContent = 'Impossibile riprodurre l’audio. Scarica il file.';
      fig.classList.remove('is-loading');
    }
    function clearError(){
      fig.classList.remove('has-error');
      if (status) status.textContent = '';
    }

    btn.addEventListener('click', toggle);

    audio.addEventListener('play', () => { fig.classList.add('is-playing'); clearError(); startTick(); });
    audio.addEventListener('playing', () => { fig.classList.remove('is-loading'); });
    audio.addEventListener('waiting', () => { fig.classList.add('is-loading'); });
    audio.addEventListener('pause', () => { fig.classList.remove('is-playing'); stopTick(); setProgress(dur ? audio.currentTime / dur : 0); });
    audio.addEventListener('ended', () => {
      fig.classList.remove('is-playing');
      stopTick();
      progress = 0;
      if (curEl) curEl.textContent = fmt(0);
      wave.setAttribute('aria-valuenow', '0');
      wave.setAttribute('aria-valuetext', `0:00 di ${fmt(dur)}`);
      draw();
    });
    audio.addEventListener('loadedmetadata', () => {
      if (isFinite(audio.duration) && audio.duration > 0){
        dur = audio.duration;
        if (durEl) durEl.textContent = fmt(dur);
      }
      fig.classList.remove('is-loading');
    });
    audio.addEventListener('timeupdate', () => {
      if (audio.paused && !scrubbing) setProgress(dur ? audio.currentTime / dur : 0);
    });
    audio.addEventListener('error', showError);

    /* ----- waveform: click / drag to seek, hover bubble ----- */
    function timeFromEvent(e){
      const r = wave.getBoundingClientRect();
      const x = clamp(e.clientX - r.left, 0, r.width);
      return { x, t: r.width ? (x / r.width) * dur : 0 };
    }
    function seekTo(t){
      t = clamp(t, 0, Math.max(0, dur - 0.02));
      try { audio.currentTime = t; } catch { /* not seekable yet */ }
      setProgress(dur ? t / dur : 0, t);
    }
    function hover(e){
      if (e.pointerType === 'touch' || dragging) return;
      const { x, t } = timeFromEvent(e);
      const r = wave.getBoundingClientRect();
      if (cursor){ cursor.style.left = `${x}px`; cursor.hidden = false; }
      if (bubble){
        bubble.textContent = fmt(t);
        bubble.style.left = `${clamp(x, 24, Math.max(24, r.width - 24))}px`;
        bubble.hidden = false;
      }
    }
    function unhover(){
      if (dragging) return;
      if (cursor) cursor.hidden = true;
      if (bubble) bubble.hidden = true;
    }

    wave.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      dragging = true;
      try { wave.setPointerCapture(e.pointerId); } catch {}
      wave.classList.add('is-scrubbing');
      seekTo(timeFromEvent(e).t);
      unhover();
      e.preventDefault();
    });
    wave.addEventListener('pointermove', (e) => {
      if (!dragging){ hover(e); return; }
      seekTo(timeFromEvent(e).t);
    });
    const endDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      wave.classList.remove('is-scrubbing');
      try { wave.releasePointerCapture(e.pointerId); } catch {}
      if (e.pointerType !== 'touch') hover(e);
    };
    wave.addEventListener('pointerup', endDrag);
    wave.addEventListener('pointercancel', endDrag);
    wave.addEventListener('pointerleave', unhover);

    /* ----- keyboard on the waveform ----- */
    wave.addEventListener('keydown', (e) => {
      const step = e.shiftKey ? 15 : 5;
      switch (e.key){
        case ' ': case 'Enter': e.preventDefault(); toggle(); break;
        case 'ArrowLeft': e.preventDefault(); seekTo(audio.currentTime - step); break;
        case 'ArrowRight': e.preventDefault(); seekTo(audio.currentTime + step); break;
        case 'Home': e.preventDefault(); seekTo(0); break;
        case 'End': e.preventDefault(); seekTo(dur - 0.05); break;
        default: break;
      }
    });

    /* ----- media session (lock screen / hardware keys) ----- */
    if ('mediaSession' in navigator){
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: fig.dataset.title || document.title,
          artist: fig.dataset.artist || '',
          album: ''
        });
        navigator.mediaSession.setActionHandler('play', () => audio.play().catch(() => {}));
        navigator.mediaSession.setActionHandler('pause', () => audio.pause());
        navigator.mediaSession.setActionHandler('seekto', (d) => { if (d.seekTime != null) seekTo(d.seekTime); });
        navigator.mediaSession.setActionHandler('seekbackward', () => seekTo(audio.currentTime - 5));
        navigator.mediaSession.setActionHandler('seekforward', () => seekTo(audio.currentTime + 5));
      } catch { /* older browsers */ }
    }

    /* ----- redraw on resize and on theme (palette) changes ----- */
    const ro = 'ResizeObserver' in window ? new ResizeObserver(() => { measure(); draw(); }) : null;
    if (ro) ro.observe(wave);
    window.addEventListener('resize', () => { measure(); draw(); });

    const redraw = () => draw();
    new MutationObserver(redraw).observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'class'] });
    if (document.body) new MutationObserver(redraw).observe(document.body, { attributes: true, attributeFilter: ['style', 'class', 'data-palette', 'data-typeface', 'data-titleface'] });

    if (durEl) durEl.textContent = fmt(dur);
    measure();
    draw();
  }
})();
