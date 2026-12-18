(() => {
  const home = document.getElementById("jl-homepage-two-column");
  const filters = [...home.querySelectorAll("[data-filter]")];
  const themeFilters = [...home.querySelectorAll("[data-theme-filter]")];
  const empty = home.querySelector("[data-filter-empty]");
  const years = [...home.querySelectorAll("[data-year-group]")];
  const status = home.querySelector("[data-filter-status]");

  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const media = [...home.querySelectorAll(".jl-gallery-video")];
  const tracks = new Map(media.map(el => [el, {
    el, group: el.closest(".jl-collection, .jl-works > .jl-work"),
    ratio: 0, manualPause: false, requested: 0, lastPlayed: el.hasAttribute("data-first") ? -1 : 0
  }]));
  const dialog = home.querySelector(".jl-film-dialog");
  const film = dialog.querySelector("video");
  let sequence = 0;
  let activeSection;
  for (const track of tracks.values()) {
    const demo = track.el;
    const toggle = demo.parentElement.querySelector(".jl-toggle-film");
    function syncButton() {
      const label = demo.getAttribute("aria-label");
      toggle.setAttribute("aria-label", (demo.paused ? "Play " : "Pause ") + label);
      toggle.querySelector("path").setAttribute("d", demo.paused ? "M5 3L17 10 5 17Z" : "M4 3H8V17H4Z M12 3H16V17H12Z");
    }
    demo.addEventListener("play", syncButton);
    demo.addEventListener("pause", syncButton);
    toggle.addEventListener("click", () => {
      track.manualPause = !demo.paused;
      track.requested = demo.paused ? ++sequence : 0;
      syncPlayback();
    });
    demo.addEventListener("ended", () => {
      track.lastPlayed = ++sequence;
      syncPlayback();
    });
  }
  home.querySelector(".jl-open-film").addEventListener("click", () => {
    dialog.showModal();
    syncPlayback();
    film.currentTime = 0;
    film.muted = true;
    film.play().catch(() => {});
  });
  dialog.addEventListener("close", () => {
    film.pause();
    syncPlayback();
  });
  dialog.addEventListener("click", event => { if (event.target === dialog) dialog.close(); });
  // One decoder per visible row, two in total. Explicit play wins over
  // automatic selection. In a row, give each fully visible clip a turn.
  function syncPlayback() {
    const choices = new Map();
    const selected = new Set();
    if (!dialog.open && !document.hidden) {
      const galleryActive = activeSection?.classList.contains("jl-collection");
      const score = t =>
        (t.group === activeSection ? 4 : 0) +
        (galleryActive === t.group.classList.contains("jl-collection") ? 2 : 0) +
        (t.ratio >= .9 ? 1 : 0);
      const eligible = [...tracks.values()].filter(t => !t.manualPause && t.ratio > 0 &&
        (t.requested || (!reduceMotion.matches && t.ratio >= .5)));
      eligible.sort((a,b) => b.requested - a.requested || score(b) - score(a) || a.lastPlayed - b.lastPlayed);
      for (const t of eligible) {
        if (!choices.has(t.group) && selected.size < 2) selected.add(t);
        choices.set(t.group, (choices.get(t.group) || 0) + 1);
      }
    }
    for (const t of tracks.values()) {
      if (selected.has(t)) continue;
      if (!t.el.paused) t.el.pause();
      t.requested = 0;
    }
    for (const t of selected) {
      t.el.loop = Boolean(t.requested) || choices.get(t.group) === 1;
      if (!t.el.paused) continue;
      t.el.muted = true;
      t.el.play().catch(() => {}); // User can retry with the play button.
    }
  }

  const nav = home.querySelector(".jl-nav");
  const bar = home.querySelector(".jl-mobile-bar");
  const indexToggle = home.querySelector("#jl-index-toggle");
  const current = home.querySelector("#jl-current");
  const seek = nav.querySelector(".jl-seek");
  const projects = home.querySelector("#projects");
  const links = [...nav.querySelectorAll("a")];
  const targets = links.map(link => document.getElementById(link.hash.slice(1)));
  const last = targets.length - 1;
  seek.max = last;

  function indexOpen(open) {
    nav.classList.toggle("is-open", open);
    indexToggle.setAttribute("aria-expanded", String(open));
  }
  indexToggle.addEventListener("click", () => indexOpen(!nav.classList.contains("is-open")));
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && nav.classList.contains("is-open")) {
      indexOpen(false);
      indexToggle.focus({preventScroll:true});
    }
  });
  function closeOutside(event) {
    if (!nav.contains(event.target) && !indexToggle.contains(event.target)) indexOpen(false);
  }
  document.addEventListener("pointerdown",closeOutside);
  document.addEventListener("focusin", closeOutside);
  nav.addEventListener("click", event => {
    if (event.target.closest("a")) indexOpen(false);
  });
  matchMedia("(max-width:820px)").addEventListener("change", () => indexOpen(false));

  // Work backwards from the page end so even short films have distinct
  // destinations on tall screens. Share those offsets with fragment links.
  const firstWork = links.findIndex(link => link.classList.contains("jl-index-work"));
  let points = [];
  function measureStops() {
    const header = bar.offsetHeight;
    const top = scrollY - header;
    const rects = targets.map(el => el.getBoundingClientRect());
    points = rects.map((rect,i) => i === 0 ? 0 : Math.round(rect.top + top));
    let limit = document.documentElement.scrollHeight - document.documentElement.clientHeight;
    for (let i = last; i >= firstWork; i--) {
      const y = Math.min(points[i],limit);
      targets[i].style.scrollMarginTop = (header + points[i] - y) + "px";
      points[i] = y;
      const available = (y - points[firstWork]) / Math.max(1,i-firstWork);
      limit = y - Math.round(Math.min(rects[i-1].height * .55, available));
    }
    syncNav();
  }
  function syncNav() {
    let i = 0;
    while (i < last && scrollY + 1 >= points[i+1]) i++;
    const remainder = i === last || scrollY <= points[i]+1 ? 0 : (scrollY - points[i]) / (points[i+1]-points[i]);
    const progress = i + remainder;
    // A group spans several films. Keep its name active through the last one.
    if (i >= firstWork && i < last && remainder >= .6 &&
        points[i+1] - scrollY < innerHeight * .24) i++;
    seek.value = progress;
    seek.style.setProperty("--fill", progress / last * 100 + "%");
    const title = links[i].textContent;
    if (current.textContent !== title || !links[i].hasAttribute("aria-current")) {
      for (const link of links) link.removeAttribute("aria-current");
      links[i].setAttribute("aria-current","location");
      current.textContent = title;
      seek.setAttribute("aria-valuetext",title);
      activeSection = targets[i];
      syncPlayback();
    }
  }
  function seekTo(value) {
    const base = Math.floor(value);
    const y = base === last ? points[last] : points[base] + (points[base+1]-points[base])*(value-base);
    window.scrollTo(0,y);
    syncNav();
  }
  seek.addEventListener("input", () => seekTo(seek.valueAsNumber));
  seek.addEventListener("keydown", event => {
    const v = seek.valueAsNumber;
    const next = {ArrowDown: Math.floor(v+.003)+1, ArrowRight: Math.floor(v+.003)+1,
      ArrowUp: Math.ceil(v-.003)-1, ArrowLeft: Math.ceil(v-.003)-1,
      Home: 0, End: last, PageUp: Math.floor(v)-2, PageDown: Math.floor(v)+2}[event.key];
    if (next === undefined) return;
    event.preventDefault();
    seekTo(Math.min(last,Math.max(0,next)));
  });
  window.addEventListener("scroll",syncNav,{passive:true});
  window.addEventListener("resize",measureStops);
  new ResizeObserver(measureStops).observe(home);

  function revealPaper(hash = location.hash) {
    const paper = document.getElementById(hash.slice(1));
    if (!paper?.matches(".jl-entry[id]")) return;
    if (paper.hidden || paper.closest("[hidden]")) filterPublications("all", "all");
    paper.focus({preventScroll:true});
    paper.scrollIntoView({block:"start"});
  }
  home.addEventListener("click", event => {
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const paperLink = event.target.closest('a[href^="#paper-"]');
    if (!paperLink) return;
    const paper = document.getElementById(paperLink.hash.slice(1));
    if (paper?.closest("[hidden]")) filterPublications("all", "all");
    if (location.hash === paperLink.hash) revealPaper(paperLink.hash);
  });
  window.addEventListener("hashchange", () => revealPaper());
  const fitLabels = new ResizeObserver(entries => {
    for (const {target} of entries) {
      const line = target.querySelector("p");
      line.style.removeProperty("font-size");
      const size = parseFloat(getComputedStyle(line).fontSize);
      if (line.scrollWidth > line.clientWidth)
        line.style.fontSize = (size * line.clientWidth / line.scrollWidth - .15) + "px";
    }
  });
  projects.querySelectorAll(".jl-label").forEach(el => fitLabels.observe(el));

  for (const row of projects.querySelectorAll(".jl-tiles")) {
    const [prev,next] = row.parentElement.querySelectorAll(".jl-step button");
    const refresh = () => {
      prev.disabled = row.scrollLeft < 1;
      next.disabled = row.scrollLeft + row.clientWidth >= row.scrollWidth - 1;
    };
    function move(direction) {
      const step = row.children[1].offsetLeft - row.children[0].offsetLeft;
      const page = direction > 0 ? Math.floor((row.scrollLeft+1)/step)+1 : Math.ceil((row.scrollLeft-1)/step)-1;
      row.scrollTo({left:page*step,behavior:reduceMotion.matches ? "instant" : "smooth"});
    }
    prev.addEventListener("click", () => move(-1));
    next.addEventListener("click", () => move(1));
    row.addEventListener("scroll",refresh,{passive:true});
    new ResizeObserver(refresh).observe(row);
  }

  // preload="none" leaves inactive cards on their posters until selected.
  let observePlayback;
  function observeVideos() {
    observePlayback?.disconnect();
    observePlayback = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const track = tracks.get(entry.target);
        track.ratio = entry.isIntersecting && entry.intersectionRatio >= .001 ? entry.intersectionRatio : 0;
      }
      syncPlayback();
    }, { rootMargin: "-" + bar.offsetHeight + "px 0px 0px", threshold: [0,.001,.5,.9] });
    media.forEach(el => observePlayback.observe(el));
  }
  new ResizeObserver(observeVideos).observe(bar);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) film.pause();
    syncPlayback();
  });
  reduceMotion.addEventListener("change", () => {
    tracks.forEach(t => { t.requested = 0; });
    syncPlayback();
  });

  function filterPublications(filter, theme) {
    let count = 0;
    filters.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.filter === filter)));
    themeFilters.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.themeFilter === theme)));
    for (const year of years) {
      const papers = [...year.querySelectorAll("[data-paper-type]")];
      for (const paper of papers) {
        paper.hidden = (filter !== "all" && paper.dataset.paperType !== filter) ||
          (theme !== "all" && !paper.dataset.paperThemes.split(" ").includes(theme));
        if (!paper.hidden) count += 1;
      }
      year.hidden = papers.every(paper => paper.hidden);
    }
    empty.hidden = count > 0;
    status.textContent = !count ? empty.textContent : count === 1 ? "1 publication shown." : count + " publications shown.";
  }

  const active = button => button.getAttribute("aria-pressed") === "true";
  filters.forEach(button => button.addEventListener("click", () =>
    filterPublications(button.dataset.filter, themeFilters.find(active).dataset.themeFilter)));
  themeFilters.forEach(button => button.addEventListener("click", () =>
    filterPublications(filters.find(active).dataset.filter, button.dataset.themeFilter)));
  revealPaper();
  measureStops();

})();
