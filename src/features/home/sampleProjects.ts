
import { createId, createLayer, type DesignLayer, type LayerKind } from '../../domain/design/document';
import { insertComponentInstance } from '../../domain/design/components';
import { createProject, ensureComposition, type Project } from '../../domain/project/project';
import type { AnimatableProperty, Interpolation, MotionEffects } from '../../domain/motion/composition';

export type SampleKind = 'brand' | 'components' | 'motion';
export const SAMPLE_DETAILS: { kind: SampleKind; name: string; category: string; description: string; tone: string }[] = [
  { kind: 'brand', name: 'Forma — Brand Identity', category: 'BRAND DESIGN', description: 'A complete visual identity with campaign layouts, color system and typography.', tone: '#F0EDE5' },
  { kind: 'components', name: 'Sora — UI Components', category: 'DESIGN SYSTEM', description: 'A reusable interface kit with components, instances, product UI and responsive screens.', tone: '#E8EEF8' },
  { kind: 'motion', name: 'Kinetic — Motion Study', category: 'MOTION DESIGN', description: 'A three-scene animated identity with keyframes, easing and layer effects.', tone: '#201C39' },
];

type Builder = {
  project: Project; pageId: string; frames: DesignLayer[];
  frame: (name: string, x: number, y: number, w: number, h: number, bg: string) => DesignLayer;
  layer: (type: LayerKind, name: string, parent: DesignLayer, x: number, y: number, w: number, h: number, extras?: Partial<DesignLayer>) => DesignLayer;
  text: (name: string, parent: DesignLayer, content: string, x: number, y: number, w: number, h: number, size: number, color: string, weight?: string, extras?: Partial<DesignLayer>) => DesignLayer;
  box: (name: string, parent: DesignLayer, x: number, y: number, w: number, h: number, color: string, radius?: number, extras?: Partial<DesignLayer>) => DesignLayer;
  circle: (name: string, parent: DesignLayer, x: number, y: number, diameter: number, color: string, extras?: Partial<DesignLayer>) => DesignLayer;
  build: () => Project;
};

function builder(name: string): Builder {
  const project = createProject(name);
  const pageId = project.design.pages[0].id;
  const layers: DesignLayer[] = [];
  const frames: DesignLayer[] = [];
  const layer = (type: LayerKind, name: string, parent: DesignLayer, x: number, y: number, width: number, height: number, extras: Partial<DesignLayer> = {}) => {
    const l: DesignLayer = { ...createLayer(type, layers.length + 1, parent.id), id: createId('layer'), pageId, name, parentId: parent.id,
      x, y, width, height, strokeWidth: 0, fill: '#FFFFFF', ...extras };
    layers.push(l);
    return l;
  };
  const frame = (name: string, x: number, y: number, width: number, height: number, bg: string) => {
    const f: DesignLayer = { ...createLayer('frame', frames.length + 1, null), id: createId('frame'), pageId, name,
      x, y, width, height, fill: bg, clip: true, cornerRadius: 0, strokeWidth: 0 };
    layers.push(f); frames.push(f); return f;
  };
  const text = (name: string, parent: DesignLayer, content: string, x: number, y: number, width: number, height: number,
    size: number, color: string, weight = '500', extras: Partial<DesignLayer> = {}) =>
    layer('text', name, parent, x, y, width, height,
      { text: content, fontFamily: 'Inter', fontSize: size, fontWeight: weight, lineHeight: 1.12,
        fill: color, textAlign: 'left', renderAtFitScale: false, ...extras });
  const box = (name: string, parent: DesignLayer, x: number, y: number, w: number, h: number, color: string, cornerRadius = 0, extras: Partial<DesignLayer> = {}) =>
    layer('rectangle', name, parent, x, y, w, h, { fill: color, cornerRadius, ...extras });
  const circle = (name: string, parent: DesignLayer, x: number, y: number, diameter: number, color: string, extras: Partial<DesignLayer> = {}) =>
    layer('ellipse', name, parent, x, y, diameter, diameter, { fill: color, ...extras });
  const build = () => {
    let result: Project = { ...project, design: { ...project.design, layers, background: '#ECECEF' } };
    for (const f of frames) result = ensureComposition(result, f.id);
    return result;
  };
  return { project, pageId, frames, frame, layer, text, box, circle, build };
}

