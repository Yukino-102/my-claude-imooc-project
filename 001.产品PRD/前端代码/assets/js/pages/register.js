/* 每日账本 V1.0.1 原型 · 每日账本 · 注册本机账号 页面控制器
   由墨刀原型页面拆分整理，页面交互在此维护。 */

    

    DLX.ensureDemo();

    function show(id){ document.getElementById(id).classList.remove('hidden'); }
    function hide(id){ document.getElementById(id).classList.add('hidden'); }
    function togglePwd(inputId, iconId){
      const inp=document.getElementById(inputId);
      const icon=document.getElementById(iconId);
      const showNow=inp.type==='password';
      inp.type=showNow?'text':'password';
      icon.setAttribute('icon',showNow?'solar:eye-closed-bold':'solar:eye-bold');
    }
    function error(msg){
      const box=document.getElementById('errorBox');
      box.textContent=msg;
      box.classList.remove('hidden');
    }
    function updateStrength(){
      const v=document.getElementById('regPwd').value;
      let score=0;
      if(v.length>=8) score++;
      if(v.length>=12) score++;
      if(/[A-Za-z]/.test(v)&&/\d/.test(v)) score++;
      if(/[^A-Za-z0-9]/.test(v)) score++;
      const bar=document.getElementById('strengthBar');
      const txt=document.getElementById('strengthText');
      const map=[
        {w:'0%',c:'#FF5B4D',t:'密码强度'},
        {w:'30%',c:'#FF5B4D',t:'偏弱'},
        {w:'55%',c:'#FFC93C',t:'一般'},
        {w:'80%',c:'#1DC9A0',t:'不错'},
        {w:'100%',c:'#0E8A72',t:'很强'}
      ];
      const m=map[Math.min(score,4)];
      bar.style.width=v?m.w:'0%';
      bar.style.backgroundColor=m.c;
      txt.textContent=v?m.t:'密码强度';
      txt.style.color=v?m.c:'#B2AABE';
    }
    document.getElementById('regPwd').addEventListener('input',updateStrength);

    async function doRegister(e){
      e.preventDefault();
      const u=document.getElementById('regUser').value.trim();
      const p=document.getElementById('regPwd').value;
      const p2=document.getElementById('regPwd2').value;
      const agree=document.getElementById('agree').checked;
      document.getElementById('errorBox').classList.add('hidden');

      if(!/^[A-Za-z][A-Za-z0-9_]{3,19}$/.test(u)){ error('用户名需为 4–20 位，以字母开头，可包含字母、数字和下划线'); return; }
      if(DLX.getUsers().some(x=>x.username===u)){ error('这个用户名已经在本机注册过了'); return; }
      if(p.length<8||p.length>20||!/[A-Za-z]/.test(p)||!/\d/.test(p)){ error('密码需为 8–20 位，且同时包含字母和数字'); return; }
      if(/\s/.test(p)){ error('密码不能包含空格'); return; }
      if(p.toLowerCase()===u.toLowerCase()){ error('密码不能与用户名相同'); return; }
      if(p!==p2){ error('两次输入的密码不一致'); return; }
      if(!agree){ error('请先勾选同意《本机存储与使用说明》'); return; }

      const salt=DLX.randomSalt();
      const hashed=await DLX.hashPassword(p,salt);
      const users=DLX.getUsers();
      users.push({
        username:u,
        passwordHash:hashed.hash,
        passwordAlgo:hashed.algo,
        passwordSalt:salt,
        passwordIterations:DLX.PASSWORD_ITERATIONS,
        createdAt:new Date().toISOString()
      });
      DLX.setUsers(users);
      const data=DLX.emptyData(u);
      data.profile.nickname=u;
      localStorage.setItem(DLX.DK(u),JSON.stringify(data));
      DLX.setSession(u,true);
      location.replace(DLX.nextPage('home.html'));
    }
  
