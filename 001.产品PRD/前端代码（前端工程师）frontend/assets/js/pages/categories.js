/* 每日账本 V1.0.1 原型 · 每日账本 · 分类管理 页面控制器
   由墨刀原型页面拆分整理，页面交互在此维护。 */

    

    const AUTH=DLX.requireAuth();
    let DATA=AUTH?AUTH.data:null;
    let SESSION=AUTH?AUTH.session:null;
    let tab='expense';
    let editCatId=null;
    let pickEmoji='🍜';
    let pickColor='#FF6B5A';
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
    function setTab(t){
      tab=t;
      render();
    }
    function renderTabs(){
      const on='flex-1 h-10 rounded-xl text-[12px] font-black transition bg-white text-[#1A1A2E] shadow-sm';
      const off='flex-1 h-10 rounded-xl text-[12px] font-black transition text-[#8B8398]';
      const e=document.getElementById('tabExpense');
      const i=document.getElementById('tabIncome');
      e.className=tab==='expense'?on:off;
      i.className=tab==='income'?on:off;
      e.textContent=`支出分类 · ${(DATA.categories.expense||[]).length}`;
      i.textContent=`收入分类 · ${(DATA.categories.income||[]).length}`;
    }
    function catStats(type,id){
      const bills=DATA.bills.filter(b=>b.type===type&&b.categoryId===id);
      const mk=DLX.monthKey();
      const month=bills.filter(b=>b.date.slice(0,7)===mk);
      return {total:bills.length, monthCount:month.length, monthAmount:month.reduce((a,b)=>a+Number(b.amount||0),0)};
    }
    function render(){
      if(!DATA) return;
      renderTabs();
      const cats=DATA.categories[tab]||[];
      const box=document.getElementById('catGrid');
      box.innerHTML=cats.map(c=>{
        const st=catStats(tab,c.id);
        return `<button type="button" onclick="openEdit('${c.id}')" class="relative rounded-[22px] bg-white border border-[#1A1A2E]/5 p-3 text-left shadow-[0_12px_28px_-26px_rgba(26,26,46,0.45)] active:scale-[0.98] transition">
          <div class="flex items-start justify-between">
            <div class="w-11 h-11 rounded-2xl flex items-center justify-center text-[21px]" style="background:${c.color}1A">${c.emoji}</div>
            <span class="w-6 h-6 rounded-full bg-[#F7F2E9] flex items-center justify-center">
              <iconify-icon icon="solar:pen-bold" width="11" class="text-[#9A93A6]"></iconify-icon>
            </span>
          </div>
          <p class="text-[13px] font-black mt-2 truncate">${DLX.esc(c.name)}</p>
          <p class="text-[9px] font-bold text-[#9A93A6] mt-0.5">${st.monthCount} 笔 · ¥${DLX.fmt(st.monthAmount)}</p>
          <div class="mt-2 h-1 rounded-full overflow-hidden bg-[#F3EDE4]">
            <div class="h-full rounded-full" style="width:${Math.min(100,st.total*3)}%;background:${c.color}"></div>
          </div>
          <p class="text-[8px] font-bold text-[#C0B8CC] mt-1">累计 ${st.total} 笔</p>
        </button>`;
      }).join('')+`<button type="button" onclick="openNew()" class="rounded-[22px] border-2 border-dashed border-[#DED3C4] bg-[#FBF5EB] flex flex-col items-center justify-center gap-1 min-h-[124px] text-[#8B8398] active:scale-[0.98] transition">
        <span class="w-9 h-9 rounded-full bg-white flex items-center justify-center shadow-sm">
          <iconify-icon icon="solar:add-circle-bold" width="18"></iconify-icon>
        </span>
        <span class="text-[10px] font-black">新建分类</span>
      </button>`;
    }
    function renderEmojiPicker(){
      document.getElementById('emojiPicker').innerHTML=DLX.EMOJIS.map(e=>{
        const active=pickEmoji===e;
        return `<button type="button" onclick="pickEmojiNow('${e}')" class="h-9 rounded-xl flex items-center justify-center text-[17px] transition ${active?'bg-[#F0EBFF] ring-2 ring-[#7B61FF]':'bg-[#F8F3EA]'}">${e}</button>`;
      }).join('');
    }
    function renderColorPicker(){
      document.getElementById('colorPicker').innerHTML=DLX.COLORS.map(c=>{
        const active=pickColor===c;
        return `<button type="button" onclick="pickColorNow('${c}')" class="w-8 h-8 rounded-full transition ${active?'ring-2 ring-offset-2 ring-[#1A1A2E]':''}" style="background:${c}" aria-label="选择颜色 ${c}"></button>`;
      }).join('');
    }
    function updatePreview(){
      const tile=document.getElementById('previewTile');
      tile.textContent=pickEmoji;
      tile.style.background=pickColor+'1A';
    }
    function pickEmojiNow(e){
      pickEmoji=e;
      renderEmojiPicker();
      updatePreview();
    }
    function pickColorNow(c){
      pickColor=c;
      renderColorPicker();
      updatePreview();
    }
    function resetDelete(){
      deleteArmed=false;
      const btn=document.getElementById('deleteCatBtn');
      btn.textContent='删除这个分类';
      btn.className='hidden mt-2 w-full h-10 rounded-2xl border-2 border-[#FFC9C2] bg-[#FFF4F2] text-[#E0443A] text-[11px] font-black';
      if(editCatId) btn.classList.remove('hidden');
    }
    function openNew(){
      if(!DATA) return;
      editCatId=null;
      pickEmoji='🍜';
      pickColor='#FF6B5A';
      document.getElementById('sheetTitle').textContent='新建分类';
      document.getElementById('catName').value='';
      document.getElementById('sheetError').classList.add('hidden');
      renderEmojiPicker();
      renderColorPicker();
      updatePreview();
      resetDelete();
      document.getElementById('deleteCatBtn').classList.add('hidden');
      show('catSheet');
      setTimeout(()=>document.getElementById('catName').focus(),120);
    }
    function openEdit(id){
      if(!DATA) return;
      const cat=(DATA.categories[tab]||[]).find(c=>c.id===id);
      if(!cat) return;
      editCatId=id;
      pickEmoji=cat.emoji;
      pickColor=cat.color;
      document.getElementById('sheetTitle').textContent='编辑分类';
      document.getElementById('catName').value=cat.name;
      document.getElementById('sheetError').classList.add('hidden');
      renderEmojiPicker();
      renderColorPicker();
      updatePreview();
      resetDelete();
      document.getElementById('deleteCatBtn').classList.remove('hidden');
      const st=catStats(tab,id);
      if(st.total>0){
        document.getElementById('sheetError').textContent=`这个分类下已有 ${st.total} 笔账单，删除前需要先处理这些账单。`;
        document.getElementById('sheetError').classList.remove('hidden');
      }
      show('catSheet');
    }
    function closeSheet(){
      hide('catSheet');
      resetDelete();
    }
    function saveCat(){
      const name=document.getElementById('catName').value.trim();
      const err=document.getElementById('sheetError');
      if(!name){ err.textContent='给分类起个名字吧'; err.classList.remove('hidden'); return; }
      if(name.length>8){ err.textContent='分类名最多 8 个字'; err.classList.remove('hidden'); return; }
      const cats=DATA.categories[tab];
      const dup=cats.find(c=>c.name===name && c.id!==editCatId);
      if(dup){ err.textContent='这个分类名已经有了，换一个吧'; err.classList.remove('hidden'); return; }
      if(editCatId){
        const cat=cats.find(c=>c.id===editCatId);
        if(!cat) return;
        cat.name=name;
        cat.emoji=pickEmoji;
        cat.color=pickColor;
        toast('分类已更新');
      }else{
        cats.push({id:'c'+Date.now(),name,emoji:pickEmoji,color:pickColor});
        toast('新分类已添加');
      }
      DLX.saveData(DATA);
      hide('catSheet');
      render();
    }
    function deleteCat(){
      if(!editCatId) return;
      const cats=DATA.categories[tab]||[];
      const st=catStats(tab,editCatId);
      const err=document.getElementById('sheetError');
      if(st.total>0){
        err.textContent=`这个分类下还有 ${st.total} 笔账单，不能直接删除。可以先把账单改到其他分类。`;
        err.classList.remove('hidden');
        return;
      }
      if(cats.length<=1){
        err.textContent='至少要保留一个分类，不能全部删光。';
        err.classList.remove('hidden');
        return;
      }
      const btn=document.getElementById('deleteCatBtn');
      if(!deleteArmed){
        deleteArmed=true;
        btn.textContent='再点一次，确认删除';
        btn.className='mt-2 w-full h-10 rounded-2xl bg-[#E0443A] text-white text-[11px] font-black';
        return;
      }
      DATA.categories[tab]=cats.filter(c=>c.id!==editCatId);
      if(DATA.budgets.cats) delete DATA.budgets.cats[editCatId];
      DLX.saveData(DATA);
      editCatId=null;
      hide('catSheet');
      toast('分类已删除');
      render();
    }
    if(AUTH){ render(); }
  