function brandSample(): Project {
  const b = builder(SAMPLE_DETAILS[0].name);
  const ink = '#272321', paper = '#F2EDE3', rust = '#E36C46', cream = '#FFF9F0', blue = '#B5CFDC';
  const a = b.frame('01 / Campaign hero', 64, 72, 1280, 800, ink);
  b.box('Fine top line', a, 68, 73, 1144, 2, '#81766E');
  b.text('Wordmark', a, 'forma®', 74, 84, 420, 98, 82, cream, '700');
  b.text('Collection number', a, 'INDEPENDENT OBJECTS  /  NO. 01', 850, 108, 364, 36, 18, '#D4CBC0', '600', { textAlign: 'right' });
  b.text('Campaign headline', a, 'Objects of\nintention.', 75, 290, 790, 250, 98, cream, '700');
  b.text('Campaign description', a, 'A considered approach to the everyday.\nForm, function and feeling in balance.', 78, 638, 690, 78, 25, '#C9BDB1', '400');
  b.circle('Oversized coral disc', a, 926, 340, 290, rust);
  b.circle('Inner cream disc', a, 1000, 412, 143, cream);
  b.box('Vertical collection mark', a, 1172, 239, 15, 100, blue, 8);
  b.text('Series index', a, '001 — 003', 986, 730, 218, 32, 19, cream, '500');

  const p = b.frame('02 / Palette and visual language', 1410, 72, 1280, 800, paper);
  b.text('Palette eyebrow', p, 'FORMA / THE SYSTEM', 78, 74, 500, 38, 22, rust, '700');
  b.text('Palette title', p, 'An identity built\non contrast.', 76, 143, 890, 170, 74, ink, '700');
  b.text('Palette description', p, 'Four distinctive colors. One unmistakable point of view.', 80, 320, 830, 60, 24, '#645C57', '400');
  const colors = [
    ['Obsidian', ink, '#FFFFFF'],
    ['Terracotta', rust, '#FFFFFF'],
    ['Paper', '#DAD0C1', ink],
    ['Atmosphere', blue, ink],
  ] as const;
  colors.forEach(([n,c,fg],i) => {
    const x = 76 + i * 294;
    b.box(n + ' swatch', p, x, 454, 273, 244, c, 12);
    b.text(n + ' label', p, n, x + 20, 625, 225, 35, 20, fg, '700');
    b.text(n + ' hex', p, c.toUpperCase(), x + 20, 662, 220, 24, 15, fg, '500');
  });
  b.text('Palette footer', p, 'BRAND GUIDELINES / 2026', 78, 741, 560, 35, 18, '#6E6763', '500');

  const t = b.frame('03 / Typography and collateral', 2756, 72, 1280, 800, '#E5DED2');
  b.text('Type label', t, '02   TYPE + APPLICATION', 77, 75, 620, 36, 21, rust, '700');
  b.text('Type specimen', t, 'Aa', 66, 138, 580, 425, 330, ink, '700');
  b.box('Stationery shadow', t, 685, 168, 448, 498, '#CABFB1', 12);
  b.box('Stationery card', t, 660, 144, 450, 498, cream, 11);
  b.text('Stationery logotype', t, 'forma®', 696, 201, 320, 76, 66, ink, '700');
  b.box('Stationery accent', t, 704, 313, 80, 8, rust, 4);
  b.text('Stationery information', t, 'Considered objects\nfor considered living.\n\nforma.studio / vol. 01', 702, 388, 360, 152, 23, '#625C59', '400');
  b.text('Typography note', t, 'INTER / A–Z / 0–9\nExpressive. Quiet. Distinct.', 75, 625, 535, 110, 26, '#615951', '500');
  return b.build();
}

