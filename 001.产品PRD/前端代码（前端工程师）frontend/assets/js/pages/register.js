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
      if(p.length<8||p.length>20||!/[A-Za-z]/.test(p)||!/\d/.test(p)){ error('密码需为 8–20 位，且同时包含字母和数字'); return; }
      if(/\s/.test(p)){ error('密码不能包含空格'); return; }
      if(p.toLowerCase()===u.toLowerCase()){ error('密码不能与用户名相同'); return; }
      if(p!==p2){ error('两次输入的密码不一致'); return; }
      if(!agree){ error('请先勾选同意《账号与数据说明》'); return; }
      if(!window.DLAuth){ error('注册服务脚本未加载，请刷新页面重试'); return; }

      const submitBtn=e.submitter||document.querySelector('form button[type="submit"]');
      if(submitBtn) submitBtn.disabled=true;
      try{
        // 注册写入 MySQL：dl_user / dl_user_setting / dl_category / dl_auth_session
        const result=await DLAuth.register({
          username:u,
          password:p,
          passwordConfirm:p2,
          agreedToTerms:agree,
          remember:true
        });
        const username=(result.user&&result.user.username)||u;

        // 以下仅用于兼容现有本地页面：为新账号准备本地空账本，并建立本地会话
        if(!localStorage.getItem(DLX.DK(username))){
          const data=DLX.emptyData(username);
          data.profile.nickname=username;
          localStorage.setItem(DLX.DK(username),JSON.stringify(data));
        }
        DLX.setSession(username,result.session?!!result.session.remember:true);
        location.replace(DLX.nextPage('home.html'));
      }catch(err){
        error(err&&err.message?err.message:'注册失败，请稍后再试');
      }finally{
        if(submitBtn) submitBtn.disabled=false;
      }
    }
  
