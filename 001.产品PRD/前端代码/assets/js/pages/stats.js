/* 每日账本 V1.0.1 原型 · 每日账本 · 统计 页面控制器
   由墨刀原型页面拆分整理，页面交互在此维护。 */

    

    const AUTH=DLX.requireAuth();
    let DATA=AUTH?AUTH.data:null;
    let SESSION=AUTH?AUTH.session:null;
    let viewDate=new Date();
    let trendRange=6;
    let showAllCats=false;
    let currentEntries=[];
    let pieChart=null, trendChart=null;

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
      showAllCats=false;
      render();
    }
    function setRange(range){
      trendRange=range;
      const a=document.getElementById('range6');
      const b=document.getElementById('range12');
      const on='px-2.5 h-7 rounded-lg text-[9px] font-black bg-white text-[#1A1A2E] shadow-sm';
      const off='px-2.5 h-7 rounded-lg text-[9px] font-bold text-[#8B8398]';
      a.className=range===6?on:off;
      b.className=range===12?on:off;
      renderTrend();
    }
    function getMonthSummary(date){
      const mk=DLX.monthKey(date);
      const list=DLX.monthBills(DATA,mk);
      return {mk,list,exp:DLX.totalOf(list,'expense'),inc:DLX.totalOf(list,'income')};
    }
    function calcEntries(list){
      const map={};
      list.filter(b=>b.type==='expense').forEach(b=>{ map[b.categoryId]=(map[b.categoryId]||0)+Number(b.amount||0); });
      return Object.entries(map).map(([id,value])=>{
        const c=DLX.catOf(DATA,id);
        return {id,name:c.name,emoji:c.emoji,color:c.color,value};
      }).sort((a,b)=>b.value-a.value);
    }
    function renderHeader(){
      const cur=getMonthSummary(viewDate);
      document.getElementById('monthText').textContent=`${viewDate.getFullYear()}年${viewDate.getMonth()+1}月`;
      document.getElementById('monthHint').textContent=isCurrentMonth()?'本月数据':(viewDate.getFullYear()===new Date().getFullYear()?'历史月份':'历史月份');
      const nextBtn=document.getElementById('nextBtn');
      nextBtn.disabled=isCurrentMonth();
      nextBtn.classList.toggle('opacity-30',isCurrentMonth());
      const days=new Set(cur.list.map(b=>b.date)).size;
      document.getElementById('daysLabel').textContent=days+' 天';
    }
    function renderCompare(){
      const cur=getMonthSummary(viewDate);
      const prevDate=new Date(viewDate.getFullYear(),viewDate.getMonth()-1,1);
      const prev=getMonthSummary(prevDate);
      const max=Math.max(cur.exp,cur.inc,1);
      document.getElementById('incomeVal').textContent='¥'+DLX.fmt(cur.inc);
      document.getElementById('expenseVal').textContent='¥'+DLX.fmt(cur.exp);
      document.getElementById('balance').textContent=(cur.inc-cur.exp>=0?'¥':'-¥')+DLX.fmt(Math.abs(cur.inc-cur.exp));
      document.getElementById('incomeBar').style.width=(cur.inc>0?Math.max(4,cur.inc/max*100):0)+'%';
      document.getElementById('expenseBar').style.width=(cur.exp>0?Math.max(4,cur.exp/max*100):0)+'%';
      const ratio=document.getElementById('ratioLabel');
      if(cur.inc>0){
        const pct=Math.round(cur.exp/cur.inc*100);
        ratio.textContent=pct+'%';
        ratio.className='text-[12px] font-black mt-0.5 '+(pct>80?'text-[#FF8B80]':'text-[#7DE3C9]');
      }else{
        ratio.textContent='--';
        ratio.className='text-[12px] font-black mt-0.5 text-white/50';
      }
      const diff=document.getElementById('diffLabel');
      if(prev.exp>0){
        const pct=Math.round((cur.exp-prev.exp)/prev.exp*100);
        diff.textContent=(pct>0?'多花 ':'少花 ')+Math.abs(pct)+'%';
        diff.className='text-[12px] font-black mt-0.5 '+(pct>0?'text-[#FF8B80]':'text-[#7DE3C9]');
      }else{
        diff.textContent=cur.exp>0?'上月无记录':'还没有记录';
        diff.className='text-[12px] font-black mt-0.5 text-white/50';
      }

      const entries=calcEntries(cur.list);
      const total=cur.exp;
      const avg=total/Math.max(1,isCurrentMonth()?new Date().getDate():new Date(viewDate.getFullYear(),viewDate.getMonth()+1,0).getDate());
      document.getElementById('avgDay').textContent='¥'+DLX.fmt(Math.round(avg));
      const expBills=cur.list.filter(b=>b.type==='expense');
      const maxBill=expBills.slice().sort((a,b)=>b.amount-a.amount)[0];
      document.getElementById('maxBill').textContent=maxBill?('¥'+DLX.fmt(maxBill.amount)):'¥0';
      const dayMap={};
      expBills.forEach(b=>{ dayMap[b.date]=(dayMap[b.date]||0)+Number(b.amount); });
      const maxDay=Object.entries(dayMap).sort((a,b)=>b[1]-a[1])[0];
      document.getElementById('maxDay').textContent=maxDay?`${Number(maxDay[0].slice(5,7))}/${Number(maxDay[0].slice(8,10))}`:'--';
      let summary='记账不是为了限制自己，而是让每一次花销都有迹可循。';
      if(entries.length){
        summary=`${entries[0].emoji} ${entries[0].name}是本月最大头，花了 ¥${DLX.fmt(entries[0].value)}，占总支出的 ${Math.round(entries[0].value/total*100)}%。`;
        if(maxBill) summary+=` 最高单笔是「${maxBill.note||DLX.catOf(DATA,maxBill.categoryId).name}」¥${DLX.fmt(maxBill.amount)}。`;
      }
      document.getElementById('summaryText').textContent=summary;
    }
    function renderTrend(){
      if(!DATA) return;
      const months=[];
      for(let i=trendRange-1;i>=0;i--){
        const d=new Date(viewDate.getFullYear(),viewDate.getMonth()-i,1);
        months.push(d);
      }
      const sums=months.map(d=>getMonthSummary(d));
      const labels=months.map(d=>`${d.getMonth()+1}月`);
      const income=sums.map(s=>Math.round(s.inc));
      const expense=sums.map(s=>Math.round(s.exp));
      const prevSum=sums.length>1?sums[sums.length-2]:null;
      const cur=sums[sums.length-1];
      const insightEl=document.getElementById('trendInsight');
      if(prevSum && prevSum.exp>0){
        const change=Math.round((cur.exp-prevSum.exp)/prevSum.exp*100);
        insightEl.textContent=change>0
          ? `本月支出比上月增加 ${change}%，比上月多花 ¥${DLX.fmt(Math.round(cur.exp-prevSum.exp))}。看看是哪个分类悄悄变贵了。`
          : change<0
            ? `本月支出比上月减少 ${Math.abs(change)}%，省下 ¥${DLX.fmt(Math.round(prevSum.exp-cur.exp))}，继续保持。`
            : '本月支出与上月基本持平，节奏很稳。';
      }else if(cur.exp>0){
        insightEl.textContent='这是趋势的起点。往后每个月都会自动连成一条线，帮你看清花销节奏。';
      }else{
        insightEl.textContent='趋势会随着每个月的记录慢慢清晰，先从记下今天的一笔开始。';
      }
      if(typeof echarts==='undefined') return;
      if(!trendChart) trendChart=echarts.init(document.getElementById('trendChart'));
      trendChart.setOption({
        grid:{left:0,right:8,top:30,bottom:0,containLabel:true},
        tooltip:{
          trigger:'axis',
          backgroundColor:'#1A1A2E',
          borderWidth:0,
          textStyle:{color:'#fff',fontSize:10},
          formatter:params=>{
            const i=params[0].dataIndex;
            return `${months[i].getFullYear()}年${months[i].getMonth()+1}月<br/>收入 ¥${DLX.fmt(income[i])}<br/>支出 ¥${DLX.fmt(expense[i])}`;
          }
        },
        legend:{
          data:['收入','支出'],
          top:0,
          right:0,
          itemWidth:8,
          itemHeight:8,
          icon:'circle',
          textStyle:{fontSize:9,color:'#8B8398',fontWeight:'bold'}
        },
        xAxis:{
          type:'category',
          boundaryGap:false,
          data:labels,
          axisTick:{show:false},
          axisLine:{show:false},
          axisLabel:{fontSize:9,color:'#9A93A6',fontWeight:'bold'}
        },
        yAxis:{
          type:'value',
          axisLabel:{fontSize:8,color:'#B2AABE',formatter:v=>v>=1000?(v/1000)+'k':v},
          splitLine:{lineStyle:{color:'#F2ECE2',type:'dashed'}}
        },
        series:[
          {
            name:'收入',
            type:'line',
            smooth:true,
            symbol:'circle',
            symbolSize:5,
            data:income,
            lineStyle:{width:2.5,color:'#1DC9A0'},
            itemStyle:{color:'#1DC9A0'},
            areaStyle:{color:new echarts.graphic.LinearGradient(0,0,0,1,[{offset:0,color:'rgba(29,201,160,0.18)'},{offset:1,color:'rgba(29,201,160,0)'}])}
          },
          {
            name:'支出',
            type:'line',
            smooth:true,
            symbol:'circle',
            symbolSize:5,
            data:expense,
            lineStyle:{width:2.5,color:'#FF5B4D'},
            itemStyle:{color:'#FF5B4D'},
            areaStyle:{color:new echarts.graphic.LinearGradient(0,0,0,1,[{offset:0,color:'rgba(255,91,77,0.18)'},{offset:1,color:'rgba(255,91,77,0)'}])}
          }
        ]
      },true);
    }
    function renderCategories(){
      const cur=getMonthSummary(viewDate);
      const entries=calcEntries(cur.list);
      currentEntries=entries;
      const pieWrap=document.getElementById('pieWrap');
      const empty=document.getElementById('catEmpty');
      document.getElementById('catCount').textContent=entries.length+' 个分类';
      if(!entries.length){
        pieWrap.classList.add('hidden');
        empty.classList.remove('hidden');
        return;
      }
      pieWrap.classList.remove('hidden');
      empty.classList.add('hidden');
      const total=cur.exp;
      if(typeof echarts!=='undefined'){
        if(!pieChart) pieChart=echarts.init(document.getElementById('pieChart'));
        pieChart.setOption({
          tooltip:{
            trigger:'item',
            backgroundColor:'#1A1A2E',
            borderWidth:0,
            textStyle:{color:'#fff',fontSize:10},
            formatter:p=>`${DLX.esc(p.name)}<br/>¥${DLX.fmt(p.value)} · ${p.percent}%`
          },
          title:{
            text:'¥'+Math.round(total).toLocaleString('zh-CN'),
            subtext:'分类支出合计',
            left:'center',
            top:'40%',
            textAlign:'center',
            textStyle:{fontSize:15,fontWeight:'bold',color:'#1A1A2E'},
            subtextStyle:{fontSize:9,color:'#8B8398'}
          },
          series:[{
            type:'pie',
            radius:['55%','78%'],
            center:['50%','50%'],
            label:{show:false},
            labelLine:{show:false},
            itemStyle:{borderRadius:5,borderColor:'#FFFFFF',borderWidth:2},
            data:entries.map(e=>({name:e.name,value:e.value,itemStyle:{color:e.color}}))
          }]
        },true);
        pieChart.off('click');
        pieChart.on('click',p=>{
          const hit=currentEntries.find(e=>e.name===p.name);
          if(hit) openCat(hit.id);
        });
      }
      const visible=showAllCats?entries:entries.slice(0,6);
      document.getElementById('rankList').innerHTML=visible.map((e,i)=>{
        const pct=total>0?Math.round(e.value/total*100):0;
        const rankBg=i===0?'bg-[#FF5B4D] text-white':i===1?'bg-[#FFC93C] text-[#1A1A2E]':i===2?'bg-[#1DC9A0] text-white':'bg-[#F1E9DD] text-[#8B8398]';
        return `<button type="button" onclick="openCat('${e.id}')" class="w-full flex items-center gap-3 py-2.5 border-b border-[#F5EFE5] last:border-0 text-left active:bg-[#FCF8F1]">
          <span class="w-5 h-5 rounded-lg ${rankBg} text-[9px] font-black flex items-center justify-center shrink-0">${i+1}</span>
          <span class="w-9 h-9 rounded-xl flex items-center justify-center text-[16px] shrink-0" style="background:${e.color}1A">${e.emoji}</span>
          <div class="flex-1 min-w-0">
            <div class="flex items-center justify-between gap-2">
              <p class="text-[11px] font-black truncate">${DLX.esc(e.name)}</p>
              <p class="text-[11px] font-black tabular-nums shrink-0">¥${DLX.fmt(e.value)}</p>
            </div>
            <div class="flex items-center gap-2 mt-1">
              <div class="flex-1 h-1.5 rounded-full bg-[#F3EDE4] overflow-hidden">
                <div class="h-full rounded-full" style="width:${pct}%;background:${e.color}"></div>
              </div>
              <span class="text-[8px] font-bold text-[#9A93A6] shrink-0">${pct}%</span>
            </div>
          </div>
          <iconify-icon icon="solar:alt-arrow-right-bold" width="12" class="text-[#C6BECF] shrink-0"></iconify-icon>
        </button>`;
      }).join('');
      const expand=document.getElementById('expandBtn');
      if(entries.length>6){
        expand.classList.remove('hidden');
        expand.innerHTML=showAllCats
          ? '收起分类 <iconify-icon icon="solar:alt-arrow-up-bold" width="11" class="ml-0.5"></iconify-icon>'
          : `展开全部 ${entries.length} 个分类 <iconify-icon icon="solar:alt-arrow-down-bold" width="11" class="ml-0.5"></iconify-icon>`;
      }else{
        expand.classList.add('hidden');
      }
    }
    function toggleExpand(){
      showAllCats=!showAllCats;
      renderCategories();
    }
    function openCat(id){
      const cur=getMonthSummary(viewDate);
      const cat=DLX.catOf(DATA,id);
      const bills=cur.list.filter(b=>b.type==='expense'&&b.categoryId===id).sort((a,b)=>b.date.localeCompare(a.date));
      const total=bills.reduce((a,b)=>a+Number(b.amount||0),0);
      const pct=cur.exp>0?Math.round(total/cur.exp*100):0;
      document.getElementById('catSheetBody').innerHTML=`
        <div class="flex items-center gap-3">
          <div class="w-14 h-14 rounded-[20px] flex items-center justify-center text-[26px]" style="background:${cat.color}1A">${cat.emoji}</div>
          <div class="min-w-0 flex-1">
            <p class="text-[18px] font-black truncate">${DLX.esc(cat.name)}</p>
            <p class="text-[10px] font-bold text-[#8B8398] mt-0.5">${viewDate.getFullYear()}年${viewDate.getMonth()+1}月 · ${bills.length} 笔 · 占 ${pct}%</p>
          </div>
          <button type="button" onclick="hide('catSheet')" class="w-8 h-8 rounded-full bg-[#F1E9DD] flex items-center justify-center" aria-label="关闭">
            <iconify-icon icon="solar:close-circle-bold" width="18" class="text-[#8B8398]"></iconify-icon>
          </button>
        </div>
        <div class="mt-4 rounded-2xl bg-[#1A1A2E] px-4 py-3 flex items-end justify-between">
          <div>
            <p class="text-[9px] font-bold text-white/50">该分类合计</p>
            <p class="text-[24px] font-black text-white tabular-nums mt-0.5">¥${DLX.fmt(total)}</p>
          </div>
          <a href="bills.html" class="text-[10px] font-black text-[#FFC93C] flex items-center gap-0.5">去账单核对 <iconify-icon icon="solar:alt-arrow-right-bold" width="11"></iconify-icon></a>
        </div>
        <div class="mt-3 bg-white rounded-2xl px-4 divide-y divide-[#F5EFE5]">
          ${bills.length?bills.map(b=>{
            const d=new Date(b.date+'T00:00:00');
            return `<div class="flex items-center gap-3 py-3">
              <div class="w-9 h-9 rounded-xl flex items-center justify-center text-[15px]" style="background:${cat.color}14">${cat.emoji}</div>
              <div class="flex-1 min-w-0">
                <p class="text-[11px] font-bold truncate">${DLX.esc(b.note||cat.name)}</p>
                <p class="text-[8px] font-bold text-[#9A93A6] mt-0.5">${d.getMonth()+1}月${d.getDate()}日</p>
              </div>
              <p class="text-[12px] font-black tabular-nums">-¥${DLX.fmt(b.amount)}</p>
            </div>`;
          }).join(''):'<p class="py-6 text-center text-[11px] text-[#8B8398]">这个分类下还没有账单</p>'}
        </div>
        <button type="button" onclick="hide('catSheet')" class="mt-4 w-full h-11 rounded-2xl bg-[#FF5B4D] text-white text-[12px] font-black">看完了</button>`;
      show('catSheet');
    }
    function render(){
      if(!DATA) return;
      renderHeader();
      renderCompare();
      setRange(trendRange);
      renderCategories();
    }
    if(AUTH){ render(); }
    window.addEventListener('resize',()=>{ if(pieChart) pieChart.resize(); if(trendChart) trendChart.resize(); });
  
