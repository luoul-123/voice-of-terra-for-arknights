import {shardStories} from "./shard-resources.mjs";
import catalog from "./catalog.json";
import {loadPageStory} from "./story-resources.mjs";

declare const __PAGES_STORIES__:Record<string,[path:string,version:string]>;
// Catalog-only consumers can import this module outside the Pages Vite build.
const localStories=typeof __PAGES_STORIES__==="undefined"?{}:__PAGES_STORIES__;
export const CATALOG=catalog;
export function loadStory(id:string){
  const shard=shardStories(id,localStories);
  return shard?loadPageStory(id,shard,"",fetch,false):loadPageStory(id,localStories,import.meta.env?.BASE_URL??"/");
}
