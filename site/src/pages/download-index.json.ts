import type {APIRoute} from 'astro';
import {assets, categories, label, fileBytes, displayGroup, collection, defaultPixels, fileHashes} from '../lib/assets';
export const GET:APIRoute=()=>new Response(JSON.stringify({
  version:1,
  quality_schema_version:1,
  categories:categories.map(id=>({id,name:label(id)})),
  assets:assets.map(a=>({id:a.id,name:a.name_en,category:collection(a),kind:a.kind,group:displayGroup(a),dimensions:a.dimensions,quality:a.quality,source:a.source,defaultPixels:defaultPixels(a),sha256:a.sha256,original:a.original,web:a.web,full_web:a.full_web,...(a.trim?{trim:a.trim}:{}),variants:a.variants,hashes:fileHashes(a),sizes:Object.fromEntries([a.original,a.web,a.full_web,...(a.trim?[a.trim.path]:[]),...Object.values(a.variants)].map(p=>[p,fileBytes(p)]))}))
}),{headers:{'Content-Type':'application/json; charset=utf-8'}});
