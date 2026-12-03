/* 每日账本 V1.0.1 原型 · 每日账本 · 隐私锁 页面控制器
   由墨刀原型页面拆分整理，页面交互在此维护。 */

    

    const SESSION=DLX.getSession();
    const DATA=SESSION?DLX.loadData(SESSION):null;
    let pin='';
    let locked=false;

    if(!SESSION){
      location.replace('login.html');
    }else if(!DATA){
      location.replace('login.html');
    }else if(!DATA.settings.privacyLock){
      sessionStorage.setItem('dl_unlocked','1');
      location.replace(DLX.nextPage('home.html'));
    }

    function renderIdentity(){
      if(!DATA) return;
      const nick=DATA.profile.nickname||SESSION.username;
      document.getElementById('avatarChar').textContent=nick.slice(0,1).toUpperCase();
      document.getElementById('welcome').textContent=`${nick}，解锁账本`;
    }
    function renderDots(){
      document.querySelectorAll('[data-dot]').forEach((el,i)=>{
        const on=i<pin.length;
        el.classList.toggle('border-[#FF5B4D]',on);
        el.classList.toggle('bg-[#FF5B4D]',on);
        el.classList.toggle('border-[#DED3C4]',!on);
        el.classList.toggle('bg-transparent',!on);
        el.classList.remove('border-[#E0443A]','bg-[#E0443A]');
      });
    }
    function press(n){
      if(locked||!DATA) return;
      pin+=n;
      document.getElementById('errorMsg').textContent='';
      renderDots();
      if(pin.length===4){
        locked=true;
        setTimeout(checkPin,140);
      }
    }
    function del(){
      if(locked) return;
      pin=pin.slice(0,-1);
      document.getElementById('errorMsg').textContent='';
      renderDots();
    }
    function checkPin(){
      const correct=DATA && DATA.settings && DATA.settings.pin;
      if(pin===correct){
        sessionStorage.setItem('dl_unlocked','1');
        document.getElementById('errorMsg').textContent='';
        document.querySelectorAll('[data-dot]').forEach(el=>{
          el.classList.remove('border-[#DED3C4]','bg-transparent');
          el.classList.add('border-[#FF5B4D]','bg-[#FF5B4D]');
        });
        setTimeout(()=>{ location.replace(DLX.nextPage('home.html')); },280);
      }else{
        document.getElementById('errorMsg').textContent='PIN 不对，再试一次';
        document.querySelectorAll('[data-dot]').forEach(el=>{
          el.classList.remove('border-[#FF5B4D]','bg-[#FF5B4D]','border-[#DED3C4]','bg-transparent');
          el.classList.add('border-[#E0443A]','bg-[#E0443A]');
        });
        const box=document.getElementById('dotRow');
        box.classList.add('animate-pulse');
        setTimeout(()=>{
          box.classList.remove('animate-pulse');
          pin='';
          locked=false;
          renderDots();
        },420);
      }
    }
    function forgot(){
      DLX.logout();
      location.replace('login.html');
    }
    renderIdentity();
    renderDots();
  