function componentsSample(): Project {
  const b = builder(SAMPLE_DETAILS[1].name);
  const navy = '#202B40', slate = '#71829C', blue = '#5268D8', pale = '#EFF2F9', white = '#FFFFFF';
  const cover = b.frame('01 / Dashboard desktop', 64, 76, 1280, 800, '#EDF1F8');
  b.box('Application shell', cover, 45, 36, 1190, 728, white, 22);
  b.box('Navigation sidebar', cover, 45, 36, 242, 728, navy, 22);
  b.box('Sidebar seamless edge', cover, 268, 36, 19, 728, navy);
  b.circle('Product mark', cover, 80, 77, 32, '#98AAFF');
  b.text('Product title', cover, 'sora', 127, 74, 115, 50, 34, white, '700');
  ['Overview','Analytics','Library','Projects','Settings'].forEach((s,i)=>{
    if(i===0) b.box('Current route',cover,70,174+i*64,190,50,'#344461',10);
    b.text(s+' sidebar',cover,s,103,183+i*64,148,32,20,i===0?'#FFFFFF':'#A8B6CF',i===0?'700':'500');
  });
  b.text('Dashboard eyebrow', cover, 'WORKSPACE  /  OVERVIEW', 338, 85, 410, 32, 18, slate, '700');
  b.text('Dashboard headline', cover, 'Good morning, Alex.', 337, 136, 665, 70, 45, navy, '700');
  b.text('Dashboard subtitle', cover, 'Here is how your creative work is progressing.', 339, 201, 685, 40, 20, slate, '400');
  b.box('New project button', cover, 1007, 105, 181, 52, blue, 10,{label:'New project',labelFontSize:16,labelFill:white});
  const metrics=[['Total projects','24','+12.8%'],['Team members','08','+2 this month'],['Completed','86%','On track']];
  metrics.forEach(([title,value,delta],i)=>{
    const x=338+i*285;
    b.box(title+' metric',cover,x,284,264,179,'#F6F8FC',13);
    b.text(title+' label',cover,title,x+20,306,220,35,17,slate,'500');
    b.text(title+' value',cover,value,x+20,353,220,55,42,navy,'700');
    b.text(title+' delta',cover,delta,x+20,424,225,28,15,'#447F72','600');
  });
  b.text('Recent heading',cover,'Recent activity',337,503,500,48,29,navy,'700');
  ['Brand identity refresh','Mobile app exploration','Motion handoff'].forEach((name,i)=>{
    b.box(name+' row',cover,337,569+i*55,845,45,i%2===0?'#F7F8FC':'#FFFFFF',9);
    b.circle(name+' icon',cover,352,577+i*55,28,['#C8D3FF','#F1D1BF','#C1E4D7'][i]);
    b.text(name+' title',cover,name,397,576+i*55,510,30,17,navy,'600');
    b.text(name+' status',cover,['In progress','Review','Complete'][i],1011,575+i*55,155,32,15,slate,'500',{textAlign:'right'});
  });

  const ui=b.frame('02 / Component library',1410,76,1280,800,'#FAFBFF');
  b.text('Library eyebrow',ui,'SORA SYSTEM  /  COMPONENTS',75,70,730,40,20,blue,'700');
  b.text('Library title',ui,'Built for consistency.',74,133,1040,96,65,navy,'700');
  b.text('Library subtitle',ui,'Reusable foundations for thoughtful digital experiences.',78,236,1000,55,23,slate,'400');
  b.text('Buttons section',ui,'01 / BUTTONS',78,343,440,36,19,slate,'700');
  const buttonMain=b.box('Button / Primary — Main',ui,75,402,250,70,blue,13,{component:{kind:'main'}});
  b.text('Primary button text',buttonMain,'Get started',47,21,180,43,24,white,'600');
  b.box('Button secondary',ui,360,402,250,70,white,13,{stroke:blue,strokeWidth:2});
  b.text('Secondary button label',ui,'Learn more',413,423,190,37,24,blue,'600');
  b.box('Disabled button',ui,649,402,250,70,'#E6E8EE',13);
  b.text('Disabled button label',ui,'Continue',700,423,190,40,24,'#99A2B3','600');
  b.text('Color section',ui,'02 / COLOR TOKENS',76,542,600,38,19,slate,'700');
  [navy,blue,'#C5D1EF','#E6EDF9','#E5B59E','#B9DDCC'].forEach((c,i)=>{
    b.box('Color token '+i,ui,76+i*187,603,166,110,c,11);
    b.text('Token '+i,ui,['Ink 900','Brand 600','Brand 200','Surface','Peach','Mint'][i],78+i*187,727,166,30,15,slate,'500');
  });

  const mobile=b.frame('03 / Mobile and patterns',2756,76,1280,800,'#E8EEF8');
  b.text('Mobile eyebrow',mobile,'SORA SYSTEM  /  RESPONSIVE',71,73,740,36,20,blue,'700');
  b.text('Mobile heading',mobile,'Designed for every screen.',70,132,1080,89,64,navy,'700');
  const phone=b.box('Mobile device surface',mobile,79,248,386,499,white,25);
  b.text('Mobile app title',phone,'sora',31,28,215,60,40,navy,'700');
  b.text('Mobile intro',phone,'Your space, simplified.',31,115,315,72,29,navy,'700');
  b.box('Mobile chart one',phone,31,226,321,101,pale,12);
  b.box('Mobile chart accent',phone,52,258,250,17,blue,8);
  b.box('Mobile chart two',phone,31,348,321,94,'#DEE8FA',12);
  b.text('Pattern one',mobile,'CONTEXTUAL STATES',553,273,640,37,18,slate,'700');
  const stateColors=[blue,'#CBD4E8','#BDDACF'];
  ['Default','Loading','Success'].forEach((s,i)=>{
    b.box(s+' card',mobile,550+i*219,333,199,190,white,15);
    b.circle(s+' mark',mobile,605+i*219,368,78,stateColors[i]);
    b.text(s+' state',mobile,s,568+i*219,471,174,38,20,navy,'600',{textAlign:'center'});
  });
  b.text('Pattern footer',mobile,'FLEXIBLE SYSTEM / 03',550,619,580,45,21,slate,'600');
  let project=b.build();
  // A real main component plus a synchronized instance inside the same library.
  const inserted=insertComponentInstance(project.design,buttonMain.id,{parentId:ui.id,pageId:b.pageId,x:940,y:402});
  project={...project,design:inserted.doc};
  return project;
}

