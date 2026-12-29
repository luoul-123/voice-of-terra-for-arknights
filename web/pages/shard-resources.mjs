import groups from "./resource-shards.json" with {type:"json"};
const chapters=new Map(Object.values(groups).flatMap(g=>Object.keys(g.stories).map(id=>[id,g])));
export function resourceGroup(id){return groups[id]??chapters.get(id)??null;}
export function shardImage(url,id){
 if(!url)return url;
 const group=resourceGroup(id);if(!group)return url;
 const item=group.images[url];
 // Migrated groups never retry the upstream image host.
 return item?group.base+item[0]+"?v="+item[1]:null;
}
/** @template T @param {T} scene @param {string} id @returns {T} */
export function shardScene(scene,id){
 if(!scene)return scene;
 return {...scene,background:shardImage(scene.background,id),cg:shardImage(scene.cg,id),
 actors:scene.actors.map(a=>({...a,url:shardImage(a.url,id)}))};
}
export function shardStories(id,local){
 const group=resourceGroup(id);if(!group)return null;
 const entry=group.stories[id];if(!entry)return null;
 const version=local[id]?.[1];
 if(version&&version!==entry[1])throw Error("分站剧情版本与配音索引不一致");
 return {[id]:[group.base+entry[0],entry[1]]};
}
