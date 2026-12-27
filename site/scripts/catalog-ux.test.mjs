import test from 'node:test';
import assert from 'node:assert/strict';
import {searchIndex,matchesSearch} from '../src/lib/asset-search.ts';
import {relatedArtwork,artworkChoices} from '../src/lib/related-art.ts';
const make=(id,name_en,kind,level=null)=>({id,name_en,category:id.split('/')[0],kind,level});
test('exact hall abbreviation and hero alias',()=>{
  const th=searchIndex(make('town_halls/town_hall_19','Town Hall 19','hall',19),'Town Halls');
  assert(matchesSearch(th,'TH19'));assert(matchesSearch(th,'TH 19'));assert(!matchesSearch(th,'TH1'));assert(!matchesSearch(th,'Town Hall 1'));
  const aq=searchIndex(make('heroes/archer_queen_portrait','Archer Queen','portrait'),'Heroes');
  assert(matchesSearch(aq,'AQ portrait'));assert(!matchesSearch(aq,'BK'));
});
test('search punctuation, names and aliases',()=>{
  const p=searchIndex(make('troops/pekka_icon','P.E.K.K.A.','icon'),'Army');
  assert(matchesSearch(p,'PEKKA'));assert(matchesSearch(p,'P.E.K.K.A.'));
  const ice=searchIndex(make('troops/ice_golem_icon','Ice Golem','icon'),'Dark troops');
  assert(matchesSearch(ice,'ice-golem'));assert(matchesSearch(ice,'IG icon'));
});
test('only actual same-entity artwork is linked, never another village or spell',()=>{
  const icon=make('troops/baby_dragon_icon','Baby Dragon','icon');
  const portrait=make('troops/baby_dragon_portrait','Baby Dragon','portrait');
  const builder=make('builder_base/baby_dragon_portrait','Baby Dragon','portrait');
  const spell=make('clan_capital/spells/rage_icon','Rage','spell_icon');
  assert.deepEqual(relatedArtwork(icon,[icon,portrait,builder,spell]),[portrait]);
  assert.deepEqual(relatedArtwork(portrait,[icon,portrait,builder]),[icon]);
  assert.deepEqual(relatedArtwork(spell,[icon,portrait,builder]),[]);
});

test('Icon then Portrait order stays fixed regardless of active artwork',()=>{
  const icon=make('troops/baby_dragon_icon','Baby Dragon','icon');
  const portrait=make('troops/baby_dragon_portrait','Baby Dragon','portrait');
  assert.deepEqual(artworkChoices(icon,[portrait]),[icon,portrait]);
  assert.deepEqual(artworkChoices(portrait,[icon]),[icon,portrait]);
  assert.deepEqual(artworkChoices(portrait,[]),[portrait]);
});
