import type { Language, SavedValidationReport } from '../types/validation.ts';

export interface StarterBrief {
  label: string;
  brief: string;
}

export const STARTER_BRIEFS: Record<Language, StarterBrief[]> = {
  fa: [
    {
      label: 'دستیار هوشمند پرونده پزشکی برای کلینیک‌های کوچک',
      brief:
        'یک پلتفرم SaaS برای کلینیک‌های ۲ تا ۵ پزشکه که مکالمه دوزبانه پزشک و بیمار را ضبط و رونویسی می‌کند، خلاصه ساختاریافته پرونده بالینی می‌سازد و هم‌زمان نوبت‌دهی آنلاین، یادآور پیامکی و پر کردن خودکار لیست انتظار در صورت کنسلی را مدیریت می‌کند. قیمت هدف ماهانه ۶۹ دلار به ازای هر پزشک است.',
    },
    {
      label: 'مرکز مدیریت سفارش اینستاگرام و واتساپ فروشگاه‌ها',
      brief:
        'یک ابزار B2B برای فروشگاه‌های آنلاین و رستوران‌های کوچک که سفارش‌ها و پیام‌های صوتی مشتریان در دایرکت اینستاگرام و واتساپ را یکپارچه می‌کند، با هوش مصنوعی پاسخ سوالات پیگیری سفارش را می‌دهد و بدون گرفتن کارمزد درصدی، لینک پرداخت و رهگیری ارسال ایجاد می‌کند.',
    },
    {
      label: 'ابزار بازبینی امنیتی و خودکار کد (PR) برای تیم‌های کوچک',
      brief:
        'یک ربات بازبینی Pull Request در گیت‌هاب که به جای کامنت‌های ریز و مزاحم استایل کد، صرفاً باگ‌های همزمانی (race conditions)، آسیب‌پذیری‌های امنیتی و مشکلات کارایی دیتابیس را پیدا می‌کند و امکان نصب سبک روی سرور خصوصی (VPC) شرکت را برای تیم‌های ۱۰ تا ۵۰ نفره دارد.',
    },
  ],
  en: [
    {
      label: 'Bilingual AI Scribe & Waitlist Manager for Small Clinics',
      brief:
        'A practice management and ambient AI clinical scribe SaaS built specifically for 2–5 clinician outpatient practices. It transcribes bilingual doctor-patient visits into structured EHR notes and automatically texts waitlisted patients via SMS whenever a cancellation opens a slot. Target price is $69/clinician/month.',
    },
    {
      label: 'WhatsApp & Instagram DM Order Hub for Local Merchants',
      brief:
        'A multi-channel commerce inbox for DTC shops and small restaurants that aggregates Instagram DMs and WhatsApp voice notes, uses AI to turn chat threads into tracked orders with payment links, and automates shipping status replies without charging a 25% marketplace commission.',
    },
    {
      label: 'Noise-Free VPC AI Code Review for Security & Concurrency',
      brief:
        'A GitHub pull request reviewer for 10–50 engineer teams that suppresses trivial style nitpicks and focuses strictly on concurrency bugs, SQL performance regressions, and security vulnerabilities, deployable inside a lightweight self-hosted VPC container at $18/seat/month.',
    },
  ],
};

