# Sinh bộ số liệu giả định cho đại lý phân bón, thuốc BVTV, vật tư nông nghiệp (ngành 'input').
# 30 ngày bán hàng + các lô nhập cũ (để có LOT sắp / đã hết hạn, hàng chậm luân chuyển).
# Ngày trong bộ mẫu được dời theo ngày nạp (meta.sampleEnd = ngày cuối của bộ mẫu).
# Chạy: python3 scripts/gen-agri-input-sample.py  → functions/_lib/samples/agri-input-30d.json
import json, random, datetime as dt, copy, os
random.seed(20261215)
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SEED=json.load(open(os.path.join(ROOT,'functions/_lib/seed-state.json')))
END=dt.date(2026,12,15); DAYS=30; D0=END-dt.timedelta(days=DAYS-1)
iso=lambda d:d.isoformat()
day=lambda i:D0+dt.timedelta(days=i)

S=copy.deepcopy(SEED)
for k in ['categories','products','warehouses','suppliers','customers','locations','audit','recalcLogs','users']: S[k]=[]
for k in S['docs']: S['docs'][k]=[]
S['derived']={}; S.pop('currentUser',None)
S['settings'].update({'company':'Đại lý Vật tư Nông nghiệp Xanh Cao Nguyên','bizType':'input','requireLocation':False,'requireApproval':True,'agingDays':180,
  'expiryWarnDays':90,'licFert':'125/2024/GCN-ĐKBB-PB','licFertExp':iso(END+dt.timedelta(days=410)),'licPest':'87/2023/GCN-BVTV','licPestExp':iso(END+dt.timedelta(days=52))})
for r in ('Kế toán','Quản lý'):
    if r in S['roles'] and 'debt' not in S['roles'][r]['perms']: S['roles'][r]['perms'].append('debt')
S['roles']['Bán hàng hiện trường']={'perms':['field','create_outbound'],'desc':'Nhân viên bán hàng, giao hàng cho đại lý, nông dân'}
S['roles']['Thủ kho hiện trường']={'perms':['field','create_receipt'],'desc':'Nhận hàng nhập kho tại kho, cửa hàng'}
DIR,ACC,STK,SAL,FS,FK='Nguyễn Văn Hòa','Trần Thị Thu','Lê Văn Đức','Phạm Thị Ngọc','Võ Minh Tâm','Đỗ Văn Khánh'
S['users']=[
 {'id':'U1','name':DIR,'title':'Chủ đại lý','role':'Quản trị viên','status':'Active'},
 {'id':'U2','name':ACC,'title':'Kế toán','role':'Kế toán','status':'Active'},
 {'id':'U3','name':STK,'title':'Thủ kho','role':'Thủ kho','status':'Active'},
 {'id':'U4','name':SAL,'title':'Kinh doanh','role':'Kinh doanh','status':'Active'},
 {'id':'U5','name':FS,'title':'Nhân viên bán hàng thị trường','role':'Bán hàng hiện trường','status':'Active'},
 {'id':'U6','name':FK,'title':'Thủ kho cửa hàng Ea Kar','role':'Thủ kho hiện trường','status':'Active'},
]
S['categories']=['Phân bón','Thuốc BVTV','Giống cây trồng','Vật tư']
S['units']=sorted(set(S['units']+['Bao','Chai','Gói','Kg','Lít','Cái','Thùng']))

