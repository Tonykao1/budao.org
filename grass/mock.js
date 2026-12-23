if(location.hostname.endsWith('.vercel.app')){
 window.confirm=()=>true;
 window.fetch=async url=>{
 if(url==='/api/pasture-auth?grass=1')return Response.json({grass:{workspace:'open',recording:'open',playback:'open',backup:'open',restore:'open',reflection:'open',sharing:'open',esv:'open'},user:{id:'11111111-1111-4111-8111-111111111111',sheep:{},cardActivated:true},card:{status:'ACTIVATED'}});
 if(url.startsWith('/api/pasture-auth?esv='))return Response.json({text:'[1] Test sentence one. [2] Test sentence two. [4] Test sentence four. (ESV)'});
 if(url.startsWith('https://cdn.jsdelivr.net/'))return Response.json({verses:[{verse:1,text:'测试第一句'},{verse:2,text:'测试第二句'}]});
 throw Error('offline');
 };
 navigator.mediaDevices.getUserMedia=async()=>{const a=new AudioContext(),o=a.createOscillator(),t=a.createMediaStreamDestination();o.connect(t);o.start();return t.stream};
}
