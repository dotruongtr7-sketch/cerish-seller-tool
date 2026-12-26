/* Tài khoản, Sản phẩm của tôi, CRM. Thông tin tài khoản đi qua backend/Code.gs về Google Sheet.
   Mẫu hàng nằm trên máy người dùng, chỉ gửi đi khi họ bấm "Nhờ tìm nguồn hàng". */
(function(){
"use strict";
var S=window.__STK,$=S.$,$$=S.$$,esc=S.esc;
var API=((window.STK_CONFIG||{}).API_URL||'').trim();
var FREE=(window.STK_CONFIG||{}).FREE||['price','guide'];
var PLATS=['TikTok Shop','Shopee','Facebook'];
var TYPES=['Quần short kaki','Quần dài kaki','Quần short nỉ','Quần dài nỉ','Quần boom','Quần parachute','Quần jean','Quần đùi thun','Áo thun','Áo polo','Áo sơ mi','Áo khoác / hoodie','Đồ bộ','Loại khác'];
var A={on:!!API,user:null,token:S.store.get('token','')};
S.acct=A;
A.locked=function(id){return A.on&&!A.token&&FREE.indexOf(id.replace(/^(tt|sp)-/,''))<0;};

/* ---------- gọi máy chủ ---------- */
function api(action,data){
 return fetch(API,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(Object.assign({action:action,token:A.token},data||{}))})
  .catch(function(){throw new Error('Không kết nối được máy chủ. Bạn kiểm tra mạng rồi thử lại.');})
  .then(function(r){return r.text();}).then(function(t){var j;try{j=JSON.parse(t);}catch(e){throw new Error('Máy chủ trả về dữ liệu lạ, bạn thử lại sau.');}
   if(!j.ok){if(j.code==='AUTH'){forget();S.refreshShell();gate('login',j.error);}var er=new Error(j.error||'Có lỗi xảy ra.');er.code=j.code;throw er;}return j;});
}
function forget(){A.token='';A.user=null;S.store.set('token','');}
/* Mật khẩu được băm ngay trên máy (PBKDF2), mật khẩu gốc không rời trình duyệt. */
function derive(phone,pw){
 var te=new TextEncoder();
 return crypto.subtle.importKey('raw',te.encode(pw.normalize('NFC')),'PBKDF2',false,['deriveBits']).then(function(k){
  return crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:te.encode('cerish-seller|'+phone),iterations:210000},k,256);
 }).then(function(b){return Array.prototype.map.call(new Uint8Array(b),function(x){return ('0'+x.toString(16)).slice(-2);}).join('');});
}
function normPhone(v){return String(v||'').replace(/\D/g,'').replace(/^84(?=\d{9}$)/,'0');}
function opt(list,sel,ph){return (ph?'<option value="">'+esc(ph)+'</option>':'')+list.map(function(x){return '<option'+(x===sel?' selected':'')+'>'+esc(x)+'</option>';}).join('');}
function msg(el,cls,t){el.innerHTML=t?'<div class="msg '+cls+'" role="status">'+esc(t)+'</div>':'';}
function busy(btn,on,t){if(on){btn.dataset.t=btn.innerHTML;btn.disabled=true;btn.textContent=t||'Đang gửi…';}else{btn.disabled=false;if(btn.dataset.t)btn.innerHTML=btn.dataset.t;}}
function run(btn,box,label,p){busy(btn,true,label);msg(box,'','');return p().catch(function(e){msg(box,'err',e.message);}).then(function(r){busy(btn,false);return r;});}

