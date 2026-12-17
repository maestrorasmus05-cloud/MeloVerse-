(() => {
  "use strict";
  const cfg = window.MELOVERSE_CONFIG;
  const $ = (s) => document.querySelector(s);
  const audio = $("#audio");
  let searchTracks = [], queue = [], queueIndex = 0, activeTrack = null, isRadio = false;
  const store = {
    read(key) { try { return JSON.parse(localStorage.getItem("meloverse_" + key) || "[]"); } catch { return []; } },
    write(key, value) { localStorage.setItem("meloverse_" + key, JSON.stringify(value)); }
  };
  const escapeHTML = (value = "") => String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const toast = (message) => { const el=$("#toast"); el.textContent=message; el.classList.add("show"); setTimeout(()=>el.classList.remove("show"),2300); };
  const formatTime = (seconds) => Number.isFinite(seconds) ? `${Math.floor(seconds/60)}:${String(Math.floor(seconds%60)).padStart(2,"0")}` : "0:00";

  function renderTracks(items, target) {
    const host=$(target);
    if (!items.length) { host.innerHTML='<div class="empty">No music here yet. Search for a song or artist to get started.</div>'; return; }
    const favs=store.read("favorites");
    host.innerHTML=items.map(t=>{
      const id=String(t.trackId);
      const art=t.artworkUrl100 || "assets/cover-placeholder.svg";
      return `<article class="track-card">
        <img class="track-art" src="${escapeHTML(art)}" alt="" loading="lazy">
        <div class="track-name" title="${escapeHTML(t.trackName)}">${escapeHTML(t.trackName || "Untitled")}</div>
        <div class="track-artist">${escapeHTML(t.artistName || "Unknown artist")}</div>
        <div class="track-actions"><button class="small-button play-track" data-id="${escapeHTML(id)}" aria-label="Play">▶</button>
        <button class="small-button favorite-track" data-id="${escapeHTML(id)}" aria-label="Toggle favourite">${favs.some(x=>String(x.trackId)===id)?"♥":"♡"}</button></div>
      </article>`;
    }).join("");
  }

  function showPage(name) {
    ["home","discover","radio","favorites","recent"].forEach(p=>$("#"+p+"Page").classList.toggle("hidden",p!==name));
    document.querySelectorAll(".nav").forEach(b=>b.classList.toggle("active",b.dataset.page===name));
    const titles={home:"Your Music. Your Universe.",discover:"Discover your next favourite.",radio:"Tune into the world.",favorites:"Your saved soundtrack.",recent:"Pick up where you left off."};
    $("#pageTitle").textContent=titles[name]||"MeloVerse";
    if(name==="favorites")renderTracks(store.read("favorites"),"#favoriteTracks");
    if(name==="recent")renderTracks(store.read("recent"),"#recentTracks");
    if(name==="radio")loadRadio();
  }

  async function searchMusic(term) {
    if(!term.trim())return;
    showPage("discover"); $("#discoverHeading").textContent=`Search: ${term}`; $("#searchStatus").textContent="Searching…"; $("#searchTracks").innerHTML="";
    try {
      const url=new URL(cfg.musicSearchEndpoint);
      url.search=new URLSearchParams({term,entity:"song",limit:String(cfg.musicSearchLimit)});
      const response=await fetch(url); if(!response.ok)throw new Error("Music service unavailable");
      const data=await response.json(); searchTracks=data.results||[]; queue=searchTracks;
      $("#searchStatus").textContent=searchTracks.length?`${searchTracks.length} results. Select a play button to hear an available preview.`:"No matching tracks. Try another search.";
      renderTracks(searchTracks,"#searchTracks");
    } catch(err) { $("#searchStatus").textContent="The music catalogue could not be reached. Check your connection and try again."; }
  }

  function playTrack(track, list=queue) {
    if(!track)return;
    if(!track.previewUrl){toast("A preview is not available for this track.");return;}
    isRadio=false; queue=list; queueIndex=Math.max(0,queue.findIndex(t=>String(t.trackId)===String(track.trackId))); activeTrack=track;
    audio.src=track.previewUrl; audio.play().catch(()=>toast("Playback could not start. Try another preview."));
    $("#playerTitle").textContent=track.trackName||"Unknown track"; $("#playerArtist").textContent=track.artistName||"";
    $("#playerArtwork").src=track.artworkUrl100||"assets/cover-placeholder.svg";
    $("#playPause").textContent="Ⅱ";
    const recent=store.read("recent").filter(t=>String(t.trackId)!==String(track.trackId));
    store.write("recent",[track,...recent].slice(0,30));
  }

  function toggleFavorite(track) {
    let favorites=store.read("favorites");
    const exists=favorites.some(t=>String(t.trackId)===String(track.trackId));
    favorites=exists?favorites.filter(t=>String(t.trackId)!==String(track.trackId)):[track,...favorites];
    store.write("favorites",favorites); renderTracks(favorites,"#favoriteTracks");
    renderTracks(searchTracks,"#searchTracks"); renderTracks(homeTracksCache,"#homeTracks");
    toast(exists?"Removed from favourites":"Added to favourites");
  }
  let homeTracksCache=[];

  async function loadHome() {
    try {
      const url=new URL(cfg.musicSearchEndpoint); url.search=new URLSearchParams({term:cfg.homeSearchTerm,entity:"song",limit:"12"});
      const res=await fetch(url); if(!res.ok)throw new Error(); const data=await res.json();
      homeTracksCache=data.results||[]; queue=homeTracksCache; renderTracks(homeTracksCache,"#homeTracks");
    } catch { $("#homeTracks").innerHTML='<div class="empty">Could not load recommendations. You can still search for music above.</div>'; }
  }

  async function loadRadio() {
    const host=$("#radioList"); host.innerHTML='<div class="empty">Loading radio stations…</div>';
    try {
      const url=new URL(cfg.radioDirectoryEndpoint); url.search=new URLSearchParams({limit:String(cfg.radioLimit),order:"clickcount",reverse:"true",hidebroken:"true"});
      const res=await fetch(url); if(!res.ok)throw new Error(); const stations=await res.json();
      host.innerHTML=stations.length?stations.map(s=>`<div class="radio-row"><div><strong>${escapeHTML(s.name)}</strong><small>${escapeHTML(s.country||"Worldwide")} · ${escapeHTML(s.tags||"Radio")}</small></div><button class="station-play" data-url="${escapeHTML(s.url_resolved||s.url)}" data-name="${escapeHTML(s.name)}">Listen ▶</button></div>`).join(""):'<div class="empty">No stations are available right now.</div>';
    } catch { host.innerHTML='<div class="empty">The radio directory is temporarily unavailable. Please refresh later.</div>'; }
  }

  document.addEventListener("click",e=>{
    const nav=e.target.closest(".nav"); if(nav){showPage(nav.dataset.page);return;}
    const mood=e.target.closest("[data-query]"); if(mood){searchMusic(mood.dataset.query);return;}
    const play=e.target.closest(".play-track"); if(play){const t=[...searchTracks,...homeTracksCache,...store.read("favorites"),...store.read("recent")].find(x=>String(x.trackId)===play.dataset.id);if(t)playTrack(t,searchTracks.length?searchTracks:homeTracksCache);return;}
    const fav=e.target.closest(".favorite-track"); if(fav){const t=[...searchTracks,...homeTracksCache,...store.read("favorites"),...store.read("recent")].find(x=>String(x.trackId)===fav.dataset.id);if(t)toggleFavorite(t);return;}
    const station=e.target.closest(".station-play"); if(station){isRadio=true;activeTrack=null;audio.src=station.dataset.url;audio.play().catch(()=>toast("This station stream could not be played."));$("#playerTitle").textContent=station.dataset.name;$("#playerArtist").textContent="Internet radio";$("#playerArtwork").src="assets/cover-placeholder.svg";$("#playPause").textContent="Ⅱ";}
  });

  $("#searchForm").addEventListener("submit",e=>{e.preventDefault();searchMusic($("#searchInput").value);});
  $("#startDiscover").addEventListener("click",()=>searchMusic("popular music"));
  $("#refreshHome").addEventListener("click",loadHome);
  $("#reloadRadio").addEventListener("click",loadRadio);
  $("#playPause").addEventListener("click",()=>{if(!audio.src)return;if(audio.paused)audio.play();else audio.pause();});
  $("#previousTrack").addEventListener("click",()=>stepQueue(-1));
  $("#nextTrack").addEventListener("click",()=>stepQueue(1));
  function stepQueue(direction){if(isRadio||!queue.length)return;queueIndex=(queueIndex+direction+queue.length)%queue.length;playTrack(queue[queueIndex],queue);}
  audio.addEventListener("play",()=>$("#playPause").textContent="Ⅱ");
  audio.addEventListener("pause",()=>$("#playPause").textContent="▶");
  audio.addEventListener("timeupdate",()=>{if(!Number.isFinite(audio.duration))return;$("#progress").value=audio.currentTime/audio.duration*100;$("#elapsed").textContent=formatTime(audio.currentTime);$("#total").textContent=formatTime(audio.duration);});
  $("#progress").addEventListener("input",()=>{if(Number.isFinite(audio.duration))audio.currentTime=Number($("#progress").value)/100*audio.duration;});
  $("#volume").addEventListener("input",()=>audio.volume=Number($("#volume").value));
  audio.volume=.8; audio.addEventListener("ended",()=>stepQueue(1));
  // PWA installation: supported browsers provide the native install prompt.
  let installPrompt = null;
  const installButton = $("#installApp");
  const isInstalled = () => window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  if (isInstalled()) installButton.hidden = true;
  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    installPrompt = event;
    installButton.hidden = false;
    installButton.textContent = "⇩ Install App";
  });
  window.addEventListener("appinstalled", () => {
    installPrompt = null;
    installButton.hidden = true;
    toast("MeloVerse has been installed!");
  });
  installButton.textContent = "⇩ Install MeloVerse";
  installButton.addEventListener("click", async () => {
    if (isInstalled()) {
      toast("MeloVerse is already installed on this device.");
      return;
    }
    // Use the browser's native install sheet whenever that browser exposes it.
    if (installPrompt) {
      installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") toast("MeloVerse installation started.");
      installPrompt = null;
      return;
    }

    // Some browsers (notably iOS browsers) do not expose a web install prompt.
    // A website cannot silently install itself or bypass the operating system.
    const ua = navigator.userAgent || "";
    const isIOS = /iPhone|iPad|iPod/i.test(ua) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const isSamsung = /SamsungBrowser/i.test(ua);
    const isFirefox = /Firefox/i.test(ua);
    const isEdge = /Edg/i.test(ua);
    const isSafari = /Safari/i.test(ua) && !/Chrome|CriOS|Edg|OPR|SamsungBrowser/i.test(ua);

    let instructions;
    if (isIOS) {
      instructions = "To install MeloVerse on iPhone or iPad:\\n1. Tap the Share button in your browser.\\n2. Choose 'Add to Home Screen'.\\n3. Tap 'Add'.";
    } else if (isSamsung) {
      instructions = "Your browser has not provided its one-tap install prompt. Open the browser menu and choose 'Add page to' or 'Add to Home screen' if available.";
    } else if (isFirefox) {
      instructions = "Firefox has not provided a one-tap install prompt for this site. Open the browser menu and look for 'Install' or 'Add to Home screen'. If it is not offered, use a browser that supports PWA installation.";
    } else if (isEdge) {
      instructions = "Open the Edge menu and look for 'Apps' > 'Install this site as an app'.";
    } else if (isSafari) {
      instructions = "Open the Share menu and choose 'Add to Dock' (Mac) or 'Add to Home Screen' (iPhone/iPad).";
    } else {
      instructions = "This browser has not made its install feature available to this website. Open its menu and look for 'Install app' or 'Add to Home screen'. If no option appears, that browser or its current settings do not support installing this PWA.";
    }
    window.alert(instructions + "\\n\\nNote: MeloVerse cannot force-install an app from a website. Your browser and device must approve the installation.");
  });
  if("serviceWorker" in navigator && location.protocol!=="file:") window.addEventListener("load",()=>navigator.serviceWorker.register("./service-worker.js").catch(()=>{}));
  loadHome();
})();