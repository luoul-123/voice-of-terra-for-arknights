import fs from 'node:fs';import path from 'node:path';import {createHash} from 'node:crypto';
import {parseReaderStory,MEDIA_ROOT} from '../lib/story.mjs';import {portraitUrl} from '../lib/portrait.mjs';
const pages=path.resolve(import.meta.dirname,'../pages'),root=path.resolve(pages,'../..'),out=path.join(root,'work/resource-migration');fs.mkdirSync(out,{recursive:true});
const read=n=>JSON.parse(fs.readFileSync(path.join(pages,n+'.json'),'utf8'));
const catalog=read('catalog'),sites=read('audio-sites'),voiced=new Set(read('voiced-chapters'));
const manifest={groups:[],assets:{},missingStories:[],videos:[]};
globalThis.__terraPortraitUrl=portraitUrl;
for(const g of catalog){
 if(!["main","side"].includes(g.category))continue;
 const urls=g.chapters.map(c=>sites.chapters[c.id]||Object.keys(sites.prefixes).filter(k=>c.id.startsWith(k)).sort((a,b)=>b.length-a.length).map(k=>sites.prefixes[k])[0]).filter(Boolean);
 const sourceBase=urls[0]??null;
 const base=sourceBase??"https://luoul-123.github.io/vot-audio-"+g.date.replaceAll("-","")+"/";
 const repo=base.split('/').filter(Boolean).at(-1),group={id:g.id,title:g.title,repo,base,sourceBase,stories:[],assets:[]};
 const images=new Set();
 const cg=read('cg-index')[g.id]||[];for(const key of cg)images.add(MEDIA_ROOT+'images/'+encodeURIComponent(key)+'.png');
 const main={main_15:'permanent_main_1_zone1',main_16:'permanent_main_2_zone1',main_17:'permanent_main_3_zone1'};
 images.add('https://raw.githubusercontent.com/ArknightsAssets/ArknightsAssets2/cn/assets/dyn/'+(g.category==='main'?'arts/ui/stage/%5Buc%5Dhomeentry/'+(main[g.id]||g.id)+'.png':'arts/ui/storyreview/hubs/activity/storyentrypic_'+(g.id==='1stact'?'act1d0':g.id)+'.png'));
 images.add(MEDIA_ROOT+'backgrounds/bg_cher_1.png');
 function add(url){if(typeof url==='string'&&url.startsWith('https://')&&/\.png$/i.test(url))images.add(url)}
 for(const c of g.chapters){
 const slug=c.id.split('/').at(-1)+'.txt';
 let f=[path.join(pages,'public',g.id==='act55side'?'sample':'story/'+g.id,slug),path.join(root,'work/wr-batch',slug),path.join(out,'stories',g.id,slug)].find(f=>fs.existsSync(f));
 if(!f){manifest.missingStories.push({id:c.id,group:g.id,slug});continue}
 const raw=fs.readFileSync(f,'utf8'),data=parseReaderStory(raw,c.id);
 group.stories.push({id:c.id,file:f,path:'story/'+g.id+'/'+slug,version:createHash('sha256').update(raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/[ \t]+$/gm,'').trimEnd()).digest('base64')});
 for(const s of data.steps){add(s.scene.background);add(s.scene.cg);for(const a of s.scene.actors)add(a.url);if(s.type==='video')manifest.videos.push({group:g.id,id:c.id,url:s.video});
 for(const e of s.events){if(e.name==='character'||e.name==='charslot'){for(const k of [e.a.name,e.a.name2])if(k)add(portraitUrl(k));}if(e.name==='image'&&e.a.image)add(MEDIA_ROOT+'images/'+encodeURIComponent(e.a.image)+'.png');}}
 }
 for(const url of images){const hash=createHash('sha256').update(url).digest('hex'),file='media/'+hash+'.png';manifest.assets[hash]={url,file};group.assets.push(hash)}
 manifest.groups.push(group)
}
fs.writeFileSync(path.join(out,'inventory.json'),JSON.stringify(manifest,null,2));
console.log(JSON.stringify({groups:manifest.groups.map(g=>[g.id,g.stories.length,g.assets.length,g.repo]),images:Object.keys(manifest.assets).length,missingStories:manifest.missingStories.length,videos:manifest.videos},null,1))
