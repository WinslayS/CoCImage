import type {APIRoute} from 'astro';
import {totalPaths} from '../lib/assets';
export const GET:APIRoute=({site})=>{
  if(!site)return new Response('Set SITE_URL to generate a canonical sitemap.',{status:200,headers:{'Content-Type':'text/plain'}});
  const xml='<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+totalPaths.map(p=>'<url><loc>'+new URL(p,site).href.replaceAll('&','&amp;')+'</loc></url>').join('')+'</urlset>';
  return new Response(xml,{headers:{'Content-Type':'application/xml; charset=utf-8'}});
};
