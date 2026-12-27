/**
 * UI dictionaries. `fa` is the source of truth: `en` is typed against it, so a
 * missing English string is a compile error rather than a blank label.
 */

export type Dict = {
  appName: string
  tagline: string
  narratedBy: string
  newGame: string
  sessions: string
  newSession: string
  sessionsEmpty: string
  continueSaved: string
  providers: string
  providersHint: string
  keyless: string
  needsKey: string
  fellBackTo: string
  exportRuns: string
  importRuns: string
  runsExported: string
  runsImported: string
  importNothing: string
  shelfHint: string
  deleteSession: string
  restart: string
  restartConfirm: string
  cancel: string
  confirm: string
  language: string
  inventory: string
  status: string
  missions: string
  events: string
  eventsEmpty: string
  missionsEmpty: string
  actions: string
  actionsHint: string
  composerPlaceholder: string
  composerFree: string
  originTitle: string
  originHint: string
  originName: string
  originTemperament: string
  originLooks: string
  originPast: string
  originContext: string
  originNameHint: string
  originTemperamentHint: string
  originLooksHint: string
  originPastHint: string
  originContextHint: string
  originStartPoint: string
  originStartPointHint: string
  originWant: string
  originWantHint: string
  originFear: string
  originFearHint: string
  originKeepsake: string
  originKeepsakeHint: string
  originBlankNote: string
  originShelf: string
  originStart: string
  originSkip: string
  originRequired: string
  send: string
  sending: string
  thinking: string
  you: string
  narrator: string
  close: string
  day: string
  threat: string
  threatCalm: string
  threatStirring: string
  threatClose: string
  threatImminent: string
  vitals: string
  health: string
  mind: string
  stamina: string
  hunger: string
  thirst: string
  conditions: string
  competence: string
  traitBody: string
  traitHands: string
  traitField: string
  traitPeople: string
  conditionsEmpty: string
  relations: string
  relationsEmpty: string
  people: string
  factions: string
  stance: string
  trust: string
  inventoryEmpty: string
  quantity: string
  condition: string
  inspect: string
  peopleTab: string
  placesTab: string
  hereNow: string
  reachable: string
  dead: string
  score: string
  skillLevel: string
  noPeople: string
  noPlaces: string
  uncheckedHint: string
  steps: string
  stake: string
  openThread: string
  jumpTo: string
  statusOpen: string
  active: string
  done: string
  failed: string
  pending: string
  offlineBadge: string
  offlineHint: string
  modelBadge: string
  noNarratorTitle: string
  noNarratorBody: string
  openingNow: string
  probingNow: string
  openFailed: string
  checkConnection: string
  openSettings: string
  collapseSidebar: string
  expandSidebar: string
  expandRail: string
  railSheet: string
  resizeHint: string
  resetWidths: string
  resetProvider: string
  modelSettings: string
  baseUrl: string
  mode: string
  modeProxy: string
  modeDirect: string
  modeHint: string
  testConnection: string
  testing: string
  testOk: string
  testFail: string
  rememberKey: string
  rememberKeyHint: string
  autoDirect: string
  autoDirectHint: string
  modelName: string
  modelNameHint: string
  modelNotListed: string
  modelListed: string
  apiKey: string
  apiKeyHint: string
  noKeyNeeded: string
  freeModels: string
  fetchCatalog: string
  catalogFailed: string
  keyOptional: string
  save: string
  saved: string
  settings: string
  kindSay: string
  kindDo: string
  kindMove: string
  kindUse: string
  kindObserve: string
  errorTitle: string
  retry: string
  turn: string
  holdHint: string
  mindButton: string
  mindSpace: string
  mindToggle: string
  mindHint: string
  mindOn: string
  insights: string
  insightsEmpty: string
  clues: string
  network: string
  researchDesk: string
  researchDeskEmpty: string
  cast: string
  want: string
  fear: string
  agenda: string
  agendaProgress: string
  rhythm: string
  rhythmHint: string
  tension: string
  beatComplication: string
  beatRevelation: string
  beatEscalation: string
  beatBreather: string
  beatClosure: string
  beatTurn: string
  actSetup: string
  actRising: string
  actCrisis: string
  actAftermath: string
  bond: string

  offstage: string
  presentOn: string
  mergedInto: string
  expired: string
  pinned: string
}

