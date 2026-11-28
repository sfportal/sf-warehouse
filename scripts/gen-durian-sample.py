# Sinh bộ số liệu giả định 30 ngày cho HTX XCN (sầu riêng xuất khẩu Trung Quốc).
import json, random, datetime as dt, copy
random.seed(20261128)
SEED=json.load(open('/home/claude/wh/functions/_lib/seed-state.json'))
D0=dt.date(2026,10,29); DAYS=30; END=D0+dt.timedelta(days=DAYS-1)
iso=lambda d:d.isoformat()
day=lambda i:D0+dt.timedelta(days=i)
FX=25380  # tỷ giá giả định VND/USD

S=copy.deepcopy(SEED)
for k in ['categories','products','warehouses','suppliers','customers','locations','audit','recalcLogs','users']: S[k]=[]
for k in S['docs']: S['docs'][k]=[]
S['derived']={}; S.pop('currentUser',None)
S['settings'].update({'company':'HTX NN Xanh Cao Nguyên','requireLocation':False,'requireApproval':True,'agingDays':10})
for r in ('Kế toán','Quản lý'):
    if r in S['roles'] and 'debt' not in S['roles'][r]['perms']: S['roles'][r]['perms'].append('debt')
S['users']=[
 {'id':'U1','name':'Hoàng Văn Lợi','title':'Giám đốc HTX','role':'Quản trị viên','status':'Active'},
 {'id':'U2','name':'Lê Thị Hồng','title':'Kế toán trưởng','role':'Kế toán','status':'Active'},
 {'id':'U3','name':'Phạm Văn Nam','title':'Thủ kho đóng gói','role':'Thủ kho','status':'Active'},
 {'id':'U4','name':'Y Bhin Niê','title':'Tổ trưởng thu mua','role':'Thu mua','status':'Active'},
 {'id':'U5','name':'Trần Minh Khoa','title':'Phụ trách xuất khẩu','role':'Kinh doanh','status':'Active'},
]
ACC,STK,BUY,EXP,DIR='Lê Thị Hồng','Phạm Văn Nam','Y Bhin Niê','Trần Minh Khoa','Hoàng Văn Lợi'
S['categories']=['Sầu riêng']
S['units']=sorted(set(S['units']+['Kg','Thùng']))
def prodx(i,code,name,minStock=0):
    return {'id':'P%d'%i,'code':code,'name':name,'unit':'Kg','altUnit':'','altFactor':'','category':'Sầu riêng','vat':'0%','kind':'','spec':'Hàng tươi','alias':'','status':'Active','minStock':minStock,'trackLot':True,'trackFifo':True,'weightKg':1,'weightVal':1,'weightUnit':'Kg','defSupplier':'','createdAt':'2026-10-20T02:00:00.000Z','createdBy':DIR}
S['products']=[prodx(1,'SR-DONA-A','Sầu riêng Monthong (Dona) loại A – xuất khẩu'),prodx(2,'SR-DONA-B','Sầu riêng Monthong (Dona) hàng dạt / loại B'),
               prodx(3,'SR-RI6-A','Sầu riêng Ri6 loại A – xuất khẩu'),prodx(4,'SR-RI6-B','Sầu riêng Ri6 hàng dạt / loại B')]
S['warehouses']=[{'id':'W1','code':'KHO-XCN','name':'Xưởng sơ chế & đóng gói XCN','status':'Active','manager':STK,'location':'Xã Ea Phê, Krông Pắc, Đắk Lắk'}]
S['locations']=[{'id':'LOC%d'%(i+1),'code':c,'name':c,'zone':z,'status':'Active','createdBy':DIR,'warehouseId':'W1'} for i,(c,z) in enumerate([('Khu tiếp nhận','Tiếp nhận'),('Kho mát 1','Kho mát'),('Kho mát 2','Kho mát'),('Khu hàng dạt','Dạt')])]

