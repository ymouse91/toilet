const CardLevels=(()=>{
 const rules={easy:{label:'Helppo',min:0,max:3499,blocks:0,portals:0,minimum:0,color:'#397b63'},normal:{label:'Keskitaso',min:3500,max:4299,blocks:0,portals:0,minimum:0,color:'#2a668d'},challenging:{label:'Haastava',min:4300,max:4999,blocks:0,portals:0,minimum:0,color:'#a46325'},expert:{label:'Vaikea',min:5000,max:Infinity,blocks:0,portals:0,minimum:0,color:'#7546a0'}};
 function accepts(card,level){const r=rules[level];return !!r&&Number.isFinite(card.score)&&Math.round(card.score)>=r.min&&Math.round(card.score)<=r.max&&card.tasks?.length===6&&!(card.blocks||[]).length&&!(card.portals||[]).length&&card.tasks.slice(0,4).every(t=>Number.isFinite(t.difficulty?.score)&&t.difficulty.score>0);}
 return {rules,version:'Toilet-D1',mobileVersion:'Toilet-D1',normalMinimum:180,accepts};
})();if(typeof module!=='undefined')module.exports=CardLevels;
