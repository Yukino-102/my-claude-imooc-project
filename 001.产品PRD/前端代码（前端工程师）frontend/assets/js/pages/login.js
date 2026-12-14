/* 每日账本 V1.0.1 原型 · 每日账本 · 登录 页面控制器
   由墨刀原型页面拆分整理，页面交互在此维护。 */

    

    DLX.ensureDemo();

    function show(id){ document.getElementById(id).classList.remove('hidden'); }
    function hide(id){ document.getElementById(id).classList.add('hidden'); }
    let toastTimer=null;
    function toast(msg){
      const el=document.getElementById('toast');
      el.textContent=msg;
      el.classList.remove('hidden');
      clearTimeout(toastTimer);
      toastTimer=setTimeout(()=>el.classList.add('hidden'),1800);
    }
    function togglePwd(){
      const inp=document.getElementById('password');
      const icon=document.getElementById('eyeIcon');
      const showNow=inp.type==='password';
      inp.type=showNow?'text':'password';
      icon.setAttribute('icon',showNow?'solar:eye-closed-bold':'solar:eye-bold');
    }
    function error(msg){
      const box=document.getElementById('errorBox');
      box.textContent=msg;
      box.classList.remove('hidden');
      box.classList.add('animate-pulse');
      setTimeout(()=>box.classList.remove('animate-pulse'),700);
    }
    async function doLogin(e){
      e.preventDefault();
      const u=document.getElementById('username').value.trim();
      const p=document.getElementById('password').value;
      const remember=document.getElementById('remember').checked;
      document.getElementById('errorBox').classList.add('hidden');
      if(!u||!p){ error('请填写用户名和密码'); return; }
      if(!window.DLAuth){ error('登录服务脚本未加载，请刷新页面重试'); return; }

      const submitBtn=e.submitter||document.querySelector('form button[type="submit"]');
      if(submitBtn) submitBtn.disabled=true;
      try{
        const result=await DLAuth.login({username:u,password:p,remember:remember});
        const username=(result.user&&result.user.username)||u;
        const rememberFlag=result.session?!!result.session.remember:remember;
        // 服务端登录成功后，同步建立本地会话，兼容首页/账单等仍使用 DLX 的页面
        DLX.setSession(username,rememberFlag);
        localStorage.removeItem('dl_expired_v1');
        location.replace(DLX.nextPage('home.html'));
      }catch(err){
        error(err&&err.message?err.message:'登录失败，请稍后再试');
      }finally{
        if(submitBtn) submitBtn.disabled=false;
      }
    }
    async function demoLogin(){
      // 演示账号只在本机浏览器生效；若存在服务端会话，先退出避免残留 Cookie
      try{
        if(window.DLAuth) await DLAuth.logout();
      }catch(err){
        // 后端未启动时忽略，仍允许体验本机演示
      }
      DLX.ensureDemo();
      DLX.setSession('xiaolin', true);
      location.replace(DLX.nextPage('home.html'));
    }
    function bootNotice(){
      const box=document.getElementById('notice');
      let msg='', cls='';
      if(localStorage.getItem('dl_deleted_v1')){
        msg='账号已注销，该账号下所有账单已删除，且无法恢复。';
        cls='bg-[#FFE9E3] text-[#E0443A]';
        localStorage.removeItem('dl_deleted_v1');
      }else if(localStorage.getItem('dl_switch_v1')){
        msg='已退出上一账号，本页不会显示它的任何数据。';
        cls='bg-[#EAF4FF] text-[#2F6FD0]';
        localStorage.removeItem('dl_switch_v1');
      }else if(localStorage.getItem('dl_expired_v1')){
        msg='登录状态已过期（30 天免登录到期），请重新登录。';
        cls='bg-[#FFF4D6] text-[#9A6B00]';
        localStorage.removeItem('dl_expired_v1');
      }
      if(msg){
        box.textContent=msg;
        box.className=' mb-4 rounded-2xl px-3 py-2.5 text-[11px] font-bold leading-relaxed '+cls;
        box.classList.remove('hidden');
      }
      const s=DLX.getSession();
      if(s){
        const tip=document.getElementById('sessionTip');
        tip.classList.remove('hidden');
        document.getElementById('sessionTipText').textContent='当前已登录：'+s.username;
        document.getElementById('username').value=s.username;
      }
    }
    bootNotice();

    // 深链接登录：把 next 带到注册链接和「进入账本」入口
    const nextTarget=new URLSearchParams(location.search).get('next');
    if(nextTarget && DLX.isPage(nextTarget)){
      document.querySelectorAll('a[href="register.html"]').forEach(a=>{
        a.setAttribute('href','register.html?next='+encodeURIComponent(nextTarget));
      });
      const tipLink=document.querySelector('#sessionTip a');
      if(tipLink) tipLink.setAttribute('href',nextTarget);
    }

    // 从原型总览的「直接体验演示账号」进入时，自动建立演示会话
    if(new URLSearchParams(location.search).get('demo')==='1'){
      demoLogin();
    }