/* ---------- thông tin được lưu ---------- */
function privacy(){
 var d=document.createElement('dialog');d.className='dlg';
 d.innerHTML='<h3>Thông tin được lưu</h3><ul style="padding-left:20px;margin:0 0 16px">'+
  '<li><b>Tài khoản:</b> họ tên, số điện thoại, email được gửi về Cerish.</li>'+
  '<li><b>Mẫu hàng ở Tính giá bán và Sản phẩm của tôi:</b> lưu trên trình duyệt của bạn. Mẫu nào bạn bấm "Nhờ tìm nguồn hàng" thì tên, giá vốn, giá bán, số bán của mẫu đó mới được gửi về Cerish.</li>'+
  '<li><b>File đơn hàng, quảng cáo, thu nhập:</b> lưu trên trình duyệt của bạn, không gửi đi đâu.</li>'+
  '<li>Bật tắt nhận tư vấn hoặc xoá tài khoản ở mục Tài khoản.</li></ul><button class="btn primary">Đã hiểu</button>';
 document.body.appendChild(d);d.querySelector('button').addEventListener('click',function(){d.close();});d.addEventListener('close',function(){d.remove();});d.showModal();
}

/* ---------- đăng nhập / đăng ký ---------- */
function closeGate(){var g=$('#authpg');if(g)g.remove();$('#app').inert=false;document.removeEventListener('keydown',esc_);}
function dismiss(){closeGate();if(!S.current||A.locked(S.current))S.go('tt-price');}
function esc_(e){if(e.key==='Escape')dismiss();}
function pwField(id,label,ac){return '<div class="field"><label for="'+id+'">'+label+'</label><div class="pwwrap"><input class="input" type="password" id="'+id+'" autocomplete="'+ac+'" required><button type="button" data-pw="'+id+'">Hiện</button></div></div>';}
function f(id,label,attrs){return '<div class="field"><label for="'+id+'">'+label+'</label><input class="input" id="'+id+'" '+attrs+'></div>';}
function gate(mode,note,next){
 closeGate();if(next!==undefined)gate.next=next;
 var g=document.createElement('div');g.className='authpg';g.id='authpg';
 var phone=f('au_phone','Số điện thoại','type="tel" inputmode="tel" autocomplete="tel" placeholder="0901234567" required'),
     email=f('au_email',mode==='register'?'Email <span class="u">(để lấy lại mật khẩu)</span>':'Email','type="email" autocomplete="email" placeholder="ban@gmail.com" required');
 var F={
  login:['Đăng nhập','',phone+pwField('au_pw','Mật khẩu','current-password'),'Đăng nhập','<button type="button" class="linkbtn" data-m="register">Tạo tài khoản</button><button type="button" class="linkbtn" data-m="forgot">Quên mật khẩu</button>'],
  register:['Tạo tài khoản',gate.next?'Miễn phí, mở khoá tất cả công cụ.':'',
   f('au_name','Họ tên','autocomplete="name" maxlength="80" required')+phone+email+pwField('au_pw','Mật khẩu','new-password'),
   'Tạo tài khoản','<span>Đã có tài khoản? <button type="button" class="linkbtn" data-m="login">Đăng nhập</button></span>'],
  forgot:['Quên mật khẩu','Nhập đúng số điện thoại và email đã đăng ký, mã 6 số sẽ gửi về email.',phone+email,'Gửi mã','<button type="button" class="linkbtn" data-m="login">Quay lại đăng nhập</button>'],
  reset:['Đặt mật khẩu mới','Nếu số điện thoại và email khớp, mã đã được gửi. Bạn xem cả hộp thư Spam.',phone+f('au_code','Mã 6 số','inputmode="numeric" autocomplete="one-time-code" maxlength="6" required')+pwField('au_pw','Mật khẩu mới','new-password'),'Đổi mật khẩu','<button type="button" class="linkbtn" data-m="forgot">Gửi lại mã</button>']
 }[mode];
 // ví dụ tính theo đúng công thức ở Tính giá bán: phí 22,5% + 4.620đ, KOC 3%, ads 10%
 var vd=[['Giá vốn',52000,'#5aa9ff'],['Phí sàn',31620,'#ff8db5'],['Quảng cáo',12000,'#ffa94d'],['Hoa hồng KOC',3600,'#ffdd66']],ban=120000,lai=vd.reduce(function(t,x){return t-x[1];},ban);
 g.innerHTML='<div class="auth-c" role="dialog" aria-modal="true" aria-label="'+F[0]+'"><div class="auth-l"><div class="lg"><span>'+S.svg('price')+'</span>Seller Toolkit</div><h1>Biết lãi thật trên từng chiếc quần</h1><div class="auth-v"><div class="v0">Ví dụ bán một chiếc quần<b>'+S.vndd(ban)+'</b></div>'+
  '<div class="vb" aria-hidden="true">'+vd.concat([['',lai,'#5fe0a0']]).map(function(x){return '<i style="flex:'+x[1]+' 1 0;background:'+x[2]+'"></i>';}).join('')+'</div>'+vd.map(function(x){return '<div><span><i style="background:'+x[2]+'"></i>'+x[0]+'</span>'+S.vndd(x[1])+'</div>';}).join('')+'<div class="v1">Còn lãi<b>'+S.vndd(lai)+'</b></div></div></div>'+
  '<div class="auth-r"><form class="auth-box" id="au_form" novalidate><h2>'+F[0]+'</h2>'+(F[1]?'<p class="sub">'+F[1]+'</p>':'')+F[2]+'<button class="btn primary" id="au_go">'+F[3]+'</button><div id="au_msg"></div><div class="alt">'+F[4]+'</div></form></div><button type="button" class="auth-x" id="au_close" aria-label="Đóng">×</button></div>';
 document.body.appendChild(g);$('#app').inert=true;
 if(matchMedia('(hover:hover)').matches)$('.input',g).focus();
 var box=$('#au_msg',g);if(note)msg(box,'err',note);
 if(gate.phone&&$('#au_phone',g))$('#au_phone',g).value=gate.phone;
 $$('[data-m]',g).forEach(function(b){b.addEventListener('click',function(){gate(b.getAttribute('data-m'));});});
 $$('[data-pw]',g).forEach(function(b){b.addEventListener('click',function(){var i=$('#'+b.getAttribute('data-pw'),g),s=i.type==='password';i.type=s?'text':'password';b.textContent=s?'Ẩn':'Hiện';});});
 $('#au_close',g).addEventListener('click',dismiss);document.addEventListener('keydown',esc_);
 $('#au_form',g).addEventListener('submit',function(e){
  e.preventDefault();
  var v=function(id){var x=$('#'+id,g);return x?x.value.trim():'';},ph=normPhone(v('au_phone')),pw=$('#au_pw',g)?$('#au_pw',g).value:'';
  if(!/^0[35789]\d{8}$/.test(ph))return msg(box,'err','Số điện thoại chưa đúng (10 số, bắt đầu bằng 0).');
  if($('#au_pw',g)&&!pw)return msg(box,'err','Bạn nhập mật khẩu giúp nhé.');
  if(mode==='register'&&!v('au_name'))return msg(box,'err','Bạn nhập họ tên giúp nhé.');
  if(!A.on)return msg(box,'err','Hiện chưa vào được tài khoản, bạn thử lại sau nhé.');
  gate.phone=ph;
  run($('#au_go',g),box,'Đang xử lý…',function(){
   if(mode==='forgot')return api('forgot',{phone:ph,email:v('au_email')}).then(function(){gate('reset');});
   return derive(ph,pw).then(function(key){
    var d={phone:ph,key:key};
    if(mode==='register')Object.assign(d,{name:v('au_name'),email:v('au_email')});
    if(mode==='reset')d.code=v('au_code');
    return api(mode,d);
   }).then(function(r){A.token=r.token;A.user=r.user;S.store.set('token',r.token);closeGate();S.refreshShell();var to=gate.next||S.current||'tt-dash';gate.next='';S.go(to);});
  });
 });
}
S.gate=gate;
A.start=function(done){
 done();
 if(!A.on||!A.token)return;
 api('me').then(function(r){A.user=r.user;S.refreshShell();if(/^(my-|crm|acct)/.test(S.current||''))S.go(S.current);}).catch(function(e){if(e.code!=='AUTH'){gate('login',e.message);}});
};
A.logout=function(){var t=A.token;if(t)api('logout').catch(function(){});forget();S.refreshShell();if(A.locked(S.current))S.go('tt-price');gate('login',null,'');};

