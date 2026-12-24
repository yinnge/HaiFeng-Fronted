// apps/user/src/components/gaokao/diagnosisFields.ts
// 「防掉档诊断」字段元数据：分组、控件、枚举取值与逐字段 hover 说明。
// 枚举取值与后端 GaokaoProfileEnums / V102 CHECK 约束一一对应；民族为 GB 3304 两位代码。
import type { GaokaoArchiveForm } from '@/api/gaokao'

export type DiagnosisFieldType = 'number' | 'text' | 'textarea' | 'select' | 'tri-bool' | 'date'

export interface DiagnosisOption {
  label: string
  value: string
}

export interface DiagnosisField {
  key: keyof GaokaoArchiveForm
  label: string
  type: DiagnosisFieldType
  /** 鼠标移到 label 上浮出的白话说明：解释这个字段有什么用 */
  tip: string
  /** 下拉选项；字符串数组时 label === value */
  options?: (string | DiagnosisOption)[]
  /** 数字/文本单位后缀（如 分 / 元/年 / 秒） */
  unit?: string
  placeholder?: string
  min?: number
  max?: number
  /** 两列网格中是否独占整行（长文本用） */
  span?: 2
}

export interface DiagnosisGroup {
  title: string
  desc: string
  fields: DiagnosisField[]
}

/** GB 3304 民族代码（56 个民族 + 99 其他），提交两位代码，展示中文名称 */
export const ETHNICITY_OPTIONS: DiagnosisOption[] = [
  { label: '汉族', value: '01' },
  { label: '蒙古族', value: '02' },
  { label: '回族', value: '03' },
  { label: '藏族', value: '04' },
  { label: '维吾尔族', value: '05' },
  { label: '苗族', value: '06' },
  { label: '彝族', value: '07' },
  { label: '壮族', value: '08' },
  { label: '布依族', value: '09' },
  { label: '朝鲜族', value: '10' },
  { label: '满族', value: '11' },
  { label: '侗族', value: '12' },
  { label: '瑶族', value: '13' },
  { label: '白族', value: '14' },
  { label: '土家族', value: '15' },
  { label: '哈尼族', value: '16' },
  { label: '哈萨克族', value: '17' },
  { label: '傣族', value: '18' },
  { label: '黎族', value: '19' },
  { label: '傈僳族', value: '20' },
  { label: '佤族', value: '21' },
  { label: '畲族', value: '22' },
  { label: '高山族', value: '23' },
  { label: '拉祜族', value: '24' },
  { label: '水族', value: '25' },
  { label: '东乡族', value: '26' },
  { label: '纳西族', value: '27' },
  { label: '景颇族', value: '28' },
  { label: '柯尔克孜族', value: '29' },
  { label: '土族', value: '30' },
  { label: '达斡尔族', value: '31' },
  { label: '仫佬族', value: '32' },
  { label: '羌族', value: '33' },
  { label: '布朗族', value: '34' },
  { label: '撒拉族', value: '35' },
  { label: '毛南族', value: '36' },
  { label: '仡佬族', value: '37' },
  { label: '锡伯族', value: '38' },
  { label: '阿昌族', value: '39' },
  { label: '普米族', value: '40' },
  { label: '塔吉克族', value: '41' },
  { label: '怒族', value: '42' },
  { label: '乌孜别克族', value: '43' },
  { label: '俄罗斯族', value: '44' },
  { label: '鄂温克族', value: '45' },
  { label: '德昂族', value: '46' },
  { label: '保安族', value: '47' },
  { label: '裕固族', value: '48' },
  { label: '京族', value: '49' },
  { label: '塔塔尔族', value: '50' },
  { label: '独龙族', value: '51' },
  { label: '鄂伦春族', value: '52' },
  { label: '赫哲族', value: '53' },
  { label: '门巴族', value: '54' },
  { label: '珞巴族', value: '55' },
  { label: '基诺族', value: '56' },
  { label: '其他', value: '99' },
]

