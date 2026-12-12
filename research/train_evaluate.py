"""Synthetic feasibility experiment. Not a human-subject accuracy study. Requires numpy only."""
import numpy as np,json,csv,hashlib,time
from pathlib import Path
OUT=Path(__file__).resolve().parent/'experiment';OUT.mkdir(exist_ok=True)
NAMES=['correct','partial','incorrect'];FEATURES=['target_error','range_ratio','reaction_seconds','head_rms_radians','valid_fraction','target_dwell_fraction','path_efficiency','orthogonal_error']
def generate(seed,stress=False):
 r=np.random.default_rng(seed);X=[];Y=[];groups=[]
 for person in range(60):
  bias=r.normal(0,.025 if not stress else .07,2);scale=r.normal(1,.07);noise=r.uniform(.012,.04)*(2 if stress else 1)
  for label in range(3):
   for trial in range(24):
    theta=(trial%8)*np.pi/4;direction=np.array([np.cos(theta),np.sin(theta)]);target=.3*direction
    gain=np.clip(r.normal([1,.68,.3][label],[.13,.2,.3][label]),-.3,1.5)*scale
    delay=np.clip(r.normal([.28,.65,1.05][label],.24),.06,2.2)
    wrong=r.normal(0,[.12,.3,.8][label]);rotation=np.array([[np.cos(wrong),-np.sin(wrong)],[np.sin(wrong),np.cos(wrong)]])
    t=np.arange(60)/20;progress=1-np.exp(-np.maximum(0,t-delay)/.23)
    gaze=progress[:,None]*gain*(rotation@target)+bias+r.normal(0,noise,(60,2))
    head=r.normal(0,[.025,.06,.12][label],(60,2))+np.sin(t[:,None]*2)*r.uniform(0,.07)
    valid=r.random(60)>r.uniform(.0,[.07,.18,.32][label]);valid[0]=True
    err=np.linalg.norm(gaze-target,axis=1);proj=gaze@direction;orth=gaze@np.array([-direction[1],direction[0]])
    reached=np.flatnonzero(valid & (proj>.12));reaction=float(t[reached[0]]) if len(reached) else 3.
    v=gaze[valid];path=np.linalg.norm(np.diff(v,axis=0),axis=1).sum()
    X.append([float(np.mean(err[valid & (t>=1)])),float(np.quantile(proj[valid],.9)/.3),reaction,float(np.sqrt(np.mean(head**2))),float(valid.mean()),float(np.mean(err[valid]<.12)),float(np.linalg.norm(v[-1]-v[0])/max(path,1e-6)),float(np.mean(abs(orth[valid])))])
    Y.append(label);groups.append(person)
 return np.array(X),np.array(Y),np.array(groups)
def metrics(y,p):
 c=np.zeros((3,3),int);np.add.at(c,(y,p),1);tp=np.diag(c);pr=tp/np.maximum(1,c.sum(0));re=tp/np.maximum(1,c.sum(1));f=2*pr*re/np.maximum(1e-12,pr+re)
 return dict(accuracy=float((y==p).mean()),macro_f1=float(f.mean()),precision=pr.tolist(),recall=re.tolist(),f1=f.tolist(),confusion=c.tolist(),n=len(y))
def softmax(a):
 e=np.exp(a-a.max(1,keepdims=True));return e/e.sum(1,keepdims=True)
X,y,g=generate(3310);train=g<36;val=(g>=36)&(g<48);test=g>=48
mu=X[train].mean(0);sd=X[train].std(0);Z=np.column_stack([np.ones(len(X)),(X-mu)/sd]);best=None;history=[]
for reg in [.0001,.001,.01,.1]:
 w=np.zeros((9,3));truth=np.eye(3)[y[train]]
 for epoch in range(1800):
  grad=Z[train].T@(softmax(Z[train]@w)-truth)/train.sum();grad[1:]+=reg*w[1:];w-=.08*grad
 score=metrics(y[val],(Z[val]@w).argmax(1));history.append({'l2':reg,'validation':score})
 if best is None or score['macro_f1']>best[0]:best=(score['macro_f1'],reg,w.copy())
w=best[2];pred=(Z[test]@w).argmax(1);result=metrics(y[test],pred)
SX,SY,SG=generate(93310,True);sp=(np.column_stack([np.ones(len(SX)),(SX-mu)/sd])@w).argmax(1)
# Baseline always predicts class 0; balanced held-out dataset.
baseline=metrics(y[test],np.zeros(test.sum(),int))
# Cluster bootstrap over the 12 held-out synthetic profiles, not frame bootstrap.
r=np.random.default_rng(42);boot=[];ids=np.unique(g[test])
for _ in range(1000):
 ix=np.concatenate([np.flatnonzero(g==k) for k in r.choice(ids,len(ids),replace=True)]);boot.append(metrics(y[ix],(Z[ix]@w).argmax(1))['accuracy'])
report={'data_type':'synthetic_only','seed':3310,'profiles':60,'trials':len(y),'frames_per_trial':60,'simulated_trial_seconds':3,'classes':NAMES,'features':FEATURES,'split':{'train_profiles':36,'validation_profiles':12,'test_profiles':12,'train_trials':int(train.sum()),'validation_trials':int(val.sum()),'test_trials':int(test.sum())},'model':'standardized multinomial logistic regression implemented with NumPy','epochs':1800,'learning_rate':.08,'selected_l2':best[1],'validation_candidates':history,'test':result,'baseline':baseline,'stress':metrics(SY,sp),'synthetic_profile_bootstrap_accuracy_95_percentile':np.quantile(boot,[.025,.975]).tolist(),'limitations':['Labels are simulator scenario IDs, not independent expert annotations.','Held-out synthetic profiles still use the same generator.','Metrics do not establish real-user accuracy or health benefit.','The trained coefficients are integrated into Blink; reported metrics exclude UI quality guards.']}
(OUT/'metrics.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
(OUT/'model.json').write_text(json.dumps({'features':FEATURES,'classes':NAMES,'mean':mu.tolist(),'std':sd.tolist(),'weights':w.tolist(),'synthetic_only':True},indent=2),encoding='utf-8')
with (OUT/'synthetic_features.csv').open('w',newline='',encoding='utf-8') as f:
 wr=csv.writer(f);wr.writerow(['synthetic_profile','split','label']+FEATURES)
 for i in range(len(y)):wr.writerow([g[i],'train' if train[i] else 'validation' if val[i] else 'test',NAMES[y[i]]]+X[i].tolist())
assert not (set(g[train])&set(g[test]));assert np.isfinite(w).all();assert result['n']==864
print(json.dumps(report,ensure_ascii=False,indent=2))