# ---------- Nhà cung cấp ----------
HO=['Nguyễn','Trần','Lê','Phạm','Hoàng','Võ','Đặng','Bùi','Đỗ','Huỳnh','Ngô','Dương']
DEM=['Văn','Thị','Đình','Hữu','Minh','Công','Quang','Thanh']
TEN=['Hùng','Lan','Tuấn','Hoa','Dũng','Mai','Sơn','Hạnh','Phúc','Bình','Thảo','Long','Tâm','Nga','Khải','Vinh','Trung','Yến','Thắng','Quý','Hải','Liên']
XA=[('Ea Phê','Krông Pắc'),('Ea Kly','Krông Pắc'),('Ea Kênh','Krông Pắc'),('Cư Suê','Cư M\'gar'),('Ea Tóh','Krông Năng'),('Hòa Thắng','TP. Buôn Ma Thuột'),('Ea Ktur','Cư Kuin')]
BANK=['Agribank','Vietcombank','BIDV','VietinBank','LPBank']
sups=[]
used=set()
def name():
    while True:
        n='%s %s %s'%(random.choice(HO),random.choice(DEM),random.choice(TEN))
        if n not in used: used.add(n); return n
for i in range(22):
    x,h=random.choice(XA); n=name()
    sups.append({'id':'S%d'%(i+1),'code':'NV%03d'%(i+1),'name':n,'kind':'Nhà vườn','tax':'','address':'Thôn %d, xã %s, %s, Đắk Lắk'%(random.randint(1,12),x,h),
      'idNo':'066%09d'%random.randint(0,10**9-1),'bank':'%s %s – %s'%(random.choice(BANK),''.join(str(random.randint(0,9)) for _ in range(13)),n.upper()),
      'phone':'09%08d'%random.randint(0,10**8-1),'email':'','contact':n,'status':'Active','note':'Vườn có mã số vùng trồng; diện tích %.1f ha'%random.uniform(1.2,6)})
for j,(nick,v) in enumerate([('Tư Ri6','Ri6'),('Hai Dona','Dona'),('Bảy Krông Pắc','Dona'),('Út Cư Kuin','Ri6')]):
    n=name(); x,h=random.choice(XA); i=len(sups)+1
    sups.append({'id':'S%d'%i,'code':'LCN%03d'%(j+1),'name':'%s (%s)'%(n,nick),'kind':'Lái cá nhân','tax':'','address':'Xã %s, %s, Đắk Lắk'%(x,h),'idNo':'066%09d'%random.randint(0,10**9-1),
      'bank':'%s %s – %s'%(random.choice(BANK),''.join(str(random.randint(0,9)) for _ in range(13)),n.upper()),'phone':'09%08d'%random.randint(0,10**8-1),'email':'','contact':n,'status':'Active','note':'Gom hàng nhiều vườn, giao tại xưởng'})
for j,(n,addr) in enumerate([('Công ty TNHH Nông sản Phúc Thịnh','KCN Hòa Phú, TP. Buôn Ma Thuột'),('Công ty CP Trái cây Tây Nguyên Xanh','Thị trấn Phước An, Krông Pắc'),('Hộ kinh doanh Thu mua Hồng Phát','Xã Ea Tóh, Krông Năng')]):
    i=len(sups)+1
    sups.append({'id':'S%d'%i,'code':'LDN%03d'%(j+1),'name':n,'kind':'Lái doanh nghiệp','tax':'60%08d'%random.randint(0,10**8-1),'address':addr+', Đắk Lắk','idNo':'',
      'bank':'%s %s'%(random.choice(BANK),''.join(str(random.randint(0,9)) for _ in range(12))),'phone':'0262 %07d'%random.randint(0,10**7-1),'email':'','contact':name(),'status':'Active','note':'Xuất hóa đơn điện tử, giao tại xưởng'})
