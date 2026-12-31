import type { Item } from './model.ts';

type Piece = Pick<Item, 'type' | 'name' | 'x' | 'y' | 'width' | 'depth' | 'color' | 'rotation' | 'texture'>;

// Specify the occupied rectangle in plan millimetres. The editor rotates around
// the centre, so a quarter turn needs a different unrotated origin.
export function piece(type: string, name: string, left: number, top: number, w: number, d: number,
  color: string, rotation: 0 | 90 | 180 | 270 = 0, texture?: Item['texture']): Piece {
  const [width, depth] = rotation % 180 ? [d, w] : [w, d];
  return { type, name, x: left + (w - width) / 2, y: top + (d - depth) / 2, width, depth, rotation, color, texture };
}

const walnut = '#a06c4c', oak = '#d3a16b', moss = '#6d9985', blue = '#7298ac';
const clay = '#d8805f', honey = '#e8b257', porcelain = '#e5efeb', cream = '#f3e5c9';
const plant = (x: number, y: number, size = 550) => piece('floor_plant','Monstera',x,y,size,size,'#498161');
const lamp = (x: number, y: number) => piece('floor_lamp','Reading lamp',x,y,400,400,honey);
const rug = (name: string, x: number, y: number, w: number, d: number, color: string) =>
  piece('circular_rug',name,x,y,w,d,color,0,'linen');
const night = (x: number, y: number) => piece('nightstand','Oak bedside table',x,y,450,430,oak);
const fridge = (x: number, y: number, turn: 0 | 90 | 270) => piece('fridge','Refrigerator',x,y,650,650,'#a9c4b9',turn);
const compactRun = (x: number, y: number, depth: number, turn: 0 | 180) =>
  piece('counter','Kitchen run with sink and hob',x,y,620,depth,porcelain,turn);
const dining = (x: number, y: number, w: number) => piece('dining_table','Table for four',x,y,w,1250,oak);