/* ---------- mẫu hàng, lưu trên trình duyệt ---------- */
var LOAI0='Chưa phân loại';
function mine(){return S.store.get('mau',[]);}
function keep(L){S.store.set('mau',L);}
function put(p){var L=mine(),i=-1;L.forEach(function(x,j){if(x.id===p.id)i=j;});if(i>=0)L[i]=p;else L.unshift(p);keep(L);}
function drop(id){keep(mine().filter(function(x){return x.id!==id;}));}
function newId(){return 'M'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);}
function off(root,title,desc){
 if(A.on&&A.user)return false;
 root.innerHTML=S.ph(title,desc)+'<div class="card"><div class="empty">'+(A.on&&A.token?'Đang kiểm tra tài khoản…':'<b>Mục này cần đăng nhập</b>')+'</div></div>';return true;
}
function pill(t){var c={'Mới':'warn','Đã gọi':'cat','Đang may mẫu':'teal','Đã chốt':'good','Không phù hợp':'bad'}[t]||'cat';return '<span class="statepill" style="background:var(--'+c+'-bg);color:var(--'+c+')">'+esc(t)+'</span>';}
function fail(el){return function(e){el.innerHTML='<div class="card"><div class="msg err">'+esc(e.message)+'</div></div>';};}

/* Tự lưu mẫu đang tính giá. el là dòng trạng thái hiện ngay dưới ô nhập. */
S.syncProduct=function(p,el){
 if(!el)return;
 if(!p||!p.ten||!p.gia_von||!p.gia_ban){el.textContent='Mẫu có đủ tên, giá vốn, giá bán sẽ tự lưu vào Sản phẩm của tôi.';return;}
 var ten=p.ten.toLowerCase(),old=mine().filter(function(x){return x.ten.toLowerCase()===ten&&(x.san===p.san||x.san==='Cả hai');})[0];
 put(Object.assign({id:newId(),loai:LOAI0,mo_ta:''},old||{},{ten:p.ten,gia_von:p.gia_von,gia_ban:p.gia_ban,san:old?old.san:p.san,so_luong_thang:p.so_luong_thang||(old&&old.so_luong_thang)||0}));
 el.textContent='Đã lưu "'+p.ten+'" vào Sản phẩm của tôi.';
};

