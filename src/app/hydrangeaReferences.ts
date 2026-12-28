import {catalogFromPaths,categoryKey} from './hydrangeaCategories';
import {encodeCatalog,type HydrangeaCatalog,type HydrangeaUnit} from './hydrangeaLibrary';

// These are reference records, never substitute document geometry.
// Page numbers follow the 2017 edition of あじさい折りおりがみ (Project F).
export const referenceLinks={
  "cfw": "https://docs.google.com/spreadsheets/d/1d9jBwBooU1zMYlUSeFOflkoue-EAZNukKTvxFwtWt9k/edit?usp=sharing",
  "pics": "https://cbox.jp/archives/1127",
  "pub": "https://www.seibundo-shinkosha.net/book/craft/20376/",
  "edition": "https://books.rakuten.co.jp/rb/14731453/",
  "a": "https://ameblo.jp/tsuruorigami/entry-12274396373.html",
  "bc": "https://ameblo.jp/tsuruorigami/entry-12274617503.html",
  "ef": "https://ameblo.jp/tsuruorigami/entry-12603716183.html",
  "brick": "https://ameblo.jp/tsuruorigami/entry-12276076269.html",
  "one": "https://ameblo.jp/tsuruorigami/entry-12280362507.html",
  "album": "https://origami.kosmulski.org/albums/hydrangea-variants",
  "muk": "https://www.origamee.net/book7/",
  "chry": "https://origami.kosmulski.org/models/chrysanthemum",
  "leafless": "https://origami.kosmulski.org/models/leafless-hydrangea"
} as const;
export type ReferenceLink=keyof typeof referenceLinks;
export interface HydrangeaReference {
  id:string;
  cfw?:number;
  name:string;
  original:string;
  group:string;
  family:string;
  path:string[];
  pages?:string;
  note:string;
  link:ReferenceLink;
}
export const publicReferences:readonly HydrangeaReference[]=[
  {"id":"cfw-1","cfw":1,"name":"紫阳花基本形 A","original":"あじさいの基本形A","group":"基本形","family":"基本形 A","path":["基本形及变体","基本形 A"],"pages":"44–45","note":"花芯居中。","link":"a"},
  {"id":"cfw-2","cfw":2,"name":"基本形 A · 变体 1","original":"基本形Aのバリエーション パターン1","group":"基本形变体","family":"基本形 A","path":["基本形及变体","基本形 A"],"pages":"46","note":"向后折花瓣两端，外叶尖化。","link":"a"},
  {"id":"cfw-3","cfw":3,"name":"基本形 A · 变体 2","original":"基本形Aのバリエーション パターン2","group":"基本形变体","family":"基本形 A","path":["基本形及变体","基本形 A"],"pages":"46","note":"将花瓣叠成双层。","link":"a"},
  {"id":"cfw-4","cfw":4,"name":"紫阳花基本形 B","original":"あじさいの基本形B","group":"基本形","family":"基本形 B","path":["基本形及变体","基本形 B"],"pages":"48–49","note":"花瓣向中心会合，中心位置与 A 不同。","link":"bc"},
  {"id":"cfw-6","cfw":6,"name":"紫阳花基本形 C","original":"あじさいの基本形C","group":"基本形","family":"基本形 C","path":["基本形及变体","基本形 C"],"pages":"50–52","note":"花形转 45°，边缘平直。","link":"bc"},
  {"id":"cfw-7","cfw":7,"name":"基本形 C · 变体","original":"あじさいの基本形C バリエーション","group":"基本形变体","family":"基本形 C","path":["基本形及变体","基本形 C"],"pages":"53、67–70","note":"常见的递归紫阳花。","link":"bc"},
  {"id":"cfw-12","cfw":12,"name":"紫阳花基本形 D","original":"あじさいの基本形D","group":"基本形","family":"基本形 D","path":["基本形及变体","基本形 D"],"pages":"54–55","note":"斜向的两层台座，出版资料也称 2段ピラミッド。","link":"edition"},
  {"id":"cfw-13","cfw":13,"name":"紫阳花基本形 E","original":"あじさいの基本形E","group":"基本形","family":"基本形 E","path":["基本形及变体","基本形 E"],"pages":"56–59","note":"蝶群式结构，带装饰边。","link":"ef"},
  {"id":"cfw-14","cfw":14,"name":"基本形 E · 变体 1","original":"Hydrangea – basic form E variant 1","group":"基本形变体","family":"基本形 E","path":["基本形及变体","基本形 E"],"pages":"14","note":"平滑边缘。","link":"ef"},
  {"id":"cfw-15","cfw":15,"name":"基本形 E · 变体 2","original":"Hydrangea – basic form E variant 2","group":"基本形变体","family":"基本形 E","path":["基本形及变体","基本形 E"],"pages":"60–61","note":"另一种装饰边，可与叶片配用。","link":"ef"},
  {"id":"cfw-17","cfw":17,"name":"紫阳花基本形 F","original":"あじさいの基本形F","group":"基本形","family":"基本形 F","path":["基本形及变体","基本形 F"],"pages":"62–63","note":"两层四叶草折法，与 D 的朝向不同。","link":"ef"},
  {"id":"cfw-18","cfw":18,"name":"基本形 F · 改变角的叠放次序","original":"F · changed corner ordering","group":"基本形变体","family":"基本形 F","path":["基本形及变体","基本形 F"],"pages":"64","note":"CFW 用折角次序区分一组变体。","link":"ef"},
  {"id":"cfw-19","cfw":19,"name":"基本形 F · 改变花瓣","original":"F · changed petals","group":"基本形变体","family":"基本形 F","path":["基本形及变体","基本形 F"],"pages":"64","note":"CFW 按花瓣造型另列。","link":"ef"},
  {"id":"cfw-22","cfw":22,"name":"紫阳花基本形 G","original":"あじさいの基本形G","group":"基本形","family":"基本形 G","path":["基本形及变体","基本形 G"],"pages":"65–66","note":"五等分折法，可作叶片。","link":"edition"},
  {"id":"cfw-16","cfw":16,"name":"紫阳花配叶","original":"Leaves for hydrangea","group":"配件","family":"配叶","path":["配叶"],"pages":"61","note":"与 E 变体 2 配用，独立列为配件。","link":"ef"},
  {"id":"cfw-25","cfw":25,"name":"双面紫阳花·一朵","original":"表裏あじさい・1輪","group":"书中应用名","family":"应用花型","path":["应用花型"],"pages":"74–75","note":"以纸张两面颜色的差异表现花形。","link":"edition"},
  {"id":"cfw-34","cfw":34,"name":"三层金字塔","original":"3段ピラミッド","group":"书中应用名","family":"应用花型","path":["应用花型"],"pages":"91–93","note":"多层四叶草结构。","link":"pics"},
  {"id":"cfw-36","cfw":36,"name":"砖块","original":"レンガ","group":"书中应用名","family":"应用花型","path":["应用花型"],"pages":"95–96","note":"可对照图集的 Hydrangea Brick。","link":"brick"},
  {"id":"cfw-37","cfw":37,"name":"斜折四层金字塔","original":"斜め折り4段ピラミッド","group":"书中应用名","family":"应用花型","path":["应用花型"],"pages":"97–99","note":"斜向多层结构。","link":"brick"},
  {"id":"cfw-38","cfw":38,"name":"花折金字塔","original":"花折りピラミッド","group":"书中应用名","family":"应用花型","path":["应用花型"],"pages":"100–102","note":"目录另列变体 CFW 39。","link":"pics"},
  {"id":"cfw-47","cfw":47,"name":"玫瑰花型紫阳花","original":"バラ咲きあじさい","group":"书中应用名","family":"应用花型","path":["应用花型"],"pages":"114–115","note":"目录另列变体 CFW 48。","link":"pics"},
  {"id":"cfw-49","cfw":49,"name":"额紫阳花","original":"額あじさい","group":"书中应用名","family":"应用花型","path":["应用花型"],"pages":"116–117","note":"书中应用作，需另核能否独立铺排。","link":"pics"},
  {"id":"cfw-50","cfw":50,"name":"小花紫阳花","original":"小花あじさい","group":"书中应用名","family":"应用花型","path":["应用花型"],"pages":"118–121","note":"书中应用作，需另核能否独立铺排。","link":"one"},
  {"id":"cfw-51","cfw":51,"name":"单朵紫阳花","original":"1輪あじさい","group":"书中应用名","family":"应用花型","path":["应用花型"],"pages":"122–123","note":"纵横九等分，有立体效果。","link":"one"},
  {"id":"hydrangea-heart","name":"心形紫阳花","original":"Hydrangea Heart","group":"公开改作名","family":"Michał Kosmulski","path":["公开改作","Michał Kosmulski"],"note":"Michał Kosmulski 的心形改作。","link":"album"},
  {"id":"hydrangea-leafless","name":"无叶紫阳花","original":"Leafless Hydrangea","group":"公开改作名","family":"Michał Kosmulski","path":["公开改作","Michał Kosmulski"],"note":"Michał Kosmulski 的翻瓣改作。","link":"leafless"},
  {"id":"hydrangea-chrysanthemum","name":"菊花","original":"Chrysanthemum","group":"公开改作名","family":"Michał Kosmulski","path":["公开改作","Michał Kosmulski"],"note":"Michał Kosmulski 的立体整形改作。","link":"chry"},
  {"id":"hydrangea-with-leaves","name":"带叶紫阳花","original":"Hydrangea w/ Leaves","group":"公开改作名","family":"Meenakshi Mukerji","path":["公开改作","Meenakshi Mukerji"],"note":"Meenakshi Mukerji 的双色改作，亦写作 Hydrangea with Leaves。","link":"muk"},
];

