/* Kho file: giữ lại các file người dùng đã tải lên, ngay trong trình duyệt (IndexedDB). Không gửi đi đâu. */
(function(){
"use strict";
var S=window.__STK,$$=S.$$,esc=S.esc;
/* Ô tải file nào nhận loại file nào, để file tải ở mục này mở lại được ở mục khác. */
var KIND={db_o:'tt-don',to_f1:'tt-don',rh_f:'tt-don',pn_ordf:'tt-don',pn_prevf:'tt-don',to_f2:'tt-hoan',db_c:'tt-ads',gm_f:'tt-ads',af_f:'tt-aff',pn_f:'tt-thu',spr_f:'sp-don',spord_file:'sp-don'};
var mem={},opening=null;

function db(){
 return opening||(opening=new Promise(function(ok,no){
  var r=indexedDB.open('stk_files',1);
  r.onupgradeneeded=function(){r.result.createObjectStore('meta',{keyPath:'id'});r.result.createObjectStore('data');};
  r.onsuccess=function(){ok(r.result);};r.onerror=function(){no(r.error);};
 }));
}
function tx(mode,fn){
 return db().then(function(d){return new Promise(function(ok,no){
  var t=d.transaction(['meta','data'],mode),q=fn(t.objectStore('meta'),t.objectStore('data'));
  t.oncomplete=function(){ok(q&&q.result);};t.onerror=t.onabort=function(){no(t.error);};
 });});
}
function hex(b){return Array.prototype.map.call(new Uint8Array(b),function(x){return ('0'+x.toString(16)).slice(-2);}).join('');}

/* Cùng một file tải hai lần chỉ lưu một bản. Trình duyệt chặn lưu thì giữ tạm tới khi đóng trang (tam:true). */
function add(kind,file,extra){
 return file.arrayBuffer().then(function(buf){return crypto.subtle.digest('SHA-256',buf).then(function(h){
  var m=Object.assign({id:kind+':'+hex(h).slice(0,32),kind:kind,name:file.name,size:file.size,mod:file.lastModified||Date.now(),at:Date.now()},extra||{});
  return tx('readwrite',function(M,D){M.put(m);D.put(buf,m.id);}).catch(function(){m.tam=true;mem[m.id]={meta:m,buf:buf};}).then(function(){return m;});
 });});
}
function list(kind){
 return tx('readonly',function(M){return M.getAll();}).catch(function(){return [];}).then(function(L){
  return L.concat(Object.keys(mem).map(function(k){return mem[k].meta;})).filter(function(m){return !kind||m.kind===kind;}).sort(function(a,b){return b.at-a.at;});
 });
}
function get(m){
 return (mem[m.id]?Promise.resolve(mem[m.id].buf):tx('readonly',function(M,D){return D.get(m.id);})).then(function(buf){
  if(!buf)throw new Error('Không còn file này trên máy.');return new File([buf],m.name,{lastModified:m.mod});});
}
function update(m){if(mem[m.id]){mem[m.id].meta=m;return Promise.resolve();}return tx('readwrite',function(M){M.put(m);});}
function del(id){if(mem[id]){delete mem[id];return Promise.resolve();}return tx('readwrite',function(M,D){M.delete(id);D.delete(id);});}
function day(t){return new Date(t).toLocaleDateString('vi-VN');}

/* Dòng "File đã lưu" dưới mỗi ô chọn tệp (Dashboard có danh sách riêng nên bỏ qua). */
function paint(inp){
 var kind=KIND[inp.id],lb=inp.closest('label');if(!kind||!lb||/^db_/.test(inp.id))return;
 list(kind).then(function(L){
  if(!lb.isConnected)return;
  var box=lb.nextElementSibling;if(!box||!box.classList.contains('saved')){box=document.createElement('div');box.className='saved';lb.insertAdjacentElement('afterend',box);}
  box.hidden=!L.length;
  box.innerHTML='<select class="input" aria-label="Mở file đã lưu"><option value="">Mở file đã lưu ('+L.length+')</option>'+L.map(function(m){return '<option value="'+esc(m.id)+'">'+esc(m.name)+' · '+day(m.at)+'</option>';}).join('')+'</select><button type="button" class="btn" aria-label="Xoá file đang chọn" title="Xoá file đang chọn" hidden>'+S.svg('trash')+'</button>';
  var sel=box.querySelector('select'),bin=box.querySelector('button'),cur=function(){return L.filter(function(m){return m.id===sel.value;})[0];};
  sel.addEventListener('change',function(){
   var m=cur();bin.hidden=!m;if(!m)return;
   get(m).then(function(f){var d=new DataTransfer();d.items.add(f);inp.files=d.files;inp._tuKho=true;inp.dispatchEvent(new Event('change'));}).catch(function(e){alert(e.message);});
  });
  bin.addEventListener('click',function(){var m=cur();if(m&&confirm('Xoá file đã lưu "'+m.name+'"?'))del(m.id).then(function(){paint(inp);});});
 });
}
document.addEventListener('change',function(e){
 var i=e.target;if(!i||i.type!=='file'||!KIND[i.id]||/^db_/.test(i.id))return;
 if(i._tuKho){i._tuKho=false;return;}
 if(i.files[0])add(KIND[i.id],i.files[0]).then(function(){paint(i);});
},true);

S.files={add:add,list:list,get:get,update:update,del:del,enhance:function(root){$$('input[type=file]',root).forEach(paint);}};
})();
