import importlib.util
from pathlib import Path
import json

def test_stats_do_not_count_old_requests_or_fail_on_missing_timing(tmp_path):
    path=Path(__file__).resolve().parents[2]/'deploy/public_stats.py'
    spec=importlib.util.spec_from_file_location('public_stats',path)
    stats=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(stats)
    rows=[[1,'/',.5,'0.123','HIT'],[99999,'/posts/one',.7,'0.12','MISS'],
          [99998,'/posts/one',.3,'0.08','HIT'],[99999,'/music',.1,'-','-']]
    log=tmp_path/'views.log'
    log.write_text('bad line\n'+'\n'.join(json.dumps(row) for row in rows))
    assert stats.aggregate([log],100000)==dict(views=3,slow=1,hit=50,ttfb=120,popular=[('/posts/one',2)])