def ts(d,h=8,m=0): return (dt.datetime.combine(d,dt.time(h,m))-dt.timedelta(hours=7)).strftime('%Y-%m-%dT%H:%M:00.000Z')
# id, code, tên, nhóm, ĐVT, ĐVT quy đổi, hệ số, VAT, loại vật tư, số ĐK, hạn lưu hành (ngày so với END), hoạt chất, NSX, nhóm độc, hạn dùng (tháng), giá mua, giá bán, tồn tối thiểu
PR=[
 ('P1','PB-NPK16','Phân NPK 16-16-8+TE (bao 50 kg)','Phân bón','Bao','Kg',50,'5%','Phân bón','QĐ 1520/QĐ-BVTV-PB',900,'N 16%; P2O5 16%; K2O 8%; TE','Công ty CP Phân bón Tây Nguyên Xanh','',36,640000,705000,40),
 ('P2','PB-URE','Phân Urê hạt đục (bao 50 kg)','Phân bón','Bao','Kg',50,'5%','Phân bón','QĐ 0881/QĐ-BVTV-PB',700,'N 46,3%','Công ty CP Phân bón Tây Nguyên Xanh','',36,560000,610000,40),
 ('P3','PB-DAP','Phân DAP 18-46 (bao 50 kg)','Phân bón','Bao','Kg',50,'5%','Phân bón','QĐ 2214/QĐ-BVTV-PB',40,'N 18%; P2O5 46%','Nhà phân phối cấp 1 Hưng Thịnh','',36,890000,965000,20),
 ('P4','PB-KALI','Phân Kali clorua MOP (bao 50 kg)','Phân bón','Bao','Kg',50,'5%','Phân bón','QĐ 1107/QĐ-BVTV-PB',820,'K2O 60%','Nhà phân phối cấp 1 Hưng Thịnh','',36,610000,665000,30),
 ('P5','PB-HCVS','Phân hữu cơ vi sinh (bao 25 kg)','Phân bón','Bao','Kg',25,'5%','Phân bón','QĐ 3015/QĐ-BVTV-PB',650,'Hữu cơ 15%; vi sinh vật cố định đạm','Công ty CP Vật tư Nông nghiệp Đại Phát','',18,145000,175000,30),
 ('P6','PB-LA','Phân bón lá vi lượng (chai 500 ml)','Phân bón','Chai','',0,'5%','Phân bón','',None,'Zn, B, Mg, Cu chelate','Công ty CP Vật tư Nông nghiệp Đại Phát','',24,38000,52000,50),
 ('P7','TB-ABA','Thuốc trừ sâu Abamectin 36 g/l EC (chai 450 ml)','Thuốc BVTV','Chai','Thùng',40,'5%','Thuốc bảo vệ thực vật','Số ĐK 4.512/CNĐKT-BVTV',300,'Abamectin 36 g/l','Công ty TNHH Nông dược Phương Nam','III',24,72000,92000,60),
 ('P8','TB-EMA','Thuốc trừ sâu Emamectin benzoate 5% WG (gói 100 g)','Thuốc BVTV','Gói','',0,'5%','Thuốc bảo vệ thực vật','Số ĐK 3.870/CNĐKT-BVTV',-12,'Emamectin benzoate 5%','Công ty TNHH Nông dược Phương Nam','III',24,26000,36000,80),
 ('P9','TB-MAN','Thuốc trừ bệnh Mancozeb 80% WP (gói 1 kg)','Thuốc BVTV','Gói','',0,'5%','Thuốc bảo vệ thực vật','Số ĐK 2.204/CNĐKT-BVTV',500,'Mancozeb 80%','Công ty TNHH Nông dược Phương Nam','IV',36,118000,145000,40),
 ('P10','TB-HEX','Thuốc trừ bệnh Hexaconazole 5% SC (chai 1 lít)','Thuốc BVTV','Chai','',0,'5%','Thuốc bảo vệ thực vật','Số ĐK 1.976/CNĐKT-BVTV',38,'Hexaconazole 5%','Công ty CP Thuốc BVTV Sông Hồng','III',24,98000,125000,30),
 ('P11','TB-GLU','Thuốc trừ cỏ Glufosinate ammonium 150 g/l SL (chai 1 lít)','Thuốc BVTV','Chai','Thùng',12,'5%','Thuốc bảo vệ thực vật','Số ĐK 5.033/CNĐKT-BVTV',760,'Glufosinate ammonium 150 g/l','Công ty CP Thuốc BVTV Sông Hồng','II',24,135000,165000,40),
 ('P12','TB-COP','Thuốc trừ bệnh Copper hydroxide 77% WP (gói 500 g)','Thuốc BVTV','Gói','',0,'5%','Thuốc bảo vệ thực vật','',None,'Copper hydroxide 77%','Công ty CP Thuốc BVTV Sông Hồng','IV',36,64000,82000,30),
 ('P13','GI-BAP','Hạt giống bắp lai (bao 10 kg)','Giống cây trồng','Bao','',0,'KCT','Giống cây trồng','QĐ 452/QĐ-TT-CCN',1000,'Ngô lai đơn','Công ty TNHH Giống cây trồng Hòa Bình','',12,1150000,1290000,10),
 ('P14','VT-BINH','Bình phun điện 16 lít','Vật tư','Cái','',0,'10%','Vật tư, dụng cụ','',None,'','Công ty CP Vật tư Nông nghiệp Đại Phát','',0,520000,650000,5),
 ('P15','VT-LUOI','Lưới che nắng 70% (cuộn 50 m)','Vật tư','Cái','',0,'10%','Vật tư, dụng cụ','',None,'','Công ty CP Vật tư Nông nghiệp Đại Phát','',0,780000,920000,3),
 ('P16','VT-ONG','Ống tưới nhỏ giọt PE 16 mm (cuộn 200 m)','Vật tư','Cái','',0,'10%','Vật tư, dụng cụ','',None,'','Công ty CP Vật tư Nông nghiệp Đại Phát','',0,640000,760000,5),
]
P={}
for (i,c,n,cat,u,au,af,vat,pt,reg,regd,ing,mk,tox,sh,buy,sell,mn) in PR:
    p={'id':i,'code':c,'name':n,'unit':u,'altUnit':au,'altFactor':af or '','category':cat,'vat':vat,'kind':'','spec':'','alias':'','status':'Active','minStock':mn,'trackLot':True,'trackFifo':True,'weightKg':'','defSupplier':'',
       'ptype':pt,'regNo':reg,'regExpiry':iso(END+dt.timedelta(days=regd)) if regd is not None else '','ingredient':ing,'maker':mk,'toxic':tox,'shelfMonths':sh or '','createdAt':ts(D0-dt.timedelta(days=200)),'createdBy':DIR}
    if pt=='Phân bón' and au=='Kg': p['altUnit']=''; p['altFactor']=''; p['spec']='Bao %d kg'%af; p['weightKg']=af
    if au=='Thùng': p['altFactor']=af
    S['products'].append(p); P[i]=dict(p,buy=buy,sell=sell)
