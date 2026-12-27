type ReaderStorage=Pick<Storage,"getItem"|"setItem"|"removeItem">;
export type ReaderSnapshot={
 id?:string;
 name?:string;
 chapter:{id:string;title:string;code:string;tag:string};
 index:number;
 stepId?:string;
 choice?:string|null;
 decisions?:Record<string,string>;
 time?:number;
};
export type ReaderSlot=ReaderSnapshot&{id:string;name:string};
export type ReaderSaves={slots:ReaderSlot[];resume:ReaderSnapshot|null};
export type ReaderRequest<T>={chapter:ReaderSnapshot["chapter"];resume?:ReaderSnapshot;start:boolean;preloaded?:T[]};

export function readReaderSaves(storage:ReaderStorage,options?:{migrate?:boolean}):ReaderSaves;
export function entryAfterSave<T>(request:ReaderRequest<T>,started:boolean,state:ReaderSaves,steps:T[]):ReaderRequest<T>|null;
export function saveSlot(storage:ReaderStorage,snapshot:ReaderSnapshot,limit?:number):ReaderSaves;
export function deleteSlot(storage:ReaderStorage,id:string):ReaderSaves;
export function renameSlot(storage:ReaderStorage,id:string,name:string):ReaderSaves;
export function saveProgress(storage:Pick<Storage,"setItem">,snapshot:ReaderSnapshot):void;
