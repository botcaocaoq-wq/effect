import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const $ = id => document.getElementById(id);
const video = $("sourceVideo"), canvas = $("processCanvas"), ctx = canvas.getContext("2d", {willReadFrequently:true});
const viewport = $("viewport");
let renderer, scene, camera, controls, plane, material, texture, raf = 0, objectUrl = null;
let partCount = 1, effectCount = 0, recording = false;
let stillImage = null, appearanceMode = "original";

function status(message){ $("status").textContent = message; }
function init3D(){
  scene = new THREE.Scene(); scene.background = new THREE.Color(0x151b26);
  camera = new THREE.PerspectiveCamera(45, 1, .1, 100); camera.position.set(0,0,8);
  renderer = new THREE.WebGLRenderer({antialias:true,alpha:true}); renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  viewport.appendChild(renderer.domElement);
  controls = new OrbitControls(camera,renderer.domElement); controls.enableDamping = true;
  scene.add(new THREE.AmbientLight(0xffffff,2));
  const grid = new THREE.GridHelper(10,10,0x45516a,0x30394a); grid.position.y=-2.2; scene.add(grid);
  const geometry = new THREE.PlaneGeometry(4,3);
  material = new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,side:THREE.DoubleSide});
  plane = new THREE.Mesh(geometry,material); scene.add(plane);
  resize(); animate();
}
function resize(){if(!renderer)return;const w=viewport.clientWidth,h=viewport.clientHeight;renderer.setSize(w,h,false);camera.aspect=w/Math.max(h,1);camera.updateProjectionMatrix();}
function animate(){raf=requestAnimationFrame(animate);controls.update();renderer.render(scene,camera);}
new ResizeObserver(resize).observe(viewport);

function hexRgb(hex){return [parseInt(hex.slice(1,3),16),parseInt(hex.slice(3,5),16),parseInt(hex.slice(5,7),16)];}
function processFrame(){
  const source = stillImage || video;
  const sourceWidth = stillImage ? stillImage.naturalWidth : video.videoWidth;
  const sourceHeight = stillImage ? stillImage.naturalHeight : video.videoHeight;
  if(!sourceWidth || !sourceHeight)return;
  if(canvas.width!==sourceWidth||canvas.height!==sourceHeight){canvas.width=sourceWidth;canvas.height=sourceHeight;}
  if(appearanceMode === "pixelated"){
    const px = Math.max(2, Number($("pixelSize").value));
    const sw = Math.max(1, Math.round(canvas.width / px));
    const sh = Math.max(1, Math.round(canvas.height / px));
    const tiny = document.createElement("canvas");
    tiny.width = sw; tiny.height = sh;
    const tctx = tiny.getContext("2d");
    tctx.imageSmoothingEnabled = true;
    tctx.drawImage(source, 0, 0, sw, sh);
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(tiny,0,0,sw,sh,0,0,canvas.width,canvas.height);
    ctx.imageSmoothingEnabled = true;
  } else {
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(source,0,0,canvas.width,canvas.height);
  }
  if($("keyMode").value==="chroma" && !stillImage){
    const frame=ctx.getImageData(0,0,canvas.width,canvas.height), d=frame.data, key=hexRgb($("keyColor").value);
    const tolerance=+$("tolerance").value, softness=Math.max(1,+$("softness").value), spill=+$("spill").value/100;
    for(let i=0;i<d.length;i+=4){
      const dr=d[i]-key[0],dg=d[i+1]-key[1],db=d[i+2]-key[2];
      const dist=Math.sqrt(dr*dr+dg*dg+db*db);
      const alpha=Math.max(0,Math.min(1,(dist-tolerance)/softness));
      d[i+3]=Math.round(d[i+3]*alpha);
      if(alpha<1 && spill>0){const k=Math.max(0,Math.min(1,spill*(1-alpha)));d[i]=Math.round(d[i]*(1-k)+key[0]*k);d[i+1]=Math.round(d[i+1]*(1-k)+key[1]*k);d[i+2]=Math.round(d[i+2]*(1-k)+key[2]*k);}
    }
    ctx.putImageData(frame,0,0);
  }
  if(texture){texture.needsUpdate=true;}
}
function startProcessing(){cancelAnimationFrame(window.processLoop);const loop=()=>{processFrame();window.processLoop=requestAnimationFrame(loop)};loop();}
function loadVideo(file){
  if(!file)return;
  if(objectUrl)URL.revokeObjectURL(objectUrl);
  objectUrl=URL.createObjectURL(file);video.src=objectUrl;video.load();
  video.onloadedmetadata=()=>{
    canvas.width=video.videoWidth;canvas.height=video.videoHeight;
    if(texture)texture.dispose();
    texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.minFilter=THREE.LinearFilter;
    material.map=texture;material.needsUpdate=true;
    const aspect=video.videoWidth/video.videoHeight;
    plane.geometry.dispose();plane.geometry=new THREE.PlaneGeometry(4,4/aspect);
    $("emptyState").style.display="none";$("timeReadout").textContent=`00:00 / ${formatTime(video.duration)}`;
    video.play().catch(()=>{});startProcessing();status(`Loaded ${file.name} · ${video.videoWidth}×${video.videoHeight}`);
  };
  video.onerror=()=>status("Không đọc được video. Hãy thử MP4 (H.264) hoặc WebM.");
}