const byId=new Map(publicReferences.map(item=>[item.id,item]));
export function publicReference(id?:string){return id?byId.get(id):undefined;}
export function referencePath(item:HydrangeaReference){return ['公开图录',...item.path];}
export function referenceLabel(item:HydrangeaReference){return item.cfw?'CFW '+item.cfw:item.family;}
export function referenceKeywords(item?:HydrangeaReference){
  if(!item)return [];
  return [item.name,item.original,item.group,item.note,item.family,...item.path,
    ...(item.cfw?['CFW '+item.cfw,'CFW'+item.cfw,'藤本修三','Project F','あじさい折りおりがみ']:[])];
}
export function referenceNotes(item:HydrangeaReference){
  return [item.original,item.note,item.cfw?'CFW '+item.cfw+' · Project F《あじさい折りおりがみ》2017 年版，第 '+item.pages+' 页':item.family,
    referenceLinks[item.link],item.cfw?referenceLinks.cfw:referenceLinks.album].join('\n');
}
export function linkedUnits(entries:HydrangeaUnit[]){
  const groups=new Map<string,HydrangeaUnit[]>();
  for(const entry of entries){
    if(!entry.referenceId)continue;
    const units=groups.get(entry.referenceId)??[];
    units.push(entry);groups.set(entry.referenceId,units);
  }
  return groups;
}
export function referenceCategories(items:readonly HydrangeaReference[]=publicReferences):HydrangeaCatalog{
  const paths=new Map<string,string[]>();
  for(const ref of items){
    const path=referencePath(ref);
    for(let i=1;i<=path.length;i++){
      const parts=path.slice(0,i);
      paths.set(categoryKey(parts),parts);
    }
  }
  return {...catalogFromPaths([],[...paths.values()]),referenceSlots:items.map(item=>({
    referenceId:item.id,category:categoryKey(referencePath(item))
  }))};
}
export function missingReferenceCategories(catalog:HydrangeaCatalog):HydrangeaCatalog{
  const stored=new Set(catalog.referenceSlots?.map(slot=>slot.referenceId));
  return referenceCategories(publicReferences.filter(item=>!stored.has(item.id)));
}

// Store the complete reference index next to the personal catalogue in a
// portable backup. It has no crease data and is never fed to the CP picker.
// The application resolves links by ID from the bundled, trusted list.
export function encodeUnitBackup(catalog:HydrangeaCatalog):string{
  const directory=referenceCategories();
  const referenceDirectory={version:1,categoryPaths:directory.categoryPaths,
    entries:publicReferences.map(item=>({...item,path:referencePath(item),
      url:referenceLinks[item.link],catalogUrl:item.cfw?referenceLinks.cfw:referenceLinks.album}))};
  return JSON.stringify({...JSON.parse(encodeCatalog(catalog)),referenceDirectory});
}