export const UI_COPY = {
  fa: {
    brand: 'میگیره؟',
    brandSubtitle: 'اعتبارسنجی هوشمند استارتاپ و بازار',
    newValidation: 'اعتبارسنجی جدید',
    savedReports: 'گزارش‌های ذخیره‌شده',
    searchHistory: 'جستجو در گزارش‌ها...',
    noReportsYet: 'هنوز گزارشی ثبت نشده است.',
    noMatchingReports: 'گزارشی با این عبارت یافت نشد.',
    signInWithGoogle: 'ورود با حساب گوگل',
    signOut: 'خروج',
    signingIn: 'در حال ورود...',
    planFree: 'پلن رایگان',
    planPro: 'اشتراک پرو',
    upgradeToPro: 'ارتقا به پرو',
    managePlan: 'مدیریت اشتراک',
    heroEyebrow: 'به نظرت، ایدت',
    heroTitle: 'می گیره؟',
    heroLead:
      'ایده‌ت رو بنویس تا ببینی کیا قبلاً سراغش رفتن، چرا موفق شدن یا شکست خوردن، و برای تبدیل کردنش به واقعیت دقیقاً باید از کجا شروع کنی.',
    briefLabel: 'شرح ایده استارتاپ یا محصول',
    briefPlaceholder:
      'چه مشکلی را حل می‌کنید، مخاطب هدف کیست، محصول چگونه کار می‌کند و مدل درآمدی پیشنهادی شما چیست؟ (به فارسی یا انگلیسی بنویسید...)',
    startersLabel: 'نمونه ایده‌های آماده برای تست سریع',
    modeLabel: 'سطح تحلیل',
    modeStandard: 'تحلیل استاندارد',
    modeStandardDesc: 'گزارش کامل ۵ بخشی، رقبا، شکایات واقعی و نقشه فنی',
    modeExtra: 'تحلیل پیشرفته (Extra)',
    modeExtraDesc: 'بازیابی عمیق‌تر، ماتریس جایگاه‌یابی، تحلیل ریسک و سوالات سرمایه‌گذار',
    proOnlyTag: 'ویژه پرو',
    submitButton: 'بررسی و تحلیل ایده',
    runningButton: 'در حال اجرای تحلیل کامل...',
    freeCreditAvailable:
      '۱ تحلیل رایگان هدیه باقی‌مانده · بخش‌های ۱ و ۲ کامل + پیش‌نمایش بخش‌های ۳ تا ۵',
    freeCreditUsed:
      'سهمیه ۱ تحلیل رایگان شما استفاده شده است · برای تحلیل‌های نامحدود و کامل، اشتراک پرو را فعال کنید',
    unlockSectionTitle: 'ادامه این بخش ویژه اشتراک پرو است',
    unlockSectionDesc:
      'بخش‌های ۱ و ۲ به‌صورت کامل در دسترس شماست. با ارتقا به پرو، تمام پاسخ‌های بخش‌های ۳ تا ۵ همین گزارش بلافاصله بدون نیاز به اجرای مجدد باز می‌شود.',
    unlockWithProBtn: 'باز کردن کامل با اشتراک پرو',
    previewOnlyTag: 'پیش‌نمایش (پاسخ اول)',
    lockedMoreItems: 'مورد قفل‌شده دیگر در این بخش',
    charMinimumHint: 'حداقل ۲۰ کاراکتر برای شروع تحلیل لازم است',
    authGateTitle: 'برای تحلیل ایده و دسترسی به گزارش‌ها وارد شوید',
    authGateBody:
      'هر حساب رایگان ۱ تحلیل کامل ایده هدیه می‌گیرد (بخش‌های ۱ و ۲ کامل + پیش‌نمایش بخش‌های ۳ تا ۵). گزارش‌ها و وضعیت اشتراک پرو به‌صورت امن روی حساب گوگل شما ذخیره می‌شود.',
    pipelineTitle: 'پیشرفت پایپ‌لاین تحلیل ایده',
    steps: {
      1: '۱. استخراج کلمات کلیدی ایده، کوئری‌های جستجو و نیازمندی فنی',
      2: '۲. خزش لحظه‌ای وب و اپ‌استورها با کلمات کلیدی و پردازش نتایج',
      3: '۳. تحلیل نیازمندی‌ها و تطبیق زیرساخت فنی',
      4: '۴. تحلیل نهایی رقبا، محدودیت‌های فنی و تدوین گزارش',
    },
    section1: '۱. حکم نهایی و شاخص‌های امکان‌پذیری',
    section2: '۲. چشم‌انداز رقابتی و شکاف‌های بازار',
    section3: '۳. پرسونا، محرک خرید و شواهد تقاضا',
    section4: '۴. نقشه فنی و محدودیت‌های اجرایی',
    section5: '۵. آزمایش‌های عملی اعتبارسنجی در ۷ روز',
    section6: '۵. تحلیل پیشرفته (Extra Analysis)',
    scoreDemand: 'تقاضای بازار',
    scoreSaturation: 'اشباع رقابتی',
    scoreComplexity: 'پیچیدگی فنی',
    viabilityVerdict: 'جمع‌بندی امکان‌پذیری',
    businessModelAssessment: 'ارزیابی مدل کسب‌وکار',
    existingPlayers: 'بازیگران و پروژه‌های مشابه',
    noPlayersMatched:
      'در دیتابیس بازار پروژه بسیار نزدیکی برای این حوزه یافت نشد. به جای حدس زدن رقبای جعلی، این بخش خالی نگه داشته شده تا مصاحبه مستقیم با مشتری در اولویت قرار گیرد.',
    colProject: 'نام پروژه',
    colDescription: 'توضیحات',
    colComparison: 'مقایسه (مزایا و معایب)',
    colModel: 'مدل کسب‌وکار',
    colPricing: 'قیمت‌گذاری',
    colTraction: 'علت موفقیت یا شکست',
    originIranian: 'ایرانی',
    originGlobal: 'خارجی',
    theWedge: 'شکاف‌های بازار و انتقادات کاربران از رقبا',
    recurringComplaint: 'شکایت پرتکرار',
    competitorGap: 'خلأ رقبا',
    opportunityAngle: 'زاویه ورود پیشنهادی',
    buyerPersona: 'خریدار و کاربر هدف',
    purchaseTriggers: 'محرک‌های تصمیم خرید',
    macroTrends: 'شاخص‌های کلان بازار مرتبط',
    monthlySearches: 'جستجوی ماهانه',
    yoyGrowth: 'رشد سالانه',
    avgCac: 'میانگین CAC',
    verbatimQuotes: 'نقل‌قول‌های واقعی کاربران از پلتفرم‌ها',
    noQuotesFound: 'نقل‌قول مستقیمی در دیتابیس برای این نیچ ثبت نشده است.',
    recommendedStack: 'استک فنی پیشنهادی',
    colLayer: 'لایه فنی',
    colRecommendation: 'پیشنهاد',
    colRationale: 'دلیل انتخاب',
    techLimits: 'محدودیت‌های فنی و ریسک‌های اجرایی',
    mvpBudgetTitle: 'برآورد قطعی ساخت MVP (بدون حدس هوش مصنوعی)',
    mvpHoursLabel: 'ساعت توسعه',
    mvpTimelineLabel: 'زمان تخمینی (۱ مهندس)',
    mvpCostLabel: 'بازه بودجه توسعه',
    complianceAddonLabel: 'هزینه ماهانه انطباق',
    weeksUnit: 'هفته',
    hoursUnit: 'ساعت',
    opexTitle: 'هزینه ماهانه زیرساخت و API (OpEx) در مقیاس‌های کاربری',
    colActiveUsers: 'کاربر فعال ماهانه',
    colBaseInfra: 'زیرساخت پایه',
    colVariableApi: 'مصرف API / توکن',
    colCompliance: 'انطباق و امنیت',
    colTotalMonthly: 'جمع ماهانه',
    usersSuffix: 'کاربر',
    adsHeaderLabel: 'ابزارها و زیرساخت‌های پیشنهادی برای پیاده‌سازی این ایده',
    adsSubtext: 'انتخاب‌شده متناسب با نیازمندی‌های فنی و چالش‌های معماری این پروژه',
    googleAdsSlotLabel: 'ابزار پیشنهادی استک',
    googleAdsConfiguredHint: 'ابزارهای پیشنهادی متناسب با معماری محصول',
    visitSponsor: 'بررسی ابزار و پلن شروع',
    matchedFor: 'حل مسئله:',
    experimentDays: 'روز',
    experimentBudget: 'بودجه',
    experimentChannel: 'کانال هدف',
    experimentAngle: 'پیشنهاد ارزش (زاویه تمایز)',
    experimentSteps: 'گام‌های اجرا',
    experimentThreshold: 'معیار موفقیت / رد ایده',
    copyMarkdown: 'کپی Markdown',
    copied: 'کپی شد',
    printPdf: 'چاپ / PDF',
    evidenceDrawer: 'شواهد پایپ‌لاین',
    extractedKeywords: 'کلمات کلیدی استخراج‌شده برای جستجوی برداری',
    matchedProjectsSim: 'پروژه‌های بازیابی‌شده و میزان شباهت برداری',
    matchedBenchmarks: 'اجزای فنی استفاده‌شده در محاسبه قطعی هزینه',
    extraPromoTitle: 'تحلیل عمیق‌تر با حالت Extra Analysis',
    extraPromoDesc:
      'با اشتراک پرو، علاوه بر جستجوی عمیق‌تر در دیتابیس، ماتریس جایگاه‌یابی رقبا، تحلیل Pre-Mortem و پاسخ به سخت‌ترین سوالات سرمایه‌گذار را دریافت کنید.',
    extraRerunBtn: 'اجرای مجدد با Extra Analysis',
    extraUnlockBtn: 'فعال‌سازی اشتراک پرو',
    unitEconTitle: 'مدل‌سازی قطعی اقتصاد واحد و نقطه سربه‌سر',
    assumedArpu: 'ARPU ماهانه فرضی',
    grossMargin: 'حاشیه سود ناخالص',
    cacPayback: 'دوره بازگشت CAC',
    breakEvenUsers: 'کاربر پولی سربه‌سر',
    monthsUnit: 'ماه',
    gtmTitle: 'نقشه ۹۰ روزه ورود به بازار (GTM Playbook)',
    positioningTitle: 'ماتریس جایگاه‌یابی در برابر رقبا',
    premortemTitle: 'ماتریس ریسک و تحلیل پیش‌ازمرگ (Pre-Mortem)',
    objectionsTitle: 'سخت‌ترین سوالات سرمایه‌گذاران و پاسخ مستند',
    deleteReport: 'حذف گزارش',
    modalTitle: 'اشتراک پرو «میگیره؟»',
    modalSubtitle:
      'باز کردن کامل بخش‌های ۳ تا ۵ در گزارش‌های ذخیره‌شده و اجرای نامحدود تحلیل کامل بازار و ریسک.',
    billingMonthly: 'ماهانه',
    billingAnnual: 'سالانه (۲۰٪ تخفیف)',
    freePlanName: 'رایگان',
    proPlanName: 'پرو (دسترسی کامل)',
    perMonth: '/ ماه',
    currentPlan: 'پلن فعلی شما',
    activatePro: 'فعال‌سازی اشتراک پرو',
    switchToFree: 'تغییر به پلن رایگان',
    updatingPlan: 'در حال بروزرسانی...',
    billingNote:
      'وضعیت اشتراک بلافاصله در دیتابیس PostgreSQL ثبت می‌شود و گزارش‌های قفل‌شده شما بدون نیاز به اجرای مجدد باز می‌شوند.',
    freeFeatures: [
      '۱ تحلیل کامل ایده به صورت رایگان برای هر حساب',
      'دسترسی کامل به بخش ۱ (حکم نهایی) و بخش ۲ (رقبا و شکاف بازار)',
      'پیش‌نمایش پاسخ اول در بخش‌های ۳، ۴ و ۵ (بقیه موارد قفل است)',
    ],
    proFeatures: [
      'تحلیل نامحدود ایده‌ها با خزش زنده و لحظه‌ای وب و اپ‌استورها',
      'باز شدن کامل بخش‌های ۳ تا ۵ در تمام گزارش‌های جدید و ذخیره‌شده',
      'پرسونا، شکایات واقعی کاربران، استک فنی پیشنهادی و محدودیت‌های اجرایی',
      'ماتریس جایگاه‌یابی، تحلیل Pre-Mortem و پاسخ به سوالات سرمایه‌گذاران',
    ],
    retry: 'تلاش مجدد',
    lightMode: 'حالت روشن',
    darkMode: 'حالت تیره',
    howItWorksSteps: [
      {
        title: 'استخراج کلمات کلیدی',
        desc: 'تبدیل ایده به کلمات کلیدی رفتار و هدف محصول (شبیه SEO)',
      },
      {
        title: 'جستجوی برداری pgvector',
        desc: 'یافتن مشابه‌ترین پروژه‌های فعال و شکست‌خورده صرفاً بر اساس ایده',
      },
      {
        title: 'محاسبه قطعی هزینه',
        desc: 'برآورد ساعت توسعه و OpEx بدون حدس و خطای مدل زبانی',
      },
    ],
    backToWorkspace: 'بازگشت به صفحه بررسی ایده',
    navVerdict: '۱. حکم نهایی',
    navLandscape: '۲. رقبا و شکاف',
    navDemand: '۳. تقاضا و صدا',
    navTechCost: '۴. استک فنی',
    navExperiments: '۵. تست ۷ روزه',
    navExtra: '۵. تحلیل عمیق',
    chartViabilityShape: 'توازن شاخص‌های امکان‌پذیری',
    chartDemandAxis: 'تقاضا',
    chartHeadroomAxis: 'فضای رقابتی',
    chartBuildabilityAxis: 'سادگی ساخت',
    chartCompetitorSim: 'مقایسه شباهت برداری پروژه‌های مشابه',
    chartPainBreakdown: 'فراوانی و وزن شکایات کاربران بر اساس موضوع',
    chartMvpEffort: 'تفکیک ساعات ساخت MVP بر اساس ماژول فنی',
    chartOpexScaling: 'روند هزینه ماهانه زیرساخت و API در مقیاس کاربری',
    chartPaybackTitle: 'مسیر بازگشت هزینه جذب مشتری (CAC Payback)',
    chartPaybackMonth: 'ماه',
    chartCumulativeMargin: 'سود تجمعی کاربر',
    chartCacLine: 'سقف CAC',
    chartPaybackReached: 'نقطه بازگشت CAC',
    chartStatusBreakdown: 'ترکیب وضعیت پروژه‌های مشابه',
    chartExperimentTimeline: 'جدول زمانی اجرای آزمایش‌های ۷ روزه',
    chartMarginSplit: 'تفکیک حاشیه سود و هزینه سرویس',
    chartSimilarityRuler: 'مقیاس توزیع شباهت ایده (۰ تا ۱۰۰٪)',
    briefDetailMeter: 'غنای شرح ایده',
    stackToolPick: 'پیشنهاد اجرایی',
    dbExplorerTitle: 'مرورگر دیتابیس PostgreSQL',
    dbExplorerSubtitle: 'مشاهده داده‌های واقعی پروژه‌ها، شکایات کاربران، روندهای بازار و گزارش‌ها',
    dbExplorerSignInNote: 'برای مشاهده جدول‌های دیتابیس باید ابتدا با حساب گوگل وارد شوید.',
    dbTabCompanies: 'پروژه‌ها',
    dbTabSentiments: 'شکایات کاربران',
    dbTabTrends: 'روندهای بازار',
    dbTabBenchmarks: 'شاخص‌های فنی',
    dbTabSponsors: 'ابزارهای استک',
    dbTabReports: 'گزارش‌های من',
    dbFilterAll: 'همه',
    dbSearchPlaceholder: 'جستجو در جدول فعلی...',
    dbNoRows: 'رکوردی با این فیلتر یافت نشد.',
    dbRefresh: 'بروزرسانی',
    dbClose: 'بستن',
  },
  en: {
    brand: 'میگیره؟',
    brandSubtitle: 'AI Startup & Market Validation',
    newValidation: 'New Validation',
    savedReports: 'Saved Reports',
    searchHistory: 'Filter reports...',
    noReportsYet: 'No validation reports saved yet.',
    noMatchingReports: 'No reports match your search.',
    signInWithGoogle: 'Sign in with Google',
    signOut: 'Sign out',
    signingIn: 'Signing in...',
    planFree: 'Free Plan',
    planPro: 'Pro Subscriber',
    upgradeToPro: 'Upgrade to Pro',
    managePlan: 'Manage Plan',
    heroEyebrow: 'Think your idea will',
    heroTitle: 'Take Off?',
    heroLead:
      'Write down your idea to see who already tried it, why they succeeded or failed, and exactly where to start turning it into reality.',
    briefLabel: 'Startup or Product Brief',
    briefPlaceholder:
      'What problem are you solving, who pays for it, how does the product behave, and what is your target pricing? (English or Persian...)',
    startersLabel: 'Example briefs to test the pipeline',
    modeLabel: 'Analysis Depth',
    modeStandard: 'Standard Validation',
    modeStandardDesc: 'Full report, competitors, user quotes & technical blueprint',
    modeExtra: 'Extra Analysis',
    modeExtraDesc: 'Deeper retrieval, positioning matrix, pre-mortem & investor Q&A',
    proOnlyTag: 'Pro Only',
    submitButton: 'Analyze Idea',
    runningButton: 'Running Full Analysis...',
    freeCreditAvailable:
      '1 free full analysis remaining · Full Sections 1–2 + preview of Sections 3–5',
    freeCreditUsed:
      'Your 1 free analysis has been used · Upgrade to Pro for unlimited full reports',
    unlockSectionTitle: 'Unlock the rest of this section with Pro',
    unlockSectionDesc:
      'Sections 1 and 2 are completely open. Upgrade to Pro to immediately reveal all of Sections 3–5 on this saved report with no re-run required.',
    unlockWithProBtn: 'Unlock Full Report with Pro',
    previewOnlyTag: 'Preview (First Answer)',
    lockedMoreItems: 'more locked items in this section',
    charMinimumHint: 'Enter at least 20 characters to run an analysis',
    authGateTitle: 'Sign in to analyze your idea and save research history',
    authGateBody:
      'Every free account includes 1 full idea validation (complete Sections 1–2 + preview of Sections 3–5), securely saved to your Google account.',
    pipelineTitle: 'Idea Validation Pipeline Progress',
    steps: {
      1: '1. Extracting SEO keywords, crawl queries & tech capabilities',
      2: '2. Crawling live web & app sources by keywords and processing results',
      3: '3. Mapping technical architecture & infrastructure benchmarks',
      4: '4. Synthesizing competitor comparison & final validation report',
    },
    section1: '1. Executive Verdict & Viability Profile',
    section2: '2. Competitive Landscape & Market Gaps',
    section3: '3. Target Persona & Demand Validation',
    section4: '4. Technical Blueprint & Execution Limits',
    section5: '5. Actionable 7-Day Validation Experiments',
    section6: '5. Extra Analysis — Strategic Stress-Test',
    scoreDemand: 'Market Demand',
    scoreSaturation: 'Competitive Saturation',
    scoreComplexity: 'Technical Complexity',
    viabilityVerdict: 'Viability Assessment',
    businessModelAssessment: 'Business Model Reality',
    existingPlayers: 'Matched Projects & Comparison',
    noPlayersMatched:
      'No closely similar ventures were found in our market database for this niche. Rather than inventing competitors, this table is intentionally left empty—prioritize direct customer discovery.',
    colProject: 'Project Name',
    colDescription: 'Description',
    colComparison: 'Comparison (Pros & Cons)',
    colModel: 'Business Model',
    colPricing: 'Pricing',
    colTraction: 'Success / Failure Cause',
    originIranian: 'Iranian',
    originGlobal: 'Global',
    theWedge: 'Market Gaps & User Criticism of Competitors',
    recurringComplaint: 'Recurring Complaint',
    competitorGap: 'Competitor Gap',
    opportunityAngle: 'Entry Angle',
    buyerPersona: 'Target Buyer & End-User Persona',
    purchaseTriggers: 'Purchase Triggers',
    macroTrends: 'Matching Macro Market Benchmarks',
    monthlySearches: 'Monthly Searches',
    yoyGrowth: 'YoY Growth',
    avgCac: 'Avg. CAC',
    verbatimQuotes: 'Verbatim Anonymized User Complaints',
    noQuotesFound: 'No verbatim sentiment quotes matched this niche in the database.',
    recommendedStack: 'Recommended Architecture & Stack',
    colLayer: 'Layer',
    colRecommendation: 'Recommendation',
    colRationale: 'Rationale',
    techLimits: 'Technical Limits & Execution Risks',
    mvpBudgetTitle: 'Deterministic MVP Build Estimate (Zero LLM Math)',
    mvpHoursLabel: 'Build Hours',
    mvpTimelineLabel: 'Est. Timeline (1 Eng)',
    mvpCostLabel: 'Dev Cost Range',
    complianceAddonLabel: 'Monthly Compliance',
    weeksUnit: 'wks',
    hoursUnit: 'hrs',
    opexTitle: 'Projected Monthly Infrastructure & API OpEx',
    colActiveUsers: 'Active Users',
    colBaseInfra: 'Base Infra',
    colVariableApi: 'Variable API / Tokens',
    colCompliance: 'Compliance',
    colTotalMonthly: 'Total / Month',
    usersSuffix: 'users',
    adsHeaderLabel: 'Recommended Infrastructure & Tooling for This Problem',
    adsSubtext: 'Architecture picks aligned with your product’s specific technical requirements',
    googleAdsSlotLabel: 'Stack Tooling Pick',
    googleAdsConfiguredHint: 'Stack components matched to your architecture',
    visitSponsor: 'Explore Tool & Starter Tier',
    matchedFor: 'Solves:',
    experimentDays: 'days',
    experimentBudget: 'Budget',
    experimentChannel: 'Channel',
    experimentAngle: 'Value-Prop Angle',
    experimentSteps: 'Execution Steps',
    experimentThreshold: 'Pass / Fail Threshold',
    copyMarkdown: 'Copy Markdown',
    copied: 'Copied',
    printPdf: 'Print / PDF',
    evidenceDrawer: 'Pipeline Evidence',
    extractedKeywords: 'Extracted SEO Keywords Used for Vector Matching',
    matchedProjectsSim: 'Retrieved Projects & Keyword Cosine Similarity',
    matchedBenchmarks: 'Matched Tech Benchmarks Used for Deterministic Costing',
    extraPromoTitle: 'Go deeper with Pro Extra Analysis',
    extraPromoDesc:
      'Upgrade to Pro for expanded database retrieval, competitor positioning matrix, pre-mortem failure analysis, and investor objection rebuttals.',
    extraRerunBtn: 'Re-run in Extra Analysis Mode',
    extraUnlockBtn: 'Upgrade to Pro',
    unitEconTitle: 'Deterministic Unit Economics & Break-Even Model',
    assumedArpu: 'Assumed ARPU / Mo',
    grossMargin: 'Gross Margin',
    cacPayback: 'CAC Payback',
    breakEvenUsers: 'Break-Even Paid Users',
    monthsUnit: 'mo',
    gtmTitle: '90-Day Go-To-Market Playbook',
    positioningTitle: 'Competitor Positioning Matrix',
    premortemTitle: 'Technical & Commercial Pre-Mortem Risk Register',
    objectionsTitle: 'Top Investor & Co-Founder Objection Rebuttals',
    deleteReport: 'Delete report',
    modalTitle: 'میگیره؟ Pro Subscription',
    modalSubtitle:
      'Unlock Sections 3–5 on your saved report instantly and run unlimited full validations with live crawling.',
    billingMonthly: 'Monthly',
    billingAnnual: 'Annual (Save 20%)',
    freePlanName: 'Free',
    proPlanName: 'Pro (Full Access)',
    perMonth: '/ mo',
    currentPlan: 'Current Plan',
    activatePro: 'Activate Pro Plan',
    switchToFree: 'Switch to Free Plan',
    updatingPlan: 'Updating plan...',
    billingNote:
      'Subscription status is persisted immediately in PostgreSQL and unlocks Sections 3–5 on all saved reports instantly.',
    freeFeatures: [
      '1 free full idea validation report per account',
      'Complete access to Section 1 (Verdict) and Section 2 (Competitors & Gaps)',
      'First-answer preview of Sections 3, 4 & 5 (remaining details locked)',
    ],
    proFeatures: [
      'Unlimited idea analyses with live on-demand web & app crawling',
      'Full access to Sections 3–5 across all new and previously saved reports',
      'Buyer persona, verbatim user complaints, recommended stack & tech limits',
      'Positioning matrix, pre-mortem risks & investor objection rebuttals',
    ],
    retry: 'Retry',
    lightMode: 'Light mode',
    darkMode: 'Dark mode',
    howItWorksSteps: [
      {
        title: 'Keyword Extraction',
        desc: 'Extracts SEO-style idea, workflow, and intent keywords',
      },
      {
        title: 'pgvector Matching',
        desc: 'Finds closest active & shutdown projects purely by idea & behavior',
      },
      {
        title: 'Deterministic Math',
        desc: 'Computes MVP hours and tiered OpEx directly from benchmark tables',
      },
    ],
    backToWorkspace: 'Back to Idea Workspace',
    navVerdict: '01. Verdict',
    navLandscape: '02. Landscape',
    navDemand: '03. Demand',
    navTechCost: '04. Tech Stack',
    navExperiments: '05. 7-Day Tests',
    navExtra: '05. Strategy',
    chartViabilityShape: 'Viability Balance Profile',
    chartDemandAxis: 'Demand',
    chartHeadroomAxis: 'Competitive Headroom',
    chartBuildabilityAxis: 'Build Ease',
    chartCompetitorSim: 'Vector Similarity Across Matched Projects',
    chartPainBreakdown: 'User Pain Categories Weighted by Engagement',
    chartMvpEffort: 'MVP Engineering Hours by Technical Module',
    chartOpexScaling: 'Monthly OpEx Scaling Curve (100 → 10,000 Users)',
    chartPaybackTitle: 'Unit Contribution vs. CAC Payback Trajectory',
    chartPaybackMonth: 'Mo',
    chartCumulativeMargin: 'Cumulative Contribution',
    chartCacLine: 'CAC Threshold',
    chartPaybackReached: 'Payback Point',
    chartStatusBreakdown: 'Matched Competitor Status Split',
    chartExperimentTimeline: '7-Day Validation Execution Timeline',
    chartMarginSplit: 'Gross Margin vs. Delivery Cost Split',
    chartSimilarityRuler: 'Idea Similarity Spectrum (0% – 100%)',
    briefDetailMeter: 'Brief Detail Density',
    stackToolPick: 'Architecture Pick',
    dbExplorerTitle: 'PostgreSQL Database Explorer',
    dbExplorerSubtitle: 'Browse seeded startups, user complaints, market trends, benchmarks & your reports',
    dbExplorerSignInNote: 'Please sign in with Google first to inspect the database tables.',
    dbTabCompanies: 'Companies',
    dbTabSentiments: 'User Complaints',
    dbTabTrends: 'Market Trends',
    dbTabBenchmarks: 'Tech Benchmarks',
    dbTabSponsors: 'Stack Picks',
    dbTabReports: 'My Reports',
    dbFilterAll: 'All',
    dbSearchPlaceholder: 'Filter rows in current table...',
    dbNoRows: 'No records match your current filter.',
    dbRefresh: 'Refresh',
    dbClose: 'Close',
  },
} as const;

