import type {APIRoute} from 'astro';
import {assets, categories, label, fileBytes, troopGroup} from '../lib/assets';
export const GET:APIRoute=()=>new Response(JSON.stringify({
  version:1,
  categories:categories.map(id=>({id,name:label(id)})),
  assets:assets.map(a=>({id:a.id,name:a.name_en,category:a.category,kind:a.kind,group:troopGroup(a),dimensions:a.dimensions,sha256:a.sha256,source:a.source,original:a.original,web:a.web,variants:a.variants,sizes:Object.fromEntries([a.original,a.web,...Object.values(a.variants)].map(p=>[p,fileBytes(p)]))}))
}),{headers:{'Content-Type':'application/json; charset=utf-8'}});
