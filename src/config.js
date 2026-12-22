export const VERSION = '0.1 · PLAYABLE PROTOTYPE';
export const WEAPONS = [
  { id: 'carbine', name: 'AR-7 «Шершень»', type: 'Штурмовая винтовка', damage: 24, interval: .115, magazine: 30, reserve: 180, reload: 1.8, spread: .013, recoil: .019, range: 140, color: 0xd9ba65, sound: 'rifle', unlock: 0, pellets: 1 },
  { id: 'pistol', name: 'P-12 «Оса»', type: 'Пистолет', damage: 32, interval: .26, magazine: 12, reserve: 96, reload: 1.2, spread: .016, recoil: .028, range: 65, color: 0xb8c6b0, sound: 'pistol', unlock: 0, pellets: 1 },
  { id: 'shotgun', name: 'SG-8 «Гром»', type: 'Дробовик', damage: 13, interval: .82, magazine: 8, reserve: 48, reload: 2.4, spread: .09, recoil: .065, range: 38, color: 0xb06d43, sound: 'shotgun', unlock: 0, pellets: 8 },
  { id: 'sniper', name: 'SR-5 «Сокол»', type: 'Снайперская винтовка', damage: 90, interval: 1.2, magazine: 5, reserve: 30, reload: 2.6, spread: .002, recoil: .085, range: 260, color: 0x91a17b, sound: 'sniper', unlock: 0, pellets: 1 },
  { id: 'smg', name: 'SM-32 «Шмель»', type: 'Пистолет-пулемёт', damage: 16, interval: .068, magazine: 32, reserve: 224, reload: 1.5, spread: .032, recoil: .013, range: 70, color: 0xc4ab63, sound: 'smg', unlock: 0, pellets: 1 },
  { id: 'lmg', name: 'MG-80 «Бизон»', type: 'Пулемёт', damage: 28, interval: .095, magazine: 80, reserve: 240, reload: 3.8, spread: .028, recoil: .025, range: 150, color: 0x6c8173, sound: 'rifle', unlock: 2, cost: 150, pellets: 1 },
  { id: 'rocket', name: 'RPG «Комета»', type: 'Гранатомёт', damage: 110, interval: 1.1, magazine: 1, reserve: 8, reload: 2.8, spread: .009, recoil: .08, range: 180, color: 0xa6a769, sound: 'rocket', unlock: 3, cost: 250, pellets: 1, explosive: true },
  { id: 'plasma', name: 'PX-40 «Аврора»', type: 'Плазменная винтовка', damage: 34, interval: .17, magazine: 24, reserve: 144, reload: 2.1, spread: .012, recoil: .018, range: 130, color: 0x5bdaca, sound: 'plasma', unlock: 4, cost: 350, pellets: 1 },
  { id: 'rail', name: 'RX-3 «Импульс»', type: 'Рельсовая пушка', damage: 145, interval: 1.8, magazine: 3, reserve: 18, reload: 3.2, spread: .001, recoil: .1, range: 300, color: 0xa491d9, sound: 'plasma', unlock: 5, cost: 500, pellets: 1 }
];
export const MODES = {
  tdm: { name: 'КОМАНДНЫЙ БОЙ', en: 'TEAM DEATHMATCH', description: 'Две команды. Укрытия, фланги и 30 устранений до победы.', target: 30, duration: 300, teams: true, icon: '↗' },
  ffa: { name: 'КАЖДЫЙ ЗА СЕБЯ', en: 'FREE FOR ALL', description: 'Никаких союзников. Первым набери 20 устранений.', target: 20, duration: 300, teams: false, icon: '◎' },
  ctf: { name: 'ЗАХВАТ ФЛАГА', en: 'CAPTURE THE FLAG', description: 'Принеси вражеский флаг на свою базу. Три захвата решают всё.', target: 3, duration: 420, teams: true, icon: '⚑' },
  hill: { name: 'ВЫСОТА', en: 'KING OF THE HILL', description: 'Удерживай отмеченную площадку и набери 90 очков.', target: 90, duration: 360, teams: true, icon: '△' },
  sandbox: { name: 'ПЕСОЧНИЦА', en: 'SANDBOX', description: 'Исследуй остров, испытывай весь арсенал и управляй техникой.', target: 0, duration: 0, teams: false, icon: '◇' },
  infection: { name: 'ЗАРАЖЕНИЕ', en: 'INFECTION', description: 'Заражённые атакуют вблизи. Выживи три минуты или зарази всех.', target: 0, duration: 180, teams: true, icon: '☣' },
  military: { name: 'БОЛЬШАЯ ОПЕРАЦИЯ', en: 'MILITARY BATTLE', description: 'Захватывай три сектора. Контроль территории приносит очки.', target: 150, duration: 480, teams: true, icon: '✦' }
};
export const SKINS = [
  { name: 'Песчаная буря', body: 0xf3c83f, suit: 0x6b7961, helmet: 0x657154, cost: 0 },
  { name: 'Ночной дозор', body: 0xe6bd36, suit: 0x333e4d, helmet: 0x303947, cost: 120 },
  { name: 'Лесной разведчик', body: 0xf8d652, suit: 0x385d4d, helmet: 0x3b5c40, cost: 180 },
  { name: 'Полярный отряд', body: 0xffdf77, suit: 0xbdccc8, helmet: 0xc7d3cc, cost: 250 }
];
export const VEHICLE_TYPES = {
  jeep: { name: 'Джип SCOUT', speed: 25, turn: 1.8, hp: 240, color: 0x738366, size: [2.3, 1.4, 4], gun: 0 },
  tank: { name: 'Танк BULL', speed: 13, turn: .8, hp: 700, color: 0x78816a, size: [3.8, 1.8, 5.4], gun: 6 },
  apc: { name: 'БТР RHINO', speed: 19, turn: 1.1, hp: 480, color: 0x8a906f, size: [3.1, 2, 5.6], gun: 5 },
  truck: { name: 'Грузовик MULE', speed: 20, turn: 1, hp: 340, color: 0x9e9976, size: [2.8, 2.6, 6.2], gun: 0 },
  heli: { name: 'Вертолёт WASP', speed: 26, turn: 1.4, hp: 320, color: 0x667d6f, size: [2.4, 2, 5.4], flying: true, gun: 5 },
  plane: { name: 'Самолёт SWIFT', speed: 44, turn: .9, hp: 270, color: 0xbac4b7, size: [7, 1.6, 6], flying: true, gun: 5 },
  turret: { name: 'Турель SENTINEL', speed: 0, turn: 2, hp: 300, color: 0x727d69, size: [1.5, 1.6, 1.5], gun: 5 }
};
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const levelForXP = xp => Math.floor(Math.sqrt(Math.max(0, xp) / 150)) + 1;
export const defaultProfile = () => ({ name: 'RECRUIT', xp: 0, coins: 0, kills: 0, deaths: 0, wins: 0, matches: 0, best: 0, skin: 0, skins: [0], weapons: [0, 1, 2, 3, 4], settings: { volume: .5, music: .25, sensitivity: 1, quality: 'medium', vrMove: false, snap: true } });
