// 云厂商 / 域名注册商 申请入口 & 返佣链接集中配置
//
// 用法：页面正文里写 href="{{partner:aliyun-domain}}"，构建时会替换为下面 url。
// 加入某家厂商的返佣计划后：把该条的 url 换成你的专属推广链接（保留 id 不变），
// 并把 promo 改为 true —— 之后页面上的「推广声明」会自动出现（{{promo-disclosure}}）。
// 改完执行 npm run build 并提交。
//
// 返佣调研、各平台所需资料见 docs/affiliate.md。

export const PARTNERS = {
  // ---------- 域名注册商 ----------
  'aliyun-domain': {
    name: '阿里云 · 万网',
    url: 'https://wanwang.aliyun.com/',
    promo: false
  },
  'tencent-domain': {
    name: '腾讯云 · 域名注册',
    url: 'https://cloud.tencent.com/product/domain',
    promo: false
  },
  'huawei-domain': {
    name: '华为云 · 域名注册',
    url: 'https://www.huaweicloud.com/product/domain.html',
    promo: false
  },
  'baidu-domain': {
    name: '百度智能云 · 域名',
    url: 'https://cloud.baidu.com/product/bcd/land/#/domain',
    promo: false
  },
  'west-domain': {
    name: '西部数码 · 域名注册',
    url: 'https://www.west.cn/domains/',
    promo: false
  },
  'namecheap': {
    name: 'Namecheap',
    url: 'https://www.namecheap.com/',
    promo: false
  },
  'namesilo': {
    name: 'NameSilo',
    url: 'https://www.namesilo.com/',
    promo: false
  },

  // ---------- 云主机 ----------
  'aliyun-swas': {
    name: '阿里云 · 轻量应用服务器',
    // 阿里云云大使「云小站」推广链接（2026-12-31 挂载）
    url: 'https://www.aliyun.com/minisite/goods?userCode=fhwep3m6',
    promo: true
  },
  'aliyun-ecs': {
    name: '阿里云 · 云服务器 ECS',
    url: 'https://www.aliyun.com/minisite/goods?userCode=fhwep3m6',
    promo: true
  },
  'tencent-lighthouse': {
    name: '腾讯云 · 轻量应用服务器',
    url: 'https://cloud.tencent.com/product/lighthouse',
    promo: false
  },
  'tencent-cvm': {
    name: '腾讯云 · 云服务器 CVM',
    url: 'https://cloud.tencent.com/product/cvm',
    promo: false
  },
  'huawei-ecs': {
    name: '华为云 · 云服务器 ECS',
    url: 'https://www.huaweicloud.com/product/ecs.html',
    promo: false
  },
  'baidu-bcc': {
    name: '百度智能云 · 云服务器 BCC',
    url: 'https://cloud.baidu.com/product/bcc.html',
    promo: false
  },
  'jdcloud-vm': {
    name: '京东云 · 云主机',
    url: 'https://www.jdcloud.com/cn/products/virtual-machines',
    promo: false
  },
  'ucloud-uhost': {
    name: 'UCloud · 云主机',
    url: 'https://www.ucloud.cn/site/product/uhost.html',
    promo: false
  },
  'west-cloudhost': {
    name: '西部数码 · 云服务器',
    url: 'https://www.west.cn/cloudhost/',
    promo: false
  },
  'volcengine-ecs': {
    name: '火山引擎 · 云服务器 ECS',
    url: 'https://www.volcengine.com/product/ecs',
    promo: false
  }
};

// 是否有任何一条已启用返佣链接
export const hasPromo = () => Object.values(PARTNERS).some((p) => p.promo);

// 页面推广声明（由构建注入到 {{promo-disclosure}}）
export const PROMO_DISCLOSURE =
  '推广声明：本页部分厂商链接为推广返佣链接——你通过链接购买不会增加任何费用（新客如有专属折扣以结算页为准），也不影响本站的选型建议与排序。';
