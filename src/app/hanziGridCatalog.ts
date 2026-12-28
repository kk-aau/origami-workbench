export const sampleGroups:ReadonlyArray<readonly [string,string]>=[
  ['重点对照','明主甲洛依田由申中十王土士工干丰山川日目口一二三上下正玉回国'],
  ['撇捺与转折','人入八大天太犬夫个木本未末米禾水火文久手白月卜千牛生立力女心'],
  ['折纸常用字','折纸坊鹤花星角线点格形图案设计平面彩色谷翅翼双喜春联剪艺美创'],
  ['左右结构','江河湖海清林松柏杨枝树桥相红绿好你他她们和新语诗读记说时钟晚'],
  ['上下结构','早草苗茶雪露晨景香荷音意昌思息志家安宁宇字宝空笑等笔答高亮光'],
  ['框与包围','囚四因团园围困固圆圈门问间闻闭闪闹同内网向周风凡凤近远道这过'],
  ['形近字','晴睛精情请青静靖晶京惊休体采菜己已巳刀刃勺匀几儿见贝页首自百'],
  ['重复部件','从众朋比羽多炎焱森品鑫淼垚磊聂叠串吕哥弱赫替琴班斑器噪丝枣竹'],
  ['常见姓氏','赵钱孙李吴郑冯陈褚卫蒋沈韩朱秦尤许何施张孔曹严华金魏陶姜谢邹'],
  ['人名用字','子轩浩然梓涵欣若曦俊杰可乐辰阳涛雯萱怡诺航佳琪薇雅云龙泽博慧'],
  ['节庆与祝愿','福禄寿财吉祥如康幸快年万事胜顺运永结满收利贺庆祝禧缘瑞发旺富'],
  ['密集笔画','醒馨藏蝶舞燕麟麒赢警赛鹰梦繁霜餐糖耀整照鹏璇懿墨蓝紫囊戴霞腾'],
];
export const sampleCount=sampleGroups.reduce((n,[,s])=>n+Array.from(s).length,0);

// Decode the two Chinese character blocks, skipping the five unassigned cells
// at the end of the first block. No font file or bitmap data is bundled.
export function gridCatalog(){
  const bytes:number[]=[];
  for(let hi=0xb0;hi<=0xf7;hi++)for(let lo=0xa1;lo<=0xfe;lo++){
    if(hi===0xd7&&lo>0xf9)continue;
    bytes.push(hi,lo);
  }
  const decoded=new TextDecoder('gb18030',{fatal:true}).decode(Uint8Array.from(bytes));
  return Array.from(decoded);
}
