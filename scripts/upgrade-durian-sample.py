# Bổ sung vào bộ mẫu sầu riêng (durian-30d.json) các tính năng mới: ngành kinh doanh, MSVT/CSĐG,
# vai trò + tài khoản nhập liệu hiện trường, phiếu cân nhiều lần cân, phiếu hiện trường chờ duyệt.
# Chạy lại nhiều lần vẫn ra cùng kết quả (bắt đầu từ bản gốc trong git nếu đã nâng cấp).
import json, random, datetime as dt, os
random.seed(7)
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
F=os.path.join(ROOT,'functions/_lib/samples/durian-30d.json')
S=json.load(open(F))
if (S.get('meta') or {}).get('upgraded'): print('đã nâng cấp'); raise SystemExit
END=max(d['date'] for k in S['docs'] for d in S['docs'][k])
S['meta']['sampleEnd']=END; S['meta']['upgraded']=2
S['settings'].update({'bizType':'fresh','industries':['durian-cn','domestic-fresh'],'csdgCode':'VN-DLCS-0123'})
S['roles']['Thu mua hiện trường']={'perms':['field','create_receipt'],'desc':'Nhân viên cân hàng, thu mua tại vườn'}
S['roles']['Giao hàng hiện trường']={'perms':['field','create_outbound'],'desc':'Nhân viên xuất hàng, giao cho khách'}
FB='Nguyễn Văn Tài'
S['users'].append({'id':'U6','name':FB,'title':'Nhân viên cân hàng tại vườn','role':'Thu mua hiện trường','status':'Active'})
farms=[s for s in S['suppliers'] if s['kind']=='Nhà vườn']
for i,s in enumerate(farms):
    if i%9!=4: s['msvt']='VN-DLRC-%04d'%(300+i*7)
for i,s in enumerate([x for x in S['suppliers'] if x['kind']!='Nhà vườn']):
    s['msvt']=', '.join('VN-DLRC-%04d'%(500+i*11+j) for j in range(3))
def weighs(q):
    out=[]; left=q
    while left>0:
        w=min(left,round(random.uniform(85,125),1)); out.append(w); left=round(left-w,1)
    return out
fr=[r for r in S['docs']['receipts'] if r.get('purchaseDoc')=='bk02' and str(r.get('deliverer','')).startswith('Tổ cắt')]
for r in fr[-10:]:
    for l in r['lines']: l['weighs']=weighs(l['qty']); l['tare']=0
    r['createdBy']=FB; r['fieldBy']=FB; r['fieldAt']=r['createdAt']; r['payMethod']='Chuyển khoản'
    r['note']=r['note']+' Phiếu cân lập tại vườn trên điện thoại.'
seq=S['meta']['seq']; cnt=S['meta']['counters']
d=dt.date.fromisoformat(END)
t=(dt.datetime.combine(d,dt.time(15,20))-dt.timedelta(hours=7)).strftime('%Y-%m-%dT%H:%M:00.000Z')
for k,(s,q,qb,pa,st) in enumerate([(farms[3],1840,160,96500,'SUBMITTED'),(farms[7],2310,240,95500,'SUBMITTED'),(farms[11],960,0,96000,'DRAFT')]):
    seq+=1; cnt['receipts']=cnt.get('receipts',0)+1
    lot='DN%s-%s'%(d.strftime('%d%m'),s['code'])
    lines=[{'lineNo':1,'productId':'P1','lot':lot,'location':'','qty':q,'price':pa,'unit':'Kg','weighs':weighs(q+12),'tare':12,'mfgDate':'','expDate':''}]
    if qb: lines.append({'lineNo':2,'productId':'P2','lot':lot+'-B','location':'','qty':qb,'price':48000,'unit':'Kg','weighs':weighs(qb),'tare':0,'mfgDate':'','expDate':''})
    w=' + '.join(str(x).replace('.',',') for x in lines[0]['weighs'][:4])+' + …'
    S['docs']['receipts'].append({'id':'D%d'%seq,'no':'NK%03d'%cnt['receipts'],'seq':seq,'date':END,'status':st,'createdAt':t,'createdBy':FB,
      'history':[{'at':t,'by':FB,'to':'SUBMITTED','from':'DRAFT','reason':'Hiện trường'}] if st=='SUBMITTED' else [],
      'warehouseId':'W1','supplierId':s['id'],'deliverer':'Tổ cắt XCN – '+FB,'purchaseDoc':'bk02','bkNo':'','invoiceNo':'','invoiceDate':'','dueDate':END,'payMethod':'Tiền mặt' if k==2 else 'Chuyển khoản',
      'fieldBy':FB,'fieldAt':t,'lines':lines,'note':'Cân: Sầu riêng Monthong (Dona) loại A: '+w+' − bì 12 · Thanh toán: '+('Tiền mặt' if k==2 else 'Chuyển khoản')})
S['meta']['seq']=seq
json.dump(S,open(F,'w'),ensure_ascii=False)
print('ok', END, len(S['docs']['receipts']))