S['warehouses']=[{'id':'W1','code':'KHO-TONG','name':'Kho tổng Buôn Ma Thuột','status':'Active','manager':STK,'location':'Đường Nguyễn Văn Linh, TP. Buôn Ma Thuột, Đắk Lắk'},
                 {'id':'W2','code':'CH-EAKAR','name':'Cửa hàng Ea Kar','status':'Active','manager':FK,'location':'Thị trấn Ea Kar, Đắk Lắk'}]
S['locations']=[{'id':'LOC%d'%(i+1),'code':c,'name':c,'zone':z,'status':'Active','createdBy':DIR,'warehouseId':w} for i,(c,z,w) in enumerate([('Khu phân bón','Phân bón','W1'),('Kho thuốc BVTV (khóa riêng)','Thuốc BVTV','W1'),('Kệ vật tư','Vật tư','W1'),('Kho cửa hàng','Chung','W2')])]
LOCOF=lambda pid,w: 'Kho cửa hàng' if w=='W2' else ('Kho thuốc BVTV (khóa riêng)' if P[pid]['category']=='Thuốc BVTV' else 'Khu phân bón' if P[pid]['category'] in ('Phân bón','Giống cây trồng') else 'Kệ vật tư')

SUP=[('S1','NCC-PBTN','Công ty CP Phân bón Tây Nguyên Xanh','Công ty sản xuất','6001112233','KCN Hòa Phú, TP. Buôn Ma Thuột',['P1','P2']),
     ('S2','NCC-HT','Nhà phân phối cấp 1 Hưng Thịnh','Nhà phân phối / đại lý cấp 1','6003344556','Quốc lộ 14, Cư M\'gar',['P3','P4']),
     ('S3','NCC-DP','Công ty CP Vật tư Nông nghiệp Đại Phát','Nhà phân phối / đại lý cấp 1','0312233445','Quận Bình Tân, TP. Hồ Chí Minh',['P5','P6','P14','P15','P16']),
     ('S4','NCC-PN','Công ty TNHH Nông dược Phương Nam','Công ty sản xuất','0315566778','KCN Tân Đức, Long An',['P7','P8','P9']),
     ('S5','NCC-SH','Công ty CP Thuốc BVTV Sông Hồng','Nhà nhập khẩu','0109988776','KCN Phố Nối A, Hưng Yên',['P10','P11','P12']),
     ('S6','NCC-HB','Công ty TNHH Giống cây trồng Hòa Bình','Công ty sản xuất','4201234567','TP. Pleiku, Gia Lai',['P13'])]