S['suppliers']=sups
FARMS=[s for s in sups if s['kind']=='Nhà vườn']; LCN=[s for s in sups if s['kind']=='Lái cá nhân']; LDN=[s for s in sups if s['kind']=='Lái doanh nghiệp']
S['customers']=[
 {'id':'C1','code':'KH-CN01','name':'Guangxi Pingxiang Huaxin Fruit Import & Export Co., Ltd','kind':'Xuất khẩu','country':'Trung Quốc','tax':'','address':'Pingxiang, Guangxi, China','phone':'+86 771 85xx xxx','email':'','contact':'Mr. Liang','status':'Active'},
 {'id':'C2','code':'KH-CN02','name':'Dongxing Hongyuan Agricultural Trading Co., Ltd','kind':'Xuất khẩu','country':'Trung Quốc','tax':'','address':'Dongxing, Guangxi, China','phone':'+86 770 76xx xxx','email':'','contact':'Ms. Chen','status':'Active'},
 {'id':'C3','code':'KH-CN03','name':'Shenzhen Jiahe Fresh Supply Chain Co., Ltd','kind':'Xuất khẩu','country':'Trung Quốc','tax':'','address':'Buji Fruit Market, Shenzhen, China','phone':'+86 755 25xx xxx','email':'','contact':'Mr. Zhou','status':'Active'},
 {'id':'C4','code':'KH-VN01','name':'Vựa trái cây Bảy Hòa','kind':'Nội địa','country':'Việt Nam','tax':'','address':'Chợ đầu mối Buôn Ma Thuột, Đắk Lắk','phone':'0905 xxx 123','email':'','contact':'Anh Bảy','status':'Active'},
 {'id':'C5','code':'KH-VN02','name':'Công ty TNHH Chế biến Nông sản Đông Á','kind':'Nội địa','country':'Việt Nam','tax':'6001234567','address':'KCN Tâm Thắng, Đắk Nông','phone':'0261 3xx xxx','email':'','contact':'Chị Ngân','status':'Active'},
]

# ---------- Chứng từ ----------
seq=0; counters={}; pays=[]; npay={'PAY':0,'RECEIPT':0}
def ts(d,h=8,m=0): return (dt.datetime.combine(d,dt.time(h,m))-dt.timedelta(hours=7)).strftime('%Y-%m-%dT%H:%M:00.000Z')
def mkdoc(kind,prefix,d,by,**kw):
    global seq
    seq+=1; counters[kind]=counters.get(kind,0)+1
    t=ts(d,7+min(seq%10,10),(seq*7)%60)
    doc={'id':'D%d'%seq,'no':'%s%03d'%(prefix,counters[kind]),'seq':seq,'date':iso(d),'status':'POSTED',
         'history':[{'at':t,'by':by,'to':'POSTED','from':'DRAFT','reason':''}],'postedAt':t,'postedBy':ACC if kind!='receipts' else STK,'createdAt':t,'createdBy':by}
    doc.update(kw); S['docs'][kind].append(doc); return doc
def pay(typ,party,pid,d,amount,docIds,method,note,account=''):
    npay[typ]+=1
    pays.append({'id':'PAY%04d%s'%(len(pays)+1,typ[0]),'no':('PC' if typ=='PAY' else 'PT')+'%04d'%npay[typ],'type':typ,'party':party,'partyId':pid,'date':iso(d),'amount':int(round(amount)),
                 'method':method,'account':account,'note':note,'docIds':docIds,'status':'POSTED','createdBy':ACC,'createdAt':ts(d,16,30)})
r500=lambda x:int(round(x/500.0))*500
amt=lambda d:sum(l['qty']*l['price'] for l in d['lines'])

PACK=[1,3,5,7,9,11,12,14,16,18,20,22,24,26,28]
VAR=['Dona' if (i+1)%3 else 'Ri6' for i in range(15)]
def price_a(v,i,src):
    base={'Dona':93000,'Ri6':66000}[v]+ (i-15)*60*(1 if v=='Dona' else 0.6)  # giá nhích nhẹ theo ngày cuối vụ
    add={'farm':0,'lcn':3000,'ldn':5000}[src]
    return r500(base+add+random.uniform(-2500,2500))
