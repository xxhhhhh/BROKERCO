import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {sources} from './sticker-sources.mjs';
const catalog=id=>JSON.parse(fs.readFileSync('code-parts/topics/skins-list/'+id+'.json','utf8'));
const cph=catalog('copenhagen-2024');
test('Legends autograph and team sticker go to different capsules',()=>{
 for(const [id,type] of [['ZywOo (Glitter)','autograph'],['Natus Vincere (Gold)','sticker']]){
  const links=sources('copenhagen-2024',id,cph[id]);
  assert.deepEqual(links.map(x=>x.href),['tournament-stickers/copenhagen-2024','stickers/copenhagen-2024-legends-'+type+'-capsule']);
 }
});
test('Singapore shop stickers have only the tournament link',()=>{
 for(const [id,row] of Object.entries(catalog('2026-pgl-singapore'))){
  assert.deepEqual(sources('2026-pgl-singapore',id,row).map(x=>x.kind),['event']);
 }
});
test('A tournament preset is resolved by sticker ID and finish',()=>{
 const name='Xyp9x';
 const result=sources('mlg-columbus-2016',name,catalog('mlg-columbus-2016')[name]);
 assert.ok(result.some(x=>x.id==='autograph-capsule-astralis-mlg-columbus-2016'));
});