function setAppearance(mode){
  appearanceMode = mode;
  $("modeOriginal").classList.toggle("active", mode === "original");
  $("modePixel").classList.toggle("active", mode === "pixelated");
  if(stillImage){ processFrame(); status(mode === "pixelated" ? "Image preview: pixelated" : "Image preview: original"); }
}
function loadImage(file){
  if(!file)return;
  const img = new Image();
  const url = URL.createObjectURL(file);
  img.onload = () => {
    stillImage = img;
    video.pause();
    if(texture)texture.dispose();
    canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
    processFrame();
    texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    material.map = texture; material.needsUpdate = true;
    const aspect = img.naturalWidth / img.naturalHeight;
    plane.geometry.dispose(); plane.geometry = new THREE.PlaneGeometry(4,4/aspect);
    $("emptyState").style.display = "none";
    status(`Loaded image ${file.name} · ${img.naturalWidth}×${img.naturalHeight}`);
    URL.revokeObjectURL(url);
  };
  img.onerror = () => { URL.revokeObjectURL(url); status("Could not load this image."); };
  img.src = url;
}

function formatTime(s){if(!isFinite(s))return"00:00";return `${String(Math.floor(s/60)).padStart(2,"0")}:${String(Math.floor(s%60)).padStart(2,"0")}`;}
function download(blob,name){const a=document.createElement("a"),u=URL.createObjectURL(blob);a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),3000);}
function canvasBlob(type="image/png"){return new Promise(resolve=>canvas.toBlob(resolve,type));}

$("importVideo").onclick=()=>$("videoInput").click();
$("videoInput").onchange=e=>{stillImage=null;loadVideo(e.target.files[0]);};
$("importImage").onclick=()=>$("imageInput").click();
$("imageInput").onchange=e=>loadImage(e.target.files[0]);
$("modeOriginal").onclick=()=>setAppearance("original");
$("modePixel").onclick=()=>setAppearance("pixelated");
$("pixelSize").oninput=()=>{$("pixelOut").value=$("pixelSize").value;if(stillImage)processFrame();};
$("exportImage").onclick=async()=>{
  if(!stillImage && !video.videoWidth){status("Import an image or video frame first.");return;}
  if(!stillImage)processFrame();
  const blob=await canvasBlob("image/png");
  if(blob)download(blob,appearanceMode==="pixelated"?"vfx_pixelated.png":"vfx_original.png");
  status("PNG image exported with transparency where present.");
};
$("playBtn").onclick=()=>video.play();
$("stopBtn").onclick=()=>video.pause();
$("resetCamera").onclick=()=>{camera.position.set(0,0,8);controls.target.set(0,0,0);controls.update();};
$("keyMode").onchange=()=>status("Keying mode updated");
for(const id of ["keyColor","tolerance","softness","spill"]){$(id).oninput=()=>{const out=$(id+"Out");if(out)out.value=$(id).value;};}
$("partWidth").onchange=()=>{plane.scale.x=Number($("partWidth").value)/4;};
$("partHeight").onchange=()=>{plane.scale.y=Number($("partHeight").value)/3;};
$("opacity").oninput=()=>{material.opacity=Number($("opacity").value)/100;};
$("addPart").onclick=()=>{partCount++;const p=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({color:0x8877ff,wireframe:true}));p.position.set((partCount%3)-1,0,-partCount*.15);scene.add(p);status(`Added Part ${partCount}`);};
$("addEffect").onclick=()=>{effectCount++;const g=new THREE.BufferGeometry();const pts=[];for(let i=0;i<160;i++)pts.push((Math.random()-.5)*2,(Math.random()-.5)*2,Math.random()*.5);g.setAttribute("position",new THREE.Float32BufferAttribute(pts,3));const p=new THREE.Points(g,new THREE.PointsMaterial({color:0x9b8cff,size:.045,transparent:true,opacity:.8}));p.name="Effect "+effectCount;scene.add(p);status(`Added sample particle effect ${effectCount}`);};
document.querySelectorAll(".library-item").forEach(b=>b.onclick=()=>{status(`${b.dataset.preset} preset selected · add your video/texture to customize`);});
video.ontimeupdate=()=>{if(video.duration){$("scrubber").value=video.currentTime/video.duration*1000;$("timeReadout").textContent=`${formatTime(video.currentTime)} / ${formatTime(video.duration)}`;}};
$("scrubber").oninput=e=>{if(video.duration)video.currentTime=Number(e.target.value)/1000*video.duration;};

