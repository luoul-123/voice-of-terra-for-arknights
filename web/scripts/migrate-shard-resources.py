"""Copy story text and images into existing audio shards. BGM and video stay external."""
from pathlib import Path
from urllib.request import urlopen,Request,getproxies
from concurrent.futures import ThreadPoolExecutor,as_completed
import json,subprocess,os,hashlib,time,runpy,sys
import shutil
from urllib.parse import unquote,quote
ROOT=Path(__file__).resolve().parents[2]
os.chdir(ROOT)
WORK=ROOT/'work/resource-migration'
data=json.loads((WORK/'inventory.json').read_text('utf8'))
cache=WORK/'cache';cache.mkdir(exist_ok=True)
portraits=json.loads((ROOT/'web/backend/media-index/portraits.json').read_text('utf8'))
source_overrides=json.loads((ROOT/'web/backend/media-index/resource-sources.json').read_text('utf8'))
api=runpy.run_path('web/scripts/create-audio-shard.py')
os.environ.update(GIT_TERMINAL_PROMPT='0',GCM_INTERACTIVE='never')
token=api['credential']()
def request(p,method='GET',body=None):
 for attempt in range(4):
  try:return api['request'](method,p,token,body)[1]
  except Exception:
   if attempt==3:raise
   time.sleep(3*(attempt+1))
def git(*args,cwd=ROOT):
 cmd=['git','-c','http.version=HTTP/1.1']
 proxy=getproxies().get('https')
 if proxy:cmd+=['-c','http.proxy='+proxy]
 r=subprocess.run(cmd+list(args),cwd=cwd,capture_output=True)
 if r.returncode:raise RuntimeError((r.stdout+r.stderr).decode('utf8','replace')[-1400:])
 return r.stdout.decode('utf8').strip()
def get(url):
 for n in range(3):
  try:
   with urlopen(Request(url,headers={'User-Agent':'VoiceOfTerra-resource-migration'}),timeout=25) as r:return r.read()
  except Exception as e:
   if getattr(e,'code',0)==404 or n==2:raise
   time.sleep(2)
def download(h):
 a=data['assets'][h];f=cache/(h+'.png')
 if f.exists():return h,f.stat().st_size,None
 original=a['url'];urls=[original,original.replace('/cn/','/2c7efe3c96ff8eb96af777ff7508144b4485654a/')]
 if original in source_overrides:urls.insert(0,source_overrides[original])
 if '/arts/' in original:
  suffix=original.split('/assets/dyn/',1)[1]
  urls.extend(['https://raw.githubusercontent.com/akgcc/arkdata/main/assets/torappu/dynamicassets/'+suffix,
               'https://raw.githubusercontent.com/Aceship/Arknight-Images/main/'+suffix])
 if '/avg/' in original:
  suffix=original.split('/avg/',1)[1]
  if suffix.startswith('characters/'):suffix='characters/'+suffix.rsplit('/',1)[-1]
  localpath=('' if suffix.startswith('characters/') else 'torappu/dynamicassets/')+'avg/'+suffix
  urls.extend(['https://raw.githubusercontent.com/akgcc/arkdata/main/assets/'+localpath.lower(),'https://raw.githubusercontent.com/Aceship/Arknight-Images/main/avg/'+suffix])
  if suffix.startswith('characters/'):
   import re
   filename=unquote(suffix.rsplit('/',1)[-1])[:-4]
   match=re.fullmatch(r'(.*?)(?:#(\d+))?(?:\$(\d+))?',filename)
   if match and ('#' not in filename or '$' not in filename):
    full=match[1]+'#'+(match[2] or '1')+'$'+(match[3] or '1')+'.png'
    urls.append('https://raw.githubusercontent.com/akgcc/arkdata/main/assets/avg/characters/'+quote(full).lower())
    urls.append('https://raw.githubusercontent.com/Aceship/Arknight-Images/main/avg/characters/'+quote(full))
   if match:
    # The original reader permits omitted face/pose only when that index is 1.
    stem,face,body=match[1],match[2] or '1',match[3] or '1'
    variants=[]
    if body=='1':variants.append(stem+'#'+face)
    if face=='1':variants.append(stem+'$'+body)
    if face==body=='1':variants.append(stem)
    for variant in variants:
     filename=quote(variant+'.png')
     urls.extend(['https://raw.githubusercontent.com/akgcc/arkdata/main/assets/avg/characters/'+filename.lower(),
                  'https://raw.githubusercontent.com/Aceship/Arknight-Images/main/avg/characters/'+filename,
                  original.rsplit('/',1)[0]+'/'+filename])
  if '/images/' in original or '/backgrounds/' in original:urls.append(original.rsplit('/',1)[0]+'/'+original.rsplit('/',1)[1].lower())
 for url in urls*2:
  try:
   content=get(url)
   assert (content.startswith(b'\x89PNG\r\n\x1a\n') or content.startswith(b'\xff\xd8\xff')) and len(content)>100
   f.write_bytes(content)
   (cache/(h+'.source.txt')).write_text(url,encoding='utf8')
   return h,len(content),None
  except Exception as e:err=str(e)
 return h,0,err
