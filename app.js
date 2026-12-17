(() => {
  "use strict";
  const cfg=window.MELOVERSE_CONFIG, $=s=>document.querySelector(s), audio=$("#audio");
  let searchTracks=[],queue=[],queueIndex=0,isRadio=false,homeTracksCache=[];
  const store={
    read(k){try{return JSON.parse(localStorage.getItem("meloverse_"+k)||"[]")}catch{return[]}},
    write(k,v){localStorage.setItem("meloverse_"+k,JSON.stringify(v))}
  };
  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const toast=m=>{const e=$("#toast");e.textContent=m;e.classList.add("show");setTimeout(()=>e.classList.remove("show"),2500)};
  const time=s=>Number.isFinite(s)?Math.floor(s/60)+":"+String(Math.floor(s%60)).padStart(2,"0"):"0:00";
  async function audius(path,params={}){
    const url=new URL(cfg.audiusBaseUrl+path);
    Object.entries(params).forEach(([k,v])=>{if(v!==undefined&&v!==null&&v!=="")url.searchParams.set(k,String(v))});
    const res=await fetch(url,{headers:{"x-api-key":cfg.audiusApiKey,"Accept":"application/json"}});
    if(!res.ok)throw new Error("Audius request failed ("+res.status+")");
    const json=await res.json();return json.data??[];
  }
  function normalize(t){
    const art=t.artwork||{};
    return {trackId:String(t.track_id??t.id),trackName:t.title||"Untitled",artistName:t.user?.name||t.artist_name||"Unknown artist",
      artworkUrl100:art["480x480"]||art["150x150"]||art["1000x1000"]||"assets/cover-placeholder.svg",
      duration:Number(t.duration)||0,audius:true,permalink:t.permalink||""};
  }
  function renderTracks(items,target){
    const host=$(target);if(!items.length){host.innerHTML='<div class="empty">No music found. Try another search.</div>';return}
    const favs=store.read("favorites");
    host.innerHTML=items.map(t=>{const id=String(t.trackId);return `<article class="track-card">
      <img class="track-art" src="${esc(t.artworkUrl100)}" alt="" loading="lazy">
      <div class="track-name" title="${esc(t.trackName)}">${esc(t.trackName)}</div>
      <div class="track-artist">${esc(t.artistName)}</div>
      <div class="track-actions"><button class="small-button play-track" data-id="${esc(id)}" aria-label="Play">▶</button>
      <button class="small-button favorite-track" data-id="${esc(id)}" aria-label="Toggle favourite">${favs.some(x=>String(x.trackId)===id)?"♥":"♡"}</button></div></article>`}).join("");
  }
  function renderArtists(users){
    const host=$("#artistResults");if(!host)return;
    host.innerHTML=users.length?'<div class="artist-heading">ARTISTS</div>'+users.map(u=>{
      const pic=u.profile_picture?.["150x150"]||u.profile_picture?.["480x480"]||"assets/cover-placeholder.svg";
      return `<button class="artist-chip" data-artist="${esc(u.name||u.handle||"")}" title="Search tracks by this artist"><img src="${esc(pic)}" alt=""><span>${esc(u.name||u.handle||"Artist")}</span><small>@${esc(u.handle||"")}</small></button>`
    }).join(""):"";
  }
  function showPage(name){
    ["home","discover","radio","favorites","recent"].forEach(p=>$("#"+p+"Page").classList.toggle("hidden",p!==name));
    document.querySelectorAll(".nav").forEach(b=>b.classList.toggle("active",b.dataset.page===name));
    const titles={home:"Your Music. Your Universe.",discover:"Discover your next favourite.",radio:"Tune into the world.",favorites:"Your saved soundtrack.",recent:"Pick up where you left off."};
    $("#pageTitle").textContent=titles[name]||"MeloVerse";
    if(name==="favorites")renderTracks(store.read("favorites"),"#favoriteTracks");
    if(name==="recent")renderTracks(store.read("recent"),"#recentTracks");
    if(name==="radio")loadRadio();
  }
  async function searchMusic(term){
    if(!term.trim())return;showPage("discover");$("#discoverHeading").textContent="Search: "+term;
    $("#searchStatus").textContent="Searching Audius…";$("#searchTracks").innerHTML="";$("#artistResults").innerHTML="";
    try{
      let tracks=[];
      let users=[];
      try {
        tracks=await audius("/tracks/search",{query:term,limit:cfg.musicSearchLimit,sort_method:"relevant"});
      } catch (err) {
        console.warn("Audius track search failed; trying the public catalogue fallback.",err);
      }
      try { users=await audius("/users/search",{query:term,limit:6,sort_method:"relevant"}); } catch {}
      searchTracks=tracks.map(normalize);
      if(!searchTracks.length){
        // Audius does not carry every mainstream release. Use iTunes metadata/previews
        // as a clearly-labeled fallback so searches for artists absent from Audius aren't blank.
        const fallbackUrl=new URL("https://itunes.apple.com/search");
        fallbackUrl.search=new URLSearchParams({term,entity:"song",limit:"20"});
        const fallbackResponse=await fetch(fallbackUrl);
        if(fallbackResponse.ok){
          const fallbackData=await fallbackResponse.json();
          searchTracks=(fallbackData.results||[]).map(t=>({
            trackId:"itunes-"+t.trackId,trackName:t.trackName,artistName:t.artistName,
            artworkUrl100:t.artworkUrl100||"assets/cover-placeholder.svg",
            previewUrl:t.previewUrl||"",collectionName:t.collectionName||"",audius:false
          }));
        }
      }
      queue=searchTracks;renderArtists(users);
      $("#searchStatus").textContent=tracks.length
        ? searchTracks.length+" tracks found. Audius streaming is available for Audius tracks."
        : searchTracks.length
          ? "No matching Audius uploads were found. Showing Apple Music catalogue previews instead."
          : "No tracks found in either catalogue. Try another search.";
      renderTracks(searchTracks,"#searchTracks");
    }catch(err){$("#searchStatus").textContent="Audius could not be reached. Check your connection and try again.";$("#searchTracks").innerHTML='<div class="empty">Music search is temporarily unavailable.</div>';console.error(err)}
  }
  async function playTrack(track,list=queue){
    if(!track)return;
    isRadio=false;queue=list;queueIndex=Math.max(0,queue.findIndex(t=>String(t.trackId)===String(track.trackId)));
    $("#playerTitle").textContent=track.trackName;$("#playerArtist").textContent=track.artistName;
    $("#playerArtwork").src=track.artworkUrl100||"assets/cover-placeholder.svg";$("#playPause").textContent="Ⅱ";
    try{
      if(!track.audius){
        if(!track.previewUrl)throw new Error("No preview available");
        audio.src=track.previewUrl;
        await audio.play();
        toast("Playing an Apple Music preview.");
      } else {
        toast("Connecting to Audius…");
        const url=new URL(cfg.audiusBaseUrl+"/tracks/"+encodeURIComponent(track.trackId)+"/stream");
        const response=await fetch(url,{headers:{"x-api-key":cfg.audiusApiKey},redirect:"follow"});
        if(!response.ok)throw new Error("Stream unavailable ("+response.status+")");
        audio.src=response.url;await audio.play();
      }
      const recent=store.read("recent").filter(t=>String(t.trackId)!==String(track.trackId));
      store.write("recent",[track,...recent].slice(0,30));
    }catch(err){toast("This track could not be streamed right now.");console.error(err)}
  }
  function toggleFavorite(track){
    let favs=store.read("favorites");const exists=favs.some(t=>String(t.trackId)===String(track.trackId));
    favs=exists?favs.filter(t=>String(t.trackId)!==String(track.trackId)):[track,...favs];
    store.write("favorites",favs);renderTracks(favs,"#favoriteTracks");renderTracks(searchTracks,"#searchTracks");renderTracks(homeTracksCache,"#homeTracks");
    toast(exists?"Removed from favourites":"Added to favourites");
  }
  async function loadHome(){
    try{const tracks=await audius("/tracks/trending",{limit:cfg.homeTrendingLimit,time:"week"});homeTracksCache=tracks.map(normalize);queue=homeTracksCache;renderTracks(homeTracksCache,"#homeTracks")}
    catch(err){$("#homeTracks").innerHTML='<div class="empty">Audius recommendations are temporarily unavailable.</div>';console.error(err)}
  }
  async function loadRadio(){
    const host=$("#radioList");host.innerHTML='<div class="empty">Loading radio stations…</div>';
    try{const url=new URL(cfg.radioDirectoryEndpoint);url.search=new URLSearchParams({limit:String(cfg.radioLimit),order:"clickcount",reverse:"true",hidebroken:"true"});
      const res=await fetch(url);if(!res.ok)throw new Error();const stations=await res.json();
      host.innerHTML=stations.length?stations.map(s=>`<div class="radio-row"><div><strong>${esc(s.name)}</strong><small>${esc(s.country||"Worldwide")} · ${esc(s.tags||"Radio")}</small></div><button class="station-play" data-url="${esc(s.url_resolved||s.url)}" data-name="${esc(s.name)}">Listen ▶</button></div>`).join(""):'<div class="empty">No stations are available right now.</div>'
    }catch{host.innerHTML='<div class="empty">The radio directory is temporarily unavailable.</div>'}
  }
  document.addEventListener("click",e=>{
    const nav=e.target.closest(".nav");if(nav){showPage(nav.dataset.page);return}
    const mood=e.target.closest("[data-query]");if(mood){searchMusic(mood.dataset.query);return}
    const artist=e.target.closest("[data-artist]");if(artist){searchMusic(artist.dataset.artist);return}
    const play=e.target.closest(".play-track");if(play){const t=[...searchTracks,...homeTracksCache,...store.read("favorites"),...store.read("recent")].find(x=>String(x.trackId)===play.dataset.id);if(t)playTrack(t,searchTracks.length?searchTracks:homeTracksCache);return}
    const fav=e.target.closest(".favorite-track");if(fav){const t=[...searchTracks,...homeTracksCache,...store.read("favorites"),...store.read("recent")].find(x=>String(x.trackId)===fav.dataset.id);if(t)toggleFavorite(t);return}
    const station=e.target.closest(".station-play");if(station){isRadio=true;audio.src=station.dataset.url;audio.play().catch(()=>toast("This station stream could not be played."));$("#playerTitle").textContent=station.dataset.name;$("#playerArtist").textContent="Internet radio";$("#playerArtwork").src="assets/cover-placeholder.svg";$("#playPause").textContent="Ⅱ"}
  });
  $("#searchForm").addEventListener("submit",e=>{e.preventDefault();searchMusic($("#searchInput").value)});
  $("#startDiscover").addEventListener("click",()=>searchMusic("popular music"));
  $("#refreshHome").addEventListener("click",loadHome);$("#reloadRadio").addEventListener("click",loadRadio);
  $("#playPause").addEventListener("click",()=>{if(audio.src){if(audio.paused)audio.play();else audio.pause()}});
  $("#previousTrack").addEventListener("click",()=>stepQueue(-1));$("#nextTrack").addEventListener("click",()=>stepQueue(1));
  function stepQueue(d){if(isRadio||!queue.length)return;queueIndex=(queueIndex+d+queue.length)%queue.length;playTrack(queue[queueIndex],queue)}
  audio.addEventListener("play",()=>$("#playPause").textContent="Ⅱ");audio.addEventListener("pause",()=>$("#playPause").textContent="▶");
  audio.addEventListener("timeupdate",()=>{if(Number.isFinite(audio.duration)){$("#progress").value=audio.currentTime/audio.duration*100;$("#elapsed").textContent=time(audio.currentTime);$("#total").textContent=time(audio.duration)}});
  $("#progress").addEventListener("input",()=>{if(Number.isFinite(audio.duration))audio.currentTime=Number($("#progress").value)/100*audio.duration});
  $("#volume").addEventListener("input",()=>audio.volume=Number($("#volume").value));audio.volume=.8;audio.addEventListener("ended",()=>stepQueue(1));
  // Native PWA installation prompt (where supported by the browser).
  let installPrompt=null;const installButton=$("#installApp");
  const isInstalled=()=>matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;
  if(isInstalled())installButton.hidden=true;
  addEventListener("beforeinstallprompt",e=>{e.preventDefault();installPrompt=e;installButton.hidden=false;installButton.textContent="⇩ Install App"});
  addEventListener("appinstalled",()=>{installPrompt=null;installButton.hidden=true;toast("MeloVerse has been installed!")});
  installButton.addEventListener("click",async()=>{if(isInstalled()){toast("MeloVerse is already installed.");return}
    if(!installPrompt){toast("This browser has not made one-tap installation available.");return}
    const p=installPrompt;installPrompt=null;await p.prompt();const choice=await p.userChoice;
    toast(choice.outcome==="accepted"?"MeloVerse installation started.":"Installation cancelled.")});
  if("serviceWorker"in navigator&&location.protocol!=="file:")addEventListener("load",()=>navigator.serviceWorker.register("./service-worker.js").catch(()=>{}));
  loadHome();
})();
