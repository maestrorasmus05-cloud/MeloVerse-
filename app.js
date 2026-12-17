(() => {
  "use strict";
  const cfg=window.MELOVERSE_CONFIG,$=s=>document.querySelector(s);
  let searchVideos=[],homeVideos=[],queue=[],queueIndex=0,isRadio=false;
  const store={
    read(k){try{return JSON.parse(localStorage.getItem("meloverse_"+k)||"[]")}catch{return[]}},
    write(k,v){localStorage.setItem("meloverse_"+k,JSON.stringify(v))}
  };
  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const toast=m=>{const e=$("#toast");e.textContent=m;e.classList.add("show");setTimeout(()=>e.classList.remove("show"),2800)};
  const fmt=v=>{const n=Number(v)||0;return Math.floor(n/60)+":"+String(n%60).padStart(2,"0")};
  function showPage(name){
    ["home","discover","radio","favorites","recent"].forEach(p=>$("#"+p+"Page").classList.toggle("hidden",p!==name));
    document.querySelectorAll(".nav").forEach(b=>b.classList.toggle("active",b.dataset.page===name));
    const titles={home:"Your Music. Your Universe.",discover:"Discover real music.",radio:"Tune into the world.",favorites:"Your saved soundtrack.",recent:"Pick up where you left off."};
    $("#pageTitle").textContent=titles[name]||"MeloVerse";
    if(name==="favorites")renderVideos(store.read("favorites"),"#favoriteTracks");
    if(name==="recent")renderVideos(store.read("recent"),"#recentTracks");
    if(name==="radio")loadRadio();
  }
  function renderVideos(items,target){
    const host=$(target);
    if(!items.length){host.innerHTML='<div class="empty">No videos to show yet. Search for an artist or song.</div>';return}
    const favs=store.read("favorites");
    host.innerHTML=items.map(v=>`<article class="track-card video-card">
      <button class="video-thumb play-youtube" data-id="${esc(v.videoId)}" aria-label="Play ${esc(v.title)}"><img class="track-art" src="${esc(v.thumbnail)}" alt="" loading="lazy"><span class="video-play-icon">▶</span></button>
      <div class="track-name" title="${esc(v.title)}">${esc(v.title)}</div><div class="track-artist">${esc(v.channelTitle)}</div>
      <div class="track-actions"><button class="small-button play-youtube" data-id="${esc(v.videoId)}" aria-label="Play">▶</button><button class="small-button favorite-video" data-id="${esc(v.videoId)}" aria-label="Toggle favourite">${favs.some(x=>x.videoId===v.videoId)?"♥":"♡"}</button></div>
    </article>`).join("");
  }
  async function youtubeSearch(term){
    if(!cfg.youtubeApiKey){throw new Error("MISSING_API_KEY")}
    const url=new URL(cfg.youtubeApiEndpoint);
    url.search=new URLSearchParams({part:"snippet",q:term+" music",type:"video",videoEmbeddable:"true",maxResults:String(cfg.youtubeMaxResults),order:"relevance",regionCode:cfg.youtubeRegion||"UG",key:cfg.youtubeApiKey});
    const res=await fetch(url);
    if(!res.ok){let reason="YouTube search failed ("+res.status+")";try{const j=await res.json();reason=j.error?.message||reason}catch{}throw new Error(reason)}
    const data=await res.json();
    return (data.items||[]).filter(x=>x.id?.videoId).map(x=>({
      videoId:x.id.videoId,title:x.snippet.title,channelTitle:x.snippet.channelTitle,
      thumbnail:x.snippet.thumbnails?.high?.url||x.snippet.thumbnails?.medium?.url||x.snippet.thumbnails?.default?.url||"assets/cover-placeholder.svg",
      publishedAt:x.snippet.publishedAt,source:"youtube"
    }));
  }
  async function searchMusic(term){
    if(!term.trim())return;
    showPage("discover");$("#discoverHeading").textContent="Search: "+term;
    $("#searchStatus").textContent="Searching YouTube for music videos…";$("#searchTracks").innerHTML="";
    try{
      searchVideos=await youtubeSearch(term);queue=searchVideos;
      $("#searchStatus").textContent=searchVideos.length?searchVideos.length+" YouTube music videos found. Choose a result to play.":"No embeddable music videos found. Try another search.";
      renderVideos(searchVideos,"#searchTracks");
    }catch(err){
      if(err.message==="MISSING_API_KEY"){
        $("#searchStatus").textContent="YouTube search is ready, but it needs your free YouTube Data API key. Add it to config.js after enabling YouTube Data API v3 in Google Cloud.";
      }else{
        $("#searchStatus").textContent=err.message+" Check the API key, YouTube Data API v3 and its quota.";
      }
      $("#searchTracks").innerHTML='<div class="empty">YouTube search is not connected yet. No fake or substitute results are being displayed.</div>';
      console.error(err);
    }
  }
  function playVideo(video,list=queue){
    if(!video)return;
    isRadio=false;queue=list;queueIndex=Math.max(0,queue.findIndex(x=>x.videoId===video.videoId));
    $("#playerTitle").textContent=video.title;$("#playerArtist").textContent=video.channelTitle;
    $("#playerArtwork").src=video.thumbnail;$("#playPause").textContent="Ⅱ";
    $("#videoModalTitle").textContent=video.title+" — "+video.channelTitle;
    $("#youtubeFrame").src="https://www.youtube-nocookie.com/embed/"+encodeURIComponent(video.videoId)+"?autoplay=1&playsinline=1&rel=0";
    $("#videoModal").classList.remove("hidden");
    const recent=store.read("recent").filter(x=>x.videoId!==video.videoId);
    store.write("recent",[video,...recent].slice(0,40));
  }
  function closeVideo(){ $("#youtubeFrame").src="about:blank";$("#videoModal").classList.add("hidden");$("#playPause").textContent="▶"; }
  function toggleFavorite(video){
    let favs=store.read("favorites");const exists=favs.some(x=>x.videoId===video.videoId);
    favs=exists?favs.filter(x=>x.videoId!==video.videoId):[video,...favs];
    store.write("favorites",favs);renderVideos(favs,"#favoriteTracks");renderVideos(searchVideos,"#searchTracks");renderVideos(homeVideos,"#homeTracks");
    toast(exists?"Removed from favourites":"Added to favourites");
  }
  async function loadHome(){
    $("#homeTracks").innerHTML='<div class="empty">Search for an artist or song to discover music videos.</div>';
    if(!cfg.youtubeApiKey)return;
    try{homeVideos=await youtubeSearch("Ugandan music official music video");renderVideos(homeVideos,"#homeTracks")}
    catch(e){$("#homeTracks").innerHTML='<div class="empty">YouTube discovery is unavailable. Check the API key and quota.</div>';console.error(e)}
  }
  async function loadRadio(){
    const host=$("#radioList");host.innerHTML='<div class="empty">Loading radio stations…</div>';
    try{const url=new URL(cfg.radioDirectoryEndpoint);url.search=new URLSearchParams({limit:String(cfg.radioLimit),order:"clickcount",reverse:"true",hidebroken:"true"});
      const res=await fetch(url);if(!res.ok)throw new Error();const stations=await res.json();
      host.innerHTML=stations.length?stations.map(s=>`<div class="radio-row"><div><strong>${esc(s.name)}</strong><small>${esc(s.country||"Worldwide")} · ${esc(s.tags||"Radio")}</small></div><button class="station-play" data-url="${esc(s.url_resolved||s.url)}" data-name="${esc(s.name)}">Listen ▶</button></div>`).join(""):'<div class="empty">No stations are available right now.</div>';
    }catch{host.innerHTML='<div class="empty">The radio directory is temporarily unavailable.</div>'}
  }
  document.addEventListener("click",e=>{
    const nav=e.target.closest(".nav");if(nav){showPage(nav.dataset.page);return}
    const mood=e.target.closest("[data-query]");if(mood){searchMusic(mood.dataset.query);return}
    const play=e.target.closest(".play-youtube");if(play){const v=[...searchVideos,...homeVideos,...store.read("favorites"),...store.read("recent")].find(x=>x.videoId===play.dataset.id);if(v)playVideo(v,searchVideos.length?searchVideos:homeVideos);return}
    const fav=e.target.closest(".favorite-video");if(fav){const v=[...searchVideos,...homeVideos,...store.read("favorites"),...store.read("recent")].find(x=>x.videoId===fav.dataset.id);if(v)toggleFavorite(v);return}
    const station=e.target.closest(".station-play");if(station){isRadio=true;closeVideo();const audio=$("#audio");audio.src=station.dataset.url;audio.play().catch(()=>toast("This station stream could not be played."));$("#playerTitle").textContent=station.dataset.name;$("#playerArtist").textContent="Internet radio";$("#playerArtwork").src="assets/cover-placeholder.svg";$("#playPause").textContent="Ⅱ"}
  });
  $("#searchForm").addEventListener("submit",e=>{e.preventDefault();searchMusic($("#searchInput").value)});
  $("#startDiscover").addEventListener("click",()=>searchMusic("Ugandan music"));
  $("#refreshHome").addEventListener("click",loadHome);$("#reloadRadio").addEventListener("click",loadRadio);
  $("#closeVideo").addEventListener("click",closeVideo);
  $("#videoModal").addEventListener("click",e=>{if(e.target.id==="videoModal")closeVideo()});
  $("#playPause").addEventListener("click",()=>{if(isRadio){const a=$("#audio");if(a.paused)a.play();else a.pause()}else if(!$("#videoModal").classList.contains("hidden"))toast("Use the YouTube player controls to pause or resume.")});
  $("#previousTrack").addEventListener("click",()=>stepQueue(-1));$("#nextTrack").addEventListener("click",()=>stepQueue(1));
  function stepQueue(d){if(isRadio||!queue.length)return;queueIndex=(queueIndex+d+queue.length)%queue.length;playVideo(queue[queueIndex],queue)}
  $("#audio").addEventListener("play",()=>$("#playPause").textContent="Ⅱ");$("#audio").addEventListener("pause",()=>$("#playPause").textContent="▶");
  $("#volume").addEventListener("input",()=>$("#audio").volume=Number($("#volume").value));$("#audio").volume=.8;
  // Native PWA installation prompt (supported browsers only).
  let installPrompt=null;const installButton=$("#installApp");
  const isInstalled=()=>matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;
  if(isInstalled())installButton.hidden=true;
  addEventListener("beforeinstallprompt",e=>{e.preventDefault();installPrompt=e;installButton.hidden=false;installButton.textContent="⇩ Install App"});
  addEventListener("appinstalled",()=>{installPrompt=null;installButton.hidden=true;toast("MeloVerse has been installed!")});
  installButton.addEventListener("click",async()=>{if(isInstalled()){toast("MeloVerse is already installed.");return}if(!installPrompt){toast("This browser has not made one-tap installation available.");return}const p=installPrompt;installPrompt=null;await p.prompt();const choice=await p.userChoice;toast(choice.outcome==="accepted"?"MeloVerse installation started.":"Installation cancelled.")});
  if("serviceWorker"in navigator&&location.protocol!=="file:")addEventListener("load",()=>navigator.serviceWorker.register("./service-worker.js").catch(()=>{}));
  loadHome();
})();