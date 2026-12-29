import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { useUserStore } from '@/store/modules/user'
import { confirmLogin } from '@/utils/loginGuide'
import { HIGH_IDENTITIES } from '@/composables/useGaokaoModuleNav'

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'Home',
    component: () => import('@/views/home/index.vue'),
    meta: { title: '首页' },
  },
  {
    path: '/coming-soon',
    name: 'ComingSoon',
    component: () => import('@/views/ComingSoon.vue'),
    meta: { title: '敬请期待' },
  },
  {
    path: '/middle',
    name: 'MiddleSchoolFiles',
    component: () => import('@/views/fileload/FileLoadPage.vue'),
    props: { audience: 'middle', title: '初中专栏' },
    // 列表公开免登录；点卡片详情仍由页面内做登录/VIP 引导
    meta: { title: '初中专栏' },
  },
  {
    path: '/high',
    name: 'HighSchoolFiles',
    component: () => import('@/views/fileload/FileLoadPage.vue'),
    props: { audience: 'high', title: '高中专栏', identityOptions: HIGH_IDENTITIES },
    meta: { title: '高中专栏' },
  },
  {
    path: '/middle/:id',
    name: 'MiddleSchoolFileDetail',
    component: () => import('@/views/fileload/FileLoadDetail.vue'),
    props: { audience: 'middle', title: '初中专栏' },
    meta: { title: '初中文件详情', requiresAuth: true },
  },
  {
    path: '/high/:id',
    name: 'HighSchoolFileDetail',
    component: () => import('@/views/fileload/FileLoadDetail.vue'),
    props: { audience: 'high', title: '高中专栏' },
    meta: { title: '高中文件详情', requiresAuth: true },
  },
  {
    path: '/college',
    name: 'CollegeFiles',
    component: () => import('@/views/fileload/FileLoadPage.vue'),
    props: { audience: 'college', title: '大学专栏' },
    // 列表/筛选接口后端需登录：路由层先行引导，避免未登录请求 401 触发"登录已过期"弹窗
    meta: { title: '大学专栏', requiresAuth: true },
  },
  {
    path: '/college/:id',
    name: 'CollegeFileDetail',
    component: () => import('@/views/fileload/FileLoadDetail.vue'),
    props: { audience: 'college', title: '大学专栏' },
    meta: { title: '大学文件详情', requiresAuth: true },
  },
  {
    path: '/civil-service',
    name: 'CivilServiceFiles',
    component: () => import('@/views/fileload/FileLoadPage.vue'),
    // 面向人群由路由 props 写死唯一固定值（考公人）；列表/筛选接口后端需登录
    props: { audience: 'civil-service', title: '考公专栏', stage: '考公人' },
    meta: { title: '考公专栏', requiresAuth: true },
  },
  {
    path: '/civil-service/:id',
    name: 'CivilServiceFileDetail',
    component: () => import('@/views/fileload/FileLoadDetail.vue'),
    props: { audience: 'civil-service', title: '考公专栏' },
    meta: { title: '考公文件详情', requiresAuth: true },
  },
  {
    path: '/postgrad-exam',
    name: 'PostgradExamFiles',
    component: () => import('@/views/fileload/FileLoadPage.vue'),
    // 面向人群由路由 props 写死唯一固定值（考研人）；列表/筛选接口后端需登录
    props: { audience: 'postgrad-exam', title: '考研专栏', stage: '考研人' },
    meta: { title: '考研专栏', requiresAuth: true },
  },
  {
    path: '/postgrad-exam/:id',
    name: 'PostgradExamFileDetail',
    component: () => import('@/views/fileload/FileLoadDetail.vue'),
    props: { audience: 'postgrad-exam', title: '考研专栏' },
    meta: { title: '考研文件详情', requiresAuth: true },
  },
  {
    path: '/graduate',
    name: 'GraduateFiles',
    component: () => import('@/views/fileload/FileLoadPage.vue'),
    // 面向人群由路由 props 写死唯一固定值（研究生）；列表/筛选接口后端需登录
    props: { audience: 'graduate', title: '研究生专栏', stage: '研究生' },
    meta: { title: '研究生专栏', requiresAuth: true },
  },
  {
    path: '/graduate/:id',
    name: 'GraduateFileDetail',
    component: () => import('@/views/fileload/FileLoadDetail.vue'),
    props: { audience: 'graduate', title: '研究生专栏' },
    meta: { title: '研究生文件详情', requiresAuth: true },
  },
  {
    path: '/gaokao',
    name: 'GaokaoEntry',
    component: () => import('@/views/gaokao/index.vue'),
    meta: { title: '高考报志愿' },
  },
  {
    path: '/gaokao/groups',
    name: 'GaokaoGroups',
    component: () => import('@/views/gaokao/Groups.vue'),
    meta: { title: '专业组查询' },
  },
  {
    path: '/gaokao/special',
    name: 'GaokaoSpecialChannels',
    component: () => import('@/views/gaokao/SpecialChannels.vue'),
    meta: { title: '特殊通道' },
  },
  {
    path: '/gaokao/channel/:id',
    name: 'GaokaoChannelUniversities',
    component: () => import('@/views/gaokao/ChannelUniversities.vue'),
    meta: { title: '通道大学', requiresAuth: true },
  },
  {
    path: '/gaokao/strong-base/:id',
    name: 'GaokaoStrongBaseDetail',
    component: () => import('@/views/gaokao/StrongBaseDetail.vue'),
    meta: { title: '强基数据详情', requiresAuth: true },
  },
  {
    path: '/gaokao/toolkit',
    name: 'GaokaoToolkit',
    component: () => import('@/views/gaokao/Toolkit.vue'),
    meta: { title: '高考百宝箱' },
  },
  {
    path: '/gaokao/plans',
    name: 'GaokaoPlans',
    component: () => import('@/views/gaokao/PlansList.vue'),
    meta: { title: '志愿表', requiresAuth: true },
  },
  {
    path: '/gaokao/plans/:id',
    name: 'GaokaoPlanDetail',
    component: () => import('@/views/gaokao/PlanDetail.vue'),
    meta: { title: '志愿表详情', requiresAuth: true },
  },
  {
    path: '/gaokao/pdf-history/:planId',
    name: 'PdfHistory',
    component: () => import('@/views/gaokao/PdfHistory.vue'),
    meta: { title: 'AI报告记录', requiresAuth: true },
  },
  {
    path: '/gaokao/pdf-report/:recordId',
    name: 'PdfReportDetail',
    component: () => import('@/views/gaokao/PdfReportDetail.vue'),
    meta: { title: 'AI分析报告', requiresAuth: true },
  },
  {
    path: '/login',
    name: 'Login',
    component: () => import('@/views/login/index.vue'),
    meta: { title: '登录', layout: 'blank' },
  },
  {
    path: '/register',
    name: 'Register',
    component: () => import('@/views/register/index.vue'),
    meta: { title: '注册', layout: 'blank' },
  },
  {
    path: '/forgot-password',
    name: 'ForgotPassword',
    component: () => import('@/views/forgot-password/index.vue'),
    meta: { title: '重置密码', layout: 'blank' },
  },
  {
    path: '/profile',
    name: 'Profile',
    component: () => import('@/views/profile/index.vue'),
    meta: { title: '个人中心', requiresAuth: true },
  },
  {
    path: '/teacher/consultations',
    name: 'TeacherConsultations',
    component: () => import('@/views/teacher/consultations/index.vue'),
    meta: { title: '咨询留言', requiresAuth: true, requiresTeacher: true },
  },
  {
    path: '/teacher/students',
    name: 'TeacherStudents',
    component: () => import('@/views/teacher/students/index.vue'),
    meta: { title: '学生管理', requiresAuth: true, requiresTeacher: true },
  },
  {
    path: '/teacher/students/:studentId/fill',
    name: 'TeacherStudentFill',
    component: () => import('@/views/teacher/students/Fill.vue'),
    meta: { title: '学生志愿填报', requiresAuth: true, requiresTeacher: true },
  },
  {
    path: '/teacher/students/:studentId/plan',
    name: 'TeacherStudentPlan',
    component: () => import('@/views/teacher/students/Plan.vue'),
    meta: { title: '学生志愿表', requiresAuth: true, requiresTeacher: true },
  },
  {
    path: '/home/planner/:id',
    name: 'PlannerDetail',
    component: () => import('@/views/home/planner/Detail.vue'),
    meta: { title: '规划师详情' },
  },
  {
    path: '/home/institution/:id',
    name: 'InstitutionDetail',
    component: () => import('@/views/home/institution/Detail.vue'),
    meta: { title: '培训机构详情' },
  },
  {
    path: '/university',
    name: 'UniversityList',
    component: () => import('@/views/university/List.vue'),
    meta: { title: '院校列表' },
  },
  {
    path: '/university/:id',
    name: 'UniversityDetail',
    component: () => import('@/views/university/Detail.vue'),
    meta: { title: '院校详情', requiresAuth: true },
  },
  {
    path: '/university/admission-group/:groupId',
    name: 'AdmissionGroupDetail',
    component: () => import('@/views/university/AdmissionGroupDetail.vue'),
    meta: { title: '录取专业组详情', requiresAuth: true },
  },
  {
    path: '/university/:id/guide',
    name: 'UniversityGuide',
    redirect: (to) => {
      const cat = Array.isArray(to.query.cat) ? to.query.cat[0] : to.query.cat
      const { cat: _cat, ...query } = to.query
      return {
        path: `/university/${String(to.params.id)}`,
        query: {
          ...query,
          tab: cat === 'gallery' ? 'gallery' : 'guide',
        },
        hash: to.hash,
      }
    },
    meta: { title: '适应指南', requiresAuth: true },
  },
  {
    path: '/university/laboratory/:labId',
    name: 'LaboratoryDetail',
    component: () => import('@/views/university/LaboratoryDetail.vue'),
    meta: { title: '实验室详情', requiresAuth: true },
  },
  {
    path: '/university/departments/:deptId',
    name: 'DepartmentDetail',
    component: () => import('@/views/university/DepartmentDetail.vue'),
    meta: { title: '院系详情', requiresAuth: true },
  },
  {
    path: '/major',
    name: 'MajorList',
    component: () => import('@/views/major/List.vue'),
    meta: { title: '专业查询' }
  },
  {
    path: '/major/:id',
    name: 'MajorDetail',
    component: () => import('@/views/major/Detail.vue'),
    meta: { title: '专业详情', requiresAuth: true }
  },
  {
    path: '/postgrad-major',
    name: 'PostgradMajorList',
    component: () => import('@/views/major/PostgradList.vue'),
    meta: { title: '考研专业', requiresAuth: true }
  },
  {
    path: '/postgrad-major/:id',
    name: 'PostgradMajorDetail',
    component: () => import('@/views/major/PostgradDetail.vue'),
    meta: { title: '考研专业详情', requiresAuth: true }
  },
  {
    path: '/city',
    name: 'CityList',
    component: () => import('@/views/city/List.vue'),
    meta: { title: '城市查询' },
  },
  {
    path: '/city/:id',
    name: 'CityDetail',
    component: () => import('@/views/city/Detail.vue'),
    meta: { title: '城市详情', requiresAuth: true },
  },
  {
    path: '/industry',
    name: 'IndustryList',
    component: () => import('@/views/industry/List.vue'),
    meta: { title: '行业探索' },
  },
  {
    path: '/industry/:id',
    name: 'IndustryDetail',
    component: () => import('@/views/industry/Detail.vue'),
    meta: { title: '行业详情', requiresAuth: true },
  },
  {
    path: '/certificate',
    name: 'CertificateList',
    component: () => import('@/views/certificate/List.vue'),
    meta: { title: '职业技能证书' },
  },
  {
    path: '/competition',
    name: 'CompetitionList',
    component: () => import('@/views/competition/List.vue'),
    meta: { title: '大学科研与竞赛' },
  },
  {
    path: '/competition/:id',
    name: 'CompetitionDetail',
    component: () => import('@/views/competition/Detail.vue'),
    meta: { title: '竞赛详情', requiresAuth: true },
  },
  {
    path: '/enterprise',
    name: 'EnterpriseList',
    component: () => import('@/views/enterprise/List.vue'),
    meta: { title: '企业探索' },
  },
  {
    path: '/enterprise/:id/positions',
    name: 'EnterprisePositionList',
    component: () => import('@/views/enterprise/PositionList.vue'),
    meta: { title: '企业岗位', requiresAuth: true },
  },
  {
    path: '/employment/teacher',
    name: 'EmploymentTeacherList',
    component: () => import('@/views/employment/teacher/List.vue'),
    meta: { title: '教师招聘' },
  },
  {
    path: '/employment/teacher/:id',
    name: 'EmploymentTeacherDetail',
    component: () => import('@/views/employment/teacher/Detail.vue'),
    meta: { title: '教师岗位详情', requiresAuth: true },
  },
  {
    path: '/employment/healthcare',
    name: 'EmploymentHealthcareList',
    component: () => import('@/views/employment/healthcare/List.vue'),
    meta: { title: '医疗卫生招聘' },
  },
  {
    path: '/employment/healthcare/:id',
    name: 'EmploymentHealthcareDetail',
    component: () => import('@/views/employment/healthcare/Detail.vue'),
    meta: { title: '医疗卫生岗位详情', requiresAuth: true },
  },
  {
    path: '/employment/finance',
    name: 'EmploymentFinanceList',
    component: () => import('@/views/employment/finance/List.vue'),
    meta: { title: '金融银行招聘' },
  },
  {
    path: '/employment/finance/:id',
    name: 'EmploymentFinanceDetail',
    component: () => import('@/views/employment/finance/Detail.vue'),
    meta: { title: '金融银行岗位详情', requiresAuth: true },
  },
  {
    path: '/employment/grassroots',
    name: 'EmploymentGrassrootsList',
    component: () => import('@/views/employment/grassroots/List.vue'),
    meta: { title: '基层服务招聘' },
  },
  {
    path: '/employment/grassroots/:id',
    name: 'EmploymentGrassrootsDetail',
    component: () => import('@/views/employment/grassroots/Detail.vue'),
    meta: { title: '基层服务岗位详情', requiresAuth: true },
  },
  {
    path: '/employment/community',
    name: 'EmploymentCommunityList',
    component: () => import('@/views/employment/community/List.vue'),
    meta: { title: '社区招聘' },
  },
  {
    path: '/employment/community/:id',
    name: 'EmploymentCommunityDetail',
    component: () => import('@/views/employment/community/Detail.vue'),
    meta: { title: '社区岗位详情', requiresAuth: true },
  },
  {
    path: '/employment/welfare',
    name: 'EmploymentWelfareList',
    component: () => import('@/views/employment/welfare/List.vue'),
    meta: { title: '公益招聘' },
  },
  {
    path: '/employment/welfare/:id',
    name: 'EmploymentWelfareDetail',
    component: () => import('@/views/employment/welfare/Detail.vue'),
    meta: { title: '公益性岗位详情', requiresAuth: true },
  },
  {
    path: '/employment/civil',
    name: 'EmploymentCivilList',
    component: () => import('@/views/employment/civil/List.vue'),
    meta: { title: '公务员考试' },
  },
  {
    path: '/employment/civil/:id',
    name: 'EmploymentCivilDetail',
    component: () => import('@/views/employment/civil/Detail.vue'),
    meta: { title: '公务员岗位详情', requiresAuth: true },
  },
  {
    path: '/employment/institution',
    name: 'EmploymentInstitutionList',
    component: () => import('@/views/employment/institution/List.vue'),
    meta: { title: '事业单位招聘' },
  },
  {
    path: '/employment/institution/:id',
    name: 'EmploymentInstitutionDetail',
    component: () => import('@/views/employment/institution/Detail.vue'),
    meta: { title: '事业编岗位详情', requiresAuth: true },
  },
  {
    path: '/employment/military',
    name: 'EmploymentMilitaryList',
    component: () => import('@/views/employment/military/List.vue'),
    meta: { title: '部队文职招聘' },
  },
  {
    path: '/employment/military/:id',
    name: 'EmploymentMilitaryDetail',
    component: () => import('@/views/employment/military/Detail.vue'),
    meta: { title: '部队文职岗位详情', requiresAuth: true },
  },
  {
    path: '/employment/selection',
    name: 'EmploymentSelectionList',
    component: () => import('@/views/employment/selection/List.vue'),
    meta: { title: '选调生招聘' },
  },
  {
    path: '/employment/selection/:id',
    name: 'EmploymentSelectionDetail',
    component: () => import('@/views/employment/selection/Detail.vue'),
    meta: { title: '选调生岗位详情', requiresAuth: true },
  },
  {
    path: '/postgraduate',
    name: 'PostgraduateOverview',
    component: () => import('@/views/postgraduate/index.vue'),
    meta: { title: '研究生专栏' },
  },
  {
    path: '/postgraduate/first-year',
    name: 'PostgraduateFirstYear',
    component: () => import('@/views/postgraduate/first-year.vue'),
    meta: { title: '研一信息' },
  },
  {
    path: '/postgraduate/second-year',
    name: 'PostgraduateSecondYear',
    component: () => import('@/views/postgraduate/second-year.vue'),
    meta: { title: '研二信息' },
  },
  {
    path: '/postgraduate/third-year',
    name: 'PostgraduateThirdYear',
    component: () => import('@/views/postgraduate/third-year.vue'),
    meta: { title: '研三信息' },
  },
  {
    path: '/postgraduate/phd',
    name: 'PostgraduatePhd',
    component: () => import('@/views/postgraduate/phd.vue'),
    meta: { title: '申博信息' },
  },
  {
    // 旧「特殊招生通道」页已并入高考模块：保留重定向，避免旧链接 404
    path: '/special',
    redirect: '/gaokao/special',
  },
  {
    path: '/english',
    name: 'EnglishCet',
    component: () => import('@/views/english/Index.vue'),
    meta: { title: '英语四六级' },
  },
  {
    path: '/special/channel/:id',
    redirect: (to) => ({ path: `/gaokao/channel/${to.params.id}` }),
  },
  {
    path: '/special/strong-base/:id',
    redirect: (to) => ({ path: `/gaokao/strong-base/${to.params.id}` }),
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'NotFound',
    component: () => import('@/views/error/404.vue'),
    meta: { title: '页面不存在', layout: 'blank' },
  },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) {
      return savedPosition
    }
    if (to.hash && to.hash.length > 1 && typeof document !== 'undefined' && document.querySelector(to.hash)) {
      return { el: to.hash, top: 140, behavior: 'smooth' }
    }
    // 同页面仅 query 变化的导航（如首页切换图谱视图、列表分页/筛选）
    // 不滚动到顶端，保持当前位置
    if (to.path === from.path) {
      return false
    }
    return { top: 0 }
  },
})

