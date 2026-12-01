(()=>{
 'use strict';
 const $=id=>document.getElementById(id),M=DroneSoloModel,STORE='toilet-solo-v1',SETTINGS='toilet-solo-settings-v1';
 const items=['Hammastahna','Saippua','Deodorantti','Kampa','Lääkkeet','Alushousut'];
 const foundLines=['Hymy pelastettu.','Puhdas löytö.','Helpotus myös muille.','Viimeinen silaus. Ainakin hiuksiin.','Löytyivät. Otetaan ohjeen mukaan.','Nyt voi jo harkita lähtemistä.'];
 const levels=['easy','normal','challenging','expert'];
 const levelDescriptions={easy:'Rauhallinen aloitus Laten kylppärissä.',normal:'Monipuolisia vinkkejä ja vertailuja.',challenging:'Vaativampia vinkkiyhdistelmiä.',expert:'Enemmän päättelyä ja tarkkoja etäisyysvertailuja.'};
 const coord=id=>String.fromCharCode(65+id%12)+(Math.floor(id/12)+1);
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const portalArt='<g fill="none" stroke="#7546a0" stroke-width="2.5"><ellipse rx="10" ry="15"/><ellipse rx="6" ry="10"/></g><path fill="#7546a0" d="M12 7L20 0 12-7V-2H6V2H12ZM-12-7L-20 0-12 7V2H-6V-2H-12Z"/>';
 const droneArt='<g fill="#d42b35" stroke="#fff" stroke-width="3" paint-order="stroke"><path d="M-24-20C-24-50 26-51 26-21C26-7 14 0 7 6C3 10 3 14 3 21H-10C-10 8-8 1 1-6C8-11 13-15 13-22C13-35-11-35-11-20Z"/><circle cx="-3.5" cy="35" r="8"/></g>';
 const droneIcon=`<svg viewBox="-52 -52 104 104" aria-hidden="true">${droneArt}</svg>`;
 const wrongAnswerText='Ei siinä. Latekin tarkisti.';
 const correctArt='<path d="M-29 0L-9 22L31-25" fill="none" stroke="#fff" stroke-width="17" stroke-linecap="round" stroke-linejoin="round"/><path d="M-29 0L-9 22L31-25" fill="none" stroke="#228345" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>';
 const wrongArt='<path d="M-23-23L23 23M23-23L-23 23" fill="none" stroke="#fff" stroke-width="17" stroke-linecap="round"/><path d="M-23-23L23 23M23-23L-23 23" fill="none" stroke="#d42b35" stroke-width="10" stroke-linecap="round"/>';
 let reports=[],state=null,filter='easy',worker=null,generationToken=0,generationTimeout=null,asking=false,focusCell=0;
 let settings={patterns:true};
 try{settings.patterns=JSON.parse(localStorage.getItem(SETTINGS))?.patterns!==false;}catch{}
 const header=document.querySelector('.app-header'),headerHome=document.createComment('desktop header');header.before(headerHome);
 const patternsLabel=document.querySelector('.map-toolbar label'),patternsHome=document.createComment('desktop patterns');patternsLabel.before(patternsHome);
 function arrangeTabletHeader(){
  const tablet=matchMedia('(pointer:coarse) and (min-width:900px)').matches;
  document.body.classList.toggle('tablet-layout',tablet);
  if(tablet){document.querySelector('.map-panel').prepend(header);header.querySelector('.header-actions').append(patternsLabel);}
  else{headerHome.after(header);patternsHome.after(patternsLabel);}
 }
 function fitViewport(){document.documentElement.style.setProperty('--visible-height',`${Math.floor(Math.min(innerHeight,window.visualViewport?.height||innerHeight))}px`);arrangeTabletHeader();}
 addEventListener('resize',fitViewport);window.visualViewport?.addEventListener('resize',fitViewport);fitViewport();
 const task=()=>state.card.tasks[state.index],search=()=>state.searches[state.index];
 const label=card=>card.reportId?`V${card.reportId}`:'Arvottu vinkkisarja';
 const kind=t=>t.kind==='disappearance'?'Sähkökatko':t.kind==='skull'?'Muistikatko':'Vinkit';
 function save(){try{localStorage.setItem(STORE,JSON.stringify(state));}catch{}}
 function saveSettings(){try{localStorage.setItem(SETTINGS,JSON.stringify(settings));}catch{}}
 function updateURL(){
  const url=new URL(location.href);url.search='';
  if(state.card.reportId)url.searchParams.set('vinkit',state.card.reportId);
  else{url.searchParams.set('siemen',state.card.seed);url.searchParams.set('taso',state.card.level);}
  history.replaceState(null,'',url);
 }
 function activate(el,callback){el.addEventListener('click',event=>{event.stopPropagation();callback(event);});el.addEventListener('keydown',event=>{if(event.key===' '||event.key==='Enter'){event.preventDefault();event.stopPropagation();callback(event);}});}
 function polygon(x,y,r=32){return Array.from({length:6},(_,i)=>{const a=(-90+i*60)*Math.PI/180;return `${x+r*Math.cos(a)},${y+r*Math.sin(a)}`;}).join(' ');}
 function drawMap(){
  const card=state.card,s=search(),t=task(),blocks=new Set(card.blocks),portals=card.portals||[],overlays=[];
  const target=s.phase==='ended'?t.target:s.selected;
  const available=Game.cells.filter(c=>!blocks.has(c.id)&&!portals.includes(c.id));
  if(!available.some(c=>c.id===focusCell))focusCell=available[0].id;
  const cells=Game.cells.map(c=>{
   const x=12+Math.sqrt(3)*32/2+c.c*Math.sqrt(3)*32+(c.r%2)*Math.sqrt(3)*16,y=44+c.r*48;
   const points=polygon(x,y),m=card.landmarks.find(m=>m.id===c.id),blocked=blocks.has(c.id),portal=portals.includes(c.id);
   const labelText=`${coord(c.id)}, ${Game.terrains[card.terrain[c.id]]}${m?', '+Game.markerName(m.s,m.color):''}${blocked?', lentokieltoalue':portal?', tunnelin suuaukko':''}`;
   const interactive=!blocked&&!portal;
   if(c.id===target){
    const answerStatus=s.outcome==='solved'?'correct':s.phase==='running'&&s.feedback===wrongAnswerText?'wrong':'pending';
    const answerArt=answerStatus==='correct'?correctArt:answerStatus==='wrong'?wrongArt:droneArt;
    overlays.push(`<polygon class="highlight ${answerStatus==='correct'?'found':''} ${answerStatus==='wrong'?'rejected':''}" points="${points}"/><g class="drone-on-map" data-answer-status="${answerStatus}" transform="translate(${x},${y-2}) scale(.47)">${answerArt}</g>`);
   }
   if(c.id===s.marker)overlays.push(`<circle class="marker-highlight" cx="${x}" cy="${y-2}" r="24"/>`);
   return `<g class="${interactive?'cell-button':''}" data-cell="${c.id}" ${interactive?`role="button" tabindex="${c.id===focusCell?0:-1}" aria-label="${esc(labelText)}"`:`role="img" aria-label="${esc(labelText)}" aria-disabled="true"`}>
    <polygon class="cell-shape" points="${points}" fill="${Game.colors[card.terrain[c.id]]}"/>
    
    ${m?`<g class="map-marker ${c.id===s.marker?'muted':''}" data-marker="${m.id}" transform="translate(${x},${y-6})">${Game.markerShape(m.s,m.color)}</g>`:''}
    ${blocked?`<g class="map-block" transform="translate(${x-21},${y-10})"><rect width="42" height="21" rx="3" fill="url(#no-fly)" stroke="#203f38" stroke-width="1.2"/></g>`:''}
    ${portal?`<g class="map-portal" transform="translate(${x},${y-6})"><circle r="23" fill="white" fill-opacity=".94"/>${portalArt}</g>`:''}
    <text class="cell-label" x="${x}" y="${y+25}" text-anchor="middle" font-size="11" font-weight="650" fill="#263c37">${coord(c.id)}</text></g>`;
  }).join('');
  const clip=Game.cells.map(c=>{const x=12+Math.sqrt(3)*16+c.c*Math.sqrt(3)*32+(c.r%2)*Math.sqrt(3)*16;return `<polygon points="${polygon(x,44+c.r*48)}"/>`;}).join('');
  const ground=Game.cells.map(c=>{const x=12+Math.sqrt(3)*16+c.c*Math.sqrt(3)*32+(c.r%2)*Math.sqrt(3)*16;return `<polygon points="${polygon(x,44+c.r*48)}" fill="${Game.colors[card.terrain[c.id]]}"/>`;}).join('');
  // Place fixture crops separately: shifts affect the artwork, never cells or hits.
  // Source image is 1479 x 1063, rendered at half scale in board coordinates.
  const fixtureMoves=[
   {key:'bath',x:70,y:60,w:390,h:235,dx:Math.sqrt(3)*32,dy:0},
   {key:'wc',x:85,y:455,w:155,h:255,dx:Math.sqrt(3)*16,dy:0},
   {key:'wardrobe',x:440,y:585,w:195,h:400,dx:-22,dy:0},
   {key:'ceiling',x:540,y:455,w:120,h:90,dx:-53,dy:0},
   {key:'shower',x:790,y:75,w:190,h:270,dx:0,dy:0}
  ];
  const fixtureImage='<image href="./assets/laten-kalusteet.png" width="1479" height="1063"/>';
  const holes=fixtureMoves.map(f=>`<rect x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}" fill="black"/>`).join('');
  const moved=fixtureMoves.map(f=>{
   if(f.key==='shower'){
    const cellCenter=(c,r)=>({x:12+Math.sqrt(3)*16+c*Math.sqrt(3)*32+(r%2)*Math.sqrt(3)*16,y:44+r*48});
    const tap=cellCenter(6,3),h2=cellCenter(7,1),head={x:h2.x,y:h2.y-32};
    const sx=(2*(head.x-tap.x))/(907-839),sy=(2*(tap.y-head.y))/(320-145);
    const x=2*(tap.x+12.8)+(f.x-839)*sx,y=2*(tap.y+11)+(f.y-320)*sy;
    return `<svg data-fixture="shower" data-tap-cell="G4" data-head-cells="H2-top" x="${x}" y="${y}" width="${f.w*sx}" height="${f.h*sy}" viewBox="${f.x} ${f.y} ${f.w} ${f.h}" preserveAspectRatio="none" overflow="hidden">${fixtureImage}</svg>`;
   }
   return `<svg data-fixture="${f.key}" x="${f.x+f.dx}" y="${f.y+f.dy}" width="${f.w}" height="${f.h}" viewBox="${f.x} ${f.y} ${f.w} ${f.h}" overflow="hidden">${fixtureImage}</svg>`;
  }).join('');
  const backdrop=`<g class="bathroom-art" clip-path="url(#bathroom-clip)" pointer-events="none"><g transform="translate(-12.8 -11) scale(.5)" opacity=".47"><defs><mask id="fixture-cutouts" maskUnits="userSpaceOnUse" x="0" y="0" width="1479" height="1063"><rect width="1479" height="1063" fill="white"/>${holes}</mask></defs><g mask="url(#fixture-cutouts)">${fixtureImage}</g>${moved}</g></g>`;
  const headers=Array.from({length:12},(_,i)=>`<text x="${53.5+i*Math.sqrt(3)*32}" y="7" text-anchor="middle" class="axis-label">${String.fromCharCode(65+i)}</text>`).join('')+Array.from({length:10},(_,i)=>`<text x="2" y="${48+i*48}" class="axis-label">${i+1}</text>`).join('');
  $('board').innerHTML='<defs><clipPath id="bathroom-clip">'+clip+'</clipPath><pattern id="no-fly" width="13" height="13" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="13" height="13" fill="#ed9d31"/><rect width="6" height="13" fill="#203f38"/></pattern></defs>'+headers+ground+backdrop+cells+`<g class="cell-overlay" aria-hidden="true">${overlays.join('')}</g>`;
  $('board').classList.toggle('patterns-off',!settings.patterns);
  $('board').querySelectorAll('.cell-button').forEach(el=>{
   activate(el,event=>{const id=Number(el.dataset.cell);focusCell=id;selectCell(id);if(event.type==='keydown')$('board').querySelector(`[data-cell="${id}"]`)?.focus();});
   el.addEventListener('keydown',event=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;
    event.preventDefault();const current=Game.cells[Number(el.dataset.cell)];
    const choices=available.filter(c=>event.key==='ArrowLeft'?c.r===current.r&&c.c<current.c:event.key==='ArrowRight'?c.r===current.r&&c.c>current.c:event.key==='ArrowUp'?c.r<current.r:c.r>current.r);
    choices.sort((a,b)=>Game.distances[current.id][a.id]-Game.distances[current.id][b.id]||Math.abs(current.c-a.c)-Math.abs(current.c-b.c));
    if(choices[0]){el.setAttribute('tabindex','-1');focusCell=choices[0].id;const next=$('board').querySelector(`[data-cell="${focusCell}"]`);next.setAttribute('tabindex','0');next.focus();}
   });
  });
 }
 function drawMessages(){
  const s=search(),t=task();
  if(s.phase==='ready'){
   $('messages').innerHTML=`<div class="start-placeholder">${droneIcon}<p>Kaikki oli äsken tässä.</p><p>Aloita etsintä nähdäksesi Liisan vinkit.</p></div>`;return;
  }
  $('messages').innerHTML=t.clueIds.map(n=>{
   const c=CardData.catalog[n-1],clickable=t.kind==='skull'&&s.phase==='running',tag=clickable?'button':'article';
   const messageText=c.text;
   return `<${tag} class="message" data-clue="${n}" ${clickable?`type="button" aria-pressed="${s.wrongClue===n}" aria-label="Merkitse vinkki ${n} vääräksi"`:s.wrongClue===n?'aria-label="Väärä vinkki"':''}><span class="message-number">VINKKI ${String(n).padStart(2,'0')}</span><div class="formula">${c.html}</div><p>${esc(messageText)}</p></${tag}>`;
  }).join('');
  if(t.kind==='skull'&&s.phase==='running')$('messages').querySelectorAll('[data-clue]').forEach(el=>el.onclick=()=>{
   s.wrongClue=s.wrongClue===Number(el.dataset.clue)?null:Number(el.dataset.clue);s.feedback='';save();render();
  });
 }
 function render(){
  const s=search(),t=task(),card=state.card,done=state.searches.filter(s=>s.outcome).length;
  $('game').hidden=false;$('startup').hidden=true;
  $('report-name').textContent=label(card);
  $('report-score').textContent=String(Math.round(card.score));
  $('report-score').setAttribute('aria-label',`Koko vinkkisarjan vaikeus ${Math.round(card.score)}`);
  $('searches').innerHTML=card.tasks.map((t,i)=>`<button type="button" data-search="${i}" class="${state.searches[i].outcome==='solved'?'done':state.searches[i].outcome==='revealed'?'revealed':''}" aria-label="Tavara ${i+1}${t.kind?' · '+kind(t):''}" ${i===state.index?'aria-current="step"':''}>${i===4?'×':i===5?'~':i+1}</button>`).join('');
  $('searches').querySelectorAll('[data-search]').forEach(el=>el.onclick=()=>{state.index=Number(el.dataset.search);save();render();$('messages').scrollTop=0;});
  $('search-title').textContent=`${items[state.index]} ${state.index+1}/6`;$('search-kind').textContent=t.kind?kind(t):'';
  $('search-kind').hidden=!t.kind;document.querySelector('.search-context').hidden=!t.kind;
  $('search-score').textContent=String(Math.round(t.difficulty.score));
  $('search-score').setAttribute('aria-label',`Valitun etsinnän vaikeus ${Math.round(t.difficulty.score)}`);
  document.querySelector('.search-panel').dataset.phase=s.phase;
  $('instruction').textContent=t.kind==='disappearance'?'Sähkökatko! Yksi esineistä on pudonnut väärään paikkaan. Jätä se vihjeitä seuratessasi huomiotta. Merkitse se ja lääkkeiden paikka.':t.kind==='skull'?'Late muistaa kaiken. Yhden asian väärin. Merkitse väärä vinkki ja kalsareiden sijainti.':'Lue vinkit. Etsi kadoksissa oleva tavara.';
  if(s.phase==='ended')$('instruction').textContent=state.searches.every(s=>s.outcome==='solved')?'Late on vihdoin valmis. Melkein ajoissa.':s.outcome==='solved'?`Löytyi! Yksi huoli vähemmän. ${foundLines[state.index]}`:'Ratkaisu paljastettu. Late sai vähän apua.';
  $('selection-mode').hidden=t.kind!=='disappearance'||s.phase!=='running';
  $('mode-drone').setAttribute('aria-pressed',String(s.mode==='drone'));$('mode-marker').setAttribute('aria-pressed',String(s.mode==='marker'));
  $('start').hidden=s.phase!=='ready';$('check').hidden=s.phase!=='running';$('next').hidden=s.phase!=='ended';$('reveal').hidden=s.phase!=='running';
  $('check').disabled=s.selected===null||(t.kind==='disappearance'&&s.marker===null)||(t.kind==='skull'&&s.wrongClue===null);
  $('next').textContent=done===6?'Liisan vinkit →':'Seuraava tavara →';
  let feedback=s.feedback;
  if(s.phase==='ended')feedback=`${s.outcome==='solved'?'Tavara löytyi!':'Ratkaisu paljastettu.'} Tavara: ${coord(t.target)}.${t.kind==='disappearance'?` Huomiotta jätettävä esine: ${coord(t.removedMarkerId)}.`:t.kind==='skull'?` Väärä vinkki: ${t.wrongClueId}.`:''}`;
  $('feedback').textContent=feedback;$('feedback').className=s.phase==='ended'?(s.outcome==='solved'?'success':''):s.feedback?'error':'';
  const choices=[];if(s.selected!==null)choices.push(`Tavara ${coord(s.selected)}`);if(s.marker!==null)choices.push(`× ${coord(s.marker)}`);if(s.wrongClue!==null)choices.push(`Väärä vinkki ${s.wrongClue}`);
  $('selection-summary').textContent=choices.join(' · ');
  $('answer-details').hidden=s.phase!=='running'||!s.feedback;
  drawMessages();drawMap();
 }
 function selectCell(id){
  const s=search(),t=task();if(s.phase!=='running')return;
  if(s.selected===id){
   s.selected=null;s.mode='drone';
  }else if(t.kind==='disappearance'&&s.marker===id){
   s.marker=null;s.mode='marker';
  }else if(t.kind==='disappearance'&&s.mode==='marker'){
   if(!M.removable(state.card,id)){s.feedback='Valitse kylppärin esine, jolla on samanlainen pari. Late ei sentään hukannut koko kalustusta.';render();return;}
   if(id===s.selected){s.feedback='Lääkkeet ja huomiotta jätettävä esine tarvitsevat eri ruudut. Yksi arvoitus kerrallaan.';render();return;}
   s.marker=s.marker===id?null:id;if(s.marker!==null)s.mode='drone';
  }else{
   if(!M.validTarget(state.card,id,s.marker)){s.feedback='Tavara ei saa olla tässä ruudussa.';render();return;}
   s.selected=id;if(t.kind==='disappearance'&&s.marker===null)s.mode='marker';
  }
  s.feedback='';save();render();
 }
 function finish(outcome){
  const s=search(),t=task();s.selected=t.target;s.marker=t.kind==='disappearance'?t.removedMarkerId:null;s.wrongClue=t.kind==='skull'?t.wrongClueId:null;s.phase='ended';s.outcome=outcome;s.feedback='';save();render();
 }
 async function ask(title,message,yes='Jatka'){
  if(asking)return false;asking=true;$('confirm-title').textContent=title;$('confirm-message').textContent=message;$('confirm-yes').textContent=yes;
  const dialog=$('confirm');dialog.returnValue='';dialog.showModal();
  return new Promise(resolve=>dialog.addEventListener('close',()=>{asking=false;resolve(dialog.returnValue==='yes');},{once:true}));
 }
 function hasProgress(){return state?.searches.some(s=>s.phase!=='ready')&&!state.searches.every(s=>s.outcome);}
 async function replaceAllowed(){return !hasProgress()||await ask('Vaihdetaan vinkkisarjaa?','Nykyisen vinkkisarjan keskeneräiset etsinnät ja merkinnät korvataan.','Vaihda vinkkisarja');}
 function installReport(card){state=M.create(card);filter=card.level;save();updateURL();render();$('messages').scrollTop=0;}
 function renderLibrary(){
  $('levels').innerHTML=levels.map(level=>`<button data-level="${level}" style="--level:${CardLevels.rules[level].color}" aria-pressed="${filter===level}">${CardLevels.rules[level].label}</button>`).join('');
  $('levels').querySelectorAll('[data-level]').forEach(el=>el.onclick=()=>{filter=el.dataset.level;renderLibrary();});
  $('level-description').textContent=levelDescriptions[filter];
  $('report-list').innerHTML=reports.filter(r=>r.level===filter).map(r=>`<button class="report-choice" data-report="${r.reportNumber}" style="--level:${CardLevels.rules[filter].color}" aria-current="${state?.card.reportNumber===r.reportNumber}"><strong>V${r.reportId}</strong><span class="difficulty-score">${Math.round(r.score)}</span><small>6 etsintää · 12 esinettä</small></button>`).join('');
  $('report-list').querySelectorAll('[data-report]').forEach(el=>el.onclick=async()=>{
   const r=reports.find(r=>r.reportNumber===Number(el.dataset.report));$('library').close();
   if(state?.card.reportNumber===r.reportNumber)return;
   if(await replaceAllowed())installReport(r);
  });
 }
 function openLibrary(){if(!reports.length||worker)return;renderLibrary();$('library').showModal();}
 function stopGeneration(){
  generationToken++;worker?.terminate();worker=null;clearTimeout(generationTimeout);generationTimeout=null;
  if($('generation').open)$('generation').close();
 }
 async function generate(seed){
  if(worker)return;
  const targetLevel=filter;
  const request=++generationToken;
  $('generation-status').textContent='Etsitään sopivaa karttaa ja kuutta yksikäsitteistä etsintää.';$('generation').showModal();
  try{
   worker=new Worker('worker.js');
   const pending=worker;
   generationTimeout=setTimeout(()=>generationFailed('Arvonta kesti tällä kertaa liian kauan. Kokeile uudelleen tai valitse valmis vinkkisarja.',request),240000);
   pending.onmessage=({data})=>{
    if(request!==generationToken)return;
    if(data.error){generationFailed('Sopivaa vinkkisarjaa ei löytynyt. Kokeile uudelleen tai valitse valmis vinkkisarja.',request);return;}
    if(data.card){try{M.assertReport(data.card);stopGeneration();installReport(data.card);}catch{generationFailed('Arvottua vinkkisarjaa ei voitu avata. Kokeile uudelleen.',request);}return;}
    if(data.status)$('generation-status').textContent=data.status;
   };
   pending.onerror=()=>generationFailed('Arvonta ei onnistunut. Valitse valmis vinkkisarja tai kokeile uudelleen.',request);
   pending.postMessage({seed:seed??crypto.getRandomValues(new Uint32Array(1))[0],level:targetLevel});
  }catch{generationFailed('Arvonta ei ole käytettävissä. Voit pelata valmiita vinkkisarjoja.',request);}
 }
 function generationFailed(message,request){
  if(request!==generationToken)return;stopGeneration();
  if(state){search().feedback=message;render();}else{$('startup-message').textContent=message;$('reload').hidden=false;}
 }
 $('start').onclick=()=>{if(search().phase!=='ready')return;search().phase='running';save();render();};
 $('check').onclick=()=>{
  if(search().phase!=='running'||$('check').disabled)return;
  if(M.correct(state.card,task(),search()))finish('solved');
  else{search().mistakes++;search().feedback=wrongAnswerText;save();render();}
 };
 $('mode-drone').onclick=()=>{search().mode='drone';save();render();};$('mode-marker').onclick=()=>{search().mode='marker';save();render();};
 $('next').onclick=()=>{
  if(state.searches.every(s=>s.outcome)){openLibrary();return;}
  for(let i=1;i<=6;i++){const n=(state.index+i)%6;if(!state.searches[n].outcome){state.index=n;break;}}
  save();render();$('messages').scrollTop=0;
 };
 $('reveal').onclick=async()=>{if(search().phase==='running'&&await ask('Paljastetaanko ratkaisu?','Tämä etsintä merkitään paljastetuksi. Voit jatkaa vinkkisarjan muihin etsintöihin.','Paljasta ratkaisu'))finish('revealed');};
 $('library-open').onclick=openLibrary;
 $('generate').onclick=async()=>{$('library').close();if(await replaceAllowed())generate();};
 $('cancel-generation').onclick=stopGeneration;$('generation').addEventListener('cancel',event=>{event.preventDefault();stopGeneration();});
 $('confirm-yes').onclick=()=>$('confirm').close('yes');$('confirm-no').onclick=()=>$('confirm').close('no');
 $('help-open').onclick=()=>$('help').showModal();
 document.querySelectorAll('[data-close]').forEach(el=>el.onclick=()=>el.closest('dialog').close());
 $('patterns').checked=settings.patterns;$('patterns').onchange=()=>{settings.patterns=$('patterns').checked;saveSettings();if(state)drawMap();};
 $('reload').onclick=()=>location.reload();
 $('help-markers').innerHTML=LandmarkIcons.markers.map(m=>`<span>${Game.marker(m.shape,m.color)}${esc(m.name)}</span>`).join('');
 $('help-tunnel').innerHTML=`<svg viewBox="-28 -28 56 56">${portalArt}</svg>`;
 $('help-block').innerHTML='<svg viewBox="0 0 56 40"><defs><pattern id="help-no-fly" width="13" height="13" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="13" height="13" fill="#ed9d31"/><rect width="6" height="13" fill="#203f38"/></pattern></defs><rect x="7" y="9" width="42" height="21" rx="3" fill="url(#help-no-fly)" stroke="#203f38" stroke-width="1.2"/></svg>';
 $('help-terrains').innerHTML=$('map-legend').innerHTML=Game.terrains.map((name,i)=>`<span>${Game.terrainSymbol(i)}${name}</span>`).join('');
 function showOffline(){$('offline').hidden=navigator.onLine;}addEventListener('online',showOffline);addEventListener('offline',showOffline);showOffline();
 async function prepareOffline(){
  if(!('serviceWorker' in navigator)||!['http:','https:'].includes(location.protocol))return;
  try{await navigator.serviceWorker.register('sw.js',{scope:'./',updateViaCache:'none'});await navigator.serviceWorker.ready;$('offline-ready').textContent='Offline-tallennus on valmis. Voit jatkaa myös ilman verkkoyhteyttä.';}catch{$('offline-ready').textContent='Offline-tallennus ei valmistunut tässä selaimessa. Peli toimii verkkoyhteydellä.';}
 }
 async function boot(){
  try{
   const response=await fetch('raportit_01-24.json');if(!response.ok)throw Error('Vinkkiaineisto puuttuu.');
   const pack=await response.json();if(!pack.reports?.length)throw Error('Vinkkiaineisto ei kelpaa.');
   reports=pack.reports;for(const card of reports)M.assertReport(card);
   let saved=null;try{saved=M.restore(JSON.parse(localStorage.getItem(STORE)));}catch{}
   const params=new URL(location.href).searchParams,report=params.get('vinkit')||params.get('raportti'),seed=params.get('siemen'),requestedLevel=params.get('taso');
   const seedOK=seed!==null&&/^\d{1,10}$/.test(seed)&&Number(seed)<=4294967295;
   const fixed=reports.find(r=>r.reportNumber===Number(report));
   if(saved&&(!report||saved.card.reportNumber===fixed?.reportNumber)&&(!seedOK||saved.card.seed===Number(seed)&&saved.card.level===requestedLevel)){
    state=saved;filter=state.card.level;render();updateURL();
   }else if(seedOK){installReport(reports[0]);filter=levels.includes(requestedLevel)?requestedLevel:'normal';generate(Number(seed));}
   else installReport(fixed||reports[0]);
   prepareOffline();
  }catch{
   $('startup').querySelector('.spinner').hidden=true;$('startup').querySelector('h1').textContent='Peliä ei voitu avata.';
   $('startup-message').textContent=location.protocol==='file:'?'Käynnistä peli Toilet-kansion Avaa_Toilet_peli.cmd-tiedostosta.':'Vinkkisarjoja ei saatu ladattua. Tarkista yhteys ja kokeile uudelleen.';
   $('reload').hidden=false;
  }
 }
 // Read-only snapshots let browser tests verify interaction against the source reports.
 window.ToiletPuzzle={snapshot:()=>state?structuredClone(state):null};
 boot();
})();