S['suppliers']=[{'id':i,'code':c,'name':n,'kind':k,'tax':t,'address':a+(', Đắk Lắk' if 'Đắk' not in a and ('Buôn' in a or 'Cư' in a) else ''),'idNo':'','bank':'Vietcombank %012d'%random.randint(0,10**12-1),
  'phone':'028 %07d'%random.randint(0,10**7-1),'email':'','contact':'Phòng kinh doanh','status':'Active','note':'Giao hàng tận kho, xuất hóa đơn điện tử'} for (i,c,n,k,t,a,_) in SUP]
SOF={pid:s[0] for s in SUP for pid in s[6]}
CUS=[('C1','DL-01','Đại lý vật tư Hai Thắng','Đại lý cấp 2','Xã Ea Kmút, Ea Kar',30),('C2','DL-02','Đại lý Phước Lộc','Đại lý cấp 2','Thị trấn Phước An, Krông Pắc',30),
     ('C3','DL-03','Đại lý Tư Hiền','Đại lý cấp 2','Xã Cư Ni, Ea Kar',30),('C4','DL-04','Đại lý Thanh Bình','Đại lý cấp 2','Xã Ea Kênh, Krông Pắc',21),
     ('C5','CH-01','Cửa hàng vật tư Minh Phát','Cửa hàng bán lẻ','Xã Ea Tóh, Krông Năng',15),('C6','HTX-01','HTX Nông nghiệp Ea Kar','HTX, trang trại','Thị trấn Ea Kar',45),
     ('C7','TT-01','Trang trại cà phê Ba Hùng','HTX, trang trại','Xã Hòa Thắng, TP. Buôn Ma Thuột',15),('C8','ND-01','Ông Y Bhin Niê','Nông dân, tổ hợp tác','Buôn Ea Kmăt, Ea Kar',7),
     ('C9','ND-02','Bà Nguyễn Thị Lài','Nông dân, tổ hợp tác','Xã Ea Ô, Ea Kar',7),('C10','ND-03','Ông Trần Văn Sửu','Nông dân, tổ hợp tác','Xã Cư Bông, Ea Kar',7),
     ('C11','ND-04','Tổ hợp tác sầu riêng Ea Păl','Nông dân, tổ hợp tác','Xã Ea Păl, Ea Kar',14),('C12','DN-01','Công ty TNHH Cà phê Đông Nguyên','Doanh nghiệp','KCN Hòa Phú, TP. Buôn Ma Thuột',30)]
S['customers']=[{'id':i,'code':c,'name':n,'kind':k,'country':'Việt Nam','tax':('60%08d'%random.randint(0,10**8-1)) if k in ('Đại lý cấp 2','Doanh nghiệp','HTX, trang trại','Cửa hàng bán lẻ') else '','address':a+', Đắk Lắk',
  'phone':'09%08d'%random.randint(0,10**8-1),'email':'','contact':n.split(' ',2)[-1],'status':'Active','note':'Hạn thanh toán %d ngày'%dd} for (i,c,n,k,a,dd) in CUS]
DUE={c[0]:c[5] for c in CUS}

