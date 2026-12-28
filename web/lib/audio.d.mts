export type DialogueAudioState="idle"|"loading"|"playing"|"paused"|"ended"|"error";
export type DialogueLine={id?:string;text?:string;speaker?:string};
export type DialogueVoice={id:string;version?:string|number;speaker?:string;aliases?:readonly string[];kind?:string};
type AudioOptions={volume?:number;rate?:number};
export class DialogueAudio {
 constructor(config?:{debounceMs?:number;fetcher?:typeof fetch;makeAudio?:()=>HTMLAudioElement;onState?:(state:DialogueAudioState,message?:string)=>void});
 readonly current:HTMLAudioElement|null;
 readonly generation:number;
 readonly paused:boolean;
 /** A selection is waiting for debounce or audio, including while paused. */
 readonly loading:boolean;
 readonly state:DialogueAudioState;
 cache:Map<string,string>;
 protected fetcher:typeof fetch;
 protected needsReload(key:string):boolean;
 protected markForReload(key:string):void;
 protected fetchBlob(key:string,signal:AbortSignal,line:DialogueLine,voice:DialogueVoice):Promise<Blob>;
 key(line:DialogueLine,voice:DialogueVoice):string;
 load(line:DialogueLine,voice:DialogueVoice,signal?:AbortSignal):Promise<string>;
 setOptions(options?:AudioOptions):void;
 stop():void;
 pause():void;
 resume():Promise<void>;
 dispose():void;
 play(line:DialogueLine,voice:DialogueVoice,options?:AudioOptions & {onEnd?:()=>void}):Promise<void>;
 prefetch(line:DialogueLine,voice:DialogueVoice):Promise<void>;
}

export function resolveVoice<T extends DialogueVoice>(voices:readonly T[],line:DialogueLine,override?:T|null):T|undefined;