function productForm(p){p=p||{};
 var m=function(n){return n?Number(n).toLocaleString('vi-VN'):'';};
 return '<input type="hidden" id="mp_id" value="'+esc(p.id||'')+'"><div class="frow c2"><div class="field"><label for="mp_ten">Tên sản phẩm</label><input class="input" id="mp_ten" maxlength="120" value="'+esc(p.ten||'')+'" placeholder="VD: Quần short kaki form A"></div>'+
 '<div class="field"><label for="mp_loai">Loại hàng</label><select class="input" id="mp_loai">'+opt(TYPES,p.loai,'Chọn loại hàng')+'</select></div></div>'+
 '<div class="frow c4"><div class="field"><label for="mp_von">Giá nhập / vốn <span class="u">(đ)</span></label><input class="input m-money" inputmode="numeric" id="mp_von" value="'+m(p.gia_von)+'"></div>'+
 '<div class="field"><label for="mp_ban">Giá bán <span class="u">(đ)</span></label><input class="input m-money" inputmode="numeric" id="mp_ban" value="'+m(p.gia_ban)+'"></div>'+
 '<div class="field"><label for="mp_sl">Bán mỗi tháng <span class="u">(cái)</span></label><input class="input m-money" inputmode="numeric" id="mp_sl" value="'+m(p.so_luong_thang)+'"></div>'+
 '<div class="field"><label for="mp_san">Sàn</label><select class="input" id="mp_san">'+opt(PLATS.concat('Cả hai'),p.san)+'</select></div></div>'+
 '<div class="field"><label for="mp_mota">Chất liệu, form, size <span class="u">(nếu có)</span></label><textarea class="input" id="mp_mota" maxlength="400" placeholder="VD: kaki 2 da, có túi khoá, size M đến 3XL">'+esc(p.mo_ta||'')+'</textarea></div>';
}
function readForm(r){var v=function(i){return $('#mp_'+i,r).value;};return {id:v('id')||newId(),ten:v('ten').trim(),loai:v('loai'),san:v('san'),gia_von:S.money(v('von')),gia_ban:S.money(v('ban')),so_luong_thang:S.money(v('sl')),mo_ta:v('mota').trim()};}