seq=0; counters={}; pays=[]; npay={'PAY':0,'RECEIPT':0}
def mkdoc(kind,prefix,d,by,status='POSTED',**kw):
    global seq
    seq+=1; counters[kind]=counters.get(kind,0)+1
    t=ts(d,7+seq%10,(seq*7)%60)
    doc={'id':'D%d'%seq,'no':'%s%03d'%(prefix,counters[kind]),'seq':seq,'date':iso(d),'status':status,'createdAt':t,'createdBy':by}
    if status=='POSTED': doc.update({'history':[{'at':t,'by':ACC,'to':'POSTED','from':'APPROVED','reason':''}],'postedAt':t,'postedBy':ACC})
    elif status=='SUBMITTED': doc['history']=[{'at':t,'by':by,'to':'SUBMITTED','from':'DRAFT','reason':'Hiện trường'}]
    else: doc['history']=[]
    doc.update(kw); S['docs'][kind].append(doc); return doc
def pay(typ,party,pid,d,amount,docIds,method,note,account=''):
    npay[typ]+=1
    pays.append({'id':'PAY%04d%s'%(len(pays)+1,typ[0]),'no':('PC' if typ=='PAY' else 'PT')+'%04d'%npay[typ],'type':typ,'party':party,'partyId':pid,'date':iso(d),'amount':int(round(amount)),
                 'method':method,'account':account,'note':note,'docIds':docIds,'status':'POSTED','createdBy':ACC,'createdAt':ts(d,16,30)})
amt=lambda d:sum(l['qty']*l['price'] for l in d['lines'])
r1k=lambda x:int(round(x/1000.0))*1000
stock={}  # (pid,w) -> qty
lotn={}
def lot_of(pid,d):
    k=(pid,d); lotn[k]=lotn.get(k,0)+1
    return '%s-%s%s'%(P[pid]['code'],d.strftime('%y%m%d'),'' if lotn[k]==1 else '-%d'%lotn[k])
def receipt(d,sid,items,w='W1',by=STK,status='POSTED',mfg_back=(20,90),exp_override=None,note='',field=False):
    lines=[]
    for n,(pid,q) in enumerate(items):
        m=d-dt.timedelta(days=random.randint(*mfg_back)); sh=P[pid]['shelfMonths']
        e=exp_override.get(pid) if exp_override and pid in exp_override else (iso(m+dt.timedelta(days=int(sh*30.4))) if sh else '')
        price=r1k(P[pid]['buy']*random.uniform(0.97,1.02))
        lines.append({'lineNo':n+1,'productId':pid,'lot':lot_of(pid,d),'location':LOCOF(pid,w),'qty':q,'price':price,'unit':P[pid]['unit'],'mfgDate':iso(m) if sh else '','expDate':e})
        if status=='POSTED': stock[(pid,w)]=stock.get((pid,w),0)+q
    kw=dict(warehouseId=w,supplierId=sid,purchaseDoc='invoice',invoiceNo='1C26T%s %07d'%(random.choice('AKM'),random.randint(1000,99999)),invoiceDate=iso(d),deliverer='Xe giao hàng của nhà cung cấp',
            dueDate=iso(d+dt.timedelta(days=30)),poNo='ĐĐH-%s'%d.strftime('%d%m%y'),lines=lines,note=note or 'Nhận hàng theo đơn đặt hàng, kiểm đếm đủ, nhãn còn nguyên.')
    if field: kw.update(fieldBy=by,fieldAt=ts(d,15))
    return mkdoc('receipts','NK',d,by,status,**kw)

# ---- Lô nhập cũ (trước kỳ): tạo LOT sắp hết hạn, đã hết hạn, hàng chậm luân chuyển ----
old=END-dt.timedelta(days=230)
receipt(old,'S4',[('P7',160),('P8',400),('P9',120)],exp_override={'P8':iso(END-dt.timedelta(days=9)),'P7':iso(END+dt.timedelta(days=41))},note='Lô nhập đầu vụ mưa.')
receipt(old+dt.timedelta(days=12),'S5',[('P10',90),('P11',96),('P12',80)],exp_override={'P10':iso(END+dt.timedelta(days=63))})
receipt(old+dt.timedelta(days=25),'S3',[('P14',12),('P15',8),('P16',10),('P6',150)])
receipt(old+dt.timedelta(days=40),'S6',[('P13',30)],exp_override={'P13':iso(END+dt.timedelta(days=28))})
receipt(END-dt.timedelta(days=75),'S1',[('P1',220),('P2',200),('P5',120)])
receipt(END-dt.timedelta(days=62),'S2',[('P3',90),('P4',140)])
receipt(END-dt.timedelta(days=55),'S1',[('P1',80),('P2',60),('P5',60)],w='W2')
receipt(END-dt.timedelta(days=50),'S4',[('P7',80),('P8',150),('P9',60)],w='W2')