$("exportPng").onclick=async()=>{
  if(!video.src){status("Import a video first.");return;}
  const fps=Number($("fps").value),scale=Number($("scale").value),oldTime=video.currentTime,wasPaused=video.paused;
  const w=Math.max(1,Math.round(video.videoWidth*scale)),h=Math.max(1,Math.round(video.videoHeight*scale));
  const out=document.createElement("canvas");out.width=w;out.height=h;const octx=out.getContext("2d");
  const frames=Math.ceil(video.duration*fps);
  if(frames>1800&&!confirm(`This will export ${frames} PNG frames. Continue?`))return;
  status(`Exporting ${frames} PNG frames… Keep this tab open.`);
  const zipParts=[];let index=0;
  for(let t=0;t<video.duration;t+=1/fps){
    video.currentTime=t;
    await new Promise(resolve=>{const done=()=>{video.removeEventListener("seeked",done);resolve();};video.addEventListener("seeked",done,{once:true});});
    processFrame();octx.clearRect(0,0,w,h);octx.drawImage(canvas,0,0,w,h);
    const blob=await new Promise(r=>out.toBlob(r,"image/png"));
    zipParts.push({name:`frame_${String(index).padStart(5,"0")}.png`,blob});index++;
    if(index%30===0)status(`Exporting PNG ${index}/${frames}…`);
  }
  video.currentTime=oldTime;if(!wasPaused)video.play();
  if(!window.JSZip){status("ZIP library did not load. Refresh the page and try again.");return;}
  const zip=new window.JSZip();
  zipParts.forEach(frame=>zip.file(frame.name,frame.blob));
  const archive=await zip.generateAsync({type:"blob"});
  download(archive,"vfx_png_sequence.zip");
  status(`Finished ${zipParts.length} PNG frames. ZIP downloaded; extract it before importing into Blender.`);
};
$("exportWebm").onclick=async()=>{
  if(!video.src){status("Import a video first.");return;}
  if(!("MediaRecorder" in window)||!canvas.captureStream){status("This browser does not support canvas video recording.");return;}
  const stream=canvas.captureStream(Number($("fps").value));
  let mime="video/webm;codecs=vp9";
  if(!MediaRecorder.isTypeSupported(mime))mime="video/webm";
  if(!MediaRecorder.isTypeSupported(mime)){status("WebM recording is not supported in this browser.");return;}
  const chunks=[];const recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:8000000});
  recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
  recorder.onstop=()=>{download(new Blob(chunks,{type:"video/webm"}),"vfx_alpha.webm");stream.getTracks().forEach(t=>t.stop());status("WebM exported. Verify transparency in Blender; alpha support depends on browser encoder.");};
  video.currentTime=0;video.play();recorder.start();status("Recording processed video…");
  video.onended=()=>{if(recorder.state!=="inactive")recorder.stop();video.onended=null;};
};
init3D();