export const ROOM_FURNISHINGS: Record<string, Piece[]> = {
  living: [
    rug('Geometric wool rug',1050,600,3200,2450,'#da9370'),
    piece('sofa','Three-seat sofa',1440,300,2350,940,moss),
    piece('coffee_table','Walnut coffee table',1940,1660,1250,600,walnut),
    piece('armchair','Reading chair',250,1500,900,880,honey,270),
    piece('armchair','Club chair',4010,1500,840,880,blue,90),
    piece('tv_console','Media cabinet',1680,3650,1900,450,walnut,180),
    piece('shelf','Library',120,400,330,950,oak,270),
    lamp(645,630), plant(4320,130,650),
  ],
  bedroom: [
    rug('Woven bed rug',1050,900,2900,1800,'#d39377'),
    piece('bed','King bed',1600,110,1800,2100,blue),
    night(1060,150), night(3490,150),
    piece('wardrobe','Sliding wardrobe',100,150,600,2200,oak,270),
    piece('dresser','Low dresser',1850,3380,1550,420,walnut,180),
    plant(3630,3070,560),
  ],
  kids: [
    rug('Round play rug',1090,1020,1510,1510,'#e7ae59'),
    piece('single_bed','Single bed',120,120,1000,2050,'#719db2'),
    night(1200,130),
    piece('desk','Study desk',2250,110,1250,620,oak),
    piece('office_chair','Study chair',2610,800,500,500,clay,180),
    piece('toy_cabinet','Low toy storage',3380,1550,320,1250,moss,90),
    piece('wardrobe','Wardrobe',120,2790,1250,600,oak,180),
  ],
  kitchen: [
    fridge(100,100,0),
    piece('counter','Landing counter',750,100,700,620,cream),
    piece('sink','Window sink',1450,100,850,620,porcelain),
    piece('counter','Prep counter',2300,100,1100,620,cream),
    piece('stove','Oven & hob',3400,100,650,620,'#839c93'),
    piece('counter','Serving counter',4050,100,650,620,cream),
    piece('island','Oak prep island',1300,2000,2200,1000,oak),
    piece('stool','Counter stool',1760,3020,420,420,clay,180),
    piece('stool','Counter stool',2620,3020,420,420,clay,180),
    plant(4100,3170,510),
  ],
  bathroom: [
    piece('tub','Soaking bath',100,100,1700,760,porcelain),
    piece('shower','Walk-in shower',1890,100,1000,1100,'#bbd8d5'),
    piece('sink','Oak vanity',100,1360,520,1200,oak,270),
    piece('toilet','Toilet',2210,1890,680,400,porcelain,90),
    rug('Bath mat',700,1110,500,640,cream),
  ],
  dining: [
    rug('Flatweave rug',780,900,2960,2060,'#99b1a0'),
    dining(1370,1530,1750),
    piece('dresser','Walnut sideboard',1240,100,2000,450,walnut),
    plant(140,150,630), plant(3700,170,530),
    piece('shelf','Crockery display',3990,880,360,1350,oak,90),
  ],
  hallway: [
    rug('Woven runner',800,660,850,2260,'#c98266'),
    piece('wardrobe','Coat cupboard',100,160,600,1540,moss,270),
    piece('bench','Shoe bench',100,1830,430,1180,oak,270),
    piece('dresser','Key console',1910,1300,290,1100,walnut,90),
    plant(1670,190,480),
  ],
  office: [
    rug('Desk rug',300,490,2280,1570,'#89aaa6'),
    piece('desk','Writing desk',560,160,1700,760,walnut),
    piece('office_chair','Task chair',1090,1020,630,640,blue,180),
    piece('shelf','Bookcase',3310,230,380,1650,oak,90),
    piece('armchair','Reading chair',2680,2380,880,850,clay,180),
    lamp(2140,2730), plant(2620,120,520),
  ],
  public: [
    rug('Geometric lounge rug',1050,1060,3400,2550,'#d6ad79'),
    piece('sofa','Waiting sofa',1530,600,2400,900,blue),
    piece('coffee_table','Low table',2080,1960,1300,620,walnut),
    piece('armchair','Lounge chair',1180,2770,850,850,moss,180),
    piece('armchair','Lounge chair',3400,2770,850,850,moss,180),
    piece('desk','Reception desk',5560,1550,800,1950,oak,270),
    piece('office_chair','Reception chair',6470,2170,620,620,clay,90),
    plant(290,220,800), plant(4540,160,630),
    piece('shelf','Library',130,1460,360,1820,walnut,270),
  ],
  decor: [
    rug('Round wool rug',1010,580,2180,2180,'#d78968'),
    piece('armchair','Wingback chair',730,790,870,920,moss),
    piece('armchair','Wingback chair',2600,790,870,920,blue),
    piece('coffee_table','Round tea table',1720,1910,740,740,walnut),
    piece('shelf','Record library',1300,100,1600,340,oak),
    plant(120,110), plant(3400,2610,610), lamp(3590,540),
  ],
  studio: [
    rug('Sleep zone rug',360,850,2270,1680,'#cb8970'),
    rug('Sitting area rug',430,3280,2400,2090,'#b7bd92'),
    piece('bed','Double bed',760,110,1450,2050,blue),
    night(240,160), night(2280,160),
    piece('shelf','Library divider',100,2960,2490,320,oak,180),
    piece('wardrobe','Sliding wardrobe',4320,100,600,1960,moss,90),
    piece('desk','Window desk',2830,100,1250,600,oak),
    piece('office_chair','Desk chair',3180,810,520,530,clay,180),
    piece('sofa','Two-seat sofa',580,3380,1900,850,moss),
    piece('coffee_table','Round coffee table',1180,4650,700,700,walnut),
    plant(120,4700,550),
    piece('island','Window breakfast bar',3000,4900,1700,500,oak,180),
    piece('stool','Counter stool',3290,4460,420,420,clay),
    piece('stool','Counter stool',4000,4460,420,420,clay),
    piece('shower','Shower',5080,90,1000,1060,'#b7d6d5'),
    piece('toilet','Toilet',6480,90,400,680,porcelain),
    piece('sink','Vanity',6680,1390,530,960,oak,90),
    fridge(6570,2690,90), compactRun(6600,3340,2050,180),
  ],
  apartment: [
    rug('Lounge rug',1370,640,2840,2650,'#dfb28a'),
    rug('Bedroom rug',5450,890,2720,1820,'#d59171'),
    plant(3600,110,700), plant(120,5070,900),
    piece('sofa','Sofa',1840,900,2050,900,moss),
    piece('coffee_table','Coffee table',2210,2230,1300,600,walnut),
    dining(1320,4140,1750),
    fridge(100,100,270), compactRun(100,750,2810,0),
    piece('wardrobe','Sliding wardrobe',4600,110,600,1940,oak,270),
    piece('bed','Double bed',6070,260,1550,2120,blue),
    night(5510,290), night(7740,290),
    piece('shower','Shower',7310,3750,990,1250,'#bad7d4'),
    piece('sink','Vanity',7240,5580,880,520,oak,180),
    piece('toilet','Toilet',6530,5420,410,680,porcelain,180),
  ],
};
