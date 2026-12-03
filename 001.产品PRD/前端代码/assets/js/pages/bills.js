/* 每日账本 V1.0.1 原型 · 每日账本 · 账单 页面控制器
   由墨刀原型页面拆分整理，页面交互在此维护。 */

    

    const AUTH=DLX.requireAuth();
    let DATA=AUTH?AUTH.data:null;
    let SESSION=AUTH?AUTH.session:null;
    let viewDate=new Date();
    let filterType='all';
    let filterCat='all';
    let sheetMode='add';
    let editId=null;
    let editType='expense';
    let editCat='food';
    let deleteArmed=false;

    function show(id){ document.getElementById(id).classList.remove('hidden'); }
    function hide(id){ document.getElementById(id).classList.add('hidden'); }
    let toastTimer=null;
    function toast(msg){
      const el=document.getElementById('toast');
      el.textContent=msg;
      el.classList.remove('hidden');
      clearTimeout(toastTimer);
      toastTimer=setTimeout(()=>el.classList.add('hidden'),1900);
    }
    function weekday(d){ return '周'+['日','一','二','三','四','五','六'][d.getDay()]; }
    function isCurrentMonth(){
      const now=new Date();
      return viewDate.getFullYear()===now.getFullYear() && viewDate.getMonth()===now.getMonth();
    }
    function shiftMonth(delta){
      if(!DATA) return;
      const target=new Date(viewDate.getFullYear(), viewDate.getMonth()+delta, 1);
      const now=new Date();
      if(target.getFullYear()>now.getFullYear() || (target.getFullYear()===now.getFullYear() && target.getMonth()>now.getMonth())) return;
      viewDate=target;
      filterCat='all';
      render();
    }
    function jumpMonth(value){
      if(!value||!DATA) return;
      const parts=value.split('-').map(Number);
      if(parts.length!==2||!parts[0]||!parts[1]) return;
      const target=new Date(parts[0],parts[1]-1,1);
      const now=new Date();
      if(target.getFullYear()>now.getFullYear() || (target.getFullYear()===now.getFullYear() && target.getMonth()>now.getMonth())){
        toast('还没到的月份，先记好这个月吧');
        return;
      }
      viewDate=target;
      filterCat='all';
      render();
    }
    function styleTypeButtons(){
      const map={all:'fAll',expense:'fExp',income:'fInc'};
      for(const key in map){
        const el=document.getElementById(map[key]);
        if(!el) continue;
        const active=filterType===key;
        el.className='px-3 h-8 rounded-lg text-[11px] '+(active?'bg-white text-[#1A1A2E] font-black shadow-sm':'text-[#8B8398] font-bold');
      }
    }
    function renderCatChips(){
      const box=document.getElementById('catChips');
      const cats=filterType==='all'
        ? (DATA.categories.expense||[]).concat(DATA.categories.income||[])
        : (DATA.categories[filterType]||[]);
      const allBtn=`<button type="button" onclick="setCatFilter('all')" class="shrink-0 h-8 px-3 rounded-full border text-[10px] font-bold ${filterCat==='all'?'bg-[#1A1A2E] text-white border-[#1A1A2E]':'bg-white text-[#7A7285] border-[#E8DFD2]'}">全部分类</button>`;
      box.innerHTML=allBtn+cats.map(c=>{
        const active=filterCat===c.id;
        return `<button type="button" onclick="setCatFilter('${c.id}')" class="shrink-0 h-8 px-2.5 rounded-full border text-[10px] font-bold flex items-center gap-1 ${active?'bg-[#1A1A2E] text-white border-[#1A1A2E]':'bg-white text-[#7A7285] border-[#E8DFD2]'}">
          <span>${c.emoji}</span>${DLX.esc(c.name)}
        </button>`;
      }).join('');
    }
    function setFilterType(t){
      filterType=t;
      filterCat='all';
      render();
    }
    function setCatFilter(id){
      filterCat=id;
      render();
    }
    function render(){
      if(!DATA) return;
      const mk=DLX.monthKey(viewDate);
      const monthList=DLX.monthBills(DATA,mk);
      const exp=DLX.totalOf(monthList,'expense');
      const inc=DLX.totalOf(monthList,'income');
      document.getElementById('userLabel').textContent=DATA.profile.nickname||SESSION.username;
      document.getElementById('monthText').innerHTML=`${viewDate.getFullYear()}年${viewDate.getMonth()+1}月<iconify-icon icon="solar:alt-arrow-down-bold" width="12" class="text-[#9A93A6]"></iconify-icon>`;
      const mkValue=DLX.monthKey(viewDate);
      const picker=document.getElementById('monthPicker');
      picker.value=mkValue;
      picker.max=DLX.monthKey();
      document.getElementById('monthHint').textContent=(isCurrentMonth()?'本月 · ':'')+`共 ${monthList.length} 笔`;
      document.getElementById('sumExp').textContent='¥'+DLX.fmt(exp);
      document.getElementById('sumInc').textContent='¥'+DLX.fmt(inc);
      document.getElementById('sumBal').textContent=(inc-exp>=0?'¥':'-¥')+DLX.fmt(Math.abs(inc-exp));
      const nextBtn=document.getElementById('nextBtn');
      nextBtn.disabled=isCurrentMonth();
      nextBtn.classList.toggle('opacity-30',isCurrentMonth());

      styleTypeButtons();
      renderCatChips();

      let list=monthList.slice();
      if(filterType!=='all') list=list.filter(b=>b.type===filterType);
      if(filterCat!=='all') list=list.filter(b=>b.categoryId===filterCat);
      list.sort((a,b)=> b.date.localeCompare(a.date) || String(b.createdAt||'').localeCompare(String(a.createdAt||'')));

      const box=document.getElementById('billList');
      const footer=document.getElementById('listFooter');
      if(!list.length){
        footer.classList.add('hidden');
        box.innerHTML=`<div class="rounded-[26px] bg-white border border-[#1A1A2E]/5 px-5 py-10 text-center shadow-[0_16px_35px_-28px_rgba(26,26,46,0.5)]">
          <div class="w-16 h-16 mx-auto rounded-[24px] bg-[#FFF1EC] flex items-center justify-center text-3xl">🧾</div>
          <p class="text-[15px] font-black mt-3">${monthList.length?'没有符合筛选的账单':'这个月还没有账单'}</p>
          <p class="text-[10px] text-[#8B8398] mt-1">${monthList.length?'换个分类或类型看看，别漏掉哪一笔。':'第一笔不用想太多，早餐或地铁都可以。'}</p>
          ${monthList.length
            ? '<button type="button" onclick="resetFilter()" class="mt-4 px-4 h-9 rounded-full bg-[#1A1A2E] text-white text-[11px] font-bold">重置筛选</button>'
            : '<button type="button" onclick="openAdd()" class="mt-4 px-4 h-9 rounded-full bg-[#FF5B4D] text-white text-[11px] font-bold">记下第一笔</button>'}
        </div>`;
        return;
      }

      const groups={};
      list.forEach(b=>{ if(!groups[b.date]) groups[b.date]=[]; groups[b.date].push(b); });
      box.innerHTML=Object.keys(groups).sort().reverse().map(date=>{
        const items=groups[date];
        const dayExp=DLX.totalOf(items,'expense');
        const dayInc=DLX.totalOf(items,'income');
        const d=new Date(date+'T00:00:00');
        const today=DLX.dateKey();
        const y=new Date(); y.setDate(y.getDate()-1);
        const yesterday=DLX.dateKey(y);
        const label= date===today?'今天':date===yesterday?'昨天':`${d.getMonth()+1}月${d.getDate()}日`;
        const sub= date===today||date===yesterday ? `${d.getMonth()+1}月${d.getDate()}日 · ${weekday(d)}` : weekday(d);
        const totalText=[
          dayExp>0?`支出 ¥${DLX.fmt(dayExp)}`:'',
          dayInc>0?`收入 ¥${DLX.fmt(dayInc)}`:''
        ].filter(Boolean).join(' · ');
        return `<div class="rounded-[24px] bg-white border border-[#1A1A2E]/5 overflow-hidden shadow-[0_16px_35px_-30px_rgba(26,26,46,0.45)]">
          <div class="flex items-center justify-between px-4 py-2.5 bg-[#FBF6EE]">
            <div class="flex items-center gap-2">
              <p class="text-[12px] font-black">${label}</p>
              <p class="text-[9px] font-bold text-[#9A93A6]">${sub}</p>
            </div>
            <p class="text-[9px] font-bold text-[#8B8398]">${totalText}</p>
          </div>
          <div class="divide-y divide-[#F5EFE5]">
            ${items.map(b=>{
              const c=DLX.catOf(DATA,b.categoryId);
              return `<button type="button" onclick="openEdit('${b.id}')" class="w-full flex items-center gap-3 px-4 py-3 text-left active:bg-[#FCF8F1]">
                <div class="w-10 h-10 rounded-2xl flex items-center justify-center text-[18px] shrink-0" style="background:${c.color}1A">${c.emoji}</div>
                <div class="min-w-0 flex-1">
                  <p class="text-[12px] font-bold truncate">${DLX.esc(b.note||c.name)}</p>
                  <p class="text-[9px] text-[#9A93A6] mt-0.5">${DLX.esc(c.name)} · 点击编辑</p>
                </div>
                <p class="text-[13px] font-black tabular-nums shrink-0 ${b.type==='expense'?'text-[#1A1A2E]':'text-[#0E8A72]'}">${b.type==='expense'?'-':'+'}¥${DLX.fmt(b.amount)}</p>
              </button>`;
            }).join('')}
          </div>
        </div>`;
      }).join('');
      footer.textContent=`共 ${list.length} 笔 · 按日期倒序 · 每天自动小计`;
      footer.classList.remove('hidden');
    }
    function resetFilter(){
      filterType='all';
      filterCat='all';
      render();
    }
    function setSheetTypeUI(){
      const on='bg-white text-[#1A1A2E] shadow-sm';
      const off='text-[#8B8398]';
      const e=document.getElementById('sheetTypeExpense');
      const i=document.getElementById('sheetTypeIncome');
      e.className='h-9 rounded-xl text-[12px] font-black transition '+(editType==='expense'?on:off);
      i.className='h-9 rounded-xl text-[12px] font-black transition '+(editType==='income'?on:off);
      e.textContent=editType==='expense'?'支出 ✓':'支出';
      i.textContent=editType==='income'?'收入 ✓':'收入';
    }
    function renderEditCats(){
      const list=DATA.categories[editType]||[];
      document.getElementById('editCats').innerHTML=list.map(c=>{
        const active=c.id===editCat;
        return `<button type="button" onclick="pickEditCat('${c.id}')" class="flex flex-col items-center justify-center gap-1 h-[62px] rounded-2xl border-2 transition ${active?'border-[#FF5B4D] bg-[#FFF0EC]':'border-transparent bg-[#F8F3EA]'}">
          <span class="text-[19px] leading-none">${c.emoji}</span>
          <span class="text-[9px] font-bold ${active?'text-[#E0443A]':'text-[#6F6880]'}">${DLX.esc(c.name)}</span>
        </button>`;
      }).join('');
    }
    function setSheetType(type){
      editType=type;
      const list=DATA.categories[type]||[];
      editCat=list.length?list[0].id:'other';
      setSheetTypeUI();
      renderEditCats();
    }
    function pickEditCat(id){
      editCat=id;
      renderEditCats();
    }
    function resetDelete(){
      deleteArmed=false;
      const btn=document.getElementById('deleteBtn');
      btn.textContent='删除这笔账单';
      btn.className='hidden mt-2 w-full h-11 rounded-2xl border-2 border-[#FFC9C2] bg-[#FFF4F2] text-[#E0443A] text-[12px] font-black';
      if(sheetMode==='edit') btn.classList.remove('hidden');
    }
    function openAdd(){
      if(!DATA) return;
      sheetMode='add';
      editId=null;
      editType='expense';
      editCat=(DATA.categories.expense[0]||{id:'food'}).id;
      document.getElementById('sheetTitle').textContent='记一笔';
      document.getElementById('editAmount').value='';
      document.getElementById('editNote').value='';
      const lastDay=new Date(viewDate.getFullYear(),viewDate.getMonth()+1,0).getDate();
      document.getElementById('editDate').value=isCurrentMonth()?DLX.dateKey():`${DLX.monthKey(viewDate)}-${DLX.pad(lastDay)}`;
      document.getElementById('editDate').max=DLX.dateKey();
      document.getElementById('editError').classList.add('hidden');
      document.getElementById('saveBtn').textContent='记好了';
      resetDelete();
      setSheetTypeUI();
      renderEditCats();
      show('editSheet');
      setTimeout(()=>document.getElementById('editAmount').focus(),120);
    }
    function openEdit(id){
      if(!DATA) return;
      const b=DATA.bills.find(x=>x.id===id);
      if(!b) return;
      sheetMode='edit';
      editId=id;
      editType=b.type;
      editCat=b.categoryId;
      document.getElementById('sheetTitle').textContent='编辑账单';
      document.getElementById('editAmount').value=b.amount;
      document.getElementById('editNote').value=b.note||'';
      document.getElementById('editDate').value=b.date;
      document.getElementById('editDate').max=DLX.dateKey();
      document.getElementById('editError').classList.add('hidden');
      document.getElementById('saveBtn').textContent='保存修改';
      resetDelete();
      setSheetTypeUI();
      renderEditCats();
      show('editSheet');
    }
    function closeSheet(){
      hide('editSheet');
      resetDelete();
      document.getElementById('editError').classList.add('hidden');
    }
    function saveSheet(){
      const amount=parseFloat(document.getElementById('editAmount').value);
      const date=document.getElementById('editDate').value;
      const note=document.getElementById('editNote').value.trim();
      const err=document.getElementById('editError');
      if(!amount||amount<=0||amount>9999999){
        err.textContent='请输入 0 到 9,999,999 之间的金额';
        err.classList.remove('hidden');
        return;
      }
      if(!date){
        err.textContent='请选择账单日期';
        err.classList.remove('hidden');
        return;
      }
      const cat=DLX.catOf(DATA,editCat);
      if(sheetMode==='edit'){
        const b=DATA.bills.find(x=>x.id===editId);
        if(!b) return;
        b.amount=Math.round(amount*100)/100;
        b.type=editType;
        b.categoryId=editCat;
        b.date=date;
        b.note=note||cat.name;
        DLX.saveData(DATA);
        hide('editSheet');
        toast('这笔账单已更新');
      }else{
        DATA.bills.unshift({
          id:'b'+Date.now()+Math.floor(Math.random()*100),
          type:editType,
          categoryId:editCat,
          amount:Math.round(amount*100)/100,
          date,
          note:note||cat.name,
          createdAt:new Date().toISOString()
        });
        DLX.saveData(DATA);
        hide('editSheet');
        toast('记好了，¥'+DLX.fmt(amount)+' 已入账');
      }
      render();
    }
    function deleteSheet(){
      if(sheetMode!=='edit'||!editId) return;
      const btn=document.getElementById('deleteBtn');
      if(!deleteArmed){
        deleteArmed=true;
        btn.textContent='再点一次，确认删除';
        btn.className='mt-2 w-full h-11 rounded-2xl bg-[#E0443A] text-white text-[12px] font-black';
        return;
      }
      DATA.bills=DATA.bills.filter(b=>b.id!==editId);
      DLX.saveData(DATA);
      hide('editSheet');
      resetDelete();
      toast('账单已删除');
      render();
    }
    if(AUTH){ render(); }
  
