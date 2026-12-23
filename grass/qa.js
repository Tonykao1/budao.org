if(location.hostname.endsWith('.vercel.app')){
 const original=window.fetch;
 window.fetch=async (url,...args)=>{
 if(url==='/api/pasture-auth')return Response.json({user:{id:'11111111-1111-4111-8111-111111111111',sheep:{},cardActivated:true},card:{status:'ACTIVATED'}});
 if(String(url).startsWith('https://cdn.jsdelivr.net'))return original(url,...args);
 throw Error('Preview is offline');
 };
 navigator.mediaDevices.getUserMedia=async()=>{const a=new AudioContext(),o=a.createOscillator(),t=a.createMediaStreamDestination();o.connect(t);o.start();return t.stream};
}
