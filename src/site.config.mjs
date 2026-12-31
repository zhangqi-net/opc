// 站点全局配置：改这里即可调整导航、仓库地址与文案。
export const SITE = {
  name: 'OPC 基建指引',
  nameEn: 'OPC INFRA HANDBOOK',
  tagline: '一人公司的 IT 基础设施手册',
  description:
    '写给一人公司（OPC）的 IT 基础设施指南：域名、备案、云主机、建站、安全、数据库缓存，以及高资源场景下的成本核算、托管物理机和 AI 运维技能包。',
  url: 'https://zhangqi-net.github.io/opc',
  repo: 'https://github.com/zhangqi-net/opc',
  updated: '2026-12-31',
  version: 'v0.1.0',
};

export const SECTIONS = [
  {
    id: 'low-resource',
    no: '01',
    name: '低资源起步',
    en: 'CLOUD FIRST',
    tagline: '官网、博客、小工具、MVP —— 一年几百块把站点合法地跑起来。',
    description:
      '从域名实名、ICP 备案、公安联网备案，到云主机选型、网站搭建、安全基线与数据库缓存配置。适合访问量不大、预算敏感、想尽快上线的个人与小项目。',
    cost: '¥0 – ¥300 / 月',
    cycle: '1 – 3 周（含备案）',
    accent: 'blue',
  },
  {
    id: 'high-resource',
    no: '02',
    name: '高资源自托管',
    en: 'METAL & AI OPS',
    tagline: '大带宽、大存储、GPU 与持续高负载 —— 算清账，再决定要不要上金属。',
    description:
      '云资源成本核算方法、云主机与托管物理机的 TCO 对比，以及 OS 选型、安装、基础配置、服务搭建四个可执行 Skill。核心是用 AI 把一个人的运维半径放大。',
    cost: '¥1,500 / 月起',
    cycle: '3 – 6 周',
    accent: 'orange',
  },
  {
    id: 'opc',
    no: '03',
    name: 'OPC 创业清单',
    en: 'STARTUP CHECKLIST',
    tagline: '基建之外，一人公司还要搞定主体、合规、收款、合同和获客。',
    description:
      '主体选择与注册、中国法律合规地图（网络安全法、数据安全法、个人信息保护法、生成式 AI 监管）、收款开票与财税、商标合同与开源合规、获客与风险预案。',
    cost: '¥0 – ¥6,000 / 年',
    cycle: '1 – 4 周',
    accent: 'green',
  },
  {
    id: 'tools',
    no: '04',
    name: '工具与清单',
    en: 'TOOLS',
    tagline: '两个可以直接用的交互工具：算账，和检查有没有漏项。',
    description:
      '云资源成本计算器：对比云上按月付费与托管物理机的真实 TCO；上线合规与安全检查清单：40+ 检查项，本地保存进度，可导出。',
    cost: '免费',
    cycle: '即开即用',
    accent: 'ink',
  },
];