S.VIEWS['my-products']=function(root){
 var T='Sản phẩm của tôi',D='Các mẫu bạn đã nhập ở Tính giá bán hoặc thêm tại đây.';
 root.innerHTML=S.ph(T,D)+'<div class="card"><div class="card-h"><h3 id="mp_h"></h3></div><div id="mp_form"></div><div class="btnrow"><button class="btn primary" id="mp_save">Lưu sản phẩm</button><button class="btn ghost" id="mp_new" hidden>Bỏ sửa</button></div><div id="mp_msg"></div></div><div id="mp_list"></div>';
 function form(p){$('#mp_form').innerHTML=productForm(p);S.bindMoneyAll($('#mp_form'));var ed=!!(p&&p.id);$('#mp_h').textContent=ed?'Sửa sản phẩm':'Thêm sản phẩm';$('#mp_new').hidden=!ed;}
 var sent=function(p){return A.user&&(p.gui||{})[A.user.id];};
 function list(){
  var L=mine();
  $('#mp_list').innerHTML='<div class="card"><div class="card-h"><h3>Đã lưu ('+L.length+')</h3></div>'+(L.length?'<div class="tablewrap"><table class="dt"><thead><tr><th>Sản phẩm</th><th class="r">Giá vốn</th><th class="r">Giá bán</th><th class="r">Bán/tháng</th><th></th></tr></thead><tbody>'+L.map(function(p){
   return '<tr><td><b>'+esc(p.ten)+'</b><div class="hint">'+esc(p.loai)+' · '+esc(p.san)+'</div></td><td class="r">'+S.vndd(p.gia_von)+'</td><td class="r">'+(p.gia_ban?S.vndd(p.gia_ban):'—')+'</td><td class="r">'+(p.so_luong_thang?S.vnd(p.so_luong_thang):'—')+'</td><td class="r" style="white-space:nowrap">'+(A.user?'<button class="btn" data-gui="'+esc(p.id)+'">'+(sent(p)?'Gửi lại':'Nhờ tìm nguồn hàng')+'</button> ':'')+'<button class="btn" data-sua="'+esc(p.id)+'">Sửa</button> <button class="btn danger" data-xoa="'+esc(p.id)+'">Xoá</button></td></tr>';}).join('')+'</tbody></table></div>':'<div class="empty"><b>Chưa có sản phẩm nào</b>Thêm mẫu đầu tiên ở khung phía trên.</div>')+'</div>';
  var on=function(a,fn){$$('['+a+']',root).forEach(function(b){b.addEventListener('click',function(){fn(L.filter(function(p){return p.id===b.getAttribute(a);})[0],b);});});},M=$('#mp_msg');
  on('data-sua',function(p){form(p);$('.main').scrollTop=0;});
  on('data-xoa',function(p,b){if(!confirm('Xoá "'+p.ten+'"?'))return;var id=sent(p);run(b,M,'Đang xoá…',function(){return (id?api('deleteProduct',{id:id}):Promise.resolve()).then(function(){drop(p.id);list();});});});
  on('data-gui',function(p,b){if(!confirm('Gửi tên, giá vốn, giá bán, số bán của "'+p.ten+'" cho Cerish để được gọi tư vấn nguồn hàng?'))return;
   run(b,M,'Đang gửi…',function(){return api('saveProduct',{product:{id:sent(p)||'',ten:p.ten,loai:p.loai||LOAI0,san:p.san,gia_von:p.gia_von,gia_ban:p.gia_ban,so_luong_thang:p.so_luong_thang,mo_ta:p.mo_ta}}).then(function(r){
    p.gui=p.gui||{};p.gui[A.user.id]=r.product.id;put(p);return A.user.contact?null:api('setContact',{contact:true}).then(function(x){A.user=x.user;});
   }).then(function(){msg(M,'ok','Đã gửi "'+p.ten+'". Cerish sẽ liên hệ qua số '+A.user.phone+'.');list();});});});
 }
 form();list();
 $('#mp_new').addEventListener('click',function(){form();msg($('#mp_msg'),'','');});
 $('#mp_save').addEventListener('click',function(){var p=readForm(root),old=mine().filter(function(x){return x.id===p.id;})[0];
  if(!p.ten||!p.loai||!p.gia_von)return msg($('#mp_msg'),'err','Bạn nhập tên, loại hàng và giá vốn giúp nhé.');
  put(Object.assign({},old,p));form();list();msg($('#mp_msg'),'ok','Đã lưu "'+p.ten+'".');});
};

