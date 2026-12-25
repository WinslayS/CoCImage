import type {APIRoute} from 'astro';
import {totalPaths,assets,assetPath,remote} from '../lib/assets';
const escape=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export const GET:APIRoute=({site})=>{
  if(!site)throw Error('Missing canonical site URL');
  const byPath=new Map(assets.map(a=>[assetPath(a),a]));
  const xml='<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">'+totalPaths.map(p=>{
    const a=byPath.get(p);return '<url><loc>'+escape(new URL(p,site).href)+'</loc>'+(a?'<image:image><image:loc>'+escape(remote(a.original))+'</image:loc></image:image>':'')+'</url>';
  }).join('')+'</urlset>';
  return new Response(xml,{headers:{'Content-Type':'application/xml; charset=utf-8'}});
};
