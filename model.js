/* Shared by the browser UI and the independent integration tests. */
const DroneSoloModel=(()=>{
 const Rules=typeof module!=='undefined'?require('./rules.js'):Game;
 const Levels=typeof module!=='undefined'?require('./levels.js'):CardLevels;
 const Data=typeof module!=='undefined'?require('./data.js'):CardData;
 const validId=id=>Number.isInteger(id)&&id>=0&&id<120;
 function validTarget(card,id,removed=null){return validId(id)&&!card.blocks.includes(id)&&!(card.portals||[]).includes(id)&&id!==removed;}
 function removable(card,id){const m=card.landmarks.find(m=>m.id===id);return !!m&&card.landmarks.filter(n=>m.s===n.s&&m.color===n.color).length>=2;}
 function correct(card,task,guess){
  return validTarget(card,guess.selected,task.kind==='disappearance'?guess.marker:null)&&guess.selected===task.target&&
   (task.kind!=='disappearance'||removable(card,guess.marker)&&guess.marker===task.removedMarkerId)&&
   (task.kind!=='skull'||guess.wrongClue===task.wrongClueId);
 }
 function landmarkTerrainAllowed(){return true;}
 function assertReport(card){
  if(!card||card.clueQuality!==3||JSON.stringify(card.terrain)!==JSON.stringify(Data.terrain)||card.landmarks?.length!==12||!Levels.accepts(card,card.level,'mobile')||card.terrain?.length!==120||card.terrain.some(t=>!Number.isInteger(t)||t<0||t>3)||
   card.tasks.some((t,i)=>(t.kind||'normal')!==['normal','normal','normal','normal','disappearance','skull'][i]||!validTarget(card,t.target)||
    !Array.isArray(t.clueIds)||new Set(t.clueIds).size!==t.clueIds.length||t.clueIds.some(n=>!Number.isInteger(n)||n<1||n>68))||
   new Set(card.landmarks.map(m=>m.id)).size!==card.landmarks.length||new Set(card.tasks.map(t=>t.target)).size!==6)throw Error('Vinkkisarjan tiedot eivät kelpaa peliin.');
  if(card.tasks.some((t,i)=>i>0&&t.clueIds.some(id=>card.tasks[i-1].clueIds.includes(id))))throw Error('Sama vinkki toistuu peräkkäisissä etsinnöissä.');
  for(const m of card.landmarks){if(!validTarget(card,m.id)||!landmarkTerrainAllowed(card.terrain,m)||![0,1,3].includes(m.s)||![0,1].includes(m.color))throw Error('Virheellinen karttamerkki.');}
  if((card.portals||[]).some(id=>card.terrain[id]===0))throw Error('Tunnelin suuaukko ei saa olla vedessä.');
  for(const shape of [0,1,3])for(const color of [0,1])if(card.landmarks.filter(m=>m.s===shape&&m.color===color).length!==2)throw Error('Objektipari puuttuu.');
  const cart=card.tasks[4],signal=card.tasks[5];
  if(!removable(card,cart.removedMarkerId)||cart.target===cart.removedMarkerId||!signal.clueIds.includes(signal.wrongClueId))throw Error('Virheellinen erikoisetsintä.');
  // Check true/false messages at every supplied solution, including its auxiliary answer.
  for(const t of card.tasks){const board=t.kind==='disappearance'?{...card,landmarks:card.landmarks.filter(m=>m.id!==t.removedMarkerId)}:card;
   const refs=t.clueIds.flatMap(n=>Rules.markerRefs(Data.catalog[n-1].rule));if(new Set(refs).size!==refs.length)throw Error('Sama objekti toistuu vihjeissä.');
   if(t.kind==='skull'){
    const wrong=Rules.compile(card,Data.catalog[t.wrongClueId-1].rule);
    if(!Rules.cells.some(c=>wrong(c.id)))throw Error('Väärä vihje on mahdoton.');
    for(const n of t.clueIds.filter(n=>n!==t.wrongClueId)){const other=Rules.compile(card,Data.catalog[n-1].rule);if(!Rules.cells.some(c=>wrong(c.id)&&other(c.id)))throw Error('Väärä vihje on ilmeisessä ristiriidassa.');}
   }
   for(const n of t.clueIds)if(Rules.compile(board,Data.catalog[n-1].rule)(t.target)!==!(t.kind==='skull'&&n===t.wrongClueId))throw Error('Vinkkisarjan ratkaisu ei vastaa viestejä.');
  }
  return true;
 }
 const freshSearch=()=>({phase:'ready',selected:null,marker:null,wrongClue:null,mode:'drone',mistakes:0,outcome:null,feedback:''});
 function create(card){assertReport(card);return {version:1,card,index:0,searches:Array.from({length:6},freshSearch)};}
 function restore(saved){
  if(saved?.version!==1||!Array.isArray(saved.searches)||saved.searches.length!==6)throw Error('Tallenne ei kelpaa.');
  const state=create(saved.card);state.index=Number.isInteger(saved.index)&&saved.index>=0&&saved.index<6?saved.index:0;
  state.searches=saved.searches.map((s,i)=>{
   const next=freshSearch();if(!s||!['ready','running','ended'].includes(s.phase))return next;
   next.phase=s.phase;next.mode=s.mode==='marker'?'marker':'drone';
   if(removable(state.card,s.marker))next.marker=s.marker;
   if(validTarget(state.card,s.selected,next.marker))next.selected=s.selected;
   if(state.card.tasks[i].clueIds.includes(s.wrongClue))next.wrongClue=s.wrongClue;
   next.mistakes=Number.isInteger(s.mistakes)&&s.mistakes>=0?s.mistakes:0;
   if(s.phase==='ended'){
    if(!['solved','revealed'].includes(s.outcome)||!correct(state.card,state.card.tasks[i],next))return freshSearch();
    next.outcome=s.outcome;
   }
   return next;
  });return state;
 }
 return {landmarkTerrainAllowed,validTarget,removable,correct,assertReport,freshSearch,create,restore};
})();
if(typeof module!=='undefined')module.exports=DroneSoloModel;