export function formatReportAsMarkdown(
  report: SavedValidationReport,
  lang: Language
): string {
  const r = report.finalReport;
  const c = report.costEstimate;
  const lines: string[] = [];

  lines.push(`# ${r.report_title}`);
  lines.push(
    `> Mode: ${report.analysisMode === 'extra' ? 'Extra Analysis (Pro)' : 'Standard'} · Date: ${new Date(report.createdAt).toLocaleDateString(lang === 'fa' ? 'fa-IR' : 'en-US')}`
  );
  lines.push('');

  lines.push(`## 1. Executive Verdict & Viability Scorecard`);
  lines.push(
    `- **Market Demand:** ${r.executive_verdict.market_demand_score}/10`
  );
  lines.push(
    `- **Competitive Saturation:** ${r.executive_verdict.competitive_saturation_score}/10`
  );
  lines.push(
    `- **Technical Complexity:** ${r.executive_verdict.technical_complexity_score}/10`
  );
  lines.push('');
  lines.push(r.executive_verdict.blunt_summary);
  lines.push('');
  lines.push(`**Viability:** ${r.executive_verdict.viability_verdict}`);
  lines.push(
    `**Business Model:** ${r.executive_verdict.business_model_assessment}`
  );
  if (r.executive_verdict.data_sparsity_note) {
    lines.push(`> Note: ${r.executive_verdict.data_sparsity_note}`);
  }
  lines.push('');

  lines.push(`## 2. Competitive Landscape & Market Gaps`);
  for (const p of r.competitive_landscape.players) {
    lines.push(
      `- **${p.name}** (${p.status} · ${p.business_model} · ${p.funding_stage}) — Pricing: ${p.pricing_summary}. ${p.traction_or_failure}`
    );
  }
  lines.push('');
  lines.push(`### The Wedge (Market Holes)`);
  for (const w of r.competitive_landscape.market_holes_wedge) {
    lines.push(`- **${w.title}**: ${w.recurring_complaint} -> ${w.opportunity_angle}`);
  }
  lines.push('');

  if (report.isPreviewLocked) {
    lines.push(`## 3. Target Persona & Demand Validation (Preview)`);
    if (r.target_persona_and_demand.buyer_persona) {
      lines.push(r.target_persona_and_demand.buyer_persona);
    }
    if (r.target_persona_and_demand.purchase_triggers[0]) {
      lines.push(`- ${r.target_persona_and_demand.purchase_triggers[0]}`);
    }
    lines.push('');
    lines.push(
      lang === 'fa'
        ? '> ادامه بخش‌های ۳، ۴ و ۵ با اشتراک پرو باز می‌شود.'
        : '> Remaining details in Sections 3, 4, and 5 unlock with a Pro subscription.'
    );
    return lines.join('\n');
  }

  lines.push(`## 3. Target Persona & Demand Validation`);
  lines.push(r.target_persona_and_demand.buyer_persona);
  lines.push('');
  for (const q of r.target_persona_and_demand.verbatim_quotes) {
    lines.push(
      `> "${q.quote}" — ${q.source_platform} (${q.pain_category}, ${q.engagement_score} engagement)`
    );
  }
  lines.push('');

  lines.push(`## 4. Technical Blueprint & Deterministic Cost Estimate`);
  lines.push(r.technical_blueprint.architecture_summary);
  lines.push('');
  lines.push(
    `- **MVP Build Hours:** ${c.mvpHours.low}–${c.mvpHours.high} hrs (Mid: ${c.mvpHours.mid} hrs)`
  );
  lines.push(
    `- **MVP Dev Cost Range:** $${c.mvpDevCostUsd.low.toLocaleString()} – $${c.mvpDevCostUsd.high.toLocaleString()} (Mid: $${c.mvpDevCostUsd.mid.toLocaleString()})`
  );
  lines.push('');
  lines.push(`| Active Users | Base Infra | Variable API | Compliance | Total / Month |`);
  lines.push(`| --- | --- | --- | --- | --- |`);
  for (const tier of c.opexTiers) {
    lines.push(
      `| ${tier.activeUsers.toLocaleString()} | $${tier.infrastructureUsd.toFixed(2)} | $${tier.variableApiUsd.toFixed(2)} | $${tier.complianceUsd.toFixed(2)} | $${tier.totalMonthlyUsd.toFixed(2)} |`
    );
  }
  lines.push('');

  lines.push(`## 5. Actionable Validation Experiments`);
  r.validation_experiments.forEach((exp, idx) => {
    lines.push(
      `### ${idx + 1}. ${exp.title} (${exp.duration_days} days · ${exp.estimated_budget_usd})`
    );
    lines.push(`- **Channel:** ${exp.target_channel}`);
    lines.push(`- **Value Prop:** ${exp.value_prop_angle}`);
    lines.push(`- **Pass/Fail:** ${exp.pass_fail_threshold}`);
    exp.execution_steps.forEach((s, i) => lines.push(`  ${i + 1}. ${s}`));
    lines.push('');
  });

  if (r.extra_analysis) {
    lines.push(`## 6. Extra Analysis (Pro)`);
    lines.push(r.extra_analysis.unit_economics_commentary);
    lines.push('');
    lines.push(`### 90-Day GTM Playbook`);
    for (const p of r.extra_analysis.gtm_90_day_playbook) {
      lines.push(`- **${p.phase} (${p.focus})** — KPI: ${p.kpi_target}`);
    }
    lines.push('');
    lines.push(`### Pre-Mortem Risks`);
    for (const risk of r.extra_analysis.premortem_risks) {
      lines.push(
        `- **${risk.risk_area} [${risk.severity}]**: ${risk.failure_scenario} Mitigation: ${risk.concrete_mitigation}`
      );
    }
  }

  return lines.join('\n');
}
