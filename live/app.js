// Cards, keyboard navigation, progress strip, theme, pause and the optional live R runner.
(function () {
  const PLOTS = 'crabs_analysis_output/plots/';
  const STOPS = window.STOPS;
  const main = document.getElementById('stops');
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const simTag = sim => sim ? '<span class="tag sim">Simulated variable</span>' : '<span class="tag">Real measurement</span>';

  function card(s) {
    if (s.kind === 'intro') return `
      <div class="card hello">
        <p class="eyebrow">Group 10 · Project 08 · Probability and Statistical Inference</p>
        <h1>Meet the horseshoe crab.</h1>
        <p>Despite its name, it is closer to spiders and scorpions than to true crabs. It breathes with book gills under its shell, and its long tail helps it turn over; it is not a sting.</p>
        <p>We study <strong>173 females</strong> and ask <strong>16 questions</strong>. Some variables are real measurements and some are simulated for practice: each card says which.</p>
        <button type="button" data-next>Start with the water</button>
        <p class="hint">Arrow keys or a clicker move the talk forward.</p>
      </div>`;
    if (s.kind === 'end') return `
      <div class="card hello">
        <p class="eyebrow">What we learned</p>
        <h1>What we can claim, and what we cannot.</h1>
        <ul>
          <li><strong>Real measurements:</strong> width and weight are strongly related (r = 0.887).</li>
          <li><strong>Simulated variables:</strong> those results practise the methods. They are not facts about real crabs.</li>
          <li><strong>Association is not cause:</strong> habitat and parasites are linked in the data, nothing more.</li>
          <li><strong>Small samples limit us:</strong> the colour-1 test had only 12 crabs.</li>
        </ul>
        <p>Thank you. Questions?</p>
      </div>`;
    if (s.kind === 'meet') return `
      <div class="card meet">
        <p class="who">${simTag(s.sim)}<span>Speaker: ${esc(s.speaker)}</span></p>
        <h2>${esc(s.title)}</h2>
        <p>${esc(s.text)}</p>
      </div>`;
    const src = p => p.includes('/') ? p : PLOTS + p;
    const plots = s.plot.map((p, i) => `<button type="button" class="plot${i ? ' extra' : ''}" data-zoom="${src(p)}" aria-label="Enlarge R plot for question ${s.q}">${i ? 'Show diagnostic plots' : `<img src="${src(p)}" alt="R plot for question ${s.q}" loading="lazy">`}</button>`).join('');
    return `
      <article class="card question${s.reasoning ? ' reasoned' : ''}">
        <p class="who">${simTag(s.sim)}<span>Speaker: ${esc(s.speaker)}</span></p>
        <h2><span class="qn">Q${s.q}</span> ${esc(s.ask)}</h2>
        <div class="evidence">
          ${plots}
          <p class="method"><strong>${esc(s.method)}</strong>${s.h0 ? ` · H₀: ${esc(s.h0)}` : ''}${s.why ? `<br><span>Why: ${esc(s.why)}</span>` : ''}</p>
          ${s.reasoning ? `<div class="reasoning"><strong>${esc(s.reasoning.title)}</strong><ol>${s.reasoning.points.map(p => `<li>${esc(p)}</li>`).join('')}</ol></div>` : ''}
        </div>
        <div class="answer ${s.tone}">
          <p class="stat"><strong>${esc(s.stat)}</strong><span>${esc(s.verdict)}</span></p>
          <p>${esc(s.answer)}</p>
        </div>
        <details><summary>Run the R code</summary>
          <textarea spellcheck="false" aria-label="R code for question ${s.q}"></textarea>
          <button type="button" data-run>Run question ${s.q}</button>
          <pre></pre><div class="out"></div>
        </details>
      </article>`;
  }

  const sections = STOPS.map(s => {
    const el = document.createElement('section');
    el.className = 'stop ' + (s.kind || 'q');
    el.id = s.q ? 'q' + s.q : s.id;
    el.innerHTML = card(s);
    el.dataset.step = 3;
    if (s.q) {
      const code = window.RCODE[s.q - 1] + (s.compareCode || ''), box = el.querySelector('textarea');
      box.value = code; box.rows = Math.min(9, code.split('\n').length + 1);
    }
    main.append(el);
    return el;
  });

  // ---------------------------------------------------------- progress strip Q1–Q16
  const strip = document.getElementById('strip');
  const marks = Array.from({ length: 16 }, (_, i) => {
    const a = document.createElement('a');
    a.href = '#q' + (i + 1); a.textContent = i + 1; a.setAttribute('aria-label', 'Question ' + (i + 1));
    a.onclick = e => { e.preventDefault(); goTo(STOPS.findIndex(s => s.q === i + 1), 3); };
    strip.append(a); return a;
  });

  // ---------------------------------------------------------- where are we
  let current = -1, lockUntil = 0;
  const sceneState = () => [STOPS[current].station, STOPS[current].q ? 'q' + STOPS[current].q : 'meet'];
  function setCurrent(i) {
    if (i === current) return;
    current = i;
    const s = STOPS[i];
    sections.forEach((el, k) => el.classList.toggle('now', k === i));
    marks.forEach((a, k) => {
      const at = STOPS.findIndex(x => x.q === k + 1);
      a.classList.toggle('on', s.q === k + 1);
      a.classList.toggle('done', at < i);
      if (s.q === k + 1) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current');
    });
    window.pendingScene = sceneState();
    window.CrabScene?.go(...sceneState());
    window.CrabScene?.setStep(+sections[i].dataset.step);
  }
  function setStep(n) {
    sections[current].dataset.step = n;
    window.CrabScene?.setStep(n);
  }
  function goTo(i, step) {
    i = Math.max(0, Math.min(STOPS.length - 1, i));
    sections[i].dataset.step = STOPS[i].q ? step : 3;
    lockUntil = performance.now() + 900;
    setCurrent(i);
    window.CrabScene?.setStep(+sections[i].dataset.step);
    sections[i].scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    history.replaceState(null, '', '#' + sections[i].id);
  }
  // forward: question, then evidence, then answer, then the next stop
  const next = () => STOPS[current].q && +sections[current].dataset.step < 3 ? setStep(+sections[current].dataset.step + 1) : goTo(current + 1, 1);
  const back = () => STOPS[current].q && +sections[current].dataset.step > 1 ? setStep(+sections[current].dataset.step - 1) : goTo(current - 1, 3);

  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.getElementById('zoom').open) return;
    if (e.target.closest('textarea, input') || (e.key === ' ' && e.target.closest('button, summary, a'))) return;
    if (['ArrowDown', 'ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); next(); }
    else if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); back(); }
    else if (e.key === 'Home') { e.preventDefault(); goTo(0, 3); }
    else if (e.key === 'End') { e.preventDefault(); goTo(STOPS.length - 1, 3); }
  });

  function onScroll() {
    if (performance.now() < lockUntil) return;
    const mid = innerHeight * .5;
    const i = sections.findIndex(el => el.getBoundingClientRect().bottom > mid);
    setCurrent(i < 0 ? sections.length - 1 : i);
  }
  addEventListener('scroll', onScroll, { passive: true });

  // ---------------------------------------------------------- buttons
  const zoom = document.getElementById('zoom');
  main.addEventListener('click', e => {
    const z = e.target.closest('[data-zoom]');
    if (z) { zoom.querySelector('img').src = z.dataset.zoom; zoom.showModal(); }
    if (e.target.closest('[data-next]')) goTo(1, 3);
    const run = e.target.closest('[data-run]');
    if (run) runR(run);
  });
  zoom.onclick = () => zoom.close();

  const themeBtn = document.getElementById('theme');
  const root = document.documentElement;
  const themeLabel = () => themeBtn.textContent = root.dataset.theme === 'light' ? 'Dark' : 'Light';
  themeBtn.onclick = () => {
    root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
    try { localStorage.setItem('theme', root.dataset.theme); } catch { }
    themeLabel(); window.CrabScene?.setTheme();
  };
  themeLabel();

  // ---------------------------------------------------------- full screen
  const fullBtn = document.getElementById('full');
  const enterFull = root.requestFullscreen || root.webkitRequestFullscreen;
  const exitFull = document.exitFullscreen || document.webkitExitFullscreen;
  const isFull = () => Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  if (!enterFull) fullBtn.hidden = true; // for example on an iPhone
  fullBtn.onclick = () => {
    (isFull() ? exitFull.call(document) : enterFull.call(root))?.catch?.(() => { });
    fullBtn.blur(); // so the space bar and clicker move the talk, not this button
  };
  const fullLabel = () => fullBtn.textContent = isFull() ? 'Exit full screen' : 'Full screen';
  document.addEventListener('fullscreenchange', fullLabel);
  document.addEventListener('webkitfullscreenchange', fullLabel);
  // a new window height moves every card, so stay on the one being presented
  addEventListener('resize', () => {
    if (current < 0 || innerWidth <= 900) return;
    lockUntil = performance.now() + 500;
    sections[current].scrollIntoView({ behavior: 'instant', block: 'start' });
  });

  const pauseBtn = document.getElementById('pause');
  let paused = false;
  pauseBtn.onclick = () => {
    paused = !paused;
    pauseBtn.textContent = paused ? 'Play motion' : 'Pause motion';
    pauseBtn.setAttribute('aria-pressed', paused);
    window.CrabScene?.setPaused(paused);
  };

  // ---------------------------------------------------------- R in the browser, started only when asked
  let shelter, starting;
  async function startR() {
    const { WebR, ChannelType } = await import('https://webr.r-wasm.org/v0.5.4/webr.mjs');
    const webR = new WebR({ channelType: ChannelType.PostMessage });
    await webR.init();
    await webR.FS.writeFile('/tmp/crabs.csv', new TextEncoder().encode(window.CRABS_CSV));
    await webR.evalRVoid('crabs<-read.csv("/tmp/crabs.csv")');
    shelter = await new webR.Shelter();
  }
  async function runR(button) {
    const box = button.closest('details');
    const out = box.querySelector('pre'), plots = box.querySelector('.out');
    button.disabled = true; plots.replaceChildren();
    try {
      if (!shelter) {
        out.textContent = 'Starting R. This needs internet and can take a while…';
        await (starting ??= startR().catch(e => { starting = null; throw e; }));
      }
      out.textContent = 'Running…';
      const r = await shelter.captureR(box.querySelector('textarea').value, { withAutoprint: true, captureStreams: true, captureConditions: false, captureGraphics: { width: 500, height: 380 } });
      out.textContent = r.output.map(o => o.data).join('\n');
      for (const img of r.images) {
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        c.getContext('2d').drawImage(img, 0, 0); plots.append(c);
      }
      await shelter.purge();
    } catch (e) { out.textContent = 'R could not run: ' + e.message; }
    button.disabled = false;
  }

  // ---------------------------------------------------------- start
  const from = sections.findIndex(el => '#' + el.id === location.hash);
  if (from > 0) { lockUntil = performance.now() + 600; setCurrent(from); sections[from].scrollIntoView(); }
  else setCurrent(0);
})();
