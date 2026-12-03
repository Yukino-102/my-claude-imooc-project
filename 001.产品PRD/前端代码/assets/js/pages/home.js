/* 每日账本 V1.0.1 原型 · 每日账本 · 数据看板 页面控制器
   由墨刀原型页面拆分整理，页面交互在此维护。 */

    

    const AUTH=DLX.requireAuth();
    let DATA=AUTH?AUTH.data:null;
    let SESSION=AUTH?AUTH.session:null;
    let catChart=null, weekChart=null;
    let quickType='expense', quickCat='food';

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
    function greetingText(){
      const h=new Date().getHours();
      if(h<6) return '夜深了';
      if(h<11) return '早上好';
      if(h<14) return '中午好';
      if(h<18) return '下午好';
      return '晚上好';
    }
    function weekName(d){
      return '周'+['日','一','二','三','四','五','六'][d.getDay()];
    }
    function calculate(){
      const now=new Date();
      const mk=DLX.monthKey(now);
      const prev=new Date(now.getFullYear(),now.getMonth()-1,1);
      const prevMk=DLX.monthKey(prev);
      const list=DLX.monthBills(DATA,mk);
      const exp=DLX.totalOf(list,'expense');
      const inc=DLX.totalOf(list,'income');
      const prevExp=DLX.totalOf(DLX.monthBills(DATA,prevMk),'expense');
      const diff=prevExp>0?Math.round((exp-prevExp)/prevExp*100):0;
      const totalBudget=Number(DATA.budgets.total)||0;
      const pct=totalBudget>0?Math.min(100,Math.round(exp/totalBudget*100)):0;
      const catMap={};
      list.filter(b=>b.type==='expense').forEach(b=>{ catMap[b.categoryId]=(catMap[b.categoryId]||0)+Number(b.amount||0); });
      const entries=Object.entries(catMap).map(([id,value])=>{
        const c=DLX.catOf(DATA,id);
        return {id,name:c.name,emoji:c.emoji,color:c.color,value};
      }).sort((a,b)=>b.value-a.value);
      return {now,mk,list,exp,inc,prevExp,diff,totalBudget,pct,entries};
    }
    function renderHeader(){
      const now=new Date();
      document.getElementById('todayLine').textContent=`${now.getMonth()+1}月${now.getDate()}日 · ${weekName(now)}`;
      document.getElementById('greeting').textContent=greetingText();
      const nick=DATA.profile.nickname||SESSION.username;
      document.getElementById('nickname').textContent=nick;
      document.getElementById('avatarChar').textContent=nick.slice(0,1).toUpperCase();
      document.getElementById('heroMonth').textContent=`${now.getMonth()+1}月 · ${now.getFullYear()}`;
      document.getElementById('catMonth').textContent=`${now.getMonth()+1}月`;
    }
    function renderHero(c){
      document.getElementById('monthExpense').textContent=DLX.fmt(c.exp);
      document.getElementById('monthIncome').textContent='¥'+DLX.fmt(c.inc);
      document.getElementById('monthBalance').textContent=(c.inc-c.exp>=0?'¥':'-¥')+DLX.fmt(Math.abs(c.inc-c.exp));
      const mom=document.getElementById('momChip');
      const up=c.diff>=0;
      mom.innerHTML=`<iconify-icon icon="${up?'solar:arrow-right-up-bold':'solar:arrow-right-down-bold'}" width="11"></iconify-icon><span>较上月 ${up?'+':''}${c.diff}%</span>`;
      if(c.totalBudget>0){
        document.getElementById('budgetHint').textContent=`预算已用 ${c.pct}%`;
        document.getElementById('budgetBar').style.width=c.pct+'%';
        const left=c.totalBudget-c.exp;
        const leftEl=document.getElementById('budgetLeft');
        leftEl.textContent=(left>=0?'¥':'-¥')+DLX.fmt(Math.abs(left));
        leftEl.className='text-[13px] font-black mt-0.5 tabular-nums '+(left>=0?'':'text-[#FFD1C9]');
      }else{
        document.getElementById('budgetHint').textContent='还没设置预算';
        document.getElementById('budgetBar').style.width='0%';
        document.getElementById('budgetLeft').textContent='未设置';
      }
      document.getElementById('alertDot').classList.toggle('hidden',!(c.totalBudget>0&&c.exp>c.totalBudget));
    }
    function overBudgetCategory(c){
      const cats=DATA.budgets.cats||{};
      for(const id in cats){
        const b=Number(cats[id])||0;
        if(b<=0) continue;
        const spent=c.entries.find(e=>e.id===id);
        if(spent && spent.value>b) return {cat:spent,over:spent.value-b};
      }
      return null;
    }
    function renderHistory(historyEl){
      const now=new Date();
      const sums=[];
      for(let i=5;i>=0;i--){
        const d=new Date(now.getFullYear(),now.getMonth()-i,1);
        const list=DLX.monthBills(DATA,DLX.monthKey(d));
        sums.push({label:`${d.getMonth()+1}月`,value:DLX.totalOf(list,'expense')});
      }
      const has=sums.some(s=>s.value>0);
      if(!has){
        historyEl.classList.add('hidden');
        return;
      }
      historyEl.classList.remove('hidden');
      const max=Math.max(...sums.map(s=>s.value),1);
      document.getElementById('historyBars').innerHTML=sums.map((s,i)=>{
        const w=Math.max(2,Math.round(s.value/max*100));
        const latest=i===sums.length-1;
        return `<div class="flex items-center gap-2">
          <span class="w-6 text-[8px] font-bold text-[#9A93A6] shrink-0">${s.label}</span>
          <div class="flex-1 h-4 rounded-full bg-[#F3EDE4] overflow-hidden relative">
            <div class="h-full rounded-full ${latest?'bg-[#FF5B4D]':'bg-[#FFC9C0]'}" style="width:${w}%"></div>
          </div>
          <span class="w-12 text-right text-[8px] font-black text-[#8B8398] tabular-nums shrink-0">¥${DLX.fmt(Math.round(s.value))}</span>
        </div>`;
      }).join('');
    }
    function renderCategories(c){
      const wrap=document.getElementById('catWrap');
      const empty=document.getElementById('catEmpty');
      const legend=document.getElementById('catLegend');
      const insight=document.getElementById('insight');
      const history=document.getElementById('historyWrap');
      if(!c.entries.length){
        wrap.classList.add('hidden');
        empty.classList.remove('hidden');
        legend.innerHTML='';
        insight.textContent='还没有支出数据，记下第一笔后这里会生成分类占比。';
        renderHistory(history);
        return;
      }
      wrap.classList.remove('hidden');
      empty.classList.add('hidden');
      history.classList.add('hidden');
      const top=c.entries.slice(0,4);
      legend.innerHTML=top.map(e=>{
        const pct=c.exp>0?Math.round(e.value/c.exp*100):0;
        return `<div>
          <div class="flex items-center justify-between text-[10px] font-bold">
            <span class="flex items-center gap-1 min-w-0"><span>${e.emoji}</span><span class="truncate">${DLX.esc(e.name)}</span></span>
            <span class="text-[#8B8398] shrink-0 ml-1">${pct}%</span>
          </div>
          <div class="mt-1 h-1.5 rounded-full bg-[#F3EDE4] overflow-hidden">
            <div class="h-full rounded-full" style="width:${pct}%;background:${e.color}"></div>
          </div>
        </div>`;
      }).join('');
      const over=overBudgetCategory(c);
      let text=`${c.entries[0].emoji} ${c.entries[0].name}是本月最大开销，共 ¥${DLX.fmt(c.entries[0].value)}，占 ${Math.round(c.entries[0].value/c.exp*100)}%。`;
      if(over) text+=` ${over.cat.name}已超出分类预算 ¥${DLX.fmt(over.over)}，留意一下。`;
      insight.textContent=text;
      if(typeof echarts==='undefined') return;
      if(!catChart) catChart=echarts.init(document.getElementById('catChart'));
      catChart.setOption({
        tooltip:{
          trigger:'item',
          backgroundColor:'#1A1A2E',
          borderWidth:0,
          textStyle:{color:'#fff',fontSize:10},
          formatter:p=>`${DLX.esc(p.name)}<br/>¥${DLX.fmt(p.value)} · ${p.percent}%`
        },
        title:{
          text:'¥'+Math.round(c.exp).toLocaleString('zh-CN'),
          subtext:'本月支出',
          left:'center',
          top:'40%',
          textAlign:'center',
          textStyle:{fontSize:14,fontWeight:'bold',color:'#1A1A2E'},
          subtextStyle:{fontSize:9,color:'#8B8398'}
        },
        series:[{
          type:'pie',
          radius:['56%','78%'],
          center:['50%','50%'],
          avoidLabelOverlap:false,
          label:{show:false},
          labelLine:{show:false},
          itemStyle:{borderRadius:5,borderColor:'#FFFFFF',borderWidth:2},
          data:c.entries.map(e=>({name:e.name,value:e.value,itemStyle:{color:e.color}}))
        }]
      },true);
    }
    function renderWeek(c){
      const now=new Date();
      const days=[];
      for(let i=6;i>=0;i--){
        const d=new Date(now.getFullYear(),now.getMonth(),now.getDate()-i);
        days.push({date:DLX.dateKey(d),label:weekName(d),short:`${d.getMonth()+1}/${d.getDate()}`});
      }
      const vals=days.map(d=>DATA.bills.filter(b=>b.type==='expense'&&b.date===d.date).reduce((a,b)=>a+Number(b.amount||0),0));
      const total=vals.reduce((a,b)=>a+b,0);
      document.getElementById('weekTotal').textContent='¥'+DLX.fmt(total);
      const chartEl=document.getElementById('weekChart');
      const emptyEl=document.getElementById('weekEmpty');
      if(total<=0){
        chartEl.classList.add('hidden');
        emptyEl.classList.remove('hidden');
        emptyEl.classList.add('flex');
        return;
      }
      chartEl.classList.remove('hidden');
      emptyEl.classList.add('hidden');
      emptyEl.classList.remove('flex');
      if(typeof echarts==='undefined') return;
      if(!weekChart) weekChart=echarts.init(chartEl);
      const max=Math.max(...vals);
      weekChart.setOption({
        grid:{left:2,right:2,top:18,bottom:0,containLabel:true},
        tooltip:{
          trigger:'axis',
          backgroundColor:'#1A1A2E',
          borderWidth:0,
          textStyle:{color:'#fff',fontSize:10},
          formatter:params=>{
            const p=params[0];
            return `${days[p.dataIndex].short} ${days[p.dataIndex].label}<br/>花销 ¥${DLX.fmt(p.value)}`;
          }
        },
        xAxis:{
          type:'category',
          data:days.map(d=>d.label),
          axisTick:{show:false},
          axisLine:{show:false},
          axisLabel:{color:'#9A93A6',fontSize:9,fontWeight:'bold'}
        },
        yAxis:{show:false,type:'value'},
        series:[{
          type:'bar',
          data:vals,
          barWidth:15,
          itemStyle:{
            borderRadius:[8,8,8,8],
            color:p=>vals[p.dataIndex]===max?'#FF5B4D':'#FFD8CF'
          },
          label:{
            show:true,
            position:'top',
            formatter:p=>p.value?'¥'+Math.round(p.value):'',
            color:'#B2AABE',
            fontSize:8,
            fontWeight:'bold'
          }
        }]
      },true);
    }
    function renderRecent(c){
      const recent=DATA.bills.slice().sort((a,b)=> b.date.localeCompare(a.date) || String(b.createdAt||'').localeCompare(String(a.createdAt||''))).slice(0,4);
      const box=document.getElementById('recentList');
      if(!recent.length){
        box.innerHTML=`<div class="px-5 py-8 text-center">
          <div class="text-3xl">🍊</div>
          <p class="text-[13px] font-black mt-2">今天的第一笔，会是什么？</p>
          <p class="text-[10px] text-[#8B8398] mt-1">早餐、地铁、还是一杯续命咖啡</p>
          <button type="button" onclick="openAdd()" class="mt-3 px-4 h-9 rounded-full bg-[#1A1A2E] text-white text-[11px] font-bold">记一笔</button>
        </div>`;
        return;
      }
      box.innerHTML=recent.map(b=>{
        const c=DLX.catOf(DATA,b.categoryId);
        const d=new Date(b.date+'T00:00:00');
        return `<a href="bills.html" class="flex items-center gap-3 px-4 py-3 border-b border-[#F3EDE4] last:border-0 active:bg-[#FCF8F1]">
          <div class="w-10 h-10 rounded-2xl flex items-center justify-center text-[18px] shrink-0" style="background:${c.color}1A">${c.emoji}</div>
          <div class="min-w-0 flex-1">
            <p class="text-[12px] font-bold truncate">${DLX.esc(b.note||c.name)}</p>
            <p class="text-[9px] text-[#9A93A6] mt-0.5">${c.name} · ${d.getMonth()+1}月${d.getDate()}日</p>
          </div>
          <p class="text-[13px] font-black tabular-nums shrink-0 ${b.type==='expense'?'text-[#1A1A2E]':'text-[#0E8A72]'}">${b.type==='expense'?'-':'+'}¥${DLX.fmt(b.amount)}</p>
        </a>`;
      }).join('');
    }
    function renderAll(){
      if(!DATA) return;
      renderHeader();
      const c=calculate();
      renderHero(c);
      renderCategories(c);
      renderWeek(c);
      renderRecent(c);
    }
    function setTypeUI(){
      const exp=document.getElementById('typeExpense');
      const inc=document.getElementById('typeIncome');
      const on='bg-white text-[#1A1A2E] shadow-sm';
      const off='text-[#8B8398]';
      exp.className='h-9 rounded-xl text-[12px] font-black transition '+(quickType==='expense'?on:off);
      inc.className='h-9 rounded-xl text-[12px] font-black transition '+(quickType==='income'?on:off);
      exp.textContent=quickType==='expense'?'支出 ✓':'支出';
      inc.textContent=quickType==='income'?'收入 ✓':'收入';
    }
    function renderQuickCats(){
      const list=DATA.categories[quickType]||[];
      const box=document.getElementById('quickCats');
      box.innerHTML=list.map(c=>{
        const active=c.id===quickCat;
        return `<button type="button" onclick="pickQuickCat('${c.id}')" class="flex flex-col items-center justify-center gap-1 h-[62px] rounded-2xl border-2 transition ${active?'border-[#FF5B4D] bg-[#FFF0EC]':'border-transparent bg-[#F8F3EA]'}">
          <span class="text-[19px] leading-none">${c.emoji}</span>
          <span class="text-[9px] font-bold ${active?'text-[#E0443A]':'text-[#6F6880]'}">${DLX.esc(c.name)}</span>
        </button>`;
      }).join('');
    }
    function setQuickType(type){
      quickType=type;
      const list=DATA.categories[type]||[];
      quickCat=list.length?list[0].id:'other';
      setTypeUI();
      renderQuickCats();
      document.getElementById('quickError').classList.add('hidden');
    }
    function pickQuickCat(id){
      quickCat=id;
      renderQuickCats();
    }
    function openAdd(){
      if(!DATA) return;
      quickType='expense';
      quickCat=(DATA.categories.expense[0]||{id:'food'}).id;
      document.getElementById('quickAmount').value='';
      document.getElementById('quickNote').value='';
      document.getElementById('quickDate').value=DLX.dateKey();
      document.getElementById('quickDate').max=DLX.dateKey();
      document.getElementById('quickError').classList.add('hidden');
      setTypeUI();
      renderQuickCats();
      show('addSheet');
      setTimeout(()=>document.getElementById('quickAmount').focus(),150);
    }
    function closeAdd(){
      hide('addSheet');
      document.getElementById('quickAmount').value='';
      document.getElementById('quickNote').value='';
      document.getElementById('quickError').classList.add('hidden');
      document.getElementById('quickError').textContent='';
    }
    function saveQuick(){
      const amount=parseFloat(document.getElementById('quickAmount').value);
      const note=document.getElementById('quickNote').value.trim();
      const date=document.getElementById('quickDate').value||DLX.dateKey();
      const err=document.getElementById('quickError');
      if(!amount||amount<=0||amount>9999999){
        err.textContent='请输入 0 到 9,999,999 之间的金额';
        err.classList.remove('hidden');
        return;
      }
      const cat=DLX.catOf(DATA,quickCat);
      DATA.bills.unshift({
        id:'b'+Date.now()+Math.floor(Math.random()*100),
        type:quickType,
        categoryId:quickCat,
        amount:Math.round(amount*100)/100,
        date,
        note:note||cat.name,
        createdAt:new Date().toISOString()
      });
      DLX.saveData(DATA);
      hide('addSheet');
      toast((quickType==='expense'?'已记支出':'已记收入')+' ¥'+DLX.fmt(amount));
      renderAll();
    }
    if(AUTH){ renderAll(); }
    window.addEventListener('resize',()=>{ if(catChart) catChart.resize(); if(weekChart) weekChart.resize(); });
  
