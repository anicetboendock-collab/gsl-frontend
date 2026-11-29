import type { EfTexts } from "./types";

/**
 * 简体中文：note GCL-SITE-2026-11-EF 附件 A 和 B 的忠实翻译，不作增补。沿用三语海报
 * (Affiche_Elle_Fournit_2027_trilingue_A3_v2) 上已印刷的译名：“她供应”女性供应商训练营、“她供应”采购承诺、
 * 本地成分新一代、采购方凭邀请参加、入选企业免费参加。
 *
 * A RELIRE : traduction chinoise à faire relire par un locuteur natif avant la mise en ligne définitive (note,
 * chapitre 14, « Traduction chinoise : relecture par un locuteur natif avant mise en ligne »).
 */
export const ZH: EfTexts = {
  chineseReview: true,
  langName: "中文",
  switchLabel: "页面语言",
  colon: "：",
  projectOf: "本地成分新一代（Génération Contenu Local）项目",
  tabsLabel: "Elle Fournit 栏目",
  tabs: {
    accueil: "Elle Fournit",
    partenaires: "成为合作伙伴",
    acheteurs: "采购方",
    indice: "性别指数",
  },
  meta: {
    accueil: {
      title: "Elle Fournit “她供应”：女性居于供应链核心",
      description:
        "Elle Fournit 为女性企业提供为期一年的陪伴，从首次诊断直至获得首批合同。报名时间：2026年11月20日至2027年2月5日，仅限在线报名。",
    },
    partenaires: {
      title: "成为 Elle Fournit 2027 的合作伙伴",
      description:
        "投资于为刚果经济提供供应的女性：官方合作伙伴、活动合作伙伴、训练营合作伙伴展馆、实物合作伙伴或媒体合作伙伴。",
    },
    acheteurs: {
      title: "采购方：签署“她供应”采购承诺",
      description:
        "无论是私营企业还是公共企业，请向女性企业开放您的采购。您可以从九项“她供应”采购承诺中自行选择。",
    },
    indice: {
      title: "本地成分性别指数",
      description:
        "指数每年衡量每家公共或私营企业给予女性的位置。满分100分，并评定A至D级。首次公开发布：2028年6月30日。",
    },
  },
  buttons: {
    candidature: "我要报名",
    acheteur: "我是采购方",
    acheteurParticiper: "我是采购方，我想参加",
    partenaire: "我要成为合作伙伴",
    envoyer: "提交申请",
    indice: "指数的计算方法",
    agenda: "训练营日程",
    whatsapp: "WhatsApp",
    whatsappAria: "通过 WhatsApp 联系 +243 829 990 005",
    retour: "Elle Fournit",
    partenaires: "成为合作伙伴",
  },
  countdown: {
    title: "距报名截止还有",
    deadline: "截止时间：2027年2月5日（星期五）23:59（金沙萨时间）。",
    closed: "报名已于2027年2月5日（星期五）23:59（金沙萨时间）截止。",
    days: () => "天",
    hours: () => "小时",
    minutes: () => "分钟",
    sentence: (d, h, m) => `距报名截止还有${d}天${h}小时${m}分钟。`,
  },
  organisedWith: (armp) =>
    armp
      ? "Elle Fournit 2027 训练营与私营部门分包监管局（ARSP）及公共采购监管局（ARMP）联合举办。"
      : "Elle Fournit 2027 训练营与私营部门分包监管局（ARSP）联合举办。",
  home: {
    title: "Elle Fournit “她供应”",
    lead: "女性居于供应链核心，实现包容、公平、负责任的参与",
    introTitle: "女性不仅是经济的受益者，更是经济的供应者。",
    intro: [
      "本地成分法向刚果企业开放了大型企业和公共采购方的市场。Elle Fournit 希望女性在其中充分获得应有的份额。",
      "在全世界，女性拥有三分之一的企业，但她们的企业仅获得大型企业和各国政府采购的约1%。在刚果，我们希望改变这一现状。",
      "Elle Fournit 为女性企业提供为期一年的陪伴，从首次诊断直至获得首批合同。",
    ],
    parcoursTitle: "您的八步历程",
    parcours: [
      {
        title: "报名与诊断。",
        text: "我们评估您的企业，并与您共同制定行动计划。",
      },
      {
        title: "合规诊所。",
        text: "我们帮助您取得采购方要求的文件：商业登记、税号、国家社会保障局（CNSS）登记、ARSP 证明、完税证明。",
      },
      {
        title: "Elle Fournit 学院。",
        text: "简短而实用的培训：质量、卫生与安全、投标响应、成本价格、资金管理、数字化。",
      },
      {
        title: "导师辅导。",
        text: "一位来自大型企业采购或运营部门的女性管理人员为您提供辅导。",
      },
      {
        title: "女性供应商联合体。",
        text: "您与其他企业联合，以达到采购方要求的供货量。",
      },
      {
        title: "融资。",
        text: "我们为您对接银行和担保基金，并自2027年12月31日起对接我们的 Cash-Flow Direct 服务。",
      },
      {
        title: "商务对接。",
        text: "每年三月举办训练营，每季度举办采购方对接会，并将您的资料收录于 Elle Fournit 女性供应商名录。",
      },
      { title: "首批合同。", text: "在您执行订单期间，我们全程跟进。" },
    ],
    whoTitle: "谁可以参加？",
    categories: [
      {
        title: "A类：女性企业。",
        text: "依刚果法律设立、由一名或多名女性持有至少51%股份的企业，由这些女性管理和控制，并保持独立。欢迎女性合作社参加，包括从事手工采矿的合作社。",
      },
      {
        title: "B类：青年女性创业者。",
        text: "年龄在18至35岁之间、经营供应或分包企业或拥有相关创业项目的女性。",
      },
    ],
    whoText: [
      "两类各占一半名额。我们特别关注居住在矿区和工业区附近社区的女性、原住民女性、残障女性以及农村地区的女性。",
      "入选企业免费参加。",
    ],
    bootcampTitle: "“她供应”女性供应商训练营 2027",
    bootcampSites: [
      "科卢韦齐（卢阿拉巴省）：2027年3月8日至12日",
      "金沙萨：2027年3月29日至31日",
    ],
    bootcampText: [
      "面向采购方的研讨会、面向女性供应商的研讨会、商务对接会以及“她供应”采购承诺签署。",
      "报名时间：2026年11月20日至2027年2月5日，仅限在线报名。",
      "来自其他省份的报名者需自行承担交通和住宿费用。",
    ],
    buyersTitle: "您是采购方吗？请签署“她供应”采购承诺",
    buyersIntro:
      "无论是私营企业还是公共企业，请向女性企业开放您的采购。您可以从以下承诺中自行选择：",
    engagements: [
      "设定向女性企业采购的目标；",
      "将部分采购预留给您所在场址周边社区的女性；",
      "将部分合同拆分为小企业可以承接的标段；",
      "及时向女性供应商付款；",
      "从您的管理人员中推荐导师；",
      "培训女性并向她们传授您的专业技能；",
      "要求您的供应商不得使用童工；",
      "保障女性在您场址内的安全；",
      "参加本地成分性别指数；",
    ],
    buyersInvitation: "采购方凭邀请参加训练营。",
    indexTitle: "本地成分性别指数",
    indexIntro: "指数每年衡量每家公共或私营企业在以下方面给予女性的位置：",
    indexItems: [
      "其在所有行业的采购；",
      "其向居住在场址附近的女性的采购；",
      "其就业岗位，包括管理岗位；",
      "技术与技能转让；",
      "其做法：付款期限、女性安全、供应商不使用童工。",
    ],
    indexText:
      "每家企业获得满分100分的评分和A至D的等级。经查实存在童工且未予纠正的企业，评为D级。",
    indexFirst:
      "首次公开发布：2028年6月30日，于金沙萨“本地成分分享奖”（Local Content Share Award）期间发布。",
    oursTitle: "我们的承诺",
    ours: [
      { title: "零童工。", text: "每位参与者承诺绝不使用童工。" },
      {
        title: "女性安全。",
        text: "适合女性的装备、男女分开的卫生设施、对骚扰零容忍。",
      },
      { title: "倾听。", text: "" },
      { title: "透明。", text: "我们每年公布成果。" },
    ],
    ecouteItem: (phone) => (
      <>
        参与者可免费使用项目的心理倾听服务：心理学家、社会工作者和精神辅导人员，WhatsApp
        号码 {phone}，全天24小时，严格保密。
      </>
    ),
    faqTitle: "常见问题",
    faq: [
      { q: "参加需要付费吗？", a: "不需要，入选企业免费参加。" },
      {
        q: "我的企业还没有备齐所有文件，可以报名吗？",
        a: "可以。合规诊所将在项目期间帮助您取得这些文件。",
      },
      {
        q: "我只有一个创业项目，可以参加吗？",
        a: "可以，前提是您的年龄在18至35岁之间（B类）。",
      },
      { q: "如何报名？", a: "仅限在本平台在线报名，截止日期为2027年2月5日。" },
    ],
    contactTitle: "联系我们",
    contactPhone: "电话和 WhatsApp",
    contactSocial: "社交媒体",
    contactEcoute: "心理倾听服务（心理健康，免费且保密）",
    contactEcouteValue: (phone) => <>{phone}，WhatsApp，全天24小时</>,
  },
  partners: {
    title: "成为 Elle Fournit 2027 的合作伙伴",
    lead: "投资于为刚果经济提供供应的女性",
    intro:
      "Elle Fournit 2027 在本地成分法的框架下，帮助女性企业做好准备，成为大型企业和公共采购方的供应商。成为合作伙伴或赞助方，您将为女性包容、公平、负责任地参与供应链作出贡献，并使您的名字与一个可衡量、透明的项目联系在一起。",
    whyTitle: "为什么加入我们？",
    why: [
      {
        title: "具体且可衡量的影响。",
        text: "女性企业赢得的合同、创造的就业、传授的技能，每年公布。",
      },
      {
        title: "直接对接合格的女性供应商。",
        text: "您将结识准备充分、合规经营、能够按时交付的女性企业。",
      },
      {
        title: "加强您的合规。",
        text: "您将满足客户和投资者在供应链责任和本地成分法方面的期望。",
      },
      {
        title: "国内和国际知名度。",
        text: "科卢韦齐和金沙萨训练营、法文、英文和中文宣传材料、2028年“本地成分分享奖”（Local Content Share Award）。",
      },
    ],
    formulasTitle: "合作方式",
    formulas: [
      {
        title: "Elle Fournit 2027 官方合作伙伴。",
        text: "您全年支持整个项目。回报：所有宣传材料上展示标识、在开幕式上致辞、训练营展馆、指导委员会席位、详细年度报告。",
      },
      {
        title: "活动合作伙伴。",
        text: "您选择所支持的活动并以您的名字冠名：合规诊所、Elle Fournit 学院、导师辅导计划、外省报名者交通基金、本地成分性别指数、Elle Fournit 奖。回报：您的名字与该活动相关联、在其宣传材料上的曝光、该活动成果报告。",
      },
      {
        title: "训练营合作伙伴展馆。",
        text: "您将拥有一个空间，由您的采购负责人接待女性供应商，并介绍您支持女性的承诺。回报：专场商务对接、使用 Elle Fournit 女性供应商名录。",
      },
      {
        title: "实物合作伙伴。",
        text: "场地、交通、住宿、网络连接、设备、培训师或媒体报道。回报：以合作伙伴身份署名，并获得与您的贡献相称的曝光。",
      },
      {
        title: "媒体合作伙伴。",
        text: "您转发报名公告、训练营信息和指数结果。",
      },
    ],
    formulasNote: "合作资料（含各合作方式及回报的详细说明）可应要求发送给您。",
    commitmentsTitle: "我们对合作伙伴的承诺",
    commitments: [
      {
        title: "透明。",
        text: "您将收到关于您的贡献使用情况和所取得成果的报告，并可在您的合作伙伴空间中跟踪。",
      },
      {
        title: "独立。",
        text: "合作伙伴不参与参与者的遴选，也不参与性别指数的计算。",
      },
      {
        title: "确认。",
        text: "只有在您的合作关系获得书面确认后，才会公布您的名称和标识。",
      },
      {
        title: "共同价值观。",
        text: "杜绝童工，保障女性的安全与尊严，负责任采购。",
      },
    ],
    whoTitle: "谁可以成为合作伙伴？",
    who: "私营企业（矿业、能源、电信、银行、建筑与公共工程、农产品加工、商业、酒店业）；公共企业和公共机构；技术和资金合作伙伴及国际机构；基金会、使馆和商会；媒体和民间社会组织。",
    howTitle: "如何成为合作伙伴？",
    how: [
      "填写下方表格。",
      "我们的团队将在七天内与您联系，并向您发送合作资料。",
      "我们共同选择适合您的合作方式。",
      "我们签署合作协议。",
    ],
    formTitle: "表格与联系方式",
  },
  buyers: {
    title: "您是采购方吗？请签署“她供应”采购承诺",
    lead: "无论是私营企业还是公共企业，请向女性企业开放您的采购。您可以从以下承诺中自行选择：",
    engagementsTitle: "九项“她供应”采购承诺",
    engagements: [
      "设定向女性企业采购的目标",
      "将部分采购预留给您所在场址周边社区的女性",
      "将部分合同拆分为小企业可以承接的标段",
      "及时向女性供应商付款",
      "从您的管理人员中推荐导师",
      "培训女性并向她们传授您的专业技能",
      "要求您的供应商不得使用童工",
      "保障女性在您场址内的安全",
      "参加本地成分性别指数",
    ],
    formTitle: "我是采购方，我想参加",
    formIntro: "请告诉我们您的机构和联系方式：我们的团队将与您联系。",
  },
  index: {
    title: "本地成分性别指数",
    lead: "指数每年衡量每家公共或私营企业在以下方面给予女性的位置：",
    componentsTitle: "指数的八个组成部分",
    componentsHeaders: ["组成部分", "分值", "衡量内容"],
    components: [
      {
        name: "1. 向女性企业采购",
        points: 25,
        measure: "全年向女性企业采购所占比例；达到采购总额的20%即得满分。",
      },
      {
        name: "2. 周边社区女性",
        points: 15,
        measure:
          "向场址周边社区女性采购所占比例（目标：5%）以及周边社区女性供应商数量（目标：10家）。",
      },
      {
        name: "3. 行业多样性",
        points: 10,
        measure: "11个采购类别中至少有一家女性供应商的类别数量（目标：8个）。",
      },
      {
        name: "4. 活跃女性供应商",
        points: 10,
        measure:
          "活跃女性供应商数量（目标：30家）以及年内新增女性供应商数量（目标：10家）。",
      },
      {
        name: "5. 女性就业",
        points: 10,
        measure:
          "女性在刚果籍员工中的比例（目标：40%）和在管理层中的比例（目标：30%）；周边社区女性在本地招聘中的比例（目标：30%）。",
      },
      {
        name: "6. 技术与技能转让",
        points: 10,
        measure:
          "接受技术或认证培训的女性人数（目标：50人）、为掌握某项技术而接受培训的女性工程师或技术员人数（目标：5人）、向女性企业转让专有技术、许可或设备的次数（目标：2次）、向女性提供的实习和学徒岗位数量（目标：20个）。",
      },
      {
        name: "7. 包容和负责任的采购做法",
        points: 10,
        measure:
          "向女性供应商的平均付款期限不超过30天、合同拆分为标段、对女性供应商的导师辅导和技术支持、禁止童工的合同条款和检查、适合女性的防护装备、男女分开的卫生设施以及书面反骚扰政策。",
      },
      { name: "8. 透明度", points: 10, measure: "申报完整并附有证明文件。" },
    ],
    total: "合计",
    classesTitle: "满分100分，并评定A至D级",
    classesHeaders: ["等级", "得分（满分100）"],
    classes: [
      ["A", "75分及以上"],
      ["B", "60分至不足75分"],
      ["C", "40分至不足60分"],
      ["D", "不足40分"],
    ],
    classesNote:
      "每家企业获得满分100分的评分和A至D的等级。计算工作由本地成分新一代的测评小组负责，该小组独立于陪伴团队；合作伙伴不参与性别指数的计算。",
    ruleTitle: "否决规则",
    rule: "企业或其直接供应商经查实存在童工且未予纠正的，无论得分多少，一律评为D级。",
    publicationTitle: "发布",
    publication: [
      "仅公布A级和B级。C级和D级仅告知企业本身，并附改进建议。",
      "首次公开发布：2028年6月30日，于金沙萨“本地成分分享奖”（Local Content Share Award）期间发布。",
    ],
    source:
      "权重、目标和阈值于2026年11月18日确认（GCL-EF-CL-2026-01 工作簿，1.0版）。",
  },
  form: {
    legend: "您的信息",
    organization: "机构名称",
    sector: "行业",
    sectorHelp: "例如：矿业、能源、银行、电信、农产品加工。",
    organizationType: "机构类型",
    organizationTypes: {
      PRIVEE: "私营企业",
      PUBLIQUE: "公共企业或公共机构",
      PTF: "技术和资金合作伙伴或国际机构",
      FONDATION: "基金会、使馆或商会",
      MEDIA: "媒体",
      SOCIETE_CIVILE: "民间社会组织",
    },
    contactName: "联系人姓名",
    contactFunction: "职务",
    phone: "电话",
    whatsapp: "WhatsApp",
    email: "电子邮箱",
    formula: "拟选合作方式",
    formulas: {
      OFFICIEL: "Elle Fournit 2027 官方合作伙伴",
      ACTIVITE: "活动合作伙伴（请具体说明）",
      PAVILLON_KOLWEZI: "科卢韦齐训练营合作伙伴展馆",
      PAVILLON_KINSHASA: "金沙萨训练营合作伙伴展馆",
      EN_NATURE: "实物合作伙伴",
      MEDIA: "媒体合作伙伴",
      A_DISCUTER: "待商定",
    },
    activity: "所支持的活动",
    activities: {
      CLINIQUE: "合规诊所",
      ACADEMIE: "Elle Fournit 学院",
      MENTORAT: "导师辅导计划",
      FONDS_TRANSPORT: "外省报名者交通基金",
      INDICE: "本地成分性别指数",
      PRIX: "Elle Fournit 奖",
    },
    message: "留言",
    consent: (link) => <>我接受{link("隐私政策")}（法文）</>,
    optional: "（选填）",
    choose: "请选择…",
    honeypot: "请勿填写此栏",
    errors: {
      required: "此项为必填项。",
      tooShort: (n) => `至少${n}个字符。`,
      tooLong: (n) => `最多${n}个字符。`,
      html: "文本不得包含任何 HTML 标签。",
      email: "电子邮箱地址无效。",
      phone: "电话号码无效。",
      choose: "请作出选择。",
      consent: "您必须接受隐私政策。",
      summaryOne: "有1项需要更正。",
      summaryMany: (n) => `有${n}项需要更正。`,
      network: "连接失败。您填写的内容已保留：请检查网络连接后再次点击按钮。",
      altcha: "防机器人验证未完成。请检查网络连接后重试。",
      tooMany: "您的网络提交次数过多。请稍候几分钟再试。",
      rejected: "部分信息未被接受。请检查表格后重试。",
      server: "服务暂时不可用。您填写的内容已保留：请稍后重试。",
    },
    successTitle: "您的申请已成功提交",
    successPartner: "我们的团队将在七天内与您联系，并向您发送合作资料。",
    successBuyer: "我们的团队将与您联系。采购方凭邀请参加训练营。",
    reference: "编号",
    chars: (n, max) => `${n} / ${max} 字符`,
  },
};
