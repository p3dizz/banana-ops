import * as THREE from 'three';
import { AudioSystem } from './audio.js';
import { Bots } from './bots.js';
import { Combat } from './combat.js';
import { defaultProfile, MODES, WEAPONS, SKINS, levelForXP, clamp } from './config.js';
import { Effects } from './effects.js';
import { mesh, makeTrooper } from './models.js';
import { Network } from './network.js';
import { Player } from './player.js?v=0.1.1';
import { Rules } from './rules.js';
import { UI } from './ui.js';
import { Vehicles } from './vehicles.js';
import { World } from './world.js';
import { XRSystem } from './xr.js?v=0.1.1';

class Game {
  constructor() {
    this.canvas = document.querySelector('#game'); this.running = false; this.paused = false; this.time = 0; this.mode = 'tdm'; this.selectedMode = 'tdm'; this.matchEnded = false; this.mapTheme = 'island'; this.lastProfileSave = 0;
    this.profile = this.loadProfile();
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0x99b4a2); this.scene.fog = new THREE.FogExp2(0x9ba998, .0027);
    this.camera = new THREE.PerspectiveCamera(77, innerWidth / innerHeight, .05, 460);
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
    } catch (error) { throw new Error(`Для игры нужен браузер с включённым WebGL 2. (${error.message})`); }
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.6)); this.renderer.setSize(innerWidth, innerHeight, false); this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap; this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.2;
    this.renderer.setClearColor(0x96ac91);
    this.scene.add(new THREE.HemisphereLight(0xd7edcf, 0x4f5745, 2.1));
    this.sun = new THREE.DirectionalLight(0xffebc4, 2.7); this.sun.position.set(-52, 110, -37); this.sun.castShadow = true; this.sun.shadow.mapSize.set(1536, 1536); this.sun.shadow.camera.left = -115; this.sun.shadow.camera.right = 115; this.sun.shadow.camera.top = 115; this.sun.shadow.camera.bottom = -115; this.sun.shadow.camera.near = 10; this.sun.shadow.camera.far = 250; this.sun.shadow.bias = -.0003; this.scene.add(this.sun);
    const fill = new THREE.DirectionalLight(0xb9d9cb, .7); fill.position.set(70, 45, 55); this.scene.add(fill);
    this.world = new World(this.scene); this.effects = new Effects(this.scene); this.audio = new AudioSystem(this.profile.settings);
    this.player = new Player(this); this.player.avatar = makeTrooper(this.profile.skin, 0); this.scene.add(this.player.avatar); this.player.setSkin = index => { const pos=this.player.avatar.position.clone(),yaw=this.player.avatar.rotation.y,visible=this.player.avatar.visible;this.scene.remove(this.player.avatar);this.player.avatar=makeTrooper(index,this.player.team);this.scene.add(this.player.avatar);this.player.avatar.position.copy(pos);this.player.avatar.rotation.y=yaw;this.player.avatar.visible=visible; };
    this.bots = new Bots(this); this.vehicles = new Vehicles(this); this.combat = new Combat(this); this.rules = new Rules(this); this.network = new Network(this); this.xr = new XRSystem(this); this.ui = new UI(this);
    this.bots.create(5); this.bots.list.forEach(b => b.model.visible = true);
    this.player.avatar.position.copy(this.player.position); this.player.avatar.visible = false;
    this.camera.position.set(0, 38, 112); this.camera.lookAt(0, 0, 0);
    this.clock = new THREE.Clock(); this.renderer.setAnimationLoop(() => this.frame()); this.applySettings();
    window.addEventListener('beforeunload', () => this.network.disconnect());
    document.querySelector('#boot').classList.add('hidden'); document.querySelector('#menu').classList.remove('hidden');
  }
  loadProfile() {
    const p = defaultProfile();
    try {
      const data=JSON.parse(localStorage.getItem('banana-ops-profile-v1')||'null');
      if(data&&typeof data==='object') { Object.assign(p,data);p.settings={...defaultProfile().settings,...(data.settings||{})};p.skins=Array.isArray(data.skins)?[...new Set([0,...data.skins.filter(Number.isInteger)])]:[0];p.weapons=Array.isArray(data.weapons)?[...new Set([0,1,2,3,4,...data.weapons.filter(i=>Number.isInteger(i)&&i>=0&&i<WEAPONS.length)])]:[0,1,2,3,4];for(const k of ['xp','coins','kills','deaths','wins','matches','best'])p[k]=Math.max(0,Number(p[k])||0);p.name=String(p.name||'RECRUIT').slice(0,18);p.skin=p.skins.includes(p.skin)?p.skin:0;
      }
    } catch {}
    return p;
  }
  saveProfile() { try { localStorage.setItem('banana-ops-profile-v1',JSON.stringify(this.profile)); } catch {} this.ui?.updateProfile(); }
  applySettings() {
    if(!this.renderer)return;const quality=this.profile.settings.quality;
    this.renderer.shadowMap.enabled=quality!=='low';this.renderer.setPixelRatio(Math.min(devicePixelRatio||1,quality==='high'?1.8:quality==='low'?1:1.45));
    if(this.sun?.shadow?.mapSize) {const n=quality==='high'?2048:quality==='low'?512:1024;this.sun.shadow.mapSize.set(n,n);this.sun.shadow.needsUpdate=true;}
  }
  resize() { if(!this.renderer)return;this.renderer.setSize(innerWidth,innerHeight,false);this.camera.aspect=innerWidth/innerHeight;this.camera.updateProjectionMatrix(); }
  lockPointer(){if(this.xr.active)return;try{const promise=this.renderer.domElement.requestPointerLock();promise?.catch?.(()=>{});}catch{}}
  setMap(theme) {
    this.mapTheme=theme;const settings={island:{sky:0x99b4a2,fog:0x9ba998,density:.0027,sun:0xffebc4,exposure:1.2},night:{sky:0x18283d,fog:0x344c56,density:.0043,sun:0x9cb5e3,exposure:.85},fog:{sky:0xb0b6a1,fog:0xabb5a1,density:.007,sun:0xe5e1cf,exposure:1.05}}[theme]||{};
    this.scene.background.setHex(settings.sky);this.scene.fog.color.setHex(settings.fog);this.scene.fog.density=settings.density;this.sun.color.setHex(settings.sun);this.renderer.toneMappingExposure=settings.exposure;
    if(this.running)this.ui.toast(theme==='night'?'НОЧНОЙ ДОЗОР · ОСВЕЩЕНИЕ ОБНОВЛЕНО':theme==='fog'?'ТУМАННЫЙ ФРОНТ · ОСВЕЩЕНИЕ ОБНОВЛЕНО':'ДНЕВНОЙ ОСТРОВ · ОСВЕЩЕНИЕ ОБНОВЛЕНО');
  }
  start({mode='tdm',bots=8,team=0,network=false,noLock=false}={}) {
    this.networkMode=network;this.mode=mode;this.selectedMode=mode;this.running=true;this.paused=false;this.matchEnded=false;this.player.team=team;this.time=0;this.player.kills=0;this.player.deaths=0;this.vehicles.reset();this.player.spawn(this.world.spawns[team].clone().add(new THREE.Vector3((Math.random()-.5)*3,0,(Math.random()-.5)*4)));this.player.setSkin(this.profile.skin);
    this.world.flags.forEach(f=>f.group.visible=mode==='ctf');this.rules.reset(mode);this.combat.clear();
    this.bots.create(network?0:(mode==='sandbox'?Math.min(5,bots):bots));
    if(mode==='ffa')this.bots.list.forEach((b,i)=>b.team=i+1);
    if(mode==='infection') {this.player.team=0;this.bots.list.forEach((b,i)=>b.team=i===0?1:0);}
    this.player.avatar.position.copy(this.player.position);this.player.avatar.rotation.y=this.player.yaw;this.player.avatar.visible=false;
    this.ui.showGame();this.ui.update(0);this.audio.start();this.clock.getDelta();if(!network&&!noLock)this.lockPointer();
    this.ui.toast(`${MODES[mode].name} · ${MODES[mode].description}`);
    if(network) {document.querySelector('#pause-description').textContent=`Комната ${this.network.code} · сетевой бой продолжается, пока ты в меню.`;}
  }
  returnToMenu() {
    if(this.network.connected)this.network.disconnect();this.running=false;this.paused=false;this.matchEnded=false;this.player.vehicle=null;this.player.avatar.visible=false;this.bots.clear();this.combat.clear();this.vehicles.reset();this.world.flags.forEach(f=>{f.carrier=null;f.group.position.copy(f.home)});this.ui.showMenu();document.exitPointerLock?.();this.camera.position.set(0,38,112);this.camera.lookAt(0,0,0);
  }
  fire() { if(this.running&&!this.paused)this.combat.firePlayer(); }
  interact() {
    const p=this.player;
    if(p.vehicle) {this.vehicles.exit();this.ui.toast('Техника покинута');return;}
    const vehicle=this.vehicles.nearest();if(vehicle){this.vehicles.enter(vehicle);return;}
    const pickup=this.world.pickups.filter(o=>o.cooldown<=0&&p.position.distanceTo(o.group.position)<2.8).sort((a,b)=>p.position.distanceTo(a.group.position)-p.position.distanceTo(b.group.position))[0];
    if(!pickup){this.ui.toast('Подойди ближе к оружию, боеприпасам или технике');return;}
    pickup.cooldown=12;this.audio.pickup();
    if(pickup.type==='health'){if(p.hp>=100){pickup.cooldown=0;this.ui.toast('Здоровье уже полное');return;}p.hp=Math.min(100,p.hp+45);this.ui.toast('+45 ЗДОРОВЬЯ');}
    else if(pickup.type==='ammo'){for(let i=0;i<WEAPONS.length;i++)p.ammo[i].reserve=Math.min(WEAPONS[i].reserve*2,p.ammo[i].reserve+Math.ceil(WEAPONS[i].reserve*.35));this.ui.toast('БОЕЗАПАС ПОПОЛНЕН');}
    else if(pickup.type==='weapon'){p.temporaryWeapon=pickup.index;p.weaponIndex=pickup.index;p.ammo[pickup.index].reserve=Math.max(p.ammo[pickup.index].reserve,WEAPONS[pickup.index].reserve);p.switchWeapon(pickup.index);this.ui.toast(`${WEAPONS[pickup.index].name} · ПОДОБРАНО`);}
    else {if(!pickup.found){pickup.found=true;this.reward(200,100);this.ui.toast('СЕКРЕТ БАЗЫ · НАШЁЛ ЗОЛОТОЙ КОДЕКС');}else this.ui.toast('ЗОЛОТОЙ КОДЕКС НАЙДЕН');}
  }
  damagePlayer(amount,attacker) {
    if(this.player.hp<=0||this.player.invulnerable>0)return;this.player.hp=Math.max(0,this.player.hp-amount);this.audio.hurt();this.ui.damageFlash();this.xr.pulse(0,.12,80);this.xr.pulse(1,.12,80);
    if(this.player.hp===0){this.player.deaths++;this.profile.deaths++;this.player.deadTime=4;this.ui.toast(attacker?`${attacker.name||'Враг'} · ТЫ ВЫВЕДЕН ИЗ БОЯ`:'БОЕЦ ВЫВЕДЕН ИЗ СТРОЯ');}
  }
  respawn() {
    if(this.network.connected)return;const p=this.player;let point=this.world.spawns[p.team]||this.world.spawns[0];p.spawn(point.clone().add(new THREE.Vector3((Math.random()-.5)*5,0,(Math.random()-.5)*8)));
    if(this.mode==='infection'&&p.team===1){this.ui.toast('ЗАРАЖЁН · НАЖМИ Q/C И ПОДОЙДИ К БОЙЦУ');p.handsMode=true;}
  }
  onKill(attacker,victim) {
    this.ui.killfeed(attacker?.name||'СТОРОНА',victim.name);
    if(attacker===this.player){this.player.kills++;this.profile.kills++;this.reward(50,15);this.profile.best=Math.max(this.profile.best,this.player.kills);this.ui.toast('+50 XP · +15 ЖЕТОНОВ');}
    else if(attacker) attacker.kills=(attacker.kills||0)+1;
    this.rules.kill(attacker,victim);this.saveProfile();
  }
  reward(xp,coins) {this.profile.xp+=xp;this.profile.coins+=coins;this.saveProfile();}
  endMatch(win,reason) {
    if(this.matchEnded)return;this.matchEnded=true;this.profile.matches++;if(win){this.profile.wins++;this.reward(150,50)}else this.reward(60,15);this.saveProfile();this.ui.end(win,reason);this.audio.tone(win?620:150,.5,.14,'sine',win?950:65);if(win)this.audio.tone(780,.7,.12,'sine',1100,.17);
  }
  frame() {
    // moveBody subdivides displacement against every collider. Preserve game-time
    // progress on slower GPUs while keeping the integration step bounded.
    const dt=Math.min(.1,this.clock.getDelta()||.016);this.time+=dt;this.world.update(dt,this.time);
    if (this.xr.active) this.xr.captureTracking();
    if(this.running&&!this.paused&&!this.matchEnded){
      this.player.update(dt);this.bots.update(dt);this.vehicles.update(dt);this.combat.update(dt);this.rules.update(dt);this.network.update(dt);this.xr.update(dt);
      this.player.avatar.position.copy(this.player.position);this.player.avatar.rotation.y=this.player.yaw;this.player.avatar.visible=this.player.thirdPerson&&this.player.hp>0&&!this.xr.active;this.player.avatar.userData.gun.visible=!this.player.handsMode;
      this.ui.update(dt);this.audio.update(!!this.player.vehicle,this.player.vehicle?.speed||0,true);
    }else if(this.running&&this.paused){this.audio.update(false,0,false);}
    else {
      this.bots.list.forEach((b,i)=>{b.model.visible=true;b.model.position.set(Math.sin(this.time*.11+i*1.9)*((i%3)*1.4+2),.5,Math.cos(this.time*.1+i*1.7)*((i%4)*1.5+2));b.model.rotation.y=this.time*.06+i;});this.audio.update(false,0,false);
      const t=this.time*.045;this.camera.position.lerp(new THREE.Vector3(Math.sin(t)*38,31+Math.sin(t*.53)*5,108+Math.cos(t)*24),.008);this.camera.lookAt(0,3,0);
    }
    this.effects.update(dt);this.renderer.render(this.scene,this.camera);
    if(!this.running&&document.querySelector('#boot').classList.contains('hidden')){const start=performance.now();if(start-this.lastProfileSave>10000){this.lastProfileSave=start;this.saveProfile();}}
  }
}

try {
  const game=new Game();window.bananaOps=game;
} catch(error) {
  console.error(error);document.querySelector('#boot').innerHTML=`<div class="error-box"><h2>BANANA OPS · НЕ УДАЛОСЬ ЗАПУСТИТЬ</h2><p>${String(error.message||error)}</p><p style="margin-top:15px">Проверь WebGL 2, драйвер видеокарты и браузер. Если это сетевой VR, открой игру через HTTPS; для проверки на этом ПК — <code>http://localhost:3000</code>.</p></div>`;
}
