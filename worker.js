importScripts('./landmarks.js','./data.js','./rules.js','./levels.js','./difficulty.js','./generator.js');
self.onmessage=({data})=>{
 try{
  const card=CardGenerator.generate(data.seed,()=>self.postMessage({status:'Etsitään sopivaa vinkkisarjaa…'}),{level:data.level,profile:'mobile',excludeBlockedTerrainDistances:true,realisticLandmarks:false,dryTunnels:false});
  self.postMessage({card});
 }catch{self.postMessage({error:'Sopivaa vinkkisarjaa ei löytynyt.'});}
};
