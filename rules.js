/* Pure puzzle rules. Each clue carries a serializable rule for validation. */
const Game = (() => {
  const terrains=['Vesikalusteet','Säilytyskalusteet','Sähkölaitteet','Laattalattia'],icons=['≈','♣','∴','⌁'],shapes=['△','□','✚','○'];
  const colors=['#a9d8ec','#c0dcae','#f9e293','#f1c7d2'],names=['kolmio','neliö','risti','ympyrä'];
  const cells=Array.from({length:120},(_,id)=>{const r=Math.floor(id/12),c=id%12;return {id,r,c,q:c-Math.floor(r/2)};});
  const distance=(a,b)=>(Math.abs(a.q-b.q)+Math.abs(a.r-b.r)+Math.abs(a.q+a.r-b.q-b.r))/2;
  const distances=cells.map(a=>cells.map(b=>distance(a,b)));
  const neighbors=cells.map(c=>cells.filter(b=>distance(c,b)===1).map(b=>b.id));
  const edges=cells.filter(c=>neighbors[c.id].length<6).map(c=>c.id);
  function rng(seed){let a=seed>>>0;return ()=>{a+=0x6D2B79F5;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};}
  const A=typeof module!=='undefined'?require('./landmarks.js'):LandmarkIcons;
  const markerInfo=(shape,color)=>{const m=A.markers.find(m=>m.shape===shape&&m.color===color);if(!m)throw Error('Tuntematon karttamerkki');return m;};
  const markerName=(shape,color)=>markerInfo(shape,color).name;
  function markerShape(shape,color){return `<g transform="scale(.44)">${markerInfo(shape,color).art}</g>`;}
  const marker=(shape,color)=>`<svg class="clue-marker" viewBox="-26 -26 52 52" role="img" aria-label="${markerName(shape,color)}" data-shape="${shape}" data-color="${color}">${markerShape(shape,color)}</svg>`;
  const bothMarkers=shape=>`<span class="both-markers" title="Molemmat karttamerkit">${marker(shape,0)}${marker(shape,1)}</span>`;
  const terrainSymbol=t=>`<svg class="terrain-symbol" viewBox="0 0 48 41.569219" role="img" aria-label="${terrains[t]}" data-terrain="${t}"><title>${terrains[t]}</title><polygon points="12,0 36,0 48,20.7846095 36,41.569219 12,41.569219 0,20.7846095" fill="${colors[t]}"/></svg>`;
  const edgeSymbol='<span class="edge-symbol" role="img" aria-label="Laudan reuna"><svg viewBox="0 0 48 42" aria-hidden="true"><path d="M12 2h24l10 19-10 19H12L2 21Z" fill="none" stroke="#bcc8bd" stroke-width="2"/><path d="M12 2L2 21l10 19" fill="none" stroke="#244c42" stroke-width="5" stroke-linejoin="round"/></svg></span>';
  const neighborhood='<svg class="neighbor-symbol" viewBox="-30 -30 60 60" role="img" aria-label="Viereiset ruudut"><g fill="none" stroke="#244c42" stroke-width="1.8">'+Array.from({length:6},(_,i)=>{const a=i*Math.PI/3;return `<circle cx="${20*Math.cos(a)}" cy="${20*Math.sin(a)}" r="8"/>`;}).join('')+'</g><circle r="8" fill="#244c42"/></svg>';
  const refHtml=r=>r.kind==='terrain'?terrainSymbol(r.t):r.kind==='edge'?edgeSymbol:r.color===null?bothMarkers(r.shape):marker(r.shape,r.color);
  const refName=r=>r.kind==='terrain'?`lähin ${terrains[r.t].toLowerCase()}ruutu`:r.kind==='edge'?'lähin reunaruutu':r.color===null?[0,1].map(c=>markerName(r.shape,c).toLowerCase()).join(' tai '):markerName(r.shape,r.color).toLowerCase();
  const groupIds=(board,r)=>r.kind==='edge'?edges:r.kind==='terrain'?cells.filter(c=>board.terrain[c.id]===r.t).map(c=>c.id):board.landmarks.filter(m=>m.s===r.shape&&(r.color===null||m.color===r.color)).map(m=>m.id);
  const routeCache=new Map(), contextCache=new WeakMap();
  function blockedIds(board){return new Set(board.blocks||[]);}
  function routing(board){
    const blocks=board.blocks||[],portals=board.portals||[],key=[...blocks].sort((a,b)=>a-b).join(',')+'|'+[...portals].sort((a,b)=>a-b).join(',');
    if(portals.length&&(portals.length!==2||new Set(portals).size!==2||portals.some(i=>!Number.isInteger(i)||i<0||i>=120||blocks.includes(i))))throw Error('Virheellinen portaalipari');
    if(!blocks.length&&!portals.length)return distances;
    if(blocks.some(i=>!Number.isInteger(i)||i<0||i>=120)||new Set(blocks).size!==blocks.length)throw Error('Virheelliset lentokieltoalueet');
    if(routeCache.has(key))return routeCache.get(key);
    const blocked=new Set(blocks),table=cells.map(({id})=>{
      const d=Array(120).fill(Infinity);if(blocked.has(id))return d;
      const queue=[id];d[id]=0;for(let k=0;k<queue.length;k++)for(const j of [...neighbors[queue[k]],...(portals.includes(queue[k])?[portals[1-portals.indexOf(queue[k])]]:[])])if(!blocked.has(j)&&!Number.isFinite(d[j])){d[j]=d[queue[k]]+1;queue.push(j)}
      if(queue.length!==120-blocked.size)throw Error('Lentokieltoalueet erottavat laudan osiin');return d;
    });
    if(routeCache.size>=64)routeCache.delete(routeCache.keys().next().value);
    routeCache.set(key,table);return table;
  }
  function context(board){
    if(contextCache.has(board))return contextCache.get(board);
    const cache=new Map(),blocked=blockedIds(board),routes=routing(board);
    const baseRoutes=board.portals?.length?routing({...board,portals:[]}):routes;
    const ctx={blocked,routes,group(r){
      const key=JSON.stringify(r);
      if(!cache.has(key)){
        const rawIds=groupIds(board,r),ids=rawIds.filter(id=>!blocked.has(id));
        const values=cells.map(c=>r.kind==='markers'?ids.map(id=>routes[c.id][id]):[Math.min(...ids.map(id=>routes[c.id][id]))]);
        const straight=cells.map(c=>r.kind==='markers'?ids.map(id=>distances[c.id][id]):[Math.min(...rawIds.map(id=>distances[c.id][id]))]);
        const baseValues=cells.map(c=>r.kind==='markers'?ids.map(id=>baseRoutes[c.id][id]):[Math.min(...ids.map(id=>baseRoutes[c.id][id]))]);
        cache.set(key,{ids,values,straight,baseValues});
      }
      return cache.get(key);
    }};contextCache.set(board,ctx);return ctx;
  }
  function detourDetails(board,rule,cell){
    const ctx=context(board);let count=0,extraSteps=0,portalChecks=0,savedSteps=0;
    for(const ref of [rule.ref,rule.other].filter(Boolean)){
      const g=ctx.group(ref);
      g.values[cell].forEach((d,i)=>{const base=g.baseValues[cell][i],delta=base-g.straight[cell][i];if(Number.isFinite(delta)&&delta>0){count++;extraSteps+=delta}if(board.portals?.length&&Number.isFinite(base)){portalChecks++;savedSteps+=Math.max(0,base-d)}});
    }
    return {count,extraSteps,portalChecks,savedSteps};
  }
  function compile(board,rule,ctx=context(board)){
    const test=compileRule(board,rule,ctx);return id=>!ctx.blocked.has(id)&&!(board.portals||[]).includes(id)&&test(id);
  }
  function compileRule(board,rule,ctx=context(board)){
    const r=rule,group=r.ref?ctx.group(r.ref):null,other=r.other?ctx.group(r.other):null;
    const compare=(v,n)=>r.op==='le'?v<=n:r.op==='gt'?v>n:v===n;
    const universal=(id,fn)=>group.ids.length>0&&group.values[id].every(fn);
    switch(r.kind){
      case 'terrain': return id=>(board.terrain[id]===r.t)!==r.negate;
      case 'distance': return id=>universal(id,d=>compare(d,r.n));
      case 'range': return id=>universal(id,d=>d>=r.lo&&d<=r.hi);
      case 'neighbor': return id=>{const n=neighbors[id].filter(j=>board.terrain[j]===r.t).length;return r.op==='exists'?n>0:n===r.n;};
      case 'boundary': return id=>neighbors[id].some(j=>board.terrain[j]===r.a)&&neighbors[id].some(j=>board.terrain[j]===r.b);
      case 'diversity': return id=>new Set(neighbors[id].map(j=>board.terrain[j])).size===r.n;
      case 'nearby': return id=>group.ids.filter(j=>ctx.routes[id][j]<=r.radius).length===r.n;
      case 'equal': return id=>universal(id,a=>other.ids.length>0&&other.values[id].every(b=>a===b));
      case 'closer': return id=>universal(id,a=>other.ids.length>0&&other.values[id].every(b=>a<b));
      case 'difference': return id=>universal(id,a=>other.ids.length>0&&other.values[id].every(b=>a+r.n===b));
      case 'sum': return id=>universal(id,a=>other.ids.length>0&&other.values[id].every(b=>a+b===r.n));
      case 'path': return id=>group.ids.length>0&&other.ids.length>0&&group.ids.every(a=>other.ids.every(b=>ctx.routes[a][id]+ctx.routes[id][b]===ctx.routes[a][b]));
      default: throw Error('Tuntematon viestityyppi: '+r.kind);
    }
  }
  function describeDetailed(r){
    const h=r.ref?refHtml(r.ref):'',o=r.other?refHtml(r.other):'';
    const get=ref=>markerInfo(ref.shape,ref.color);
    const to=ref=>ref.kind==='markers'?(ref.color===null?[0,1].map(c=>markerInfo(ref.shape,c).to).join(' tai '):get(ref).to):refName(ref),plural=ref=>ref.color===null?[0,1].map(c=>markerInfo(ref.shape,c).plural).join(' ja '):get(ref).plural;
    const steps=n=>n===1?'askel':'askelta';
    const subject='Tavara';
    switch(r.kind){
      case 'terrain':return {html:`${r.negate?'∉':'∈'} ${terrainSymbol(r.t)}`,text:`${subject} ${r.negate?'ei ole':'on'} ${['vesikalusteen alueella','säilytyskalusteen alueella','sähkölaitteen alueella','laattalattialla'][r.t]}.`};
      case 'distance': {
        const op={le:'≤',gt:'>',eq:'='}[r.op],q={le:'enintään',gt:'yli',eq:'tasan'}[r.op];
        const text=r.ref.kind==='markers'?`Jokaiseen ${to(r.ref)} on tavarasta ${q} ${r.n} ${steps(r.n)}.`:`${r.ref.kind==='edge'?'Lähin reunaruutu':'Lähin '+['vesikaluste','säilytyskaluste','sähkölaite','laattalattia'][r.ref.t]+'ruutu'} on tavarasta ${q} ${r.n} ${steps(r.n)}.`;
        return {html:`↔ ${h} ${op} ${r.n}`,text};
      }
      case 'range':return {html:`${r.lo} ≤ ↔ ${h} ≤ ${r.hi}`,text:`Jokaiseen ${to(r.ref)} on tavarasta ${r.lo}–${r.hi} askelta.`};
      case 'neighbor':return {html:`${neighborhood} ${terrainSymbol(r.t)} ${r.op==='exists'?'≥ 1':'= '+r.n}`,text:r.op==='exists'?`Tavaran vieressä on vähintään yksi ${['vesikaluste','säilytyskaluste','sähkölaite','laattalattia'][r.t]}ruutu.`:`Tavaran vieressä on tasan ${r.n} ${['vesikaluste','säilytyskaluste','sähkölaite','laattalattia'][r.t]}ruutua.`};
      case 'boundary':return {html:`${neighborhood} ${terrainSymbol(r.a)} + ${terrainSymbol(r.b)}`,text:`Tavaran vieressä on vähintään yksi ${['vesikaluste','säilytyskaluste','sähkölaite','laattalattia'][r.a]}ruutu ja vähintään yksi ${['vesikaluste','säilytyskaluste','sähkölaite','laattalattia'][r.b]}ruutu.`};
      case 'equal':return {html:`↔ ${h} = ↔ ${o}`,text:`Kaikki ${plural(r.ref)} ja ${plural(r.other)} ovat yhtä kaukana tavarasta.`};
      case 'closer':return {html:`↔ ${h} < ↔ ${o}`,text:`Jokainen ${refName(r.ref)} on lähempänä tavaraa kuin yksikään ${refName(r.other)}.`};
      case 'difference':return {html:`↔ ${h} + ${r.n} = ↔ ${o}`,text:`Jokaiseen ${to(r.other)} on tavarasta ${r.n} ${steps(r.n)} enemmän kuin jokaiseen ${to(r.ref)}.`};
      case 'sum':return {html:`↔ ${h} + ↔ ${o} = ${r.n}`,text:`Etäisyydet kohteisiin ${refName(r.ref)} ja ${refName(r.other)} ovat yhteensä ${r.n} askelta. Ehto koskee jokaista kohdeparia.`};
      case 'path':return {html:`${h} — ✧ — ${o}`,text:`Tavari on lyhimmällä reitillä kohteiden ${refName(r.ref)} ja ${refName(r.other)} välillä. Ehto koskee jokaista kohdeparia.`};
      case 'nearby':return {html:`#(${h}, ↔ ≤ ${r.radius}) = ${r.n}`,text:`Enintään ${r.radius} askeleen päässä tavarasta on tasan ${r.n} kohdetta: ${refName(r.ref)}.`};
      case 'diversity':return {html:`${neighborhood} värit = ${r.n}`,text:`Tavaran vieressä esiintyy tasan ${r.n} maastotyyppiä.`};
      default:throw Error('Kuvausta ei määritelty viestielle: '+r.kind);
    }
  }
  function describe(r){
    const result=describeDetailed(r);
    let text=result.text.replace(/Tavaran /g,'').replace(/Tavara /g,'').replace(/ tavarasta/g,'').replace(/ tavaraa/g,'').replace(/\s+\./g,'.');
    if(r.kind==='neighbor'&&r.op==='eq'&&r.n===0)text=`Vieressä ei ole ${['vesikaluste','säilytyskaluste','sähkölaite','laattalattia'][r.t]}ruutuja.`;
    if(r.kind==='distance'&&r.ref.kind==='edge')text=`Seinään on ${{le:'enintään',gt:'yli',eq:'tasan'}[r.op]} ${r.n} ${r.n===1?'askel':'askelta'}.`;
    text=text.charAt(0).toUpperCase()+text.slice(1);
    return {...result,text};
  }
  const markerRefs=r=>[r.ref,r.other].filter(ref=>ref?.kind==='markers').flatMap(ref=>ref.color===null?[`${ref.shape}:0`,`${ref.shape}:1`]:[`${ref.shape}:${ref.color}`]);
  function candidates(board,level,target){
    const list=[],ctx=context(board),refs=terrains.map((_,t)=>({kind:'terrain',t})),colored=[];
    for(let shape=0;shape<4;shape++)for(let color=0;color<2;color++)if(board.landmarks.some(m=>m.s===shape&&m.color===color))colored.push({kind:'markers',shape,color});
    refs.push(...colored);
    for(let shape=0;shape<4;shape++)if(board.landmarks.some(m=>m.s===shape))refs.push({kind:'markers',shape,color:null});
    refs.push({kind:'edge'});
    function add(rule,tier,family){
      if(tier>level)return;
      const test=compile(board,rule,ctx);if(target!==undefined&&!test(target))return;
      const ids=cells.filter(c=>test(c.id)).map(c=>c.id);
      if(ids.length<9||ids.length>110)return;
      list.push({...describe(rule),rule,tier,family,ids});
    }
    for(let t=0;t<4;t++)for(const negate of [false,true])add({kind:'terrain',t,negate},1,'terrain');
    refs.forEach((ref,k)=>{
      for(let n=0;n<=7;n++)for(const op of ['le','gt','eq']){
        if(n===0&&op==='le')continue; // Zero distance is expressed as exactly zero.
        add({kind:'distance',ref,op,n},1,'ref'+k);
      }
      if(level>=2)for(let lo=1;lo<=3;lo++)for(let hi=lo+1;hi<=lo+3;hi++)add({kind:'range',ref,lo,hi},2,'ref'+k);
      if(level>=3&&ref.kind==='markers')for(let radius=1;radius<=3;radius++)for(let n=1;n<=3;n++)add({kind:'nearby',ref,radius,n},3,'near'+k);
    });
    if(level>=2){
      for(let t=0;t<4;t++){
        add({kind:'neighbor',t,op:'exists'},2,'neighbor'+t);
        for(let n=0;n<=5;n++)add({kind:'neighbor',t,op:'eq',n},2,'neighbor'+t);
        for(let b=t+1;b<4;b++)add({kind:'boundary',a:t,b},2,'boundary');
      }
      for(let a=0;a<colored.length;a++)for(let b=a+1;b<colored.length;b++){
        const ref=colored[a],other=colored[b],family=`pair${a}-${b}`;
        add({kind:'equal',ref,other},2,family);
        add({kind:'closer',ref,other},2,family);add({kind:'closer',ref:other,other:ref},2,family);
        if(level===3){
          for(let n=1;n<=3;n++){add({kind:'difference',ref,other,n},3,family);add({kind:'difference',ref:other,other:ref,n},3,family);}
          for(let n=4;n<=16;n++)add({kind:'sum',ref,other,n},3,family);
          add({kind:'path',ref,other},3,family);
        }
      }
    }
    if(level===3)for(let n=1;n<=4;n++)add({kind:'diversity',n},3,'diversity');
    return list;
  }
  function assemble(modules,order){
    if(order.length!==4||new Set(order).size!==4)throw Error('Virheellinen moduulijärjestys');
    return cells.map(c=>{const slot=(c.r>=5?2:0)+(c.c>=6?1:0),r=c.r%5,col=c.c%6;return modules[order[slot]-1].terrain[slot<2?r*6+col:(4-r)*6+(5-col)];});
  }
  function generate(seed,count,level,modules,target,preferred){
    const random=rng(seed),shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
    for(let attempt=0;attempt<180;attempt++){
      const order=shuffle([1,2,3,4]),terrain=assemble(modules,order),available=[...cells],landmarks=[];
      const active=shuffle([0,1,2,3,6,7]).slice(0,4+Math.floor(random()*3));
      active.forEach((type,k)=>{const copies=k===0?2:1+Math.floor(random()*2);for(let n=0;n<copies;n++){const j=Math.floor(random()*available.length);landmarks.push({s:Math.floor(type/2),color:type%2,id:available.splice(j,1)[0].id});}});
      const board={terrain,landmarks},pool=shuffle(candidates(board,level,target));
      let anchors=pool.filter(c=>c.tier===level);if(preferred)anchors.sort((a,b)=>(b.rule.kind===preferred)-(a.rule.kind===preferred));
      const intersect=(ids,c)=>ids.filter(id=>c.ids.includes(id));let budget=16000;
      function search(chosen,remaining,start){
        if(--budget<0)return null;
        if(chosen.length===count){if(remaining.length!==1)return null;if(chosen.some((_,skip)=>chosen.filter((_,i)=>i!==skip).reduce(intersect,cells.map(c=>c.id)).length===1))return null;return chosen;}
        for(let k=start;k<pool.length;k++){
          const clue=pool[k];if(chosen.some(c=>c.family===clue.family))continue;const next=intersect(remaining,clue);
          if(next.length===remaining.length||next.length<(chosen.length===count-1?1:2))continue;
          const result=search([...chosen,clue],next,k+1);if(result)return result;if(budget<0)break;
        }return null;
      }
      for(const anchor of anchors){const clues=search([anchor],anchor.ids,0);if(clues)return {seed,count,level,order,terrain,landmarks,clues:shuffle(clues),target};if(budget<0)break;}
    }throw Error('Tehtävän luonti epäonnistui');
  }
  return {markerRefs,markerInfo,markerName,routing,context,blockedIds,detourDetails,generate,assemble,candidates,compile,describe,cells,distances,neighbors,edges,terrains,icons,colors,shapes,marker,markerShape,terrainSymbol,neighborhood,refHtml};
})();
if(typeof module!=='undefined')module.exports=Game;