# ---- 30 ngày: nhập bổ sung + bán hàng ----
REST={5:('S1',[('P1',200),('P2',160)],'W1'),9:('S2',[('P3',60),('P4',100)],'W1'),12:('S4',[('P7',120),('P8',300),('P9',100)],'W1'),
      15:('S5',[('P10',60),('P11',72),('P12',60)],'W1'),19:('S1',[('P1',100),('P5',80)],'W2'),22:('S3',[('P6',120),('P14',10),('P16',6)],'W1'),26:('S2',[('P3',50),('P4',60)],'W2')}
FRESHSEASON=['P1','P2','P4','P5','P1','P2','P3','P7','P8','P9','P11','P6','P10','P12','P13','P14','P16','P15']
outs=[]
for i in range(DAYS):
    d=day(i)
    if i in REST:
        sid,items,w=REST[i]; r=receipt(d,sid,items,w=w)
        if i in (5,12):
            fa=r1k(random.uniform(1.8e6,3.2e6)); tv=sum(l['qty']*l['price'] for l in r['lines']); al={}; used=0
            for n,l in enumerate(r['lines']):
                v=(fa-used) if n==len(r['lines'])-1 else int(round(fa*l['qty']*l['price']/tv)); al[str(l['lineNo'])]=v; used+=v
            mkdoc('costs','CP',d,STK,receiptId=r['id'],receiptIds=[r['id']],invoiceNo='',note='Cước xe chở hàng về kho',
              lines=[{'lineNo':1,'type':'freight','desc':'Cước xe tải từ kho nhà cung cấp về kho','amount':fa,'method':'value','params':{},'capitalize':True,'sign':1,'alloc':al}])
    for _ in range(random.choice([1,2,2,3])):
        c=random.choice(S['customers']); w='W2' if c['address'].find('Ea Kar')>=0 and random.random()<0.7 else 'W1'
        big=c['kind'] in ('Đại lý cấp 2','HTX, trang trại','Doanh nghiệp')
        lines=[]
        for pid in random.sample(FRESHSEASON,random.randint(1,4 if big else 3)):
            if any(l['productId']==pid for l in lines): continue
            u=P[pid]['unit']; base={'Bao':(10,40) if big else (1,6),'Chai':(12,48) if big else (1,6),'Gói':(20,100) if big else (2,10),'Cái':(1,3)}[u]
            q=random.randint(*base); av=stock.get((pid,w),0)
            if av<q: continue
            stock[(pid,w)]=av-q
            disc=0.96 if c['kind']=='Đại lý cấp 2' else 1.0
            lines.append({'lineNo':len(lines)+1,'productId':pid,'qty':q,'price':r1k(P[pid]['sell']*disc)})
        if not lines: continue
        by=FS if (c['kind'].startswith('Nông dân') or w=='W2') and random.random()<0.6 else SAL
        kw=dict(warehouseId=w,outType='Sales',customerId=c['id'],refNo='',lines=lines,dueDate=iso(d+dt.timedelta(days=DUE[c['id']])),vatNo='1C26T%s %07d'%('X',random.randint(1000,99999)),
                note=('Giao tận vườn, khách ký phiếu giao hàng.' if c['kind'].startswith('Nông dân') else 'Giao theo đơn đặt hàng của đại lý.'))
        if by==FS: kw.update(fieldBy=FS,fieldAt=ts(d,14))
        o=mkdoc('outbounds','XK',d,by,**kw); outs.append(o)