const TRI_BOOL_OPTIONS: DiagnosisOption[] = [
  { label: '是', value: '是' },
  { label: '否', value: '否' },
  { label: '未填', value: '' },
]

export const diagnosisGroups: DiagnosisGroup[] = [
  {
    title: '政策加分 · 位次口径',
    desc: '加分直接影响一分一段表位次和线差，填错会算偏安全系数',
    fields: [
      {
        key: 'policyBonus',
        label: '政策性加分',
        type: 'number',
        min: 0,
        max: 50,
        unit: '分',
        placeholder: '无加分填 0 或留空',
        tip: '如果有加分项，请填写额外的加分分数，常见于烈士子女、少数民族、退役军人等。系统按「文化分 + 加分」的投档总分查位次和算线差，并会自动重新查询位次。',
      },
      {
        key: 'rankSource',
        label: '位次来源',
        type: 'select',
        options: ['系统查询', '用户自定义'],
        tip: '标记当前位次是系统按一分一段表查出来的，还是你自己手动填的。用于后续核对位次准确性，出问题能快速定位。',
      },
    ],
  },
  {
    title: '基础信息 · 体检与单科',
    desc: '性别、外语语种、语数单科与体检指标是约束字典最常见的判断字段，填全才能准确拦截限报专业',
    fields: [
      {
        key: 'gender',
        label: '性别',
        type: 'select',
        options: ['男', '女'],
        tip: '军校、航海、护理等招生计划按男女分列，填写后系统才能判断性别限制条件。',
      },
      {
        key: 'foreignLanguage',
        label: '外语语种',
        type: 'select',
        options: ['英语', '日语', '俄语', '德语', '法语', '西班牙语', '其他'],
        tip: '高考外语语种。部分外语类、中外合作专业只招英语语种或限定小语种。',
      },
      {
        key: 'scoreChinese',
        label: '语文成绩',
        type: 'number',
        min: 0,
        max: 300,
        unit: '分',
        placeholder: '如 115',
        tip: '语文单科成绩。汉语言文学、师范、法学等专业可能设置单科分数门槛。',
      },
      {
        key: 'scoreMath',
        label: '数学成绩',
        type: 'number',
        min: 0,
        max: 300,
        unit: '分',
        placeholder: '如 120',
        tip: '数学单科成绩。理工、经管、计算机类专业常见单科要求。',
      },
      {
        key: 'isColorBlind',
        label: '是否色盲',
        type: 'tri-bool',
        options: TRI_BOOL_OPTIONS,
        tip: '高考体检结论中的色盲项。医学、化工、艺术、交通等专业常设硬性限制。',
      },
      {
        key: 'isColorWeak',
        label: '是否色弱',
        type: 'tri-bool',
        options: TRI_BOOL_OPTIONS,
        tip: '高考体检结论中的色弱项。医学、药学、生物、食品等专业可能受限。',
      },
      {
        key: 'visionLeft',
        label: '左眼视力',
        type: 'number',
        min: 0,
        max: 5.5,
        placeholder: '如 4.8',
        tip: '左眼裸眼或矫正视力（按体检表填写），需配合「视力类型」区分裸眼/矫正。',
      },
      {
        key: 'visionRight',
        label: '右眼视力',
        type: 'number',
        min: 0,
        max: 5.5,
        placeholder: '如 4.8',
        tip: '右眼裸眼或矫正视力（按体检表填写），军校、航海、飞行等专业有硬性要求。',
      },
      {
        key: 'hasSmellDisorder',
        label: '嗅觉迟钝',
        type: 'tri-bool',
        options: TRI_BOOL_OPTIONS,
        tip: '高考体检嗅觉项。医学、食品、化工等专业对嗅觉有明确要求。',
      },
      {
        key: 'heightCm',
        label: '身高',
        type: 'number',
        min: 100,
        max: 250,
        unit: 'cm',
        placeholder: '如 170',
        tip: '军校、公安、司法、师范、航空服务等专业设有身高门槛，按体检表填写。',
      },
      {
        key: 'weightKg',
        label: '体重',
        type: 'number',
        min: 20,
        max: 200,
        unit: 'kg',
        placeholder: '如 60',
        tip: '部分军校、公安、体育类专业按体重或 BMI 筛选，按体检表填写。',
      },
      {
        key: 'isLeftHanded',
        label: '是否左利手',
        type: 'tri-bool',
        options: TRI_BOOL_OPTIONS,
        tip: '部分医学、口腔、特殊操作类专业对左利手有限制。',
      },
      {
        key: 'hasTattoo',
        label: '是否有纹身',
        type: 'tri-bool',
        options: TRI_BOOL_OPTIONS,
        tip: '军校、公安、司法类院校体检通常要求无纹身。',
      },
      {
        key: 'hasScar',
        label: '是否有面部疤痕',
        type: 'tri-bool',
        options: TRI_BOOL_OPTIONS,
        tip: '军校、公安、空乘、表演类专业对面部外观有要求。',
      },
      {
        key: 'hasStutter',
        label: '是否口吃',
        type: 'tri-bool',
        options: TRI_BOOL_OPTIONS,
        tip: '师范、播音主持、外语、公安面试等专业对语言表达有要求。',
      },
      {
        key: 'isFreshGraduate',
        label: '是否应届生',
        type: 'tri-bool',
        options: TRI_BOOL_OPTIONS,
        tip: '部分专项计划、军校及提前批专业仅限应届高中毕业生报考。',
      },
    ],
  },
  {
    title: '专项计划 · 户籍与学籍',
    desc: '国家专项、地方专项、高校专项按户籍县和本地就读年限审核，填全才能准确判断资格',
    fields: [
      {
        key: 'ethnicity',
        label: '民族',
        type: 'select',
        options: ETHNICITY_OPTIONS,
        tip: '选择民族后系统按 GB 3304 国家标准代码提交，用于匹配预科班、少数民族班等仅招特定民族的招生计划。',
      },
      {
        key: 'householdType',
        label: '户籍类型',
        type: 'select',
        options: ['农村户籍', '城镇户籍'],
        tip: '部分专项计划仅面向农村户籍考生，填写后系统才能判断是否满足报考条件。',
      },
      {
        key: 'householdCountyCode',
        label: '户籍县代码',
        type: 'text',
        placeholder: '6 位数字，如 140100',
        tip: '填户籍所在县（区）的 6 位行政区划代码，不是简单勾「是否贫困县」。专项计划要精确到县，国家专项、地方专项都按这个代码匹配。',
      },
      {
        key: 'schoolCountyCode',
        label: '学籍县代码',
        type: 'text',
        placeholder: '6 位数字，如 140100',
        tip: '填高中学籍所在县的 6 位行政区划代码。多数专项计划要求学籍与户籍同县，系统用它和户籍县代码比对。',
      },
      {
        key: 'localStudyYears',
        label: '本地实际就读年限',
        type: 'number',
        min: 0,
        max: 12,
        unit: '年',
        placeholder: '如 3',
        tip: '在户籍县高中实际就读的年数。专项计划通常要求本地实际就读满 3 年，仅挂学籍不算。',
      },
      {
        key: 'guardianHouseholdSame',
        label: '监护人户籍同县',
        type: 'tri-bool',
        options: TRI_BOOL_OPTIONS,
        tip: '父亲、母亲或法定监护人的户籍是否与你同在户籍县。国家专项要求监护人户籍同县，只看考生本人户籍不够。',
      },
      {
        key: 'isPovertyCounty',
        label: '是否贫困县户籍',
        type: 'tri-bool',
        options: TRI_BOOL_OPTIONS,
        tip: '户籍是否在原集中连片特困地区/国家级贫困县。部分地方专项和高校专项以此为附加条件，不确定可留空。',
      },
      {
        key: 'specialPlanSignupStatus',
        label: '高校专项报名状态',
        type: 'select',
        options: ['未报名', '待审核', '通过', '不通过'],
        tip: '高校专项需 4 月在网上报名、5 月高校初审，这是独立事实，系统推不出来。只有审核「通过」才能报高校专项计划。',
      },
    ],
  },
  {
    title: '外语 · 体检与身份条件',
    desc: '军校、医学、航海、外语类等专业有硬性体检与身份门槛',
    fields: [
      {
        key: 'scoreForeignLanguage',
        label: '外语成绩',
        type: 'number',
        min: 0,
        max: 300,
        unit: '分',
        tip: '高考外语科目成绩，日语、俄语等小语种也填在这里。外语类专业及部分中外合作项目会看单科外语分数。',
      },
      {
        key: 'oralExamLevel',
        label: '外语口试等级',
        type: 'select',
        options: ['优', '良', '合格', '不合格', '未考'],
        tip: '山西等省份报考外语类专业须参加外语口试，这是硬条件。没参加过就选「未考」，系统会避开要求口试的专业。',
      },
      {
        key: 'visionType',
        label: '视力类型',
        type: 'select',
        options: ['裸眼', '矫正'],
        tip: '填「裸眼」还是「矫正」视力。军校要求裸眼（任何一眼低于 4.8 不合格），临床医学一般接受矫正视力，不区分会误判。',
      },
      {
        key: 'hearing',
        label: '听力状况',
        type: 'select',
        options: ['正常', '听力异常', '听力障碍'],
        tip: '航海、医学、外语、音乐等专业对听力有明确要求，如实填写可避免被退档。',
      },
      {
        key: 'isSingleColorRecognizable',
        label: '单色识别能力',
        type: 'tri-bool',
        options: TRI_BOOL_OPTIONS,
        tip: '能否准确识别红、黄、绿、蓝、紫中任一颜色。部分院校章程要求「能准确识别任一颜色」，比单纯的色盲/色弱判断更细。',
      },
      {
        key: 'infectiousDisease',
        label: '传染病史',
        type: 'select',
        options: ['无', '乙肝', '结核', '其他'],
        tip: '有无乙肝、结核等传染病。医学、食品、幼教等专业受限，具体病种可补充在「其他疾病」里。',
      },
      {
        key: 'birthDate',
        label: '出生日期',
        type: 'date',
        tip: '军校一般限 17–20 周岁，公安院校限 16–22 周岁。填了出生日期系统才能判断年龄是否超线。',
      },
      {
        key: 'maritalStatus',
        label: '婚姻状况',
        type: 'select',
        options: ['未婚', '已婚'],
        tip: '部分军校明确要求未婚，如实填写可避开硬性限制。',
      },
      {
        key: 'politicalStatus',
        label: '政治面貌',
        type: 'select',
        options: ['党员', '预备党员', '团员', '群众'],
        tip: '党员、预备党员、团员或群众。军校、公安及部分特殊院校对政治面貌有要求。',
      },
      {
        key: 'politicalReviewStatus',
        label: '政审情况',
        type: 'select',
        options: ['合格', '不合格', '未政审'],
        tip: '军校、公安、司法等特殊院校须通过政审（含直系亲属）。尚未参加政审就选「未政审」，系统不会当成合格。',
      },
      {
        key: 'otherHealthConditions',
        label: '其他疾病或身体状况',
        type: 'textarea',
        span: 2,
        placeholder: '如近视度数、慢性疾病、过敏等，没有可留空',
        tip: '补充其他可能影响录取的身体状况，如近视度数、慢性病、过敏、手术史等，供体检受限专业比对；无特殊情况可跳过。',
      },
    ],
  },
  {
    title: '公安 · 司法体能测评',
    desc: '报考公安、司法类院校需参加体能测评，填成绩可提前识别达标风险',
    fields: [
      {
        key: 'fitness50m',
        label: '50 米跑',
        type: 'number',
        min: 0,
        max: 60,
        unit: '秒',
        placeholder: '如 7.5',
        tip: '公安、司法院校体能测评项目之一，填秒数（如 7.5 秒）。没测过可留空。',
      },
      {
        key: 'fitnessLongJump',
        label: '立定跳远',
        type: 'number',
        min: 0,
        max: 400,
        unit: '厘米',
        placeholder: '如 210',
        tip: '体能测评中的立定跳远成绩，单位为厘米（如 210 厘米），用于对照公安院校男女达标线。',
      },
      {
        key: 'fitness1000m',
        label: '1000 米跑',
        type: 'number',
        min: 0,
        max: 600,
        unit: '秒',
        placeholder: '如 220',
        tip: '体能测评中的中长跑成绩，按秒填写（如 3 分 40 秒填 220），用于判断是否达到公安院校耐力标准。',
      },
      {
        key: 'fitnessPullup',
        label: '引体向上',
        type: 'number',
        min: 0,
        max: 100,
        unit: '次',
        placeholder: '如 10',
        tip: '体能测评中的引体向上次数（女生部分院校以仰卧起坐替代），填完成次数即可，未测可留空。',
      },
    ],
  },
  {
    title: '意向 · 费用（AI 推荐输入）',
    desc: '决定 AI 推荐哪些专业、城市和价位的院校',
    fields: [
      {
        key: 'intendedMajor',
        label: '意向专业',
        type: 'text',
        placeholder: '如：计算机、临床医学、法学',
        tip: '你最想学的专业方向，是 AI 推荐的核心输入。可写多个，用顿号或逗号隔开。',
      },
      {
        key: 'targetCity',
        label: '意向城市',
        type: 'text',
        placeholder: '如：太原、北京、上海',
        tip: '希望将来读书或发展的城市，AI 会优先推荐这些地区的院校，避开你不想去的城市。',
      },
      {
        key: 'budgetTotal',
        label: '四年总预算',
        type: 'number',
        min: 0,
        max: 2000000,
        unit: '元',
        placeholder: '如 200000',
        tip: '大学四年学费 + 生活费总共能承受的预算（元），不是每年上限。AI 据此控制推荐院校的整体花费。',
      },
      {
        key: 'tuitionAffordability',
        label: '学费承受度',
        type: 'number',
        min: 0,
        max: 500000,
        unit: '元/年',
        placeholder: '如 20000',
        tip: '每年愿意承担的学费上限（元/年），用于筛选民办公助、中外合作等高学费项目；填数字才能做「学费不高于」的比较。',
      },
      {
        key: 'acceptAbroad',
        label: '是否接受出国',
        type: 'tri-bool',
        options: TRI_BOOL_OPTIONS,
        tip: '是否接受中外合作办学、交换生或出国深造。选「否」时 AI 不会推荐需要出国的项目。',
      },
      {
        key: 'careerDevPath',
        label: '发展定位',
        type: 'select',
        options: ['本科就业', '考研深造', '并行'],
        tip: '毕业后更倾向于直接就业、继续考研还是两手准备。AI 会结合定位推荐更看重学科实力还是就业资源的院校。',
      },
      {
        key: 'stayInProvince',
        label: '是否必须留本省',
        type: 'tri-bool',
        options: TRI_BOOL_OPTIONS,
        tip: '是否只考虑本省高校。选「是」时推荐范围会限定在本省，选「否」则全国院校都纳入。',
      },
      {
        key: 'familyResources',
        label: '家庭资源',
        type: 'textarea',
        span: 2,
        placeholder: '如：父母在体制内/医疗/教育/金融等行业',
        tip: '家庭在体制内、医疗、教育、金融等行业是否有资源可助力就业？AI 会据此评估行业与地域适配度，可大致描述或留空。',
      },
    ],
  },
  {
    title: '性格 · 工作方式偏好（AI 推荐输入）',
    desc: '帮助 AI 避开你排斥的工作环境和行业',
    fields: [
      {
        key: 'personalityTraits',
        label: '性格特质',
        type: 'textarea',
        span: 2,
        placeholder: '如：活泼开朗、沉稳内敛、善于沟通、喜欢独立思考',
        tip: '描述你的性格特点，越具体越好，AI 会据此匹配适合的专业和职业方向。',
      },
      {
        key: 'interestDirection',
        label: '兴趣倾向',
        type: 'textarea',
        span: 2,
        placeholder: '如：计算机、医学、教育、金融、艺术等',
        tip: '你对哪些学科或领域感兴趣？可以多写几个，AI 会据此推荐相关专业。',
      },
      {
        key: 'acceptGrassroot',
        label: '是否接受基层岗位',
        type: 'tri-bool',
        options: TRI_BOOL_OPTIONS,
        tip: '基层岗位指乡镇、街道、社区、村等一线岗位（如基层公务员、乡村教师），环境较艰苦但发展空间大；选「否」则避开。',
      },
      {
        key: 'acceptShiftWork',
        label: '是否接受倒班',
        type: 'tri-bool',
        options: TRI_BOOL_OPTIONS,
        tip: '倒班指轮班工作（如三班倒），常见于医院、工厂、电力、通信等行业；不接受可提前排除这类岗位。',
      },
      {
        key: 'acceptNightWork',
        label: '是否接受夜班',
        type: 'tri-bool',
        options: TRI_BOOL_OPTIONS,
        tip: '夜班指需要夜间工作的岗位，如医护、警察、客服等常有夜班安排。',
      },
      {
        key: 'acceptBusinessTrip',
        label: '是否接受长期出差',
        type: 'tri-bool',
        options: TRI_BOOL_OPTIONS,
        tip: '长期出差指频繁或长时间离开常住地工作，常见于销售、工程、审计、咨询等行业。',
      },
      {
        key: 'acceptRelocation',
        label: '是否接受异地工作',
        type: 'tri-bool',
        options: TRI_BOOL_OPTIONS,
        tip: '是否愿意到其他城市长期工作生活，需考虑离家距离与生活成本。',
      },
      {
        key: 'rejectedIndustries',
        label: '排斥行业/岗位',
        type: 'textarea',
        span: 2,
        placeholder: '如：化工、军工、销售、高危行业（可不填）',
        tip: '明确不接受的行业或岗位，如化工、军工、销售、高危行业等；AI 推荐时会主动避开。',
      },
      {
        key: 'rejectedDirection',
        label: '排斥方向',
        type: 'textarea',
        span: 2,
        placeholder: '如：不想做临床、不想进工厂、不想当老师（可不填）',
        tip: '明确不想从事的方向或领域，如不想做临床、不想进工厂、不想当老师；AI 会避开这些方向。',
      },
    ],
  },
]

/** 诊断表单可填写的全部字段（用于统计完成度） */
export const diagnosisFields: DiagnosisField[] = diagnosisGroups.flatMap((g) => g.fields)

/** 三态布尔显示值 → 后端布尔值（未填返回 undefined，不覆盖已有值） */
export function triBoolToValue(v: string | undefined): boolean | undefined {
  if (v === '是') return true
  if (v === '否') return false
  return undefined
}

/** 后端布尔值 → 三态显示值 */
export function valueToTriBool(v: boolean | null | undefined): string {
  if (v == null) return ''
  return v ? '是' : '否'
}

/** 归一化下拉选项 */
export function normalizeOptions(options?: (string | DiagnosisOption)[]): DiagnosisOption[] {
  return (options || []).map((o) => (typeof o === 'string' ? { label: o, value: o } : o))
}
