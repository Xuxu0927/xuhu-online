"""One-minute, aggregate-only dashboard snapshot from public Nginx requests."""
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import unquote
import json
import math
import os
import tempfile
import time

def aggregate(logs,now):
    views=slow=marked=hits=0
    delays=Counter()
    popular=Counter()
    for log in logs:
        if not log.is_file():continue
        with log.open('r',encoding='utf8',errors='replace') as stream:
            for line in stream:
                try:
                    timestamp,path,total,header,cache=json.loads(line)
                    if not now-86400<=timestamp<=now or not path.startswith('/'):continue
                    views+=1
                    slow+=int(total>=.5)
                    if cache in ('MISS','STALE','HIT','REVALIDATED'):
                        marked+=1
                        hits+=int(cache=='HIT')
                    if path.startswith(('/series/','/posts/')) and len(path)<=400:
                        popular[unquote(path)]+=1
                    if header!='-':delays[min(60000,round(float(header)*1000))]+=1
                except (ValueError,TypeError,AttributeError,OverflowError):continue
    rank=math.ceil(sum(delays.values())*.95)
    p95=None
    for delay in sorted(delays):
        rank-=delays[delay]
        if rank<=0:
            p95=delay
            break
    return dict(views=views,slow=slow,hit=round(100*hits/marked,1) if marked else None,ttfb=p95,popular=popular.most_common(12))

def main():
    folder=Path('/opt/xhblogs/backups')
    logs=Path('/var/log/nginx')
    summary=aggregate([logs/'xhblogs-public.log.1',logs/'xhblogs-public.log'],time.time())
    memory={line.split(':')[0]:int(line.split()[1])*1024 for line in Path('/proc/meminfo').read_text().splitlines() if line.startswith(('MemAvailable:', 'MemTotal:'))}
    daily=sorted(folder.glob('daily-*.tar.gz'))
    summary.update(created=datetime.now(timezone.utc).isoformat(),available=memory['MemAvailable'],total=memory['MemTotal'],
                   uptime=int(float(Path('/proc/uptime').read_text().split()[0])),daily=len(daily),weekly=len(list(folder.glob('weekly-*.tar.gz'))))
    if daily:summary['backup']=datetime.fromtimestamp(daily[-1].stat().st_mtime,timezone.utc).isoformat()
    with tempfile.NamedTemporaryFile('w',dir=folder,delete=False,encoding='utf8') as stream:
        json.dump(summary,stream,ensure_ascii=False)
        os.fchmod(stream.fileno(),0o644)
    os.replace(stream.name,folder/'site-insights.json')

if __name__=='__main__':main()
