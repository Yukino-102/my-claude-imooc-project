/* 每日账本 V1.0.1 原型 · 每日账本 · 设置 页面控制器
   由墨刀原型页面拆分整理，页面交互在此维护。 */

    

    const AUTH=DLX.requireAuth();
    let DATA=AUTH?AUTH.data:null;
    let SESSION=AUTH?AUTH.session:null;
    let pinMode='on';
    let logoutMode='logout';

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
    function setToggle(el,on,color){
      el.className='relative w-11 h-6 rounded-full transition '+(on?(color||'bg-[#1DC9A0]'):'bg-[#E2D9CC]');
      el.innerHTML=`<span class="absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${on?'translate-x-5':''}"></span>`;
    }
    function formatRegisterTime(value){
      const d=value instanceof Date?value:new Date(value);
      if(isNaN(d.getTime())) return '';
      const pad=n=>String(n).padStart(2,'0');
      return `${d.getFullYear()}年${d.getMonth()+1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())} 注册`;
    }
    async function loadRegisterTime(){
      const el=document.getElementById('joinLabel');
      if(!el) return;
      // 先展示服务端 dl_user.created_at（来自 MySQL）
      try{
        if(!window.DLAuth) throw new Error('auth api missing');
        const result=await DLAuth.me();
        const iso=result&&result.user&&result.user.createdAt;
        const text=formatRegisterTime(iso);
        if(!text) throw new Error('invalid createdAt');
        el.textContent=text;
        return;
      }catch(err){
        // 兼容本机演示账号：没有服务端会话时回退到本地数据创建时间
      }
      const localText=DATA&&DATA.createdAt?formatRegisterTime(DATA.createdAt):'';
      el.textContent=localText||'注册时间暂不可用';
    }
    function render(){
      if(!DATA) return;
      const nick=DATA.profile.nickname||SESSION.username;
      document.getElementById('avatarChar').textContent=nick.slice(0,1).toUpperCase();
      document.getElementById('nickLabel').textContent=nick;
      document.getElementById('usernameLabel').textContent='@'+SESSION.username;
      const days=new Set(DATA.bills.map(b=>b.date)).size;
      document.getElementById('statBills').textContent=DATA.bills.length+' 笔';
      document.getElementById('statDays').textContent=days+' 天';
      const mk=DLX.monthKey();
      const list=DLX.monthBills(DATA,mk);
      const balance=DLX.totalOf(list,'income')-DLX.totalOf(list,'expense');
      document.getElementById('statBalance').textContent=(balance>=0?'¥':'-¥')+DLX.fmt(Math.abs(balance));
      document.getElementById('catSummary').textContent=`支出 ${(DATA.categories.expense||[]).length} 个 · 收入 ${(DATA.categories.income||[]).length} 个`;
      const tb=Number(DATA.budgets.total)||0;
      document.getElementById('budgetSummary').textContent=tb>0?`本月总预算 ¥${DLX.fmt(tb)}`:'本月总预算未设置';
      document.getElementById('privacySummary').textContent=DATA.settings.privacyLock?'已开启 · 新会话需要 PIN':'开启后，新会话需输入 4 位 PIN';
      setToggle(document.getElementById('privacyToggle'),!!DATA.settings.privacyLock,'bg-[#7B61FF]');
      setToggle(document.getElementById('remindToggle'),!!DATA.settings.remind,'bg-[#FFC93C]');
      document.getElementById('sessionSummary').textContent=SESSION.remember?'保持登录 30 天':'临时登录，关闭浏览器后失效';
    }
    function toggleRemind(){
      DATA.settings.remind=!DATA.settings.remind;
      DLX.saveData(DATA);
      render();
      toast(DATA.settings.remind?'已开启每日记账提醒':'已关闭每日记账提醒');
    }
    function openPrivacy(){
      pinMode=DATA.settings.privacyLock?'off':'on';
      document.getElementById('pinSetupFields').classList.toggle('hidden',pinMode!=='on');
      document.getElementById('pinVerifyFields').classList.toggle('hidden',pinMode!=='off');
      document.getElementById('pinTitle').textContent=pinMode==='on'?'开启隐私锁':'关闭隐私锁';
      document.getElementById('pinDesc').textContent=pinMode==='on'?'设置 4 位数字 PIN，新会话打开时先验证。':'输入当前 4 位 PIN，关闭后新会话不再验证。';
      document.getElementById('pinNew').value='';
      document.getElementById('pinConfirm').value='';
      document.getElementById('pinCurrent').value='';
      document.getElementById('pinError').classList.add('hidden');
      show('pinSheet');
      setTimeout(()=>{
        const el=pinMode==='on'?document.getElementById('pinNew'):document.getElementById('pinCurrent');
        el.focus();
      },120);
    }
    function savePin(){
      const err=document.getElementById('pinError');
      err.classList.add('hidden');
      if(pinMode==='on'){
        const a=document.getElementById('pinNew').value.trim();
        const b=document.getElementById('pinConfirm').value.trim();
        if(!/^\d{4}$/.test(a)){ err.textContent='PIN 必须是 4 位数字'; err.classList.remove('hidden'); return; }
        if(a!==b){ err.textContent='两次输入的 PIN 不一致'; err.classList.remove('hidden'); return; }
        DATA.settings.privacyLock=true;
        DATA.settings.pin=a;
        sessionStorage.setItem('dl_unlocked','1');
        DLX.saveData(DATA);
        hide('pinSheet');
        render();
        toast('隐私锁已开启，下次新会话需要 PIN');
      }else{
        const cur=document.getElementById('pinCurrent').value.trim();
        if(cur!==DATA.settings.pin){ err.textContent='PIN 不正确，再试一次'; err.classList.remove('hidden'); return; }
        DATA.settings.privacyLock=false;
        DATA.settings.pin='';
        DLX.saveData(DATA);
        hide('pinSheet');
        render();
        toast('隐私锁已关闭');
      }
    }
    function forgotPin(){
      DLX.logout();
      location.replace('login.html');
    }
    function openLogout(mode){
      logoutMode=mode;
      document.getElementById('logoutTitle').textContent=mode==='switch'?'切换账号？':'退出登录？';
      document.getElementById('logoutDesc').textContent=mode==='switch'
        ?'退出当前账号后，登录另一个本机账号。当前账号的账单会保留，不会被带过去。'
        :'退出后账号和账单会保留在本机，下次回来还能看到。';
      show('logoutSheet');
    }
    function doLogout(){
      if(logoutMode==='switch'){
        DLX.logout();
        localStorage.setItem('dl_switch_v1','1');
        location.replace('login.html');
      }else{
        DLX.logout();
        location.replace('login.html');
      }
    }
    if(AUTH){ render(); loadRegisterTime(); }
  
