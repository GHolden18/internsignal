import json,sys,time,urllib.request,urllib.error,concurrent.futures as cf,collections
sys.path.insert(0,'.')
import scanner
cands=json.load(open('.github/probe/cands.json'))
def one(c):
    t=time.time()
    try:
        if c['ats']=='workday':
            d=scanner.http_json(f"https://{c['host']}/wday/cxs/{c['tenant']}/{c['site']}/jobs",{"appliedFacets":{},"limit":20,"offset":0,"searchText":"intern"},gap=3)
            return dict(c,status=200,total=d.get('total'),t=round(time.time()-t,2))
        posts=list(scanner.FETCHERS[c['ats']](c))
        return dict(c,status=200,total=len(posts),interns=sum(scanner.is_intern(p['title']) for p in posts),t=round(time.time()-t,2))
    except urllib.error.HTTPError as e: return dict(c,status=e.code)
    except Exception as e: return dict(c,status=str(e)[:80])
# search syntax test
base="https://boeing.wd1.myworkdayjobs.com/wday/cxs/boeing/EXTERNAL_CAREERS/jobs"
import subprocess
print("CURL", subprocess.run(["curl","-s","-o","/dev/null","-w","%{http_code}","-X","POST","-H","Content-Type: application/json","-A",scanner.UA,"-d",'{"appliedFacets":{},"limit":20,"offset":0,"searchText":"intern"}',base],capture_output=True,text=True).stdout)
for q in ["intern","co-op","intern OR co-op"]:
  try:
    d=scanner.http_json(base,{"appliedFacets":{},"limit":20,"offset":0,"searchText":q},gap=3)
    print("SEARCH",repr(q),d.get('total'),[j['title'] for j in d.get('jobPostings',[])][:6])
  except Exception as e: print("SEARCH",q,e)
  print("CURL", subprocess.run(["curl","-s","-o","/dev/null","-w","%{http_code}","-X","POST","-H","Content-Type: application/json","-A",scanner.UA,"-d",'{"appliedFacets":{},"limit":20,"offset":0,"searchText":"intern"}',base],capture_output=True,text=True).stdout)
wd=[c for c in cands if c['ats']=='workday'][:40]
cands=wd+[c for c in cands if c['ats']!='workday']
start=time.time()
with cf.ThreadPoolExecutor(6) as ex: res=list(ex.map(one,cands))
print("ELAPSED",time.time()-start)
print("COUNTS",collections.Counter((r['ats'],r['status']) for r in res))
print("RESULTS_JSON_START");print(json.dumps([{k:r.get(k) for k in('ats','slug','host','tenant','site','status','total','interns')} for r in res]));print("RESULTS_JSON_END")
# rerun