S.VIEWS['acct']=function(root){
 if(off(root,'Tài khoản',''))return;var u=A.user;
 root.innerHTML=S.ph('Tài khoản','')+'<div class="cols"><div class="card"><div class="card-h"><h3>Thông tin</h3></div>'+[['Họ tên',u.name],['Số điện thoại',u.phone],['Email',u.email]].map(function(x){return '<div class="kvrow"><span>'+x[0]+'</span><span><b>'+esc(x[1])+'</b></span></div>';}).join('')+
  '<label class="consent" style="margin-top:16px"><input type="checkbox" id="ac_ct"'+(u.contact?' checked':'')+'><span>Gọi hoặc nhắn cho tôi khi có nguồn hàng giá tốt hơn.</span></label><div id="ac_m1"></div><button class="linkbtn" id="ac_pv">Thông tin được lưu</button></div>'+
  '<div class="card"><div class="card-h"><h3>Xoá tài khoản</h3></div><p class="hint" style="margin:0 0 14px">Xoá vĩnh viễn thông tin và sản phẩm của bạn. Không khôi phục được.</p>'+pwField('ac_pw','Nhập mật khẩu để xác nhận','current-password')+'<button class="btn danger" id="ac_del">Xoá tài khoản</button><div id="ac_m2"></div></div></div>';
 $$('[data-pw]',root).forEach(function(b){b.addEventListener('click',function(){var i=$('#ac_pw'),s=i.type==='password';i.type=s?'text':'password';b.textContent=s?'Ẩn':'Hiện';});});
 $('#ac_pv').addEventListener('click',privacy);
 $('#ac_ct').addEventListener('change',function(){var c=this,want=c.checked;c.disabled=true;api('setContact',{contact:want}).then(function(r){A.user=r.user;msg($('#ac_m1'),'ok',want?'Đã bật.':'Đã tắt.');}).catch(function(e){c.checked=!want;msg($('#ac_m1'),'err',e.message);}).then(function(){c.disabled=false;});});
 $('#ac_del').addEventListener('click',function(){var pw=$('#ac_pw').value;if(!pw)return msg($('#ac_m2'),'err','Bạn nhập mật khẩu giúp nhé.');if(!confirm('Xoá vĩnh viễn tài khoản này?'))return;
  run(this,$('#ac_m2'),'Đang xoá…',function(){return derive(u.phone,pw).then(function(k){return api('deleteAccount',{key:k});}).then(function(){forget();keep([]);S.refreshShell();S.go('tt-price');});});});
};

