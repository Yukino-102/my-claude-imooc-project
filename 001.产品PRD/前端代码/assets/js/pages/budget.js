/* 每日账本 V1.0.1 原型 · 每日账本 · 预算 页面控制器
   由墨刀原型页面拆分整理，页面交互在此维护。 */

    

    const AUTH=DLX.requireAuth();
    let DATA=AUTH?AUTH.data:null;
    let SESSION=AUTH?AUTH.session:null;
    let catBudgetId=null;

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
    function spendByCategory(mk){
      const map={};
      DLX.monthBills(DATA,mk).filter(b=>b.type==='expense').forEach(b=>{
        map[b.categoryId]=(map[b.categoryId]||0)+Number(b.amount||0);
      });
      return map;
    }
    function calc(){
      const now=new Date();
      const mk=DLX.monthKey(now);
      const list=DLX.monthBills(DATA,mk);
      const exp=DLX.totalOf(list,'expense');
      const budget=Number(DATA.budgets.total)||0;
      const pct=budget>0?Math.round(exp/budget*100):0;
      const daysInMonth=new Date(now.getFullYear(),now.getMonth()+1,0).getDate();
      const daysLeft=Math.max(1,daysInMonth-now.getDate()+1);
      const remaining=budget-exp;
      const rows=[];
      const cats=DATA.budgets.cats||{};
      const spend=spendByCategory(mk);
      Object.keys(cats).forEach(id=>{
        const cat=(DATA.categories.expense||[]).find(c=>c.id===id);
        if(!cat) return;
        const b=Number(cats[id])||0;
        if(b<=0) return;
        const s=Number(spend[id])||0;
        rows.push({cat,budget:b,spent:s,pct:Math.round(s/b*100),over:s-b});
      });
      rows.sort((a,b)=>b.pct-a.pct);
      return {now,mk,exp,budget,pct,daysInMonth,daysLeft,remaining,rows};
    }
    function renderHero(c){
      document.getElementById('monthTitle').textContent=`${c.now.getMonth()+1}月，花得有数`;
      document.getElementById('usedVal').textContent='¥'+DLX.fmt(c.exp);
      const totalEl=document.getElementById('totalVal');
      const leftEl=document.getElementById('leftVal');
      const ring=document.getElementById('ring');
      const ringPct=document.getElementById('ringPct');
      const dailyHint=document.getElementById('dailyHint');
      const noTip=document.getElementById('noBudgetTip');
      if(c.budget>0){
        totalEl.textContent='¥'+DLX.fmt(c.budget);
        leftEl.textContent=(c.remaining>=0?'¥':'-¥')+DLX.fmt(Math.abs(c.remaining));
        leftEl.className='text-[11px] font-black mt-0.5 tabular-nums '+(c.remaining>=0?'text-[#7DE3C9]':'text-[#FF8B80]');
        ringPct.textContent=c.pct+'%';
        const pct=Math.min(100,Math.max(0,c.pct));
        ring.setAttribute('stroke-dashoffset',String(314.16*(1-pct/100)));
        ring.setAttribute('stroke',c.pct>=100?'#FF5B4D':c.pct>=80?'#FFC93C':'#1DC9A0');
        const daily=Math.floor(Math.max(0,c.remaining)/c.daysLeft);
        dailyHint.textContent=c.remaining>=0?`接下来每天约可花 ¥${DLX.fmt(daily)}`:`已超支 ¥${DLX.fmt(Math.abs(c.remaining))}，别再为难钱包`;
        dailyHint.className='text-[9px] font-bold mt-2 '+(c.remaining>=0?'text-[#7DE3C9]':'text-[#FF8B80]');
        noTip.classList.add('hidden');
        document.getElementById('clearTotalBtn').classList.remove('hidden');
        document.getElementById('todayLeft').textContent='¥'+DLX.fmt(Math.floor(Math.max(0,c.remaining)/c.daysLeft));
      }else{
        totalEl.textContent='未设置';
        leftEl.textContent='未设置';
        leftEl.className='text-[11px] font-black mt-0.5 text-white/50';
        ringPct.textContent='0%';
        ring.setAttribute('stroke-dashoffset','314.16');
        ring.setAttribute('stroke','#1DC9A0');
        dailyHint.textContent='设置预算后，帮你算每天可花额度';
        dailyHint.className='text-[9px] font-bold text-white/45 mt-2';
        noTip.classList.remove('hidden');
        document.getElementById('clearTotalBtn').classList.add('hidden');
        document.getElementById('todayLeft').textContent='--';
      }
      document.getElementById('daysLeft').textContent=c.daysLeft+' 天';
    }
    function renderOver(c){
      const banner=document.getElementById('overBanner');
      const text=document.getElementById('overText');
      const overs=c.rows.filter(r=>r.over>0);
      if(c.budget>0 && c.exp>c.budget){
        text.textContent=`本月已超总预算 ¥${DLX.fmt(c.exp-c.budget)}，还剩 ${c.daysLeft} 天，先把非必要开销缓一缓。`;
        banner.classList.remove('hidden');
      }else if(overs.length){
        const top=overs[0];
        text.textContent=`${top.cat.name}超支 ¥${DLX.fmt(top.over)}，共 ${overs.length} 个分类越过预算线。`;
        banner.classList.remove('hidden');
      }else{
        banner.classList.add('hidden');
      }
      document.getElementById('overCount').textContent=overs.length+' 个';
    }
    function barColor(pct,over){
      if(over>0||pct>=100) return '#FF5B4D';
      if(pct>=80) return '#FFC93C';
      return '#1DC9A0';
    }
    function renderCats(c){
      const box=document.getElementById('catBudgetList');
      const empty=document.getElementById('catBudgetEmpty');
      document.getElementById('catCount').textContent=c.rows.length+' 个';
      if(!c.rows.length){
        box.classList.add('hidden');
        empty.classList.remove('hidden');
        return;
      }
      box.classList.remove('hidden');
      empty.classList.add('hidden');
      box.innerHTML=c.rows.map(r=>{
        const pct=r.pct;
        const color=barColor(pct,r.over);
        const barW=Math.min(100,Math.max(pct,2));
        const over=r.over>0;
        return `<button type="button" onclick="openCatBudget('${r.cat.id}')" class="w-full px-4 py-3 border-b border-[#F5EFE5] last:border-0 text-left active:bg-[#FCF8F1]">
          <div class="flex items-center gap-2.5">
            <div class="w-9 h-9 rounded-xl flex items-center justify-center text-[16px] shrink-0" style="background:${r.cat.color}1A">${r.cat.emoji}</div>
            <div class="flex-1 min-w-0">
              <div class="flex items-center gap-1.5">
                <p class="text-[11px] font-black truncate">${DLX.esc(r.cat.name)}</p>
                ${over?`<span class="shrink-0 rounded-full bg-[#FFE9E3] px-1.5 py-0.5 text-[8px] font-black text-[#E0443A]">超支 ¥${DLX.fmt(r.over)}</span>`:''}
              </div>
              <p class="text-[9px] font-bold text-[#9A93A6] mt-0.5">已花 ¥${DLX.fmt(r.spent)} / 预算 ¥${DLX.fmt(r.budget)}</p>
            </div>
            <div class="text-right shrink-0">
              <p class="text-[12px] font-black tabular-nums" style="color:${over?'#E0443A':'#1A1A2E'}">${pct}%</p>
              <p class="text-[8px] font-bold text-[#9A93A6] mt-0.5">${over?'已超':'已用'}</p>
            </div>
          </div>
          <div class="mt-2 h-2 rounded-full bg-[#F3EDE4] overflow-hidden">
            <div class="h-full rounded-full transition-all duration-500" style="width:${barW}%;background:${color}"></div>
          </div>
          <div class="flex items-center justify-between mt-1">
            <p class="text-[8px] font-bold" style="color:${over?'#C43B2F':'#9A93A6'}">${over?'超出预算':(r.budget-r.spent>0?'还剩 ¥'+DLX.fmt(r.budget-r.spent):'刚好用完')}</p>
            <span class="text-[8px] font-bold text-[#B2AABE] flex items-center gap-0.5">调整 <iconify-icon icon="solar:alt-arrow-right-bold" width="9"></iconify-icon></span>
          </div>
        </button>`;
      }).join('');
    }
    function render(){
      if(!DATA) return;
      const c=calc();
      renderHero(c);
      renderOver(c);
      renderCats(c);
    }
    function setTotalPreset(v){
      document.getElementById('totalInput').value=v;
    }
    function openTotal(){
      document.getElementById('totalInput').value=Number(DATA.budgets.total)||'';
      document.getElementById('totalError').classList.add('hidden');
      show('totalSheet');
    }
    function saveTotal(){
      const v=parseFloat(document.getElementById('totalInput').value);
      const err=document.getElementById('totalError');
      if(!v||v<=0||v>9999999){
        err.textContent='请输入大于 0 的预算金额';
        err.classList.remove('hidden');
        return;
      }
      DATA.budgets.total=Math.round(v*100)/100;
      DLX.saveData(DATA);
      hide('totalSheet');
      toast('本月总预算已更新');
      render();
    }
    function clearTotal(){
      DATA.budgets.total=0;
      DLX.saveData(DATA);
      hide('totalSheet');
      toast('已清除本月总预算');
      render();
    }
    function monthCatSpend(id){
      const mk=DLX.monthKey();
      return DLX.monthBills(DATA,mk).filter(b=>b.type==='expense'&&b.categoryId===id).reduce((a,b)=>a+Number(b.amount||0),0);
    }
    function renderCatPicker(){
      const cats=DATA.categories.expense||[];
      document.getElementById('catPicker').innerHTML=cats.map(c=>{
        const active=catBudgetId===c.id;
        return `<button type="button" onclick="selectCatBudget('${c.id}')" class="flex flex-col items-center justify-center gap-1 h-[58px] rounded-2xl border-2 transition ${active?'border-[#1DC9A0] bg-[#EAFBF5]':'border-transparent bg-[#F8F3EA]'}">
          <span class="text-[17px] leading-none">${c.emoji}</span>
          <span class="text-[8px] font-bold ${active?'text-[#0E8A72]':'text-[#6F6880]'}">${DLX.esc(c.name)}</span>
        </button>`;
      }).join('');
    }
    function selectCatBudget(id){
      catBudgetId=id;
      const cat=DLX.catOf(DATA,id);
      document.getElementById('catBudgetTitle').textContent='给「'+cat.name+'」定个上限';
      document.getElementById('catBudgetInput').value=Number((DATA.budgets.cats||{})[id])||'';
      document.getElementById('catBudgetHint').textContent=`这一分类本月已花 ¥${DLX.fmt(monthCatSpend(id))}`;
      document.getElementById('catBudgetError').classList.add('hidden');
      document.getElementById('removeCatBtn').classList.toggle('hidden',!((DATA.budgets.cats||{})[id]));
      renderCatPicker();
    }
    function pickDefaultCat(){
      const cats=DATA.categories.expense||[];
      const budgets=DATA.budgets.cats||{};
      return (cats.find(c=>!budgets[c.id])||cats[0]||{id:'food'}).id;
    }
    function openCatBudget(id){
      catBudgetId=id;
      const cat=DLX.catOf(DATA,id);
      document.getElementById('catBudgetTitle').textContent='给「'+cat.name+'」定个上限';
      document.getElementById('catBudgetInput').value=Number((DATA.budgets.cats||{})[id])||'';
      document.getElementById('catBudgetHint').textContent=`这一分类本月已花 ¥${DLX.fmt(monthCatSpend(id))}`;
      document.getElementById('catBudgetError').classList.add('hidden');
      document.getElementById('removeCatBtn').classList.toggle('hidden',!((DATA.budgets.cats||{})[id]));
      renderCatPicker();
      show('catBudgetSheet');
    }
    function openAddCat(){
      const id=pickDefaultCat();
      catBudgetId=id;
      openCatBudget(id);
    }
    function saveCatBudget(){
      const v=parseFloat(document.getElementById('catBudgetInput').value);
      const err=document.getElementById('catBudgetError');
      if(!catBudgetId){ err.textContent='请选择一个分类'; err.classList.remove('hidden'); return; }
      if(!v||v<=0||v>9999999){
        err.textContent='请输入大于 0 的分类预算金额';
        err.classList.remove('hidden');
        return;
      }
      DATA.budgets.cats=DATA.budgets.cats||{};
      DATA.budgets.cats[catBudgetId]=Math.round(v*100)/100;
      DLX.saveData(DATA);
      hide('catBudgetSheet');
      toast('分类预算已保存');
      render();
    }
    function removeCatBudget(){
      if(!catBudgetId) return;
      delete DATA.budgets.cats[catBudgetId];
      DLX.saveData(DATA);
      hide('catBudgetSheet');
      toast('已移除该分类预算');
      render();
    }
    if(AUTH){ render(); }
  