def price_b(v): return r500({'Dona':48000,'Ri6':33000}[v]+random.uniform(-2500,2500))
PID={'Dona':('P1','P2'),'Ri6':('P3','P4')}
CODE={'Dona':'DN','Ri6':'R6'}
bstock={'Dona':[],'Ri6':[]}  # (date, qty) dạt chờ bán
containers=[]
farm_i=0
def receipts_for(v,need,days,tag):
    """Mua đủ `need` kg loại A cho một container, rải trong các ngày `days`."""
    global farm_i
    out=[]; left=need
    plan=[]
    if random.random()<0.6: plan.append(('ldn',random.randint(4000,6500)))
    if random.random()<0.7: plan.append(('lcn',random.randint(2200,3800)))
    while sum(q for _,q in plan)<need-1200: plan.append(('farm',random.randint(1500,3900)))
    random.shuffle(plan)
    for k,(src,q) in enumerate(plan):
        if left<=0: break
        q=min(q,left) if k<len(plan)-1 else left
        if q<300: continue
        left-=q
        dd=days[min(k*len(days)//len(plan),len(days)-1)]; i=(dd-D0).days
        if src=='farm': s=FARMS[farm_i%len(FARMS)]; farm_i+=1
        elif src=='lcn': s=random.choice([x for x in LCN if v in x['name']] or LCN)
        else: s=random.choice(LDN)
        pa=price_a(v,i,src); bq=int(q*(random.uniform(0.08,0.15) if src=='farm' else random.uniform(0.02,0.05)))
        lot='%s%s-%s'%(CODE[v],dd.strftime('%d%m'),s['code'])
        lines=[{'lineNo':1,'productId':PID[v][0],'lot':lot,'location':'Kho mát 1' if v=='Dona' else 'Kho mát 2','qty':q,'price':pa,'unit':'Kg'}]
        if bq>0: lines.append({'lineNo':2,'productId':PID[v][1],'lot':lot+'-B','location':'Khu hàng dạt','qty':bq,'price':price_b(v),'unit':'Kg'})
        kw={'warehouseId':'W1','supplierId':s['id'],'deliverer':s['contact'] if src!='farm' else 'Tổ cắt XCN – '+BUY,'lines':lines}
        if src=='ldn':
            kw.update({'purchaseDoc':'invoice','invoiceNo':'1C26T%s %08d'%(random.choice('ABH'),random.randint(100,9999)),'invoiceDate':iso(dd),'dueDate':iso(dd+dt.timedelta(days=7)),
                       'note':'Lái doanh nghiệp giao tại xưởng, có hóa đơn điện tử (hàng nông sản chưa qua chế biến). Cọc 50%%, còn lại sau 7 ngày. Hàng cho %s.'%tag})
        else:
            kw.update({'purchaseDoc':'bk02','bkNo':'BK02-%s'%dd.strftime('%d%m%y'),'invoiceNo':'','dueDate':iso(dd if src=='farm' else dd+dt.timedelta(days=2)),
                       'note':('Mua tại vườn, cắt và phân loại tại chỗ; người bán ký bảng kê 02 kèm CCCD. ' if src=='farm' else 'Lái cá nhân gom hàng, không có hóa đơn: lập bảng kê 02 kèm CCCD. Thanh toán sau 2 ngày. ')+'Hàng cho %s.'%tag})
        r=mkdoc('receipts','NK',dd,BUY,**kw); r['_src']=src
        out.append(r)
        if bq>0: bstock[v].append([dd,bq])
        # chi phí thu mua vốn hóa (cắt, bốc xếp, xe tải về xưởng) - chỉ với hàng mua tại vườn; lái giao tận xưởng
        if src=='farm':
            tq=sum(l['qty'] for l in lines)
            cut=r500(tq*random.uniform(900,1200)); fr=r500(tq*random.uniform(350,500))
            def alloc(a): 
                al={}; used=0
                for n,l in enumerate(lines):
                    al[str(l['lineNo'])]= (a-used) if n==len(lines)-1 else int(round(a*l['qty']/tq))
                    used+=al[str(l['lineNo'])]
                return al
            mkdoc('costs','CP',dd,BUY,receiptId=r['id'],receiptIds=[r['id']],invoiceNo='',note='Chi phí tại vườn %s'%s['name'],
                  lines=[{'lineNo':1,'type':'loading','desc':'Công cắt, phân loại, bốc xếp tại vườn','amount':cut,'method':'weight','params':{},'capitalize':True,'sign':1,'alloc':alloc(cut)},
                         {'lineNo':2,'type':'freight','desc':'Xe tải chở từ vườn về xưởng','amount':fr,'method':'weight','params':{},'capitalize':True,'sign':1,'alloc':alloc(fr)}])
    return out

def sell_b(dd,upto):
    for v in ('Dona','Ri6'):
        q=sum(x[1] for x in bstock[v] if x[0]<=upto)
        if q<300: continue
        bstock[v]=[x for x in bstock[v] if x[0]>upto]
        c=random.choice(['C4','C5'])
        p=r500({'Dona':57000,'Ri6':40000}[v]+random.uniform(-2000,2000))
        o=mkdoc('outbounds','XK',dd,EXP,warehouseId='W1',outType='Sales',customerId=c,refNo='PXB-%s'%dd.strftime('%d%m'),
                lines=[{'lineNo':1,'productId':PID[v][1],'qty':q,'price':p}],dueDate=iso(dd+dt.timedelta(days=3)),
                note='Bán hàng dạt %s cho thị trường nội địa (chế biến/chợ đầu mối).'%v)
        o['_dom']=True

SEALS=set()
for c in range(16):
    v=VAR[c] if c<15 else 'Dona'
    P=day(PACK[c]) if c<15 else day(30)  # container 16 đang gom hàng, chưa đóng
    tag='container %02d'%(c+1)
    N=random.randint(17900,18250); D=random.randint(20,80)
    pre=[P-dt.timedelta(days=2),P-dt.timedelta(days=1)]
    pre=[d for d in pre if d>=D0] or [D0]
    if c==15:
        recs=receipts_for(v,random.randint(8500,9800),[day(28),day(29)],tag+' (đang gom hàng)'); break
    recs=receipts_for(v,N+D,pre,tag)
    # chênh lệch cân: trừ vào LOT lớn nhất của container (trước khi xuất)
    big=max(recs,key=lambda r:r['lines'][0]['qty'])
    cont='%s %06d-%d'%(random.choice(['TGHU','SEGU','CXRU','TRLU','MNBU']),random.randint(100000,999999),random.randint(0,9))
    seal='VN%07d'%random.randint(0,10**7-1)
    usd={'Dona':random.choice([4.15,4.20,4.25,4.30,4.35]),'Ri6':random.choice([3.05,3.10,3.15,3.20])}[v]
    cust=['C1','C2','C3'][c%3]
    mkdoc('disposals','HUY',P,STK,warehouseId='W1',approver=DIR,lines=[{'lineNo':1,'productId':PID[v][0],'lot':big['lines'][0]['lot'],'qty':D}],
          reason='Chênh lệch cân khi giao %s: cân xưởng %s kg, khách xác nhận %s kg (lệch %d kg do mất nước, cân lệch)'%(cont,format(N+D,','),format(N,','),D))
    o=mkdoc('outbounds','XK',P,EXP,warehouseId='W1',outType='Sales',customerId=cust,refNo='HĐXK-XCN-%02d/2026'%(c+1),containerNo=cont,sealNo=seal,weighDiff=D,
            dueDate=iso(P+dt.timedelta(days=random.randint(7,10))),
            lines=[{'lineNo':1,'productId':PID[v][0],'qty':N,'price':int(round(usd*FX/10.0))*10}],
            note='Xuất khẩu sầu riêng %s tươi, DAP cửa khẩu Hữu Nghị (Lạng Sơn). Giá %.2f USD/kg × tỷ giá %s. %d thùng carton ~18 kg. Cọc 30%%, còn lại sau thông quan.'%(v,usd,format(FX,','),round(N/18)))
    boxes=round((N+D)/18)
    sc=mkdoc('costs','CP',P,EXP,receiptId=recs[0]['id'],receiptIds=[r['id'] for r in recs],outboundRef=o['id'],invoiceNo='',note='Chi phí xuất khẩu %s'%cont,
          lines=[{'lineNo':1,'type':'selling','desc':'Thùng carton, băng keo, nhãn (%d thùng)'%boxes,'amount':r500(boxes*random.uniform(15500,17000)),'method':'qty','params':{},'capitalize':False,'sign':1,'alloc':{}},
                 {'lineNo':2,'type':'selling','desc':'Nhân công phân loại, xử lý, đóng thùng','amount':r500((N+D)*random.uniform(550,700)),'method':'qty','params':{},'capitalize':False,'sign':1,'alloc':{}},
                 {'lineNo':3,'type':'selling','desc':'Cước xe container lạnh 40\' Đắk Lắk → cửa khẩu Hữu Nghị','amount':r500(random.uniform(44e6,48e6)),'method':'qty','params':{},'capitalize':False,'sign':1,'alloc':{}},
                 {'lineNo':4,'type':'selling','desc':'Kiểm dịch thực vật, C/O, thủ tục hải quan','amount':r500(random.uniform(7e6,9e6)),'method':'qty','params':{},'capitalize':False,'sign':1,'alloc':{}},
                 {'lineNo':5,'type':'selling','desc':'Phí bến bãi, lưu container tại cửa khẩu','amount':r500(random.uniform(3e6,6e6)),'method':'qty','params':{},'capitalize':False,'sign':1,'alloc':{}}])
    containers.append({'no':c+1,'v':v,'P':P,'N':N,'D':D,'out':o,'recs':recs,'cost':sc,'usd':usd,'cust':cust})
    if c%2==1 or c==14: sell_b(P,P-dt.timedelta(days=1))

# ---------- Thanh toán ----------
for r in S['docs']['receipts']:
    d=dt.date.fromisoformat(r['date']); a=amt(r); src=r['_src']; s=next(x for x in sups if x['id']==r['supplierId'])
    if src=='farm':
        if (END-d).days<=2 and random.random()<0.5: continue   # vài vườn mới giao chưa trả
        pay('PAY','supplier',s['id'],d,a,[r['id']],random.choice(['Chuyển khoản']*4+['Tiền mặt']),'Trả tiền mua sầu riêng tại vườn – '+r['no'],s['bank'])
    elif src=='lcn':
        pd=d+dt.timedelta(days=2)
        if pd<=END: pay('PAY','supplier',s['id'],pd,a,[r['id']],'Chuyển khoản','Trả lái cá nhân – '+r['no'],s['bank'])
    else:
        pay('PAY','supplier',s['id'],d,round(a*0.5,-3),[r['id']],'Chuyển khoản','Cọc 50% tiền hàng – '+r['no'],s['bank'])
        pd=d+dt.timedelta(days=7)
        if pd<=END: pay('PAY','supplier',s['id'],pd,a-round(a*0.5,-3),[r['id']],'Chuyển khoản','Thanh toán phần còn lại – '+r['no'],s['bank'])
for k in containers:
    o=k['out']; a=amt(o); P=k['P']
    dep=round(a*0.3,-6)
    pay('RECEIPT','customer',o['customerId'],P-dt.timedelta(days=1),dep,[o['id']],'Chuyển khoản','Nhận cọc 30%% %s (USD quy đổi)'%o['containerNo'],'Vietcombank Đắk Lắk – TK ngoại tệ XCN')
    pd=P+dt.timedelta(days=random.randint(5,8))
    if pd<=END: pay('RECEIPT','customer',o['customerId'],pd,a-dep,[o['id']],'Chuyển khoản','Thu phần còn lại sau thông quan %s'%o['containerNo'],'Vietcombank Đắk Lắk – TK ngoại tệ XCN')
for o in [x for x in S['docs']['outbounds'] if x.get('_dom')]:
    d=dt.date.fromisoformat(o['date'])+dt.timedelta(days=2)
    if d<=END: pay('RECEIPT','customer',o['customerId'],d,amt(o),[o['id']],random.choice(['Chuyển khoản','Tiền mặt']),'Thu tiền hàng dạt – '+o['no'])
for r in S['docs']['receipts']: r.pop('_src',None)
for o in S['docs']['outbounds']: o.pop('_dom',None)
S['payments']=sorted(pays,key=lambda p:(p['date'],p['no']))
S['meta']={'seq':seq,'counters':counters,'idn':0}
json.dump(S,open('/home/claude/gen/xcn-state.json','w'),ensure_ascii=False)
json.dump([{'no':k['no'],'v':k['v'],'P':iso(k['P']),'N':k['N'],'D':k['D'],'usd':k['usd'],'out':k['out']['id'],'cont':k['out']['containerNo'],'cust':k['cust']} for k in containers],open('/home/claude/gen/containers.json','w'),ensure_ascii=False)
print('receipts',len(S['docs']['receipts']),'costs',len(S['docs']['costs']),'outbounds',len(S['docs']['outbounds']),'disposals',len(S['docs']['disposals']),'payments',len(pays))
print('bytes',len(json.dumps(S,ensure_ascii=False).encode()))
