/* 每日账本 V1.0.1 原型 · 每日账本 · 备份与恢复 页面控制器
   由墨刀原型页面拆分整理，页面交互在此维护。 */

    

    const AUTH=DLX.requireAuth();
    let DATA=AUTH?AUTH.data:null;
    let SESSION=AUTH?AUTH.session:null;
    let pendingImport=null;
    let pendingName='';
    let pendingSource='';

    function show(id){ document.getElementById(id).classList.remove('hidden'); }
    function hide(id){ document.getElementById(id).classList.add('hidden'); }
    let toastTimer=null;
    function toast(msg){
      const el=document.getElementById('toast');
      el.textContent=msg;
      el.classList.remove('hidden');
      clearTimeout(toastTimer);
      toastTimer=setTimeout(()=>el.classList.add('hidden'),2200);
    }
    function render(){
      if(!DATA) return;
      const size=new Blob([JSON.stringify(DATA)]).size;
      const sizeText=size>=1024*1024?(size/1024/1024).toFixed(1)+' MB':Math.max(1,Math.round(size/1024))+' KB';
      document.getElementById('statBills').textContent=DATA.bills.length+' 笔';
      document.getElementById('statSize').textContent=sizeText;
      document.getElementById('statCats').textContent=((DATA.categories.expense||[]).length+(DATA.categories.income||[]).length)+' 个';
      const rangeEl=document.getElementById('statRange');
      const dates=DATA.bills.map(b=>b.date).sort();
      if(dates.length){
        const [fy,fm]=dates[0].slice(0,7).split('-').map(Number);
        const [ly,lm]=dates[dates.length-1].slice(0,7).split('-').map(Number);
        const months=(ly-fy)*12+(lm-fm)+1;
        rangeEl.textContent=`${fm}月起 · ${months} 个月`;
      }else{
        rangeEl.textContent='暂无';
      }
      const last=localStorage.getItem('dl_last_export_v1_'+SESSION.username);
      const badge=document.getElementById('healthBadge');
      if(last){
        const d=new Date(last);
        document.getElementById('lastExport').textContent=`上次导出：${d.getFullYear()}年${d.getMonth()+1}月${d.getDate()}日 ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
        const days=Math.floor((Date.now()-d.getTime())/864e5);
        if(days<=7){ badge.textContent='备份很新'; badge.className='rounded-full bg-[#EAFBF5] px-2 py-1 text-[8px] font-black text-[#0E8A72]'; }
        else{ badge.textContent='建议再导出'; badge.className='rounded-full bg-[#FFF3D9] px-2 py-1 text-[8px] font-black text-[#9A6B00]'; }
      }else{
        document.getElementById('lastExport').textContent='还没有导出过备份，建议现在存一份。';
        badge.textContent='建议导出';
        badge.className='rounded-full bg-[#FFF3D9] px-2 py-1 text-[8px] font-black text-[#9A6B00]';
      }
    }
    function download(filename,content,type){
      const blob=new Blob([content],{type});
      const url=URL.createObjectURL(blob);
      const a=document.createElement('a');
      a.href=url;
      a.download=filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),1200);
    }
    function markExported(){
      localStorage.setItem('dl_last_export_v1_'+SESSION.username,new Date().toISOString());
      render();
    }
    function exportJSON(){
      const payload={
        app:'每日账本',
        version:'1.0.1',
        exportedAt:new Date().toISOString(),
        sourceUsername:SESSION.username,
        data:DATA
      };
      download(`每日账本-备份-${DLX.dateKey()}.json`,JSON.stringify(payload,null,2),'application/json');
      markExported();
      toast('JSON 备份已导出');
    }
    function csvCell(v){
      const s=String(v==null?'':v);
      return '"'+s.replace(/"/g,'""')+'"';
    }
    function exportCSV(){
      const rows=[['日期','类型','分类','备注','金额（元）']];
      DATA.bills.slice().sort((a,b)=>a.date.localeCompare(b.date)).forEach(b=>{
        const c=DLX.catOf(DATA,b.categoryId);
        rows.push([b.date,b.type==='expense'?'支出':'收入',c.name,b.note||'',Number(b.amount).toFixed(2)]);
      });
      const csv='\ufeff'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n');
      download(`每日账本-账单明细-${DLX.dateKey()}.csv`,csv,'text/csv;charset=utf-8');
      markExported();
      toast('CSV 明细已导出');
    }
    function handleFile(e){
      const file=e.target.files&&e.target.files[0];
      if(!file) return;
      if(file.size>2*1024*1024){
        toast('文件超过 2 MB，可能不是有效备份');
        e.target.value='';
        return;
      }
      const reader=new FileReader();
      reader.onload=()=>{
        try{
          const raw=JSON.parse(String(reader.result));
          const data=raw && raw.data && Array.isArray(raw.data.bills) ? raw.data : raw;
          if(!data || !Array.isArray(data.bills) || !data.categories || !Array.isArray(data.categories.expense) || !Array.isArray(data.categories.income)){
            throw new Error('invalid');
          }
          data.bills=data.bills.filter(b=>b && typeof b.date==='string' && (b.type==='expense'||b.type==='income') && isFinite(Number(b.amount)));
          if(data.bills.length>100000) throw new Error('too-large');
          pendingImport=data;
          pendingName=file.name;
          pendingSource=(raw && raw.sourceUsername)||(raw && raw.username)||'未知来源';
          document.getElementById('importInfo').innerHTML=`
            <div class="flex items-center justify-between gap-2">
              <span class="font-bold text-[#1A1A2E] truncate">${DLX.esc(file.name)}</span>
              <span class="shrink-0 text-[9px] font-bold text-[#2F80ED]">${data.bills.length} 笔</span>
            </div>
            <p class="mt-1">来源账号：${DLX.esc(pendingSource)} · 分类 ${(data.categories.expense||[]).length+(data.categories.income||[]).length} 个</p>
            <p class="mt-0.5">账单范围：${data.bills.length?data.bills.map(b=>b.date).sort()[0]+' 起':'无账单'}</p>`;
          show('importSheet');
        }catch(err){
          toast('这份文件不像是有效的备份');
        }
        e.target.value='';
      };
      reader.onerror=()=>toast('读取文件失败，请重试');
      reader.readAsText(file);
    }
    function closeImport(){
      hide('importSheet');
      pendingImport=null;
      pendingName='';
      pendingSource='';
    }
    function confirmImport(){
      if(!pendingImport) return;
      const incoming=pendingImport;
      const merged={
        version:'1.0.1',
        profile:DATA.profile,
        categories:incoming.categories,
        bills:incoming.bills,
        budgets:incoming.budgets||{total:0,cats:{}},
        settings:{
          privacyLock:DATA.settings.privacyLock,
          pin:DATA.settings.pin,
          remind:incoming.settings&&typeof incoming.settings.remind==='boolean'?incoming.settings.remind:DATA.settings.remind
        },
        createdAt:DATA.createdAt,
        restoredAt:new Date().toISOString()
      };
      DLX.saveData(merged);
      toast('备份已恢复');
      setTimeout(()=>{ location.replace('home.html'); },500);
    }
    if(AUTH){ render(); }
  