def migrate(groups):
 repo=groups[0]['repo'];folder=ROOT/'work'/repo
 print('CHECK',repo,flush=True)
 assert all(not any(s['group']==g['id'] for s in data['missingStories']) for g in groups)
 receipt=WORK/(repo+'-verified.json')
 if receipt.exists():
  previous=json.loads(receipt.read_text('utf8'))['groups']
  if set(previous)=={g['id'] for g in groups} and all(all(previous[g['id']]['images'].values()) and set(previous[g['id']]['images'])=={data['assets'][h]['url'] for h in g['assets']} and set(previous[g['id']]['stories'])=={s['id'] for s in g['stories']} and previous[g['id']]['base']==g['base'] for g in groups):
   print('ALREADY VERIFIED',repo,flush=True);return
 hashes=set(h for g in groups for h in g['assets'])
 with ThreadPoolExecutor(10) as pool:results=list(pool.map(download,hashes))
 failures=[(h,data['assets'][h]['url'],err) for h,n,err in results if err]
 unavailable_covers=set()
 required_failures=[item for item in failures if item[0] not in unavailable_covers]
 if required_failures:
  (WORK/(repo+'-missing.json')).write_text(json.dumps(failures,indent=2),encoding='utf8')
  print('BLOCKED',repo,len(required_failures),flush=True);return
 print('IMAGES READY',repo,len(hashes),flush=True)
 g=groups[0]
 label='主线0~4章' if repo=='vot-audio-20190430' else ('主线第'+g['id'].split('_')[-1]+'章《'+g['title']+'》' if g['id'].startswith('main_') else 'SideStory《'+g['title']+'》')
 description='泰拉之声 | '+label+' 音频分站'
 metadata=request('/repos/luoul-123/'+repo)
 if not metadata:
  metadata=request('/user/repos','POST',{'name':repo,'description':description,'private':False,'auto_init':True})
  time.sleep(3)
 elif metadata.get('description')!=description:
  request('/repos/luoul-123/'+repo,'PATCH',{'description':description})
 tree=request('/repos/luoul-123/'+repo+'/git/trees/main?recursive=1')
 assert not tree.get('truncated')
 existing=sum(x.get('size',0) for x in tree['tree'] if x['type']=='blob' and not x['path'].startswith(('media/','story/')))
 extra=sum(n for h,n,e in results)
 moved_audio=[]
 for g in groups:
  if not g.get('sourceBase') or g['sourceBase']==g['base']:continue
  source_repo=g['sourceBase'].rstrip('/').rsplit('/',1)[-1]
  source=ROOT/'work'/source_repo
  if not source.exists():git('clone','--depth=1','--filter=blob:none','--sparse','https://github.com/luoul-123/'+source_repo+'.git',str(source))
  if git('config','--default','false','--get','core.sparseCheckout',cwd=source)=='true':git('sparse-checkout','set','media','story','audio',cwd=source)
  audio_manifest=json.loads((ROOT/'web/pages/audio-manifest.json').read_text('utf8'))
  revisions=json.loads((ROOT/'web/pages/audio-revisions.json').read_text('utf8'))
  for s in g['stories']:
   cid=s['id'];slug=cid.rsplit('/',1)[-1]
   for i in audio_manifest.get(cid,[]):
    rel='audio/'+slug+'/'+str(i)+'.mp3';f=source/rel
    assert f.is_file(),f
    sha=hashlib.sha256(f.read_bytes()).hexdigest()
    if cid+':'+str(i) in revisions:assert sha.startswith(revisions[cid+':'+str(i)])
    moved_audio.append((f,rel,sha))
    extra+=f.stat().st_size
 packed={}
 if existing+extra>950*1024**2:
  from PIL import Image
  def pack(h):
   source=cache/(h+'.png');target=cache/(h+'.webp')
   if not target.exists():
    with Image.open(source) as im:
     rgba=im.convert('RGBA');rgba.save(target,'WEBP',lossless=True,exact=True,method=4)
     with Image.open(target) as check:assert check.convert('RGBA').tobytes()==rgba.tobytes()
   return h,target if target.stat().st_size<source.stat().st_size else source
  with ThreadPoolExecutor(4) as pool:packed=dict(pool.map(pack,hashes))
  extra=sum(f.stat().st_size for f in packed.values())
  print('LOSSLESS PACKED',repo,extra,flush=True)
 if existing+extra>950*1024**2:print('CAPACITY',repo,existing,extra,flush=True);return
 if not folder.exists():git('clone','--depth=1','--filter=blob:none','--sparse','https://github.com/luoul-123/'+repo+'.git',str(folder))
 assert git('remote','get-url','origin',cwd=folder).removesuffix('.git')=='https://github.com/luoul-123/'+repo
 if git('config','--default','false','--get','core.sparseCheckout',cwd=folder)=='true':git('sparse-checkout','set','media','story',cwd=folder)
 changed=git('status','--porcelain',cwd=folder)
 if changed:
  assert all(line[3:].startswith(('media/','story/','resource-manifest.json')) for line in changed.splitlines()),changed[:150]
 git('pull','--ff-only','origin','main',cwd=folder)
 for k in ['user.name','user.email']:git('config','--local',k,git('config',k),cwd=folder)
 (folder/'.nojekyll').touch()
 if not (folder/'README.md').exists():(folder/'README.md').write_text('# 泰拉之声 · '+groups[0]['title']+'\n\n剧情文本、视觉素材与预生成配音资源分站。素材权利归相应权利人所有。\n',encoding='utf8')
 report={'groups':{},'bgm':'external','video':'external'}
 for f,rel,sha in moved_audio:
  target=folder/rel;target.parent.mkdir(exist_ok=True,parents=True);shutil.copyfile(f,target)
  assert hashlib.sha256(target.read_bytes()).hexdigest()==sha
 for g in groups:
  m={'base':g['base'],'images':{},'stories':{}}
  for h in g['assets']:
   a=data['assets'][h];f=folder/a['file'];f.parent.mkdir(exist_ok=True,parents=True)
   if h in unavailable_covers:
    m['images'][a['url']]=None
    continue
   source=packed.get(h,cache/(h+'.png'));blob=source.read_bytes()
   relative=a['file']
   if source.suffix=='.webp':relative=relative.removesuffix('.png')+'.webp'
   elif blob.startswith(b'\xff\xd8\xff'):relative=relative.removesuffix('.png')+'.jpg'
   f=folder/relative;f.write_bytes(blob)
   m['images'][a['url']]=[relative,hashlib.sha256(blob).hexdigest()]
  for s in g['stories']:
   raw=Path(s['file']).read_text('utf8').lstrip('\ufeff')
   blob=('\n'.join(line.rstrip() for line in raw.splitlines()).rstrip()+'\n').encode()
   f=folder/s['path'];f.parent.mkdir(exist_ok=True,parents=True);f.write_bytes(blob)
   m['stories'][s['id']]=[s['path'],s['version']]
  report['groups'][g['id']]=m
 (folder/'resource-manifest.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
 git('add','--','media','story','resource-manifest.json','.nojekyll','README.md',cwd=folder)
 if moved_audio:git('add','--sparse','--','audio',cwd=folder)
 git('diff','--cached','--check',cwd=folder)
 if git('diff','--cached','--name-only',cwd=folder):git('commit','-m','Host story text and visual resources alongside voice audio',cwd=folder)
 git('push','origin','main',cwd=folder)
 print('PUSHED',repo,flush=True)
 sha=git('rev-parse','HEAD',cwd=folder)
 assert git('ls-remote','origin','refs/heads/main',cwd=folder).split()[0]==sha
 if not request('/repos/luoul-123/'+repo+'/pages'):
  request('/repos/luoul-123/'+repo+'/pages','POST',{'source':{'branch':'main','path':'/'}})
 for attempt in range(16):
  try:
   live=json.loads(get(groups[0]['base']+'resource-manifest.json?v='+sha))
   assert live==report
   break
  except Exception:
   if attempt==15:raise
   time.sleep(15)
 def verify(item):
  url,hash=item
  for n in range(3):
   try:assert hashlib.sha256(get(url+'?v='+hash)).hexdigest()==hash;return
   except Exception:
    if n==2:raise
 def sampled():
  items=[]
  if moved_audio:
   for f,rel,hash in moved_audio[::max(1,len(moved_audio)//10)]:items.append((groups[0]['base']+rel,hash))
  texts=[]
  for g in groups:
   m=report['groups'][g['id']]
   images=[item for item in m['images'].values() if item]
   for file,hash in images[::max(1,len(images)//8)]:items.append((g['base']+file,hash))
   for id,(path,version) in m['stories'].items():texts.append((g,id,path))
  def textcheck(item):
   g,id,path=item
   raw=get(g['base']+path+'?v='+sha)
   expected=next(s for s in g['stories'] if s['id']==id)
   assert raw.decode().strip()=='\n'.join(line.rstrip() for line in Path(expected['file']).read_text('utf8').lstrip('\ufeff').splitlines()).strip()
  with ThreadPoolExecutor(8) as pool:list(pool.map(textcheck,texts))
  return items
 with ThreadPoolExecutor(8) as pool:list(pool.map(verify,sampled()))
 (WORK/(repo+'-verified.json')).write_text(json.dumps(report,ensure_ascii=False),encoding='utf8')
 print('VERIFIED',repo,'images',len(hashes),'bytes',extra,'total',existing+extra,flush=True)
if __name__=='__main__':
 selected_repos={g['repo'] for g in data['groups'] if sys.argv[1]=='all' or g['id']==sys.argv[1]}
 selected=[g for g in data['groups'] if g['repo'] in selected_repos]
 repos=list(dict.fromkeys(g['repo'] for g in selected))
 repos.sort(key=lambda name:name!='vot-audio-20210205')
 def run(repo):
  try:migrate([g for g in selected if g['repo']==repo])
  except Exception as e:print('FAILED',repo,str(e)[-1400:],flush=True)
 with ThreadPoolExecutor(int(sys.argv[2]) if len(sys.argv)>2 else 1) as pool:list(pool.map(run,repos))