// 路由守卫
router.beforeEach(async (to, _from, next) => {
  // 设置页面标题
  document.title = `${to.meta.title || '海枫未来规划院'}`

  // 检查是否需要登录
  if (to.meta.requiresAuth) {
    const userStore = useUserStore()

    if (!userStore.isLoggedIn()) {
      // 存储目标路由
      userStore.setRedirectPath(to.fullPath)

      if (await confirmLogin()) {
        next({ name: 'Login' })
      } else {
        next(false)
      }
      return
    }
  }

  // 需要老师身份：会员账号被授予 is_teacher 才可进入教师端
  if (to.meta.requiresTeacher) {
    const userStore = useUserStore()
    if (!userStore.userInfo?.teacher) {
      // 本地缓存可能是授予前的旧值，实时拉一次
      await userStore.fetchUserInfo()
    }
    if (!userStore.userInfo?.teacher) {
      next({ name: 'Profile' })
      return
    }
  }

  // 教师身份期间不展示个人志愿表入口（旧档案/旧志愿表保留在库，撤销教师身份后自动恢复可见）
  if (to.meta.requiresAuth && (to.path === '/gaokao/plans' || to.path.startsWith('/gaokao/plans/'))) {
    const userStore = useUserStore()
    if (userStore.userInfo?.teacher) {
      next({ name: 'TeacherStudents' })
      return
    }
  }

  next()
})

export default router
