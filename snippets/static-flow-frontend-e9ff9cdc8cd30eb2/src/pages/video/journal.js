// Only 'article' is HTML, supplied by the compiled editorial registry or the
// local exporter. All catalog fields go through textContent or DOM properties.
export function mountJournal(root, article, release, csv, source, poster, sheet) {
  const { info, chapters } = JSON.parse(release);
  const template = document.createElement("template");
  template.innerHTML = article;
  const body = template.content.querySelector(".journal");
  const fps = Number(body.dataset.fps);
  const seconds = info.duration_ms / 1000;
  const make = (tag, text = "", cls = "") => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    el.textContent = text;
    return el;
  };
  const clock = (t) => {
    const ms = Math.round(t * 1000);
    const pad = n => String(n).padStart(2, "0");
    return pad(Math.floor(ms / 60000)) + ":" + pad(Math.floor(ms / 1000) % 60) + "." + String(ms % 1000).padStart(3,"0");
  };
  const clip = (label, title, from, to) => {
    const button = make("button",label);
    button.type = "button";
    button.dataset.clip = from + " " + to;
    button.dataset.title = title;
    return button;
  };
  const cover = body.querySelector("[data-cover]");
  if (cover) cover.src = poster;
  const rows = Math.ceil(chapters.length / 4);
  for (const button of body.querySelectorAll("[data-still]")) {
    const index = Number(button.dataset.still) - 1;
    if (!chapters[index]) throw Error("Missing still");
    const shot = make("span", "", "j-still");
    shot.style.backgroundImage = 'url("' + sheet + '")';
    shot.style.backgroundSize = "400% " + (100 * rows) + "%";
    shot.style.backgroundPosition = (100 * (index % 4) / 3) + "% " + (100 * Math.floor(index / 4) / Math.max(1,rows - 1)) + "%";
    button.prepend(shot);
  }
  const cuts = csv.trim().split(/\r?\n/).slice(1).map(line => {
    const [chapter, asset, model, , from, to, start, end] = line.split(",");
    return {chapter:Number(chapter), asset, model, from:from/1000, to:to/1000, start:start/fps, end:end/fps};
  });
  const chart = body.querySelector("[data-edit-chart]");
  const strip = make("div","","j-strip");
  const key = make("p","","j-key");
  const labels = new Map();
  for (const c of cuts) {
    const name = c.model === "seedance_2_6" ? "Seedance 2.6" : c.model === "kling_4_5_preview" ? "Kling 4.5 Preview" : c.model;
    if (!labels.has(name)) labels.set(name, "j-track-" + labels.size % 4);
    const label = clock(c.start) + "　" + chapters[c.chapter-1].title + " · " + c.asset + " · " + name;
    const bar = clip("",label,c.start, c.end);
    bar.title = label;
    bar.setAttribute("aria-label",label);
    bar.className = labels.get(name);
    bar.style.flexGrow = c.end - c.start;
    // The individually labeled cut buttons below are larger keyboard targets.
    bar.tabIndex = -1;
    strip.append(bar);
  }
  for (const [name, cls] of labels) key.append(make("span",name,cls));
  if (chart) chart.append(strip,key);
  for (const part of body.querySelectorAll("[data-scene]")) {
    const n = Number(part.dataset.scene);
    const item = chapters[n-1];
    const end = (chapters[n]?.start_ms ?? info.duration_ms)/1000;
    const watch = part.querySelector("[data-watch]");
    watch.dataset.clip = item.start_ms/1000 + " " + end;
    watch.dataset.title = item.title;
    for (const line of item.lines || []) {
      const btn = clip("", item.title, line.start_ms/1000, Math.min(seconds, line.end_ms/1000 + .45));
      btn.className = "j-speech";
      const ja = make("span",line.ja);
      ja.lang = "ja";
      btn.append(make("time",clock(line.start_ms/1000)),make("span",line.zh),ja);
      part.append(btn);
    }
    const details = make("details","","j-cuts");
    const selected = cuts.filter(c=>c.chapter===n);
    details.append(make("summary",selected.length+" 段剪辑 · 成片与源片入出点"));
    for (const c of selected) {
      const button = clip("", c.asset+" · "+item.title, c.start,c.end);
      button.append(make("span",clock(c.start)+" – "+clock(c.end)),make("span",c.asset+"　"+clock(c.from)+" – "+clock(c.to)));
      details.append(button);
    }
    part.append(details);
  }
  const sums = body.querySelector("[data-checksums]");
  for (const [kind, file] of [["MP4",info.playback],["MOV",info.archive]]) {
    if (sums && file) sums.append(make("p", kind+" · "+file.bytes.toLocaleString("en-US")+" 字节"),make("code",file.sha256));
  }

  const dialog = make("dialog","","j-player");
  dialog.setAttribute("aria-label","片段播放");
  const video = make("video");
  video.controls = true;
  video.playsInline = true;
  video.preload = "none";
  const heading = make("strong");
  const close = make("button","关闭　×");
  const replay = make("button","重播片段");
  const more = make("button","继续看全片");
  const head = make("header");
  const foot = make("footer");
  const range = make("time");
  const message = make("p");
  message.setAttribute("role","status");
  head.append(heading,close);
  foot.append(range,replay,more);
  dialog.append(head,video,foot,message);
  body.append(dialog);
  let begin=0, end=seconds, stop=seconds, frame=0;
  function tick(){
    if(video.paused || !dialog.open) return;
    if(video.currentTime >= stop){
      video.pause();
      return;
    }
    frame=requestAnimationFrame(tick);
  }
  function play(time, limit){
    stop = limit;
    message.textContent = "";
    if(!video.hasAttribute("src")) video.src=source;
    video.currentTime = time;
    video.play().catch((error)=>{
      if(dialog.open && error.name !== "AbortError" && !message.textContent)
        message.textContent = "请使用播放器的播放按钮继续。";
    });
  }
  video.addEventListener("play",()=>{
    if(video.currentTime>=stop-.02) stop=seconds;
    cancelAnimationFrame(frame);
    tick();
  });
  video.addEventListener("error",()=>{
    message.textContent="无法加载影片。离线阅读时，请让本页和发布版 MP4 保持在同一个文件夹。";
  });
  close.onclick=()=>dialog.close();
  dialog.onclose=()=>{video.pause();cancelAnimationFrame(frame);};
  replay.onclick=()=>play(begin,end);
  more.onclick=()=>play(video.currentTime>=seconds-.02 ? 0 : video.currentTime,seconds);
  body.addEventListener("click",e=>{
    const link=e.target.closest(".j-index a");
    if(link) {
      const dest=body.querySelector(link.hash);
      if(dest) { e.preventDefault(); dest.scrollIntoView({block:"start"}); }
      return;
    }
    const button=e.target.closest("button[data-clip]");
    if(!button) return;
    [begin,end]=button.dataset.clip.split(" ").map(Number);
    heading.textContent=button.dataset.title;
    range.textContent=clock(begin)+" – "+clock(end);
    more.hidden=begin===0 && end===seconds;
    dialog.showModal();
    play(begin,end);
  });
  root.replaceChildren(body);
}
