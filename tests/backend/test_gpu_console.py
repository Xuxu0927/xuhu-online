import base64
import hashlib
import io
import json
import uuid
import zipfile
import pytest
from cryptography.fernet import Fernet
from fastapi.testclient import TestClient
from cms_core.server import create_app
from cms_core.auth import initialize_admin

ORIGIN={'Origin':'http://testserver'}


@pytest.fixture
def portal(tmp_path):
    initialize_admin(tmp_path/'secrets','owner','long-enough-test-password')
    with TestClient(create_app(tmp_path/'content',tmp_path/'secrets',admin_origin='http://testserver')) as client:
        assert client.post('/api/auth/login',json={'username':'owner','password':'long-enough-test-password'},headers=ORIGIN).status_code==200
        yield client


def node(client):
    result=client.post('/api/gpu/nodes',json={'name':'Test GPU','hub':'http://testserver'},headers=ORIGIN)
    assert result.status_code==200,result.text
    pair=json.loads(base64.urlsafe_b64decode(result.json()['pairingCode']))
    return pair,Fernet(pair['key'].encode())


def send(client,pair,cipher,action,**extra):
    nonce=uuid.uuid4().hex
    encrypted=cipher.encrypt(json.dumps({'nonce':nonce,'action':action,**extra}).encode()).decode()
    response=client.post('/api/gpu-agent/'+pair['node'],json={'message':encrypted})
    assert response.status_code==200,response.text
    value=json.loads(cipher.decrypt(response.json()['message'].encode()))
    assert value.pop('nonce')==nonce
    return value


def bundle():
    stream=io.BytesIO()
    with zipfile.ZipFile(stream,'w') as z:
        for name,content in {'run.py':'print("test")','server_manage.py':'#test','bundle_manifest.json':'{"build_id":"test"}'}.items():z.writestr('idea2_fed_agentic_uav/'+name,content)
    return stream.getvalue()


def queue(client,pair):
    response=client.post('/api/gpu/jobs',data={'node':pair['node'],'gpu':'0'},files={'file':('server_training_bundle.zip',bundle(),'application/zip')},headers=ORIGIN)
    assert response.status_code==200,response.text
    return response.json()


def test_admin_and_encrypted_worker_boundaries(portal):
    pair,cipher=node(portal)
    assert portal.post('/api/gpu-agent/'+pair['node'],json={'message':'forged'}).status_code==403
    nonce=uuid.uuid4().hex;message=cipher.encrypt(json.dumps({'nonce':nonce,'action':'poll'}).encode()).decode()
    assert portal.post('/api/gpu-agent/'+pair['node'],json={'message':message}).status_code==200
    assert portal.post('/api/gpu-agent/'+pair['node'],json={'message':message}).status_code==403
    view=portal.get('/api/gpu').json()
    assert 'key' not in view['nodes'][0] and 'nonces' not in view['nodes'][0]
    assert portal.post('/api/gpu/nodes',json={'name':'bad','hub':'http://testserver'}).status_code==403
    portal.cookies.clear()
    assert portal.get('/api/gpu').status_code==401


def test_queue_transfer_report_and_result_completion(portal):
    pair,cipher=node(portal);job=queue(portal,pair)
    assert send(portal,pair,cipher,'poll')['job']['id']==job['id']
    package=send(portal,pair,cipher,'bundle',job=job['id'])
    assert hashlib.sha256(base64.b64decode(package['data'])).hexdigest()==package['sha256']
    expected_results=bundle()
    for kind,data in (('report',b'<h1>experiment</h1>'),('results',expected_results)):
        send(portal,pair,cipher,'chunk',job=job['id'],kind=kind,offset=0,data=base64.b64encode(data).decode())
        # Retrying a lost chunk response is idempotent.
        send(portal,pair,cipher,'chunk',job=job['id'],kind=kind,offset=0,data=base64.b64encode(data).decode())
        send(portal,pair,cipher,'finish',job=job['id'],kind=kind,size=len(data),sha256=hashlib.sha256(data).hexdigest())
    send(portal,pair,cipher,'done',job=job['id'])
    result=portal.get('/api/gpu').json()['jobs'][0]
    assert result['status']=='completed' and set(result['artifacts'])=={'report','results'}
    report=portal.get('/api/gpu/jobs/'+job['id']+'/artifact/report')
    assert report.status_code==200 and 'sandbox' in report.headers['content-security-policy']
    assert portal.get('/api/gpu/jobs/'+job['id']+'/artifact/results').content==expected_results


def test_busy_node_invalid_zip_and_node_isolation(portal):
    pair,cipher=node(portal);job=queue(portal,pair)
    assert portal.post('/api/gpu/jobs',data={'node':pair['node']},files={'file':('bad.zip',b'invalid')},headers=ORIGIN).status_code==422
    assert portal.post('/api/gpu/jobs',data={'node':pair['node']},files={'file':('source.zip',bundle())},headers=ORIGIN).status_code==409
    other,key=node(portal)
    message=key.encrypt(json.dumps({'nonce':uuid.uuid4().hex,'action':'bundle','job':job['id']}).encode()).decode()
    assert portal.post('/api/gpu-agent/'+other['node'],json={'message':message}).status_code==404
    assert portal.post('/api/gpu/jobs/'+job['id']+'/stop',headers=ORIGIN).status_code==200
    assert portal.get('/api/gpu').json()['jobs'][0]['status']=='stopped'