/* ---------- CRM (chỉ admin, máy chủ kiểm tra lại quyền) ---------- */
S.VIEWS['crm']=function(root){
 if(off(root,'Khách hàng',''))return;
 root.innerHTML=S.ph('Khách hàng','Người đã tạo tài khoản và các mẫu họ nhờ tìm nguồn hàng. Chỉ tài khoản quản trị xem được trang này.')+'<div id="cr"><div class="card"><div class="empty">Đang tải…</div></div></div>';
 api('adminData').then(function(d){
  var el=$('#cr');if(!el)return;var open=null,U={},week=Date.now()-7*864e5;d.users.forEach(function(u){U[u.id]=u;});
  var ts=function(s){return +new Date(String(s).replace(' ','T')+'+07:00');},own=function(id){return d.products.filter(function(p){return p.khach_id===id;});};
  var rev=function(p){return (+p.gia_ban||0)*(+p.so_luong_thang||0);},sum=function(L){return L.reduce(function(a,p){return a+rev(p);},0);},m=function(n){return n?S.vndd(n):'—';};
  var tile=function(l,v){return '<div class="tile"><div class="tl">'+l+'</div><div class="tv">'+v+'</div></div>';},yes=function(u){return u.cho_phep_lien_he==='có'?'<span class="statepill" style="background:var(--good-bg);color:var(--good)">Có</span>':'<span class="statepill" style="background:var(--inset);color:var(--muted)">Không</span>';};
  el.innerHTML='<div class="tiles4" style="margin-bottom:16px">'+tile('Seller',S.vnd(d.users.length))+tile('Mới trong 7 ngày',S.vnd(d.users.filter(function(u){return ts(u.ngay_tao)>week;}).length))+tile('Mẫu đã gửi',S.vnd(d.products.length))+tile('Doanh thu ước tính/tháng',S.vndd(sum(d.products)))+'</div>'+
   '<div class="card"><div class="crm-f"><div class="field" style="margin:0"><label for="cr_s">Tìm tên, SĐT, sản phẩm</label><input class="input" id="cr_s"></div><div class="field" style="margin:0"><label for="cr_t">Trạng thái</label><select class="input" id="cr_t">'+opt(d.userStatus,'','Tất cả')+'</select></div></div></div>'+
   '<div class="card"><div class="card-h"><h3>Mẫu nhờ tìm nguồn hàng</h3></div><div id="cr_p"></div></div><div class="card"><div class="card-h"><h3>Danh sách seller</h3></div><div id="cr_u"></div></div>';
  function draw(){
   var s=$('#cr_s').value.trim().toLowerCase(),t=$('#cr_t').value,has=function(a){return !s||a.join(' ').toLowerCase().indexOf(s)>=0;},okU=function(u){return !t||u.trang_thai===t;},who=function(u){return [u.ho_ten,u.sdt,u.email,u.ten_shop];};
   var P=d.products.filter(function(p){var u=U[p.khach_id];return u&&okU(u)&&has(who(u).concat(p.ten,p.loai));}).sort(function(a,b){return String(a.ngay_sua)<String(b.ngay_sua)?1:-1;});
   $('#cr_p').innerHTML=P.length?'<div class="tablewrap"><table class="dt" style="min-width:920px"><thead><tr><th>Sản phẩm</th><th>Người gửi</th><th class="r">Giá vốn</th><th class="r">Giá bán</th><th class="r">Bán/tháng</th><th class="r">Doanh thu ước tính</th><th>Cho phép gọi</th></tr></thead><tbody>'+P.slice(0,200).map(function(p){var u=U[p.khach_id];
    return '<tr><td><b>'+esc(p.ten)+'</b><div class="hint">'+esc(p.loai)+' · '+esc(p.san)+' · '+esc(String(p.ngay_sua).slice(0,16))+'</div></td><td><b>'+esc(u.ten_shop||u.ho_ten)+'</b><div class="hint"><a href="tel:'+esc(u.sdt)+'">'+esc(u.sdt)+'</a></div></td><td class="r"><b>'+m(+p.gia_von)+'</b></td><td class="r">'+m(+p.gia_ban)+'</td><td class="r">'+(+p.so_luong_thang?S.vnd(+p.so_luong_thang):'—')+'</td><td class="r">'+m(rev(p))+'</td><td>'+yes(u)+'</td></tr>';}).join('')+'</tbody></table></div>'+(P.length>200?'<div class="hint" style="margin-top:10px">Đang hiện 200 mẫu mới nhất trong '+S.vnd(P.length)+'.</div>':''):'<div class="empty">Chưa có mẫu nào khớp.</div>';
   var L=d.users.slice().reverse().filter(function(u){return okU(u)&&has(who(u).concat(own(u.id).map(function(p){return p.ten+' '+p.loai;})));});
   $('#cr_u').innerHTML=L.length?'<div class="tablewrap"><table class="dt" style="min-width:920px"><thead><tr><th>Seller</th><th>Liên hệ</th><th class="r">Số mẫu</th><th class="r">Doanh thu ước tính</th><th>Cho phép gọi</th><th>Trạng thái</th><th></th></tr></thead><tbody>'+L.map(function(u){var ps=own(u.id),isO=open===u.id;
    return '<tr class="crmrow"><td><b>'+esc(u.ho_ten)+'</b><div class="hint">'+(u.ten_shop?esc(u.ten_shop)+' · ':'')+esc(String(u.ngay_tao).slice(0,10))+'</div></td><td><a href="tel:'+esc(u.sdt)+'">'+esc(u.sdt)+'</a><div class="hint">'+esc(u.email)+'</div></td><td class="r">'+ps.length+'</td><td class="r">'+m(sum(ps))+'</td><td>'+yes(u)+'</td><td>'+pill(u.trang_thai||'Mới')+'</td><td class="r"><button class="btn" data-o="'+esc(u.id)+'" aria-expanded="'+isO+'">'+(isO?'Đóng':'Xem')+'</button></td></tr>'+
     (isO?'<tr><td colspan="7" style="background:var(--surface-2)"><div class="cols"><div><b>Mẫu đang bán</b>'+(ps.length?ps.map(function(p){return '<div class="kvrow"><span>'+esc(p.ten)+'<div class="hint">'+esc(p.loai)+' · '+esc(p.san)+(p.mo_ta?' · '+esc(p.mo_ta):'')+'</div></span><span>vốn <b>'+m(+p.gia_von)+'</b><div class="hint">bán '+m(+p.gia_ban)+' · '+(+p.so_luong_thang?S.vnd(+p.so_luong_thang)+' cái/tháng':'chưa rõ số bán')+'</div></span></div>';}).join(''):'<div class="hint" style="margin-top:8px">Chưa gửi mẫu nào.</div>')+'</div>'+
     '<div><div class="field"><label for="cr_us">Trạng thái chăm sóc</label><select class="input" id="cr_us">'+opt(d.userStatus,u.trang_thai)+'</select></div><div class="field"><label for="cr_un">Ghi chú nội bộ</label><textarea class="input" id="cr_un" maxlength="1000">'+esc(u.ghi_chu)+'</textarea></div><button class="btn primary" id="cr_ub">Lưu</button><div id="cr_um"></div></div></div></td></tr>':'');}).join('')+'</tbody></table></div>':'<div class="empty">Không có seller nào khớp bộ lọc.</div>';
   $$('[data-o]',$('#cr_u')).forEach(function(b){b.addEventListener('click',function(){var id=b.getAttribute('data-o');open=open===id?null:id;draw();});});
   if($('#cr_ub'))$('#cr_ub').addEventListener('click',function(){var u=U[open],b={id:open,status:$('#cr_us').value,note:$('#cr_un').value};run(this,$('#cr_um'),'Đang lưu…',function(){return api('adminUpdate',b).then(function(){u.trang_thai=b.status;u.ghi_chu=b.note;draw();if($('#cr_um'))msg($('#cr_um'),'ok','Đã lưu.');});});});
  }
  draw();
  $('#cr_s').addEventListener('input',draw);$('#cr_t').addEventListener('change',draw);
 }).catch(fail($('#cr')));
};
})();