export const fa: Dict = {
  appName: 'راوی',
  tagline: 'روایتی تعاملی به زبان دومشخص',
  narratedBy: 'روایتگر',
  newGame: 'شروع تازه',
  sessions: 'گفت‌وگوها',
  newSession: 'گفت‌وگوی تازه',
  sessionsEmpty: 'هنوز چیزی شروع نکرده‌ای؛ اولین گفت‌وگو همین‌جاست.',
  continueSaved: 'یا از جایی که رفتی ادامه بده',
  providers: 'مسیرها',
  providersHint: 'مسیرِ بی‌کلید اول امتحان می‌شود؛ اگر شبکه‌ات آن دامنه را نبندد، همان کافی است.',
  keyless: 'بی‌کلید',
  needsKey: 'با کلید',
  fellBackTo: 'از این مسیر جواب گرفت:',
  exportRuns: 'برون‌بردنِ همه',
  importRuns: 'درون‌ریزی',
  runsExported: 'نشست در یک فایل ذخیره شد',
  runsImported: 'نشست درون‌آمد',
  importNothing: 'فایل چیزی نداشت که بشود بازگرداند',
  shelfHint: 'ذخیره‌ها فقط در همین مرورگرند؛ فایلِ برون‌برده پشتیبانِ آن‌هاست.',
  deleteSession: 'حذف این گفت‌وگو',
  restart: 'شروع دوباره',
  restartConfirm: 'بازی از ابتدا شروع شود؟ پیشرفت فعلی پاک میشود.',
  cancel: 'بیخیال',
  confirm: 'بله، از نو',
  language: 'زبان',
  inventory: 'اینونتوری',
  status: 'وضعیت',
  missions: 'ماموریت‌ها',
  events: 'رخدادها',
  eventsEmpty: 'هنوز چیزی در جریان نیست — دنیا در حال راه‌انداختن خودش است.',
  missionsEmpty: 'هیچ نخی باز نیست؛ باید خودت یکی پیدا کنی.',
  actions: 'کارهای در دسترس',
  actionsHint: 'نگهداشتن انگشت یا بردن نشانگر روی هر کارت، توضیحش را باز میکند.',
  composerPlaceholder: 'چه میکنی؟ چه میگویی؟',
  composerFree: 'هر کاری می‌توانی بخواهی — لازم نیست از کارت‌ها باشد، و لازم نیست شدنی باشد.',
  originTitle: 'این تازه شروع است — تو کی هستی؟',
  originHint: 'پنج چیز را یک بار بنویس. بعد از این، داستان خودش این را جلو می‌برد؛ فرم دیگر برنمی‌گردد.',
  originName: 'نام کاراکتر',
  originTemperament: 'تیپ شخصیتی و ویژگی‌های رفتاری',
  originLooks: 'ظاهر و ویژگی‌های جسمانی',
  originPast: 'گذشته',
  originContext: 'کانتکس داستانی',
  originNameHint: 'همان اسمی که شهر صدایت می‌زند.',
  originTemperamentHint: 'چطور تصمیم می‌گیری، چه چیزی عصبانی‌ات می‌کند، دروغ را چطور می‌گویی.',
  originLooksHint: 'قد، لاغری، زخم‌ها، چیزی که مردم اول می‌بینند.',
  originPastHint: 'از کجا آمده‌ای و چه چیزی را پشت سر گذاشتی.',
  originContextHint: 'چرا همین حالا، همین‌جا، در این وضعیت ایستاده‌ای.',
  originStartPoint: 'نقطهٔ شروع (به دلخواه خودت)',
  originStartPointHint: 'از کجا و در چه وضعی باز می‌شود؟ مثلاً «سه شب است در زیرزمین متروک ایستگاه شرقی پنهان شده‌ام».',
  originWant: 'دنبال چه هستی',
  originWantHint: 'چیزی که برایش خطر می‌کنی — نه هدف بزرگ، یک چیز نزدیک.',
  originFear: 'از چه می‌ترسی یا چه چیزی را دور می‌زنی',
  originFearHint: 'چیزی که باعث می‌شود مسیرت را عوض کنی.',
  originKeepsake: 'چیزی که همراهت داری',
  originKeepsakeHint: 'یک شیء کوچک که معنی دارد، از دارایی‌های اولیه جداست.',
  originBlankNote: 'هر کدام از این‌ها را خالی بگذاری، راوی از روی همین چند خط یکی می‌سازد — و بعد همان می‌ماند.',
  originShelf: '{n} گفت‌وگوی قبلی در ستون کنار مانده؛ تا خودت بازشان نکنی، چیزی از آن‌ها اینجا نمی‌آید.',
  originStart: 'شروع',
  originSkip: 'رد کن و پیش‌فرض را بپذیر',
  originRequired: 'دست‌کم یک نام لازم است.',
  send: 'بفرست',
  sending: 'در حال فرستادن…',
  thinking: 'راوی در حال شکلدادن صحنه است…',
  you: 'تو',
  narrator: 'راوی',
  close: 'بستن',
  day: 'روز',
  threat: 'خطر',
  threatCalm: 'آرام',
  threatStirring: 'در جنبش',
  threatClose: 'نزدیک',
  threatImminent: 'قریبالوقوع',
  vitals: 'شاخصها',
  health: 'سلامت جسم',
  mind: 'تاب روحی',
  stamina: 'توان',
  hunger: 'گرسنگی',
  thirst: 'تشنگی',
  conditions: 'حالتها',
  competence: 'توانایی‌ها — آنچه از تو سر می‌زند',
  traitBody: 'بدن',
  traitHands: 'دست‌ها و پیشه‌ها',
  traitField: 'در شهر',
  traitPeople: 'با آدم‌ها',
  conditionsEmpty: 'بدنت فعلاً چیزی جز خستگی ندارد.',
  relations: 'رابطهها',
  relationsEmpty: 'هنوز کسی به تو اعتماد نکرده.',
  inspect: 'بازرسی',
  peopleTab: 'افراد',
  placesTab: 'مکان‌ها',
  hereNow: 'اینجا',
  reachable: 'در دسترس',
  dead: 'مرده',
  score: 'رابطه',
  skillLevel: 'مهارت',
  noPeople: 'هنوز کسی را نمی‌شناسی.',
  noPlaces: 'جز همین‌جا جایی نمی‌شناسی.',
  uncheckedHint: 'تا خودت نگاهش نکنی، هرچه بگویی حدس است.',
  people: 'اشخاص',
  factions: 'جناحها',
  stance: 'موضع',
  trust: 'اعتماد',
  inventoryEmpty: 'آنقدر سبک که میتوانی بدوی.',
  quantity: 'تعداد',
  condition: 'وضعیت',
  steps: 'گامها',
  stake: 'اگر کوتاهی کنی',
  openThread: 'باز کن',
  jumpTo: 'بروم ببینم چه خبر است',
  statusOpen: 'باز',
  active: 'در جریان',
  done: 'انجامشده',
  failed: 'شکستخورده',
  pending: 'در انتظار',
  offlineBadge: 'راوی وصل نیست',
  offlineHint: 'بدون راوی هیچ صحنهای نوشته نمیشود. اتصال را بررسی کن.',
  modelBadge: 'مدل متصل',
  noNarratorTitle: 'راوی وصل نیست',
  noNarratorBody:
    'این بازی متنش را خودِ مدل می‌نویسد؛ متن پیش‌ساخته ندارد. تا وقتی راوی وصل نشود، صفحه‌ای ساخته نمی‌شود. روی گیت‌هاب سروری نیست و مرورگر باید خودش به دروازه برسد: اگر نرسید، در تنظیمات «آزمایش اتصال» را بزن، مدل را عوض کن، یا کلید خودت را بگذار.',
  openingNow: 'راوی دارد صحنه را مینویسد…',
  probingNow: 'اتصال به راوی بررسی می‌شود…',
  openFailed: 'صحنه نوشته نشد',
  checkConnection: 'آزمایش اتصال',
  openSettings: 'تنظیمات',
  collapseSidebar: 'بستن نوار کنار',
  expandSidebar: 'باز کردن نوار کنار',
  expandRail: 'باز کردن ماموریت‌ها',
  railSheet: 'ماموریت‌ها و رخدادها',
  resizeHint: 'برای تغییر پهنا بکش',
  resetWidths: 'برگرداندن پهناها',
  resetProvider: 'برگرداندن به پیش‌فرض (مسیر و مدل)',
  modelSettings: 'تنظیمات مدل',
  baseUrl: 'آدرس سرویس (Base URL)',
  mode: 'مسیر اتصال',
  modeProxy: 'از سرور خودمان (/api)',
  modeDirect: 'مستقیم از مرورگر',
  modeHint:
    'سرور خودمان کلید را از صفحه دور نگه می‌دارد و CORS ندارد، ولی فقط وقتی هست که پروژه را خودت اجرا کنی. روی نسخهٔ منتشرشده، مسیر مستقیم با توکن ناشناس با دروازه حرف می‌زند.',
  testConnection: 'آزمایش اتصال',
  testing: 'دارم امتحان می‌کنم…',
  testOk: 'جواب داد',
  testFail: 'جواب نداد',
  rememberKey: 'کلید در همین مرورگر بماند',
  rememberKeyHint: 'خاموش باشد، کلید فقط تا بستن تب می‌ماند؛ مدل‌های :free به کلید نیازی ندارند.',
  autoDirect: 'اگر سروری نبود، مستقیم امتحان کن',
  autoDirectHint:
    'روی هاست ثابت (GitHub Pages، فایل لوکال) سروری وجود ندارد؛ این گزینه به‌جای روایت آفلاین، دروازه را مستقیم صدا می‌زند.',
  modelName: 'نام مدل',
  modelNameHint:
    'هر شناسه‌ای که اینجا بنویسی، اگر سرویس همان را داشته باشد، دقیقاً همان استفاده می‌شود. اگر نداشته باشد، برنامه از فهرستِ رایگان خودش یکی برمی‌دارد.',
  modelNotListed: 'این شناسه در فهرستِ سرویس نیست',
  modelListed: 'در فهرستِ سرویس هست',
  apiKey: 'کلید',
  apiKeyHint: 'کلید فقط در حافظهٔ همین مرورگر میماند و در فایل بازی ذخیره نمیشود.',
  noKeyNeeded: 'بدون کلید کار می‌کند',
  freeModels: 'مدل‌های رایگان دروازه',
  fetchCatalog: 'گرفتن فهرست از سرویس',
  catalogFailed: 'فهرست از سرویس نیامد؛ همین شناسه‌های شناخته‌شده هم کار می‌کنند.',
  keyOptional: 'اختیاری — مدل‌هایی که با :free تمام می‌شوند با توکن بینام سرو می‌شوند.',
  save: 'ذخیره',
  saved: 'ذخیره شد',
  settings: 'تنظیمات',
  kindSay: 'گفتن',
  kindDo: 'کردن',
  kindMove: 'رفتن',
  kindUse: 'استفاده',
  kindObserve: 'نگاه کردن',
  errorTitle: 'این نوبت نیمهکاره ماند',
  retry: 'تلاش دوباره',
  turn: 'نوبت',
  holdHint: 'برای جزئیات نگه دار',
  mindButton: 'ذهن',
  mindSpace: 'فضای ذهن',
  mindToggle: 'گفت‌وگو با راوی در ذهن',
  mindHint: 'اینجا صحنه متوقف می‌شود؛ هر چه پیدا کنی از خودت است، نه از خیابان.',
  mindOn: 'در ذهن',
  insights: 'دریافت‌ها و پرسش‌ها',
  insightsEmpty: 'ذهنت فعلاً ساکت است.',
  clues: 'سرنخ‌ها',
  network: 'شبکهٔ صحنه',
  researchDesk: 'دفتر پژوهش',
  researchDeskEmpty: 'هنوز چیزی برای راوی روشن نبوده؛ وقتی صحنه به یک واقعیت بیرونی تکیه کند، اینجا می‌آید.',
  cast: 'آدم‌ها',
  want: 'می‌خواهد',
  fear: 'می‌ترسد از',
  agenda: 'دستور کار',
  agendaProgress: 'پیشرفت',
  rhythm: 'ریتم داستان',
  rhythmHint: 'کارگردان از روی وضعیت صحنه تصمیم می‌گیرد، نه از روی شانس.',
  tension: 'تنش',
  beatComplication: 'مانع تازه',
  beatRevelation: 'آشکار شدن',
  beatEscalation: 'بالا رفتن قیمت',
  beatBreather: 'نفس',
  beatClosure: 'بستن یک نخ',
  beatTurn: 'چرخش',
  actSetup: 'آغاز',
  actRising: 'اوج‌گیری',
  actCrisis: 'بحران',
  actAftermath: 'پس‌لرزه',
  bond: 'رابطه',
  offstage: 'بیرون صحنه',
  presentOn: 'حاضر',
  mergedInto: 'ادغام‌شده',
  expired: 'از دست رفته',
  pinned: 'میخکوب',
}

