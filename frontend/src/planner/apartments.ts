import { addDimension, addItem, addOpening, addRoom, closestWall, createFloor, type Room } from './model.ts';
import { piece } from './room-furnishings.ts';

const oak = '#cf9966', teak = '#a36b49', sage = '#749e89', clay = '#cf795a';
const ivory = '#f0e6ce', white = '#e1eeeb', blue = '#759aad', brass = '#e5b258';
const plant = (x: number, y: number, size = 520) => piece('floor_plant', 'Monstera', x,y,size,size,'#477d56');
const rug = (x: number,y: number,w: number,d: number,color: string) =>
  piece('circular_rug','Flatweave rug',x,y,w,d,color,0,'linen');

// Room corners and openings use wall centrelines in mm. Each furnishing is
// positioned from its own room origin, so the same suite can move as a unit.
export function bhkFloor(count: 1 | 2 | 3, style: 'classic' | 'coastal' | 'japandi' = 'classic') {
  const coastal = style === 'coastal';
  const japandi = style === 'japandi';
  const outdoor = coastal || japandi;
  const west = coastal || (japandi && count === 1);
  const projection = coastal ? 2100 : japandi ? 1800 : 0;
  const origin = west ? projection : 0;
  const woods = coastal ? '#dfb986' : '#906341';
  const upholstery = coastal ? '#478d9e' : '#909769';
  let floor = createFloor();
  const width = count === 1 ? 8400 : count * 4000 + 2200;
  const depth = count === 1 ? 8200 : 10300;
  const openings: Array<{
    x: number; y: number; span: number; type: 'door' | 'window' | 'passage';
    into?: 'north' | 'south' | 'east' | 'west';
  }> = [];
  function room(name: string, x: number, y: number, w: number, d: number,
    texture: Room['texture'], color: string, labelX: number, labelY: number,
    pieces: ReturnType<typeof piece>[]) {
    x += origin;
    if (outdoor && name !== 'Balcony') {
      if (texture === 'oak' || texture === 'parquet') {
        texture = coastal ? 'oak' : 'parquet';
        color = coastal ? '#f1e1c6' : '#dab78e';
      } else {
        texture = coastal ? 'tile' : 'stone';
        color = coastal ? '#bad9dc' : '#d3cbbb';
      }
      pieces = pieces.map(item => {
        if (item.type.includes('rug')) return {...item, color:coastal ? '#94c3cc' : '#e5d7bb', texture:coastal ? 'stripe' : 'linen'};
        if (item.type.includes('bed')) return {...item, color:coastal ? '#4f91a8' : '#9b846e'};
        if (item.color === teak || item.color === oak) return {...item,color:item.color === oak ? woods : coastal ? '#b8895e' : '#714b36'};
        return item;
      });
    }
    floor = addRoom(floor, {name, color, texture, labelX:x+labelX, labelY:y+labelY,
      points:[{x,y},{x:x+w,y},{x:x+w,y:y+d},{x,y:y+d}]});
    for (const item of pieces) floor = addItem(floor, {...item, x:x+item.x, y:y+item.y});
  }
  function door(x: number,y: number,into: 'north'|'south'|'east'|'west',span=900) {
    openings.push({x,y,span,into,type:'door'});
  }
  function windowAt(x: number,y: number,span: number) { openings.push({x,y,span,type:'window'}); }
  function passage(x: number,y: number,span: number) { openings.push({x,y,span,type:'passage'}); }

  function bedroom(x: number, primary: boolean) {
    room(primary ? 'Main bedroom' : 'Bedroom 2',x,0,4000,3900,'oak',
      primary ? '#efd3ad' : '#e6c59f',2310,2850,[
        rug(1050,800,2650,1850,primary ? '#d79674' : '#91ac99'),
        piece('bed',primary ? 'Queen bed' : 'Double bed',1550,120,primary ? 1600 : 1450,2050,primary ? blue : clay),
        piece('nightstand','Bedside table',1040,150,420,420,oak),
        piece('nightstand','Bedside table',3240,150,420,420,oak),
        piece('wardrobe','Sliding wardrobe',100,820,600,1800,teak,270),
        piece('dresser','Low dresser',1720,3370,1550,420,oak,180),
        ...(!primary ? [plant(3360,2610,460)] : []),
      ]);
    door(x+760,3900,'north');
    windowAt(x+860,0,1220);
  }

  function bath(name: string,x: number,y: number,d: number,entry: number) {
    room(name,x,y,2200,d,'tile',name==='En-suite' ? '#a7cbc5' : '#bfdbdb',1170,1300,[
      piece('shower','Glass shower',1110,100,990,1040,'#b4d7d6'),
      piece('sink','Vanity',130,100,820,520,oak),
      piece('toilet','Toilet',1420,d-830,680,410,white,90),
    ]);
    door(x,y+entry,'east',820);
    windowAt(x+2200,y+1450,500);
  }

  function kitchen(x: number,y: number,w: number,d: number) {
    // The single-bedroom plan reverses the run to keep its window on the facade.
    const reverse = count===1 && !japandi;
    const top = reverse ? d-720 : 100;
    const turn = reverse ? 180 : 0;
    room('Kitchen',x,y,w,d,'check','#e0deca',w/2,d/2,[
      piece('fridge','Refrigerator',140,reverse ? d-750 : 100,650,650,'#9ebdaf',turn),
      piece('counter','Landing counter',790,top,520,620,ivory,turn),
      piece('sink','Kitchen sink',1310,top,800,620,white,turn),
      piece('counter','Prep counter',2110,top,900,620,ivory,turn),
      piece('stove','Oven & hob',3010,top,600,620,'#729285',turn),
      piece('counter','Serving counter',3610,top,w-3710,620,ivory,turn),
      ...(coastal && count>1 ? [piece('island','Oak prep island',(w-1880)/2,1890,1880,820,oak)] : coastal ? [] : reverse ? [piece('wardrobe','Pantry',120,100,1050,530,sage)] : [
        piece('counter','Prep counter',japandi && count>1 ? 2190 : 220, d-700,1820,600,oak,180),
        piece('wardrobe','Pantry',japandi && count>1 ? 1590 : 2040,d-700,600,600,sage,180),
      ]),
    ]);
    if (count===1 && japandi) {
      passage(3410,2600,1350);
      windowAt(1710,0,1560);
    } else if (reverse) {
      passage(coastal ? 2250 : 3380,y,coastal ? 3880 : 1340);
      windowAt(1710,depth,1500);
    } else {
      passage(japandi ? x+w : x,y+1440,1300);
      windowAt(japandi ? 0 : width,y+1810,1520);
    }
  }

  function utility(x: number,y: number,w: number,d: number) {
    room('Utility',x,y,w,d,'stone','#dad6c8',w/2,600,[
      piece('washing_machine','Washing machine',w-750,d-750,650,650,white,180),
      piece('sink','Laundry sink',w-1410,d-700,660,600,white,180),
      piece('counter','Laundry worktop',110,d-700,w-1520,600,oak,180),
    ]);
    windowAt(x+w/2,depth,1150);
  }

  function balcony(y: number, length: number, access: number) {
    const w = projection;
    const x = west ? -w : width;
    room('Balcony',x,y,w,length,coastal ? 'tile' : 'oak',coastal ? '#cbdad0' : '#c49667',
      w/2,access+630,coastal ? [
        piece('armchair','Outdoor lounge chair',170,170,740,790,'#457f8c'),
        piece('armchair','Outdoor lounge chair',1160,170,740,790,'#faf0da'),
        piece('coffee_table','Round bistro table',760,1070,540,540,teak),
        plant(120,length-880,720), plant(870,length-620,470),
        piece('bench','Garden bench',1510,length-1540,460,1260,oak,90),
      ] : [
        piece('bench','Cedar bench',190,140,1420,530,woods),
        piece('coffee_table','Round tea table',620,880,520,520,teak),
        plant(150,length-970,780),plant(1040,length-560,430),
        piece('floor_lamp','Lantern',1150,length-1180,340,340,brass),
      ]);
    door(west ? 0 : width,y+access,west ? 'west' : 'east');
    windowAt(west ? 0 : width,y+870,1170);
  }

  if (count===1) {
    bedroom(4400,true);
    if (outdoor) {
      const y = japandi ? 2600 : 0;
      room('Living / dining',0,y,4400,5600,'oak',ivory,2650,3120,[
        rug(1010,320,2790,2120,ivory),
        piece('sofa','Three-seat sofa',japandi ? 1030 : 1260,210,2200,900,upholstery),
        piece('coffee_table',coastal ? 'Round coffee table' : 'Tea table',coastal ? 1900 : 1670,1510,coastal ? 800 : 1300,coastal ? 800 : 580,teak),
        piece('tv_console','Media cabinet',1400,2600,1860,390,teak,180),
        plant(140,160,japandi ? 520 : 670),
        piece('floor_lamp','Reading lamp',japandi ? 380 : 3640,japandi ? 820 : 300,410,410,brass),
        piece('dining_table','Table for four',1320,3710,1580,1180,oak),
        piece('dresser','Sideboard',100,3630,420,1410,teak,270),
      ]);
      windowAt(2260,japandi ? depth : 0,1920);
      balcony(y,5600,2310);
    } else {
      room('Living / dining',0,0,4400,5600,'parquet','#ebcaa4',2250,3130,[
        rug(590,480,2720,2340,'#d99b76'),
        piece('sofa','Three-seat sofa',270,610,900,2180,sage,270),
        piece('coffee_table','Coffee table',1590,1110,620,1180,teak,270),
        piece('tv_console','Media unit',3840,830,450,1670,teak,90),
        piece('floor_lamp','Reading lamp',390,120,400,400,brass),
        plant(3450,130),
        piece('dining_table','Table for four',1140,3620,1580,1240,oak),
        piece('dresser','Sideboard',100,3600,370,1450,teak,270),
      ]);
      windowAt(2170,0,2250);
      windowAt(0,4210,1400);
    }
    room('Entry',4400,3900,1800,4300,'stone','#e4d6bd',890,2230,[
      piece('bench','Shoe bench',100,1980,370,1020,oak,270),
    ]);
    passage(4400,4760,1270);
    door(5350,8200,'north',1000);
    bath('Bath',6200,3900,2600,1430);
    utility(6200,6500,2200,1700);
    passage(6200,7100,870);
    kitchen(0,japandi ? 0 : 5600,4400,2600);
  } else {
    const end = count*4000;
    bedroom(0,false);
    bedroom(end-4000,true);
    if (count===3) {
      room('Bedroom 3',4000,0,4000,3900,'oak','#edd8b3',2180,2430,[
        rug(1270,1080,1770,1640,'#e4af61'),
        piece('single_bed','Single bed',140,180,1050,2100,sage),
        piece('nightstand','Bedside table',1270,180,450,420,oak),
        piece('desk','Study desk',2120,100,1550,720,teak),
        piece('office_chair','Task chair',2610,940,560,560,blue,180),
        piece('shelf','Bookcase',3520,1810,360,920,oak,90),
        piece('wardrobe','Sliding wardrobe',150,3190,1900,600,oak,180),
      ]);
      door(7110,3900,'north');
      windowAt(6900,0,1700);
    }
    bath('En-suite',end,0,3000,1720);
    bath('Bath',end,3000,2400,1570);
    room('Hall',0,3900,end,1500,'oak','#efdabc',end/2,750,[
      rug(1320,380,end-2500,740,count===2 ? '#a7b9a3' : '#dfa378'),
      piece('dresser','Linen cabinet',100,220,370,1040,teak,270),
    ]);
    windowAt(0,4650,750);
    if (outdoor) {
      const livingX = japandi ? width-6000 : 0;
      const mirror = japandi;
      const left = (x: number,w: number) => mirror ? 6000-x-w : x;
      const hallEntry = japandi ? livingX+2420 : 3640;
      passage(hallEntry,5400,1350);
      room(count===2 ? 'Living / dining' : 'Living room',livingX,5400,6000,4900,'oak',ivory,
        left(3100,0),3030,[
          rug(left(200,2650),850,2650,2960,ivory),
          piece('sofa','Three-seat sofa',left(510,2200),260,2200,920,upholstery),
          piece('coffee_table',coastal ? 'Round coffee table' : 'Coffee table',
            left(coastal ? 1320 : 1070,coastal ? 820 : 1330),1630,coastal ? 820 : 1330,coastal ? 820 : 600,teak),
          piece('armchair','Lounge chair',left(290,820),3250,820,840,coastal ? '#dda35e' : '#b76d4c',180),
          piece('tv_console','Media cabinet',left(1030,1780),4350,1780,430,teak,180),
          plant(left(130,490),4160,490),
          ...(count===2 ? [
            piece('dining_table','Table for four',left(4080,1450),2310,1450,1220,oak),
            piece('dresser','Sideboard',left(4430,1350),120,1350,470,teak),
          ] : [
            piece('desk','Writing desk',left(4490,1330),140,1330,680,oak),
            piece('office_chair','Desk chair',left(4880,530),940,530,540,upholstery,180),
            plant(left(5010,590),3490,590),
          ]),
          piece('bench','Entry bench',left(4540,1250),4350,1250,420,oak,180),
        ]);
      door(livingX+left(3500,0),depth,'north',1000);
      balcony(5400,4900,2210);
    } else {
      passage(3650,5400,1460);
      room(count===2 ? 'Living / dining' : 'Living room',0,5400,6000,4900,
        'parquet','#edcda5',count===2 ? 3290 : 3430,2140,[
          rug(480,1010,2280,2950,count===2 ? '#d59a76' : '#9cb5a2'),
          piece('sofa','Three-seat sofa',800,490,2220,920,count===2 ? sage : blue),
          piece('coffee_table','Coffee table',1220,1840,1240,610,teak),
          piece('tv_console','Media unit',820,4350,1870,430,teak,180),
          piece('armchair','Club chair',150,2470,850,880,brass,270),
          plant(140,140), plant(190,4120,540),
          ...(count===2 ? [
            piece('dining_table','Table for four',4030,2320,1440,1240,oak),
            piece('dresser','Sideboard',4420,100,1320,420,teak),
          ] : [
            piece('armchair','Reading chair',4670,720,870,870,clay,90),
            piece('shelf','Bookcase',4370,100,1480,350,oak),
            piece('floor_lamp','Reading lamp',4150,860,420,420,brass),
          ]),
          piece('bench','Entry bench',4600,4370,1140,420,oak,180),
        ]);
      door(3640,depth,'north',1000);
      windowAt(0,7110,2090);
    }
    if (count===3) {
      const diningX = japandi ? 4200 : 6000;
      room('Dining room',diningX,5400,japandi ? 4000 : 3600,4900,'oak','#edd2a9',1800,1210,[
        rug(450,1450,2700,2430,'#cf8d70'),
        piece('dining_table','Table for six',800,1960,2000,1330,teak),
        piece('dresser','Serving sideboard',360,130,1680,450,oak),
        plant(2780,4090,580),
      ]);
      passage(japandi ? 8200 : 6000,7960,coastal ? 3980 : 2600);
      passage(diningX+2760,5400,1080);
      windowAt(diningX+1760,depth,1900);
    }
    const start = japandi ? 0 : count===2 ? 6000 : 9600;
    const kitchenWidth = japandi ? 4200 : width-start;
    kitchen(start,5400,kitchenWidth,3100);
    utility(start,8500,kitchenWidth,1800);
    if (coastal) passage(start+kitchenWidth/2,8500,kitchenWidth-420);
    else passage(start+(japandi ? 1060 : 3330),8500,1040);
  }

  // Install openings after all wall junctions are split. Resolve swing from
  // the final segment direction, independent of room creation order.
  for (const {x,y,span,type,into} of openings) {
    const match = closestWall({x:x+origin,y},floor,2);
    if (!match) throw new Error('Missing apartment wall at '+x+', '+y);
    const {wall,offset} = match;
    const normal = wall.x2>wall.x1 ? 'south' : wall.x2<wall.x1 ? 'north' : wall.y2>wall.y1 ? 'west' : 'east';
    floor = addOpening(floor,{wallId:wall.id,offset,type,width:span,swing:into===normal ? 'inward':'outward'});
  }
  if (outdoor) {
    // The three exposed edges are low parapets. Keep the shared facade full height.
    floor.walls = floor.walls.map(wall => {
      const exposed = west ? Math.min(wall.x1,wall.x2) < origin : Math.max(wall.x1,wall.x2) > width;
      return exposed ? {...wall, height:1100, color:coastal ? '#568a91' : '#816442'} : wall;
    });
  }
  floor = addDimension(floor,{x1:0,y1:0,x2:width+projection,y2:0,offset:-440});
  return addDimension(floor,{x1:0,y1:0,x2:0,y2:depth,offset:440});
}