function motionSample(): Project {
  const b=builder(SAMPLE_DETAILS[2].name);
  const ink='#201C39', violet='#8F7AFF', lilac='#C5B8FF', peach='#F0A49A';
  const a=b.frame('01 / Kinetic opening',64,76,1280,800,ink);
  b.text('Opening eyebrow',a,'KINETIC / ANIMATION STUDIES',76,75,780,42,22,lilac,'700');
  const title=b.text('Animated headline',a,'Make it\nmove.',75,210,870,289,117,'#FFFFFF','700');
  const disc=b.circle('Animated orbital disc',a,915,270,280,violet);
  b.circle('Orbital cutout',a,997,344,117,ink);
  b.text('Opening description',a,'A playground for expressive transitions, motion\nprinciples and visual storytelling.',82,639,820,80,25,'#CBC2E6','400');
  b.box('Opening baseline',a,78,752,1120,2,'#514873');

  const p=b.frame('02 / Motion principles',1410,76,1280,800,'#F2ECFB');
  b.text('Principles index',p,'02 / FORM + RHYTHM',78,74,710,42,22,'#696080','700');
  b.text('Principles title',p,'Shape follows\nmotion.',78,166,760,213,93,ink,'700');
  const orb=b.circle('Orbiting accent',p,937,190,212,violet);
  b.circle('Orbiting highlight',p,1003,250,76,'#DFD6FF');
  b.box('Motion rhythm bar one',p,83,503,305,29,ink,14);
  b.box('Motion rhythm bar two',p,83,556,445,29,violet,14);
  b.box('Motion rhythm bar three',p,83,609,618,29,peach,14);
  b.text('Principles footer',p,'EASING / TIMING / DEPTH',80,711,715,38,21,'#777084','600');

  const end=b.frame('03 / Outro composition',2756,76,1280,800,'#FAEDE8');
  b.text('Outro index',end,'03 / END FRAME',80,76,710,42,22,'#795E72','700');
  const closer=b.text('Outro headline',end,'Create the\nunexpected.',78,219,1050,255,100,ink,'700');
  b.box('Outro accent rectangle',end,87,545,399,31,violet,15);
  b.circle('Outro disc',end,978,525,176,peach);
  b.text('Outro footer',end,'UNWRITTEN STUDIO / MOTION',85,711,860,46,23,'#696078','600');
  let project=b.build();
  const key=(time:number,value:number,interpolation:Interpolation='ease-in-out')=>({id:createId('kf'),time,value,interpolation});
  const props=(property:AnimatableProperty,frames:[number,number,number],seconds:[number,number,number]=[0,1.3,3.1])=>({
    property,keyframes:frames.map((v,i)=>key(seconds[i],v))
  });
  const animate=(frameId:string,targets:Map<string,{properties:ReturnType<typeof props>[];effects?:MotionEffects}>)=>{
    project={...project,compositions:project.compositions.map(comp=>comp.sourceFrameId!==frameId?comp:{
      ...comp,duration:5,frameRate:30,layers:comp.layers.map(layer=>{
        const a=targets.get(layer.sourceLayerId);
        return a?{...layer,properties:a.properties,effects:a.effects}:layer;
      })
    })};
  };
  animate(a.id,new Map([
    [title.id,{properties:[props('y',[285,210,210]),props('opacity',[0,1,1],[0,1.1,3.1])]}],
    [disc.id,{properties:[props('x',[1080,915,1003]),props('rotation',[-30,0,95])],
      effects:{shadow:{x:0,y:12,blur:36,opacity:.38,color:'#8F7AFF'}}}]
  ]));
  animate(p.id,new Map([[orb.id,{properties:[props('x',[760,937,890]),props('scaleX',[.4,1,1.2]),props('scaleY',[.4,1,1.2])],
    effects:{blur:1,shadow:{x:0,y:0,blur:26,opacity:.5,color:'#8F7AFF'}}}]]));
  animate(end.id,new Map([[closer.id,{properties:[props('opacity',[0,1,1]),props('y',[300,219,219])]}]]));
  return project;
}

export function createSampleProject(kind: SampleKind): Project {
  if (kind==='brand') return brandSample();
  if (kind==='components') return componentsSample();
  return motionSample();
}
