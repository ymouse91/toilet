/* Fixed bathroom generator using Drone's 68 rules and difficulty model. */
const CardGenerator=(()=>{
 const G=typeof module!=='undefined'?require('./rules.js'):Game;
 const D=typeof module!=='undefined'?require('./data.js'):CardData;
 const Difficulty=typeof module!=='undefined'?require('./difficulty.js'):CardDifficulty;
 const refs=[0,1,3].flatMap(s=>[0,1].map(color=>({s,color})));
 function generate(seed,progress=()=>{},options={}){
  let state=seed>>>0;const rand=n=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return Math.floor(state/4294967296*n)};
  const level=options.level||'normal',rank=['easy','normal','challenging','expert'].indexOf(level);
  if(rank<0)throw Error('Tuntematon taso');
  const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=rand(i+1);[a[i],a[j]]=[a[j],a[i]]}return a};
  const catalog=D.catalog,all=Array.from({length:120},(_,i)=>i);
  const distinct=(ids,c)=>{const used=new Set(ids.flatMap(n=>G.markerRefs(catalog[n-1].rule)));return G.markerRefs(c.rule).every(key=>!used.has(key));};
  function solve(table,target,min=3,max=5){
   const truths=catalog.filter(c=>table[c.id-1][target]);let left=table[0].map((_,i)=>i),selected=[];
   while(selected.length<max&&left.length>1){
    const choices=truths.filter(c=>!selected.includes(c.id)&&distinct(selected,c)).map(c=>({id:c.id,left:left.filter(i=>table[c.id-1][i])})).filter(c=>c.left.length<left.length);
    if(!choices.length)return null;choices.sort((a,b)=>a.left.length-b.left.length);
    const choice=choices[rand(Math.min(rank>=2?4:2,choices.length))];selected.push(choice.id);left=choice.left;
   }
   if(left.length!==1||selected.length<min)return null;
   if(selected.some(n=>table[0].filter((_,i)=>selected.filter(k=>k!==n).every(k=>table[k-1][i])).length===1))return null;
   return selected;
  }
  for(let attempt=0;attempt<(options.maxAttempts||1200);attempt++){
   if(attempt%5===0)progress(attempt);
   const free=shuffle(all),landmarks=refs.flatMap(ref=>[0,1].map(()=>({...ref,id:free.pop()})));
   const board={terrain:D.terrain,landmarks,blocks:[],portals:[]};
   const table=catalog.map(c=>{const test=G.compile(board,c.rule);return all.map(test)});
   const tasks=[],used=new Set();
   for(let index=0;index<4;index++){
    let task;
    for(let trial=0;trial<80;trial++){
     const target=rand(120);if(used.has(target))continue;
     const ids=solve(table,target,rank>=2?4:3,rank===0?4:5);if(!ids)continue;
     task={id:index+1,target,clueIds:ids,count:ids.length,level:index<2?1:2};break;
    }
    if(!task)break;tasks.push(task);used.add(task.target);
   }
   if(tasks.length!==4)continue;
   const states=landmarks.flatMap(m=>all.filter(id=>id!==m.id).map(target=>({target,removedMarkerId:m.id})));
   const removedTables=landmarks.map(m=>catalog.map(c=>{const test=G.compile({...board,landmarks:landmarks.filter(n=>n.id!==m.id)},c.rule);return all.map(test)}));
   const removalTable=catalog.map((c,k)=>states.map((s,i)=>removedTables[Math.floor(i/119)][k][s.target]));
   let removal;
   for(let trial=0;trial<180;trial++){
    const wanted=rand(states.length);if(used.has(states[wanted].target))continue;
    const ids=solve(removalTable,wanted,3,5);if(!ids)continue;
    removal={id:5,kind:'disappearance',...states[wanted],clueIds:ids,count:ids.length,level:3};break;
   }
   if(!removal)continue;tasks.push(removal);used.add(removal.target);
   let skull;
   for(let trial=0;trial<450;trial++){
    const target=rand(120);if(used.has(target))continue;
    const truth=shuffle(catalog.filter(c=>table[c.id-1][target]));let left=all,ids=[];
    while(ids.length<4){
     const choices=truth.filter(c=>!ids.includes(c.id)&&distinct(ids,c)).map(c=>({id:c.id,left:left.filter(i=>table[c.id-1][i])})).filter(c=>c.left.length<left.length);
     if(!choices.length)break;choices.sort((a,b)=>a.left.length-b.left.length);const choice=choices[rand(Math.min(5,choices.length))];ids.push(choice.id);left=choice.left;
    }
    if(ids.length<3)continue;
    for(const wrong of shuffle(catalog.filter(c=>!table[c.id-1][target]&&distinct(ids,c)&&table[c.id-1].some(Boolean)&&ids.every(n=>all.some(id=>table[c.id-1][id]&&table[n-1][id]))))){
     const clues=[...ids,wrong.id];if(clues.length>5)continue;
     const answers=all.flatMap(id=>{const bad=clues.filter(n=>!table[n-1][id]);return bad.length===1?[{target:id,wrongClueId:bad[0]}]:[]});
     if(answers.length===1&&answers[0].target===target&&answers[0].wrongClueId===wrong.id){skull={id:6,kind:'skull',target,wrongClueId:wrong.id,clueIds:clues,count:clues.length,level:3};break;}
    }
    if(skull)break;
   }
   if(!skull)continue;tasks.push(skull);
   const card=Difficulty.score({...board,tasks,seed:seed>>>0,level,answerScheme:'314160',generationProfile:'toilet'});
   // Difficulty scoring reorders the first four searches. Validate repetition
   // against that final play order, including both special searches.
   if(card.tasks.some((task,i)=>i>0&&task.clueIds.some(id=>card.tasks[i-1].clueIds.includes(id))))continue;
   const total=Math.round(card.score),bounds=[[0,3499],[3500,4299],[4300,4999],[5000,Infinity]][rank];
   if(total<bounds[0]||total>bounds[1])continue;
   Object.assign(card,{level,version:'toilet-0.2.1',clueQuality:3,attempts:attempt+1});
   return card;
  }
  throw Error('Sopivaa tehtävää ei löytynyt. Kokeile uudelleen.');
 }
 return {generate};
})();if(typeof module!=='undefined')module.exports=CardGenerator;