# Hủy hàng: bao phân bị rách, ẩm (cửa hàng)
r_w2=[r for r in S['docs']['receipts'] if r['warehouseId']=='W2' and any(l['productId']=='P5' for l in r['lines'])][0]
l5=[l for l in r_w2['lines'] if l['productId']=='P5'][0]
if stock.get(('P5','W2'),0)>=3:
    stock[('P5','W2')]-=3
    mkdoc('disposals','HUY',day(17),STK,warehouseId='W2',approver=DIR,reason='Bao phân hữu cơ rách, ướt do dột mái kho cửa hàng',lines=[{'lineNo':1,'productId':'P5','lot':l5['lot'],'qty':3}])

# ---- Phiếu từ hiện trường đang chờ văn phòng xử lý (ngày cuối) ----
pend=[('C8',[('P1',4),('P7',3)],'W2','SUBMITTED'),('C10',[('P2',3),('P9',4)],'W2','SUBMITTED'),('C3',[('P1',15),('P4',10)],'W2','DRAFT')]
for cid,items,w,stt in pend:
    lines=[{'lineNo':n+1,'productId':pid,'qty':q,'price':r1k(P[pid]['sell']*(0.96 if cid=='C3' else 1))} for n,(pid,q) in enumerate(items) if stock.get((pid,w),0)>=q]
    if lines: mkdoc('outbounds','XK',END,FS,stt,warehouseId=w,outType='Sales',customerId=cid,refNo='',lines=lines,dueDate=iso(END+dt.timedelta(days=DUE[cid])),fieldBy=FS,fieldAt=ts(END,15),
                    note='Đơn lập tại hiện trường. Thu công nợ.' if stt!='DRAFT' else 'Đơn lập tại hiện trường, chờ chụp phiếu giao có chữ ký.')
receipt(END,'S4',[('P8',200),('P9',80)],w='W2',by=FK,status='SUBMITTED',field=True,note='Nhận hàng tại cửa hàng Ea Kar, đủ số lượng.')

# ---- Thanh toán ----
for r in S['docs']['receipts']:
    if r['status']!='POSTED': continue
    d=dt.date.fromisoformat(r['date']); a=amt(r)
    if d<D0: pay('PAY','supplier',r['supplierId'],d+dt.timedelta(days=30),a,[r['id']],'Chuyển khoản','Thanh toán tiền hàng – '+r['no'])
    elif d+dt.timedelta(days=30)<=END: pay('PAY','supplier',r['supplierId'],d+dt.timedelta(days=30),a,[r['id']],'Chuyển khoản','Thanh toán tiền hàng – '+r['no'])
    elif random.random()<0.3: pay('PAY','supplier',r['supplierId'],d+dt.timedelta(days=3),round(a*0.3,-3),[r['id']],'Chuyển khoản','Ứng trước 30% – '+r['no'])
late={'C4','C11'}
for o in outs:
    d=dt.date.fromisoformat(o['date']); a=amt(o); due=dt.date.fromisoformat(o['dueDate'])
    if o['customerId'] in late: continue
    if due<=END and random.random()<0.85: pay('RECEIPT','customer',o['customerId'],due-dt.timedelta(days=random.randint(0,3)),a,[o['id']],random.choice(['Chuyển khoản','Chuyển khoản','Tiền mặt']),'Thu tiền hàng – '+o['no'])
    elif due>END and random.random()<0.25: pay('RECEIPT','customer',o['customerId'],min(END,d+dt.timedelta(days=2)),round(a*0.5,-3),[o['id']],'Tiền mặt' if o['customerId'].startswith('C') and 'Nông' in next(c['kind'] for c in S['customers'] if c['id']==o['customerId']) else 'Chuyển khoản','Thu trước 50% – '+o['no'])
S['payments']=sorted(pays,key=lambda p:(p['date'],p['no']))
S['meta']={'seq':seq,'counters':counters,'idn':0,'sampleEnd':iso(END)}
out=os.path.join(ROOT,'functions/_lib/samples/agri-input-30d.json')
json.dump(S,open(out,'w'),ensure_ascii=False)
print({k:len(v) for k,v in S['docs'].items()},'payments',len(pays),'bytes',os.path.getsize(out))