export const en: Dict = {
  appName: 'Ravi',
  tagline: 'A second-person interactive narrative',
  narratedBy: 'Narrator',
  newGame: 'New game',
  sessions: 'Conversations',
  newSession: 'New conversation',
  sessionsEmpty: 'Nothing started yet. The first one is right here.',
  continueSaved: 'Or continue where you stopped',
  providers: 'Routes',
  providersHint: 'The keyless route is tried first; if your network does not block that host, it is enough.',
  keyless: 'no key',
  needsKey: 'needs a key',
  fellBackTo: 'answered on:',
  exportRuns: 'Export all',
  importRuns: 'Import',
  runsExported: 'runs saved to a file',
  runsImported: 'runs imported',
  importNothing: 'that file had nothing to restore',
  shelfHint: 'Saves live in this browser only; the exported file is their backup.',
  deleteSession: 'Delete this conversation',
  restart: 'Restart',
  restartConfirm: 'Start over? Current progress will be lost.',
  cancel: 'Never mind',
  confirm: 'Yes, restart',
  language: 'Language',
  inventory: 'Inventory',
  status: 'Status',
  missions: 'Missions',
  events: 'Events',
  eventsEmpty: 'Nothing is in motion yet — the world is still winding itself up.',
  missionsEmpty: 'No open thread yet. You will have to find one.',
  actions: 'What you can do',
  actionsHint: 'Hover or press and hold a card to read what it costs.',
  composerPlaceholder: 'What do you do? What do you say?',
  composerFree: 'Ask for anything — it does not have to be a card, and it does not have to work.',
  originTitle: 'Before the first line — who are you?',
  originHint: 'Answer this once. After that the story carries it; the form does not come back.',
  originName: 'Character name',
  originTemperament: 'Temperament and behaviour',
  originLooks: 'Body and appearance',
  originPast: 'Past',
  originContext: 'Story context',
  originNameHint: 'The name the city uses.',
  originTemperamentHint: 'How you decide, what makes you angry, how you lie.',
  originLooksHint: 'Height, build, scars, the first thing people notice.',
  originPastHint: 'Where you came from, and what it cost.',
  originContextHint: 'Why you are here, now, in this state.',
  originStartPoint: 'Starting point (your call)',
  originStartPointHint: 'Where and in what state does it open? e.g. "three nights hidden in the abandoned basement of the east station".',
  originWant: 'What you are after',
  originWantHint: 'The thing you would take a risk for — not a grand goal, something near.',
  originFear: 'What you fear or avoid',
  originFearHint: 'The thing that makes you change course.',
  originKeepsake: 'What you carry',
  originKeepsakeHint: 'A small object that means something, separate from your starting kit.',
  originBlankNote: 'Anything you leave blank, the narrator builds from these lines — and then it stays.',
  originShelf: '{n} earlier conversation(s) are still in the column beside this one; none of them opens until you ask.',
  originStart: 'Begin',
  originSkip: 'Skip and keep the default',
  originRequired: 'At least a name is required.',
  send: 'Send',
  sending: 'Sending…',
  thinking: 'The narrator is shaping the scene…',
  you: 'You',
  narrator: 'Narrator',
  close: 'Close',
  day: 'Day',
  threat: 'Threat',
  threatCalm: 'Calm',
  threatStirring: 'Stirring',
  threatClose: 'Close',
  threatImminent: 'Imminent',
  vitals: 'Vitals',
  health: 'Health',
  mind: 'Mind',
  stamina: 'Stamina',
  hunger: 'Hunger',
  thirst: 'Thirst',
  conditions: 'Conditions',
  competence: 'What you can do',
  traitBody: 'Body',
  traitHands: 'Hands and trades',
  traitField: 'In the city',
  traitPeople: 'With people',
  conditionsEmpty: 'Nothing but tiredness in the body.',
  relations: 'Relations',
  relationsEmpty: 'Nobody has decided about you yet.',
  inspect: 'Inspect',
  peopleTab: 'People',
  placesTab: 'Places',
  hereNow: 'Here',
  reachable: 'Reachable',
  dead: 'Dead',
  score: 'Relation',
  skillLevel: 'Skill',
  noPeople: 'You know nobody yet.',
  noPlaces: 'You know nowhere but here.',
  uncheckedHint: 'Until you look at it yourself, anything you say is a guess.',
  people: 'People',
  factions: 'Factions',
  stance: 'Stance',
  trust: 'Trust',
  inventoryEmpty: 'Light enough to run.',
  quantity: 'Qty',
  condition: 'Condition',
  steps: 'Steps',
  stake: 'If you do nothing',
  openThread: 'Open',
  jumpTo: 'Go and see',
  statusOpen: 'Open',
  active: 'Active',
  done: 'Done',
  failed: 'Failed',
  pending: 'Pending',
  offlineBadge: 'Narrator not connected',
  offlineHint: 'No narrator, no scene. Check the connection.',
  modelBadge: 'Model connected',
  noNarratorTitle: 'The narrator is not connected',
  noNarratorBody:
    'This game writes its prose with the model itself; there is no pre-written text to fall back on. Nothing is written until the narrator answers. On a static host there is no server, so the browser has to reach the gateway itself: if it cannot, open settings, run the connection test, change the model, or paste your own key.',
  openingNow: 'The narrator is writing the scene…',
  probingNow: 'Checking the connection to the narrator…',
  openFailed: 'The scene was not written',
  checkConnection: 'Test connection',
  openSettings: 'Settings',
  collapseSidebar: 'Collapse sidebar',
  expandSidebar: 'Expand sidebar',
  expandRail: 'Show missions',
  railSheet: 'Events',
  resizeHint: 'Drag to resize',
  resetWidths: 'Reset widths',
  resetProvider: 'Reset route and model',
  modelSettings: 'Model settings',
  baseUrl: 'Base URL',
  mode: 'Route',
  modeProxy: 'Through our server (/api)',
  modeDirect: 'Straight from the browser',
  modeHint:
    'The local server keeps any key off the page and has no CORS problem, but it only exists when you run the project yourself. On the published build the direct route talks to the gateway with the anonymous token.',
  testConnection: 'Test the connection',
  testing: 'Testing…',
  testOk: 'answered',
  testFail: 'did not answer',
  rememberKey: 'Keep the key in this browser',
  rememberKeyHint: 'Off means the key lasts until the tab closes; the :free models need no key at all.',
  autoDirect: 'If there is no server, try direct',
  autoDirectHint: 'A static host (GitHub Pages, a local file) has no API. This asks the gateway directly instead of falling back to offline prose.',
  modelName: 'Model name',
  modelNameHint:
    'Whatever id you write here is used exactly as written when the service lists it. If it does not, the app picks one from its own free list.',
  modelNotListed: 'not in the service catalogue',
  modelListed: 'in the service catalogue',
  apiKey: 'Key',
  apiKeyHint: 'The key stays in this browser memory and never enters a save file.',
  noKeyNeeded: 'Works without a key',
  freeModels: 'Gateway free models',
  fetchCatalog: 'Fetch catalogue from provider',
  catalogFailed: 'Could not reach the catalogue; these known ids still work.',
  keyOptional: 'Optional — :free models are served to the anonymous token.',
  save: 'Save',
  saved: 'Saved',
  settings: 'Settings',
  kindSay: 'Say',
  kindDo: 'Do',
  kindMove: 'Move',
  kindUse: 'Use',
  kindObserve: 'Observe',
  errorTitle: 'This turn did not finish',
  retry: 'Try again',
  turn: 'Turn',
  holdHint: 'Hold for details',
  mindButton: 'Mind',
  mindSpace: 'Mindspace',
  mindToggle: 'Talk to the narrator in your head',
  mindHint: 'The scene pauses here; whatever you find comes from you, not the street.',
  mindOn: 'In your head',
  insights: 'Insights and questions',
  insightsEmpty: 'Your head is quiet for now.',
  clues: 'Clues',
  network: 'Scene network',
  researchDesk: 'Research desk',
  researchDeskEmpty: 'Nothing yet. When a scene turns on a real-world fact, the answer lands here.',
  cast: 'Cast',
  want: 'Wants',
  fear: 'Fears',
  agenda: 'Agenda',
  agendaProgress: 'Progress',
  rhythm: 'Story rhythm',
  rhythmHint: 'The director reads the situation; it does not roll dice.',
  tension: 'Tension',
  beatComplication: 'New obstacle',
  beatRevelation: 'Revelation',
  beatEscalation: 'Price goes up',
  beatBreather: 'Breather',
  beatClosure: 'Thread closes',
  beatTurn: 'Turn',
  actSetup: 'Setup',
  actRising: 'Rising',
  actCrisis: 'Crisis',
  actAftermath: 'Aftermath',
  bond: 'Bond',
  offstage: 'Offstage',
  presentOn: 'Present',
  mergedInto: 'Merged',
  expired: 'Expired',
  pinned: 'Pinned',
}

export const dicts: Record<'fa' | 'en', Dict> = { fa, en }

export function t(lang: 'fa' | 'en', key: keyof Dict): string {
  return dicts[lang][key]
}

export function dir(lang: 'fa' | 'en'): 'rtl' | 'ltr' {
  return lang === 'fa' ? 'rtl' : 'ltr'
}

/** Formats digits with the active language's numerals. */
export function num(lang: 'fa' | 'en', value: number): string {
  const rounded = Math.round(value)
  if (lang === 'fa') {
    return String(rounded).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)] ?? d)
  }
  return String(rounded)
}
