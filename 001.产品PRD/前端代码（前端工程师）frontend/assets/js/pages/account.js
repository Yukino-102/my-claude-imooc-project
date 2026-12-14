/* 每日账本 V1.0.1 原型 · 每日账本 · 账号与安全 页面控制器
   由墨刀原型页面拆分整理，页面交互在此维护。 */

    

    const AUTH=DLX.requireAuth();
    let DATA=AUTH?AUTH.data:null;
    let SESSION=AUTH?AUTH.session:null;
    let currentUser=AUTH?DLX.getUsers().find(u=>u.username===AUTH.session.username):null;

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
    function render(){
      if(!DATA) return;
      const nick=DATA.profile.nickname||SESSION.username;
      document.getElementById('topAvatar').textContent=nick.slice(0,1).toUpperCase();
      document.getElementById('avatarChar').textContent=nick.slice(0,1).toUpperCase();
      document.getElementById('nickLabel').textContent=nick;
      document.getElementById('usernameLabel').textContent='@'+SESSION.username;
      const created=currentUser&&currentUser.createdAt?new Date(currentUser.createdAt):new Date(DATA.createdAt||Date.now());
      document.getElementById('joinLabel').textContent=`${created.getFullYear()}年${created.getMonth()+1}月加入`;
      document.getElementById('statBills').textContent=DATA.bills.length+' 笔';
      document.getElementById('statDays').textContent=new Set(DATA.bills.map(b=>b.date)).size+' 天';
      document.getElementById('statCats').textContent=((DATA.categories.expense||[]).length+(DATA.categories.income||[]).length)+' 个';
      const exp=new Date(SESSION.expireAt);
      if(SESSION.remember){
        const days=Math.max(1,Math.ceil((SESSION.expireAt-Date.now())/864e5));
        document.getElementById('sessionTitle').textContent='保持登录 30 天';
        document.getElementById('sessionDesc').textContent=`有效期至 ${exp.getFullYear()}年${exp.getMonth()+1}月${exp.getDate()}日 · 还剩 ${days} 天`;
        document.getElementById('sessionBadge').textContent='30 天免登录';
      }else{
        document.getElementById('sessionTitle').textContent='临时登录';
        document.getElementById('sessionDesc').textContent='关闭浏览器后需要重新登录';
        document.getElementById('sessionBadge').textContent='未保持登录';
      }
      document.getElementById('deleteSummary').textContent=`将删除该账号下的 ${DATA.bills.length} 笔账单、${(DATA.categories.expense||[]).length+(DATA.categories.income||[]).length} 个分类和全部预算设置，无法恢复。`;
    }
    async function verifyCurrentUser(pwd){
      if(!currentUser) return false;
      if(currentUser.passwordHash) return DLX.verifyPassword(pwd,currentUser);
      if(typeof currentUser.password==='string') return currentUser.password===pwd;
      return false;
    }

    async function changePassword(e){
      e.preventDefault();
      const oldPwd=document.getElementById('oldPwd').value;
      const np=document.getElementById('newPwd').value;
      const np2=document.getElementById('newPwd2').value;
      const err=document.getElementById('pwdError');
      err.classList.add('hidden');
      if(!oldPwd||!np||!np2){ err.textContent='请把三个密码框都填完整'; err.classList.remove('hidden'); return; }
      if(!(await verifyCurrentUser(oldPwd))){ err.textContent='当前密码不正确'; err.classList.remove('hidden'); return; }
      if(np.length<8||np.length>20||!/[A-Za-z]/.test(np)||!/\d/.test(np)){ err.textContent='新密码需为 8–20 位，且同时包含字母和数字'; err.classList.remove('hidden'); return; }
      if(/\s/.test(np)){ err.textContent='新密码不能包含空格'; err.classList.remove('hidden'); return; }
      if(np===oldPwd){ err.textContent='新密码不能和旧密码一样'; err.classList.remove('hidden'); return; }
      if(np!==np2){ err.textContent='两次输入的新密码不一致'; err.classList.remove('hidden'); return; }

      const salt=DLX.randomSalt();
      const hashed=await DLX.hashPassword(np,salt);
      const users=DLX.getUsers();
      const u=users.find(x=>x.username===SESSION.username);
      if(!u) return;
      u.passwordHash=hashed.hash;
      u.passwordAlgo=hashed.algo;
      u.passwordSalt=salt;
      u.passwordIterations=DLX.PASSWORD_ITERATIONS;
      delete u.password;
      DLX.setUsers(users);
      currentUser=u;
      document.getElementById('oldPwd').value='';
      document.getElementById('newPwd').value='';
      document.getElementById('newPwd2').value='';
      show('pwdSuccess');
    }
    function openSwitch(){ show('switchSheet'); }
    function doSwitch(){
      DLX.logout();
      localStorage.setItem('dl_switch_v1','1');
      location.replace('login.html');
    }
    function openLogout(){ show('logoutSheet'); }
    function doLogout(){
      DLX.logout();
      location.replace('login.html');
    }
    function openDelete(){
      document.getElementById('delPwd').value='';
      document.getElementById('delConfirm').value='';
      document.getElementById('deleteError').classList.add('hidden');
      show('deleteSheet');
    }
    async function confirmDelete(){
      const pwd=document.getElementById('delPwd').value;
      const txt=document.getElementById('delConfirm').value.trim();
      const err=document.getElementById('deleteError');
      err.classList.add('hidden');
      if(!(await verifyCurrentUser(pwd))){ err.textContent='密码不正确，无法注销'; err.classList.remove('hidden'); return; }
      if(txt!=='注销'){ err.textContent='请输入「注销」两个字以确认'; err.classList.remove('hidden'); return; }
      const users=DLX.getUsers().filter(u=>u.username!==SESSION.username);
      DLX.setUsers(users);
      localStorage.removeItem(DLX.DK(SESSION.username));
      DLX.logout();
      localStorage.setItem('dl_deleted_v1','1');
      location.replace('login.html');
    }
    if(AUTH){ render(); }
  
