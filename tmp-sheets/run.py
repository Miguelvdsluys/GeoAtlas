import json,os,time,hashlib,urllib.request,urllib.error,urllib.parse
from PIL import Image,ImageDraw
D=os.path.dirname(os.path.abspath(__file__)); os.makedirs('/tmp/th',exist_ok=True)
UA={'User-Agent':'GeoAtlasPhotoFetcher/1.0 (https://github.com/Miguelvdsluys/GeoAtlas; geography quiz app)'}
def get(u):
  for i in range(12):
    try: b=urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=40).read(); time.sleep(.1); return b
    except urllib.error.HTTPError as e:
      if e.code in(429,500,502,503): time.sleep(int(e.headers.get('Retry-After') or 0) or 3*(i+1)); continue
      raise
  raise Exception('retries')
def ask(u):
  for i in range(10):
    j=json.loads(get(u))
    if 'error' not in j: return j
    print('E',j['error'].get('code'),flush=True); time.sleep(15*(i+1))
  raise Exception(str(j['error'])[:200])
def search(q):
  time.sleep(6)
  u='https://commons.wikimedia.org/w/api.php?'+urllib.parse.urlencode(dict(action='query',generator='search',gsrnamespace=6,gsrlimit=14,gsrsearch=q,prop='imageinfo',iiprop='size|mime',format='json',formatversion=2))
  o=[]
  for p in sorted(ask(u).get('query',{}).get('pages',[]),key=lambda p:p.get('index',0)):
    i=(p.get('imageinfo') or [None])[0]
    if i and i['mime']=='image/jpeg' and i['width']>=1000 and 1.2<i['width']/i['height']<3.2: o.append(dict(file=p['title'][5:],w=i['width'],h=i['height']))
  return o
R={}; N=9; W,H=208,112
def p(f): return '/tmp/th/'+hashlib.md5(f.encode()).hexdigest()+'.jpg'
for l in open(D+'/q2.txt'):
  if not l.strip(): continue
  id,q=l.strip().split('|'); c=[]
  time.sleep(2); qs=q.split(';'); n=9//len(qs)
  for q in qs:
    try:
      r=search(q+' haswbstatement:P6731=Q63348049|P6731=Q63348069')[:n]
      if len(r)<n: r+=[x for x in search(q) if x['file'] not in {y['file'] for y in r}][:n-len(r)]
      c+=r
    except Exception as e: print('S',id,e,flush=True); open(D+'/err.txt','a').write(f'{id} {e}\n')
  s=set(); R[id]=[x for x in c if not(x['file'] in s or s.add(x['file']))][:N]
  for x in R[id]:
    n=x['file'].replace(' ','_'); h=hashlib.md5(n.encode()).hexdigest(); q=urllib.parse.quote(n)
    try: open(p(x['file']),'wb').write(get(f'https://upload.wikimedia.org/wikipedia/commons/thumb/{h[0]}/{h[:2]}/{q}/330px-{q}'))
    except Exception as e: print('T',id,n,e,flush=True)
json.dump(R,open(D+'/cand4.json','w'),indent=1)
ids=list(R)
for n in range(0,len(ids),12):
  S=Image.new('RGB',(W*N,12*(H+13)),'white'); d=ImageDraw.Draw(S)
  for r,id in enumerate(ids[n:n+12]):
    for k,x in enumerate(R[id]):
      try: im=Image.open(p(x['file'])).convert('RGB')
      except Exception: continue
      s=max(W/im.width,H/im.height); im=im.resize((round(im.width*s),round(im.height*s))); a=(im.width-W)//2;b=(im.height-H)//2
      S.paste(im.crop((a,b,a+W-2,b+H)),(k*W,r*(H+13))); d.text((k*W+1,r*(H+13)+H),f"{id}{k} {x['file']}"[:33].encode('ascii','replace').decode(),fill='black')
  S.save(f'{D}/v-{n//12:02}.jpg',quality=82)
