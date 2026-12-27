type SearchAsset={name_en:string;id:string;category:string;kind:string;level:number|null};
export const normalize=(s:string)=>s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/p\.e\.k\.k\.a\.?/g,'pekka').replace(/[^a-z0-9]+/g,' ').trim();
const heroes:Record<string,string>={'barbarian king':'bk','archer queen':'aq','grand warden':'gw','royal champion':'rc','minion prince':'mp','dragon duke':'dd','battle machine':'bm','battle copter':'bc'};
const aliases:Record<string,string[]>={'ice golem':['ig'],'electro dragon':['edrag','e drag'],'dragon rider':['dr'],'rocket balloon':['rloon','rocket loon'],'rocket balloons':['rloon','rocket loons'],'balloon':['loon','loons'],'headhunter':['hh'],'super minion':['sm'],'root rider':['rr'],'baby dragon':['baby drag'],'clan castle':['cc'],'clan war league':['cwl'],'wall breaker':['wb'],'super wall breaker':['swb']};
const hallPrefix:Record<string,string>={town_halls:'th',builder_halls:'bh',capital_halls:'ch'};
export function searchIndex(a:SearchAsset,extra:string){
  const name=normalize(a.name_en);
  const words=[normalize(a.id),name,normalize(a.kind),normalize(extra)];
  const short=[...(aliases[name]||[])];
  if(['heroes','builder_base'].includes(a.category)&&heroes[name])short.push(heroes[name]);
  const hall=hallPrefix[a.category];
  if(hall&&a.level!==null)short.push(hall+a.level);
  if(a.kind==='troop_icon')words.push('icon');
  if(a.kind==='portrait')words.push('full body render');
  if(a.category==='builder_base'||a.category==='builder_halls')words.push('builder base bb');
  if(a.category==='clan_capital'||a.category==='capital_halls')words.push('clan capital');
  return normalize([...words,...short].join(' '));
}
export function matchesSearch(index:string,query:string){
  const q=normalize(query).replace(/\b(th|bh|ch)\s+(\d+)\b/g,'$1$2');
  const words=index.split(' ');
  return q.split(' ').filter(Boolean).every(w=>{
    // Exact numbers/short abbreviations prevent TH1 matching TH19 and AQ
    // accidentally matching substrings of unrelated identifiers.
    return w.length<=2||/^\d+$/.test(w)||/^(th|bh|ch)\d+$/.test(w)?words.includes(w):index.includes(w);
  });
}
