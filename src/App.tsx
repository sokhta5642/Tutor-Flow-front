import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";

type Page = "dashboard" | "calendar" | "students" | "student" | "lessons" | "lesson" | "homework" | "materials" | "analytics" | "settings";
type Student = { id: number; name: string; initials: string; subject: string; grade: string; next: string; lessons: number; status: string; phone: string; email: string };
type Lesson = { id: number; studentId: number; date: string; day: number; key: string; time: string; subject: string; topic: string; status: string; duration: number; notes?: string; attendance?: string; covered?: string; wentWell?: string; revisit?: string; plan?: string; objective?: string; activities?: string[]; material?: string; mastery?: string; progressNote?: string };
type Homework = { id: number; studentId: number; title: string; assigned: string; due: string; status: string; description: string; comment?: string };

function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
}
const fromKey = (key: string) => new Date(`${key}T12:00:00`);
function shift(date: Date, days: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()+days, 12);
}
const formatDate = (date: Date, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("ru-RU", options).format(date);
const shortDate = (date: Date) => formatDate(date, { day:"numeric", month:"short" });
const fullDate = (date: Date) => formatDate(date, { day:"numeric", month:"long", year:"numeric" });
const today = new Date();
const todayKey = dateKey(today);
const compareLessons = (a:Lesson,b:Lesson) => `${a.key}T${a.time}`.localeCompare(`${b.key}T${b.time}`);
const toneFor = (status:string) => status==="Завершён" || status==="Выполнено" ? "green" : status==="Просрочено" || status==="Отменён" ? "red" : status==="Перенесён" || status==="На проверке" ? "amber" : "blue";

const studentsSeed: Student[] = [
  { id: 1, name: "Максим Иванов", initials: "МИ", subject: "Математика", grade: "7 класс", next: "Сегодня, 15:00", lessons: 32, status: "Стабильный прогресс", phone: "+7 999 184-20-15", email: "parent.ivanov@mail.ru" },
  { id: 2, name: "София Петрова", initials: "СП", subject: "Математика", grade: "5 класс", next: "Сегодня, 17:30", lessons: 18, status: "Нужно повторение", phone: "+7 921 460-18-92", email: "petrova@mail.ru" },
  { id: 3, name: "Артём Соколов", initials: "АС", subject: "Физика", grade: "9 класс", next: "Завтра, 16:00", lessons: 24, status: "Хороший темп", phone: "+7 905 664-09-44", email: "sokolov.a@mail.ru" },
  { id: 4, name: "Елизавета Кузнецова", initials: "ЕК", subject: "Математика", grade: "8 класс", next: "20 фев., 18:00", lessons: 27, status: "Высокий результат", phone: "+7 916 883-70-12", email: "kuznetsova@mail.ru" },
  { id: 5, name: "Даниил Морозов", initials: "ДМ", subject: "Подготовка к ОГЭ", grade: "9 класс", next: "21 фев., 15:30", lessons: 41, status: "Требует внимания", phone: "+7 903 552-14-80", email: "morozov.family@mail.ru" },
];

const lessonExamples: Omit<Lesson,"key">[] = [
  { id: 1, studentId: 1, date: "18 февраля 2025", day: 18, time: "15:00", subject: "Математика", topic: "Линейные уравнения", status: "Запланирован", duration: 60 },
  { id: 2, studentId: 2, date: "18 февраля 2025", day: 18, time: "17:30", subject: "Математика", topic: "Обыкновенные дроби", status: "Запланирован", duration: 60 },
  { id: 3, studentId: 3, date: "19 февраля 2025", day: 19, time: "16:00", subject: "Физика", topic: "Законы Ньютона", status: "Запланирован", duration: 90 },
  { id: 4, studentId: 4, date: "20 февраля 2025", day: 20, time: "18:00", subject: "Математика", topic: "Квадратные уравнения", status: "Перенесён", duration: 60 },
  { id: 5, studentId: 5, date: "17 февраля 2025", day: 17, time: "15:30", subject: "Подготовка к ОГЭ", topic: "Задания 6–9", status: "Завершён", duration: 90 },
  { id: 6, studentId: 1, date: "14 февраля 2025", day: 14, time: "16:00", subject: "Математика", topic: "Системы уравнений", status: "Завершён", duration: 60 },
];
const lessonsSeed: Lesson[] = lessonExamples.map(l => {
  const date = shift(today,l.day-18);
  return {...l, date:fullDate(date), day:date.getDate(), key:dateKey(date), attendance:l.status==="Завершён"?"Присутствовал":undefined};
});

const homeworkSeed: Homework[] = [
  { id: 1, studentId: 1, title: "Линейные уравнения: № 124–132", assigned: "14 фев.", due: "18 фев.", status: "На проверке", description: "Решить уравнения и отметить задания, вызвавшие трудности." },
  { id: 2, studentId: 2, title: "Действия с дробями", assigned: "13 фев.", due: "18 фев.", status: "Просрочено", description: "Рабочая тетрадь, страницы 42–43." },
  { id: 3, studentId: 3, title: "Силы в природе", assigned: "12 фев.", due: "19 фев.", status: "В работе", description: "Подготовить таблицу и решить две задачи." },
  { id: 4, studentId: 5, title: "Пробный вариант ОГЭ №4", assigned: "17 фев.", due: "21 фев.", status: "В работе", description: "Выполнить первую часть с ограничением 70 минут." },
  { id: 5, studentId: 4, title: "Теорема Виета", assigned: "10 фев.", due: "16 фев.", status: "Выполнено", description: "Задачи повышенной сложности." },
].map(h => ({...h, assigned:shortDate(shift(today,Number(h.assigned.split(" ")[0])-18)), due:shortDate(shift(today,Number(h.due.split(" ")[0])-18))}));

const nav = [
  { label: "Главная", items: [["dashboard", "Обзор", "home"], ["calendar", "Календарь", "calendar"]] },
  { label: "Обучение", items: [["students", "Ученики", "users"], ["lessons", "Уроки", "book"], ["homework", "Домашние задания", "check"], ["materials", "Материалы", "folder"]] },
  { label: "Аналитика", items: [["analytics", "Статистика", "chart"]] },
  { label: "Система", items: [["settings", "Настройки", "settings"]] },
] as const;

const iconPaths: Record<string, ReactNode> = {
  home: <><path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v10h13V10M9 20v-6h6v6"/></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/></>,
  users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></>,
  book: <><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4H6.5A2.5 2.5 0 0 0 4 6.5v13Z"/><path d="M8 7h8M8 11h6"/></>,
  check: <><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></>,
  folder: <path d="M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6Z"/>,
  chart: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></>,
  settings: <><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.83 2.83-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 .6 1.7 1.7 0 0 0-.4 1v.1h-4V21a1.7 1.7 0 0 0-1.1-1.6 1.7 1.7 0 0 0-1.88.34l-.06.06-2.83-2.83.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-.6-1 1.7 1.7 0 0 0-1-.4h-.1v-4H3A1.7 1.7 0 0 0 4.6 8.5a1.7 1.7 0 0 0-.34-1.88l-.06-.06 2.83-2.83.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-.6 1.7 1.7 0 0 0 .4-1v-.1h4V3A1.7 1.7 0 0 0 15.5 4.6a1.7 1.7 0 0 0 1.88-.34l.06-.06 2.83 2.83-.06.06A1.7 1.7 0 0 0 19.4 9c.13.36.34.7.6 1 .28.26.63.4 1 .4h.1v4H21a1.7 1.7 0 0 0-1.6.6Z"/></>,
  plus: <path d="M12 5v14M5 12h14"/>, search: <><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></>,
  bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></>,
  menu: <path d="M4 7h16M4 12h16M4 17h16"/>, close: <path d="m6 6 12 12M18 6 6 18"/>,
  arrow: <path d="m9 18 6-6-6-6"/>, more: <><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>, filter: <path d="M4 5h16l-6 7v5l-4 2v-7L4 5Z"/>,
  upload: <><path d="M12 16V4m0 0L7 9m5-5 5 5"/><path d="M4 15v5h16v-5"/></>,
};

function Icon({ name, size = 19 }: { name: string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{iconPaths[name]}</svg>;
}

function Badge({ children, tone = "blue" }: { children: ReactNode; tone?: string }) {
  return <span className={`badge ${tone}`}>{children}</span>;
}

function Button({ children, variant = "primary", icon, onClick, type = "button" }: { children: ReactNode; variant?: string; icon?: string; onClick?: () => void; type?: "button" | "submit" }) {
  return <button type={type} className={`btn ${variant}`} onClick={onClick}>{icon && <Icon name={icon} size={17} />}{children}</button>;
}

function Avatar({ student, small = false }: { student: Student; small?: boolean }) {
  return <div className={`avatar ${small ? "small" : ""}`}>{student.initials}</div>;
}

function Modal({ title, children, onClose, wide = false }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const el = dialog.current!;
    const previous = document.activeElement;
    el.showModal();
    return () => { el.close(); if(previous instanceof HTMLElement && previous.isConnected) previous.focus(); };
  }, []);
  return <dialog ref={dialog} aria-labelledby={titleId} className={`modal fixed inset-0 m-auto max-w-[calc(100%-24px)] backdrop:bg-slate-900/45 ${wide ? "wide" : ""}`} onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===e.currentTarget){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)onClose();}}}><div className="modal-head items-center border-b border-[var(--border)] pb-3"><h2 id={titleId}>{title}</h2><button type="button" className="icon-btn" aria-label="Закрыть окно" onClick={onClose}><Icon name="close" /></button></div>{children}</dialog>;
}

function PageHeader({ title, subtitle, action }: { title: string; subtitle: string; action?: ReactNode }) {
  return <div className="page-header"><div><h1>{title}</h1><p>{subtitle}</p></div>{action}</div>;
}

function App() {
  const [page, setPage] = useState<Page>("dashboard");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [students, setStudents] = useState(studentsSeed);
  const [lessons, setLessons] = useState(lessonsSeed);
  const [homework, setHomework] = useState(homeworkSeed);
  const [selectedStudent, setSelectedStudent] = useState(1);
  const [selectedLesson, setSelectedLesson] = useState(1);
  const [lessonDraft, setLessonDraft] = useState({ key:todayKey, time:"15:00" });
  const [calendarKey, setCalendarKey] = useState(todayKey);
  const [modal, setModal] = useState<"student" | "lesson" | "homework" | "material" | null>(null);
  const [toast, setToast] = useState("");
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [assignmentToReview,setAssignmentToReview]=useState<number|null>(null);

  const flash = (message: string) => { setToast(message); window.setTimeout(() => setToast(""), 2600); };
  const go = (next: Page) => { setPage(next); setMobileOpen(false); setSearch(""); setSearchOpen(false); window.scrollTo(0, 0); };
  const openStudent = (id: number) => { setSelectedStudent(id); go("student"); };
  const openLesson = (id: number) => { setSelectedLesson(id); go("lesson"); };
  const openLessonForm = (key = todayKey, time = "15:00") => { setLessonDraft({key,time}); setModal("lesson"); };
  const reviewCount = homework.filter(h=>h.status==="На проверке").length;
  const activePage = page==="student"?"students":page==="lesson"?"lessons":page;
  const pageLabel = nav.map(group=>group.items.find(([id])=>id===activePage)?.[1]).find(Boolean);
  const query = search.trim().toLocaleLowerCase("ru");
  const searchResults = query ? [
    ...students.filter(s=>s.name.toLowerCase().includes(query)).map(s=>({key:`s${s.id}`,title:s.name,meta:s.subject,icon:"users",open:()=>openStudent(s.id)})),
    ...lessons.filter(l=>l.topic.toLowerCase().includes(query)).map(l=>({key:`l${l.id}`,title:l.topic,meta:shortDate(fromKey(l.key)),icon:"book",open:()=>openLesson(l.id)})),
  ].slice(0,6) : [];

  const addStudent = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const first = String(data.get("first")); const last = String(data.get("last"));
    const newStudent: Student = { id: Date.now(), name: `${first} ${last}`, initials: `${first[0] || ""}${last[0] || ""}`.toUpperCase(), subject: String(data.get("subject")), grade: String(data.get("grade")), next: "Не запланирован", lessons: 0, status: "Новый ученик", phone: String(data.get("phone")), email: String(data.get("email")) };
    setStudents(s => [...s, newStudent]); setModal(null); go("students"); flash("Ученик добавлен");
  };

  const addLesson = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const data = new FormData(e.currentTarget); const key = String(data.get("date")); const date = fromKey(key);
    const newLesson: Lesson = { id: Date.now(), studentId: Number(data.get("student")), date:fullDate(date), day:date.getDate(), key, time: String(data.get("time")), subject: students.find(s => s.id === Number(data.get("student")))?.subject || "Занятие", topic: String(data.get("topic")).trim(), status: "Запланирован", duration: Number(data.get("duration")) };
    setLessons(l => [...l, newLesson]); setCalendarKey(key); setModal(null); go("calendar"); flash("Урок добавлен в календарь");
  };

  return <div className="app-shell">
    <aside id="workspace-nav" className={`sidebar ${mobileOpen ? "open" : ""}`}>
      <div className="brand"><div className="brand-mark" aria-hidden="true"><span></span><span></span><span></span></div><strong>TutorFlow</strong><button className="mobile-close" aria-label="Закрыть меню" onClick={() => setMobileOpen(false)}><Icon name="close" /></button></div>
      <nav aria-label="Рабочее пространство">{nav.map(group => <div className="nav-group" key={group.label}><p>{group.label}</p>{group.items.map(([id, label, icon]) => <button key={id} aria-current={activePage===id?"page":undefined} className={activePage===id ? "active" : ""} onClick={() => go(id)}><Icon name={icon} /><span>{label}</span>{id === "homework" && reviewCount>0 && <i aria-label={`На проверке: ${reviewCount}`}>{reviewCount}</i>}</button>)}</div>)}</nav>
      <button className="profile" onClick={() => go("settings")}><div className="teacher-avatar">АС</div><div><strong>Анна Смирнова</strong><span>Преподаватель</span></div><Icon name="more" /></button>
    </aside>
    {mobileOpen && <div className="scrim" onClick={() => setMobileOpen(false)} />}
    <main className="main">
      <header className="topbar gap-3"><button className="menu-btn" aria-label="Открыть меню" aria-expanded={mobileOpen} aria-controls="workspace-nav" onClick={() => setMobileOpen(true)}><Icon name="menu" /></button><div className="hidden items-center gap-2.5 text-sm sm:flex"><span className="text-[var(--sub)]">Рабочее пространство</span><Icon name="arrow" size={14}/><strong>{pageLabel}</strong></div><div className="relative ml-auto w-full min-w-0 sm:w-70" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setSearchOpen(false);}} onKeyDown={e=>{if(e.key==="Escape")setSearchOpen(false);}}><form role="search" className="flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-[var(--sub)]" onSubmit={e=>{e.preventDefault();searchResults[0]?.open();}}><Icon name="search" size={17}/><input className="w-full min-w-0 text-sm text-[var(--text)]" aria-label="Поиск ученика или урока" placeholder="Поиск ученика или урока" value={search} onFocus={()=>setSearchOpen(true)} onChange={e=>{setSearch(e.target.value);setSearchOpen(true);}} /></form>{searchOpen && query && <div className="absolute top-full right-0 z-20 mt-2 w-full rounded-lg border border-[var(--border)] bg-white p-1.5 shadow-lg">{searchResults.length?searchResults.map(r=><button key={r.key} onClick={r.open} className="flex min-h-11 w-full items-center gap-2.5 rounded-md px-2 text-left hover:bg-slate-50"><Icon name={r.icon} size={16}/><span className="min-w-0"><strong className="block">{r.title}</strong><span className="block text-[var(--sub)]">{r.meta}</span></span></button>):<p className="p-2 text-[var(--sub)]">Ничего не найдено</p>}</div>}</div><button aria-label="Настройки профиля Анны Смирновой" className="grid size-11 shrink-0 place-items-center rounded-lg bg-[#e7f1fa] font-extrabold text-[var(--slate)] hover:bg-[#bdddfc]" onClick={()=>go("settings")}>АС</button></header>
      <div className="content">
        {page === "dashboard" && <Dashboard students={students} lessons={lessons} homework={homework} openLesson={openLesson} openStudent={openStudent} go={go} onCreate={()=>openLessonForm()} openHomework={id=>{setAssignmentToReview(id);go("homework");}} />}
        {page === "calendar" && <CalendarPage students={students} lessons={lessons} openLesson={openLesson} onCreate={openLessonForm} focus={calendarKey} setFocus={setCalendarKey} />}
        {page === "students" && <StudentsPage students={students} lessons={lessons} openStudent={openStudent} onAdd={() => setModal("student")} />}
        {page === "student" && <StudentProfile student={students.find(s => s.id === selectedStudent)!} lessons={lessons.filter(l => l.studentId === selectedStudent)} homework={homework.filter(h => h.studentId === selectedStudent)} openLesson={openLesson} onCreateLesson={() => openLessonForm()} onBack={() => go("students")} flash={flash} />}
        {page === "lessons" && <LessonsPage lessons={lessons} students={students} openLesson={openLesson} onCreate={() => openLessonForm()} />}
        {page === "lesson" && <LessonDetails key={selectedLesson} lesson={lessons.find(l => l.id === selectedLesson)!} student={students.find(s => s.id === lessons.find(l => l.id === selectedLesson)?.studentId)!} setHomework={setHomework} setLessons={setLessons} flash={flash} go={go} openStudent={openStudent} />}
        {page === "homework" && <HomeworkPage homework={homework} students={students} setHomework={setHomework} openStudent={openStudent} onCreate={() => setModal("homework")} flash={flash} editing={assignmentToReview} setEditing={setAssignmentToReview} />}
        {page === "materials" && <MaterialsPage onAdd={() => setModal("material")} />}
        {page === "analytics" && <AnalyticsPage lessons={lessons} homework={homework} students={students} />}
        {page === "settings" && <SettingsPage flash={flash} />}
      </div>
    </main>
    {modal === "student" && <Modal title="Новый ученик" onClose={() => setModal(null)}><StudentForm onSubmit={addStudent} onCancel={() => setModal(null)} /></Modal>}
    {modal === "lesson" && <Modal title="Запланировать урок" onClose={() => setModal(null)}><LessonForm students={students} defaultStudent={page === "student" ? selectedStudent : undefined} draft={lessonDraft} onSubmit={addLesson} onCancel={() => setModal(null)} /></Modal>}
    {modal === "homework" && <Modal title="Новое домашнее задание" onClose={() => setModal(null)}><HomeworkForm students={students} onCancel={() => setModal(null)} onSave={(item) => { setHomework(h => [...h, { ...item, id: Date.now() }]); setModal(null); flash("Задание создано"); }} /></Modal>}
    {modal === "material" && <Modal title="Добавить материал" onClose={() => setModal(null)}><MaterialForm onCancel={() => setModal(null)} onSave={() => { setModal(null); flash("Материал добавлен в библиотеку"); }} /></Modal>}
    {toast && <div className="toast" role="status"><span aria-hidden="true">✓</span>{toast}</div>}
  </div>;
}

function Dashboard({ students, lessons, homework, openLesson, openStudent, go, onCreate, openHomework }: { students: Student[]; lessons: Lesson[]; homework: Homework[]; openLesson: (id: number) => void; openStudent: (id: number) => void; go: (p: Page) => void; onCreate:()=>void; openHomework:(id:number)=>void }) {
  const todays = lessons.filter(l=>l.key===todayKey).sort(compareLessons);
  const pending = lessons.filter(l=>l.key>=todayKey && l.status==="Запланирован").sort(compareLessons);
  const upcoming = lessons.filter(l=>l.key>todayKey && ["Запланирован","Перенесён"].includes(l.status)).sort(compareLessons).slice(0,3);
  const month = lessons.filter(l=>l.key.startsWith(todayKey.slice(0,7)));
  const review = homework.filter(h=>["На проверке","Просрочено"].includes(h.status));
  const attention = students.flatMap(s=> {
    const reason = homework.some(h=>h.studentId===s.id && h.status==="Просрочено") ? "Просрочено домашнее задание" : s.status==="Требует внимания" ? "Стоит обсудить результат пробника" : s.status==="Нужно повторение" ? "Запланируйте повторение темы" : "";
    return reason?[{student:s,reason}]:[];
  });
  const metrics = [
    {label:"Ученики",value:students.length,note:"В вашем списке",icon:"users",page:"students"},
    {label:"Уроки в этом месяце",value:month.length,note:`Завершено: ${month.filter(l=>l.status==="Завершён").length}`,icon:"book",page:"lessons"},
    {label:"Предстоящие уроки",value:pending.length,note:`Сегодня: ${pending.filter(l=>l.key===todayKey).length}`,icon:"calendar",page:"calendar"},
    {label:"Ждут проверки",value:review.filter(h=>h.status==="На проверке").length,note:`Просрочено: ${review.filter(h=>h.status==="Просрочено").length}`,icon:"check",page:"homework"},
  ] as const;
  const first = pending.find(l=>l.key===todayKey);
  const rowClass = "grid w-full min-w-0 items-center gap-3 border-t border-[var(--border)] px-4 py-3 text-left hover:bg-[#f6f9fc] sm:px-5";
  return <div className="space-y-6">
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-5"><div><p className="mb-1.5 text-sm font-bold text-[var(--sub)] first-letter:uppercase">{formatDate(today,{weekday:"long",day:"numeric",month:"long"})}</p><h1 className="text-3xl font-extrabold tracking-tight text-[var(--slate)]">Здравствуйте, Анна</h1><p className="mt-2 text-[var(--sub)]">{first ? `Первый незавершённый урок сегодня в ${first.time}.` : "На сегодня больше нет запланированных уроков."}</p></div><Button icon="plus" onClick={onCreate}>Создать урок</Button></div>
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--border)] lg:grid-cols-4">{metrics.map(m=><button key={m.label} onClick={()=>go(m.page)} className="min-w-0 bg-white p-3.5 text-left hover:bg-[#f6f9fc] sm:p-5"><span className="flex items-start gap-2 font-bold text-[var(--slate)]"><span className="mt-0.5 shrink-0 text-[var(--accent-ink)]"><Icon name={m.icon} size={17}/></span>{m.label}</span><strong className="mt-2 block text-3xl leading-none font-extrabold tracking-tight tabular-nums">{m.value}</strong><span className="mt-2 block text-[var(--sub)]">{m.note}</span></button>)}</div>
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
      <div className="space-y-5">
        <DashboardPanel title="Расписание на сегодня" hint={`${todays.length} в расписании · ${todays.reduce((sum,l)=>sum+l.duration,0)} мин`} action="Календарь" onClick={()=>go("calendar")}>
          {todays.length ? todays.map(l=>{const s=students.find(x=>x.id===l.studentId)!;return <button key={l.id} onClick={()=>openLesson(l.id)} className={`${rowClass} grid-cols-[3.5rem_minmax(0,1fr)_auto] sm:grid-cols-[4rem_auto_minmax(0,1fr)_auto_auto]`}><span className="tabular-nums"><strong className="block">{l.time}</strong><span className="text-[var(--sub)]">{l.duration} мин</span></span><span className="hidden sm:block"><Avatar student={s} small/></span><span className="min-w-0"><strong className="block">{s.name}</strong><span className="block text-[var(--sub)]">{l.topic}</span><span className="mt-1 block text-[var(--sub)] sm:hidden">{l.status}</span></span><span className="hidden sm:block"><Badge tone={toneFor(l.status)}>{l.status}</Badge></span><Icon name="arrow" size={16}/></button>}) : <p className="p-5 text-[var(--sub)]">На сегодня уроков нет.</p>}
        </DashboardPanel>
        <DashboardPanel title="Ближайшие уроки" hint="После сегодняшнего дня">
          {upcoming.length ? upcoming.map(l=><button className={`${rowClass} grid-cols-[5rem_minmax(0,1fr)_auto]`} key={l.id} onClick={()=>openLesson(l.id)}><span><strong className="block">{shortDate(fromKey(l.key))}</strong><span className="text-[var(--sub)]">{l.time}</span></span><span><strong className="block">{students.find(s=>s.id===l.studentId)?.name}</strong><span className="text-[var(--sub)]">{l.topic}{l.status==="Перенесён"?" · Перенесён":""}</span></span><Icon name="arrow" size={16}/></button>) : <p className="p-5 text-[var(--sub)]">Ближайших уроков нет.</p>}
        </DashboardPanel>
      </div>
      <div className="space-y-5">
        <DashboardPanel title="Домашние задания" hint="Проверка и сроки" action="Все задания" onClick={()=>go("homework")}>
          {review.length?review.slice(0,3).map(h=><button key={h.id} className={`${rowClass} grid-cols-[minmax(0,1fr)_auto]`} onClick={()=>openHomework(h.id)}><span><strong className="block">{h.title}</strong><span className="text-[var(--sub)]">{students.find(s=>s.id===h.studentId)?.name} · до {h.due}</span></span><Badge tone={toneFor(h.status)}>{h.status}</Badge></button>):<p className="p-5 text-[var(--sub)]">Нет заданий, требующих внимания.</p>}
        </DashboardPanel>
        <DashboardPanel title="Требуют внимания" hint="Поводы связаться с учеником">
          {attention.length ? attention.map(({student,reason})=><button key={student.id} className={`${rowClass} grid-cols-[auto_minmax(0,1fr)_auto]`} onClick={()=>openStudent(student.id)}><Avatar student={student} small/><span><strong className="block">{student.name}</strong><span className="text-[var(--sub)]">{reason}</span></span><Icon name="arrow" size={16}/></button>) : <p className="p-5 text-[var(--sub)]">Нет актуальных замечаний.</p>}
        </DashboardPanel>
      </div>
    </div>
  </div>;
}

function DashboardPanel({title,hint,action,onClick,children}:{title:string;hint?:string;action?:string;onClick?:()=>void;children:ReactNode}) {
  return <section className="min-w-0 rounded-lg border border-[var(--border)] bg-white"><div className="flex flex-wrap items-center justify-between gap-x-3 px-4 py-4 sm:px-5"><div><h2 className="text-base font-extrabold text-[var(--slate)]">{title}</h2>{hint&&<p className="mt-0.5 text-[var(--sub)]">{hint}</p>}</div>{action&&<button onClick={onClick} className="flex min-h-11 items-center gap-1 font-bold text-[var(--accent-ink)] hover:underline">{action}<Icon name="arrow" size={15}/></button>}</div>{children}</section>;
}

function CalendarPage({ students, lessons, openLesson, onCreate, focus, setFocus }: { students: Student[]; lessons: Lesson[]; openLesson: (id: number) => void; onCreate: (key?: string,time?:string) => void; focus:string; setFocus:(key:string)=>void }) {
  const [view, setView] = useState<"Месяц"|"Неделя"|"День">("Неделя");
  const [student, setStudent] = useState("");
  const [status,setStatus] = useState("");
  const cursor=fromKey(focus);
  const startOfWeek=(d:Date)=>shift(d,-((d.getDay()+6)%7));
  const firstMonth=new Date(cursor.getFullYear(),cursor.getMonth(),1,12);
  const first= view==="Месяц" ? startOfWeek(firstMonth) : view==="Неделя" ? startOfWeek(cursor) : cursor;
  const daysInMonth=new Date(cursor.getFullYear(),cursor.getMonth()+1,0).getDate();
  const days=Array.from({length:view==="Месяц"?Math.ceil(((firstMonth.getDay()+6)%7+daysInMonth)/7)*7:view==="Неделя"?7:1},(_,i)=>shift(first,i));
  const rangeLabel=view==="Месяц"?formatDate(cursor,{month:"long",year:"numeric"}):view==="День"?fullDate(cursor):`${shortDate(first)} — ${shortDate(days[6])}`;
  const visible=lessons.filter(l=>(!student || l.studentId===Number(student))&&(!status||l.status===status)&&l.key>=dateKey(first)&&l.key<=dateKey(days[days.length-1])).sort(compareLessons);
  const eventHours=visible.map(l=>Number(l.time.slice(0,2)));
  const startHour=Math.min(14,...eventHours), endHour=Math.max(19,...eventHours);
  const times=Array.from({length:endHour-startHour+1},(_,i)=>`${String(startHour+i).padStart(2,"0")}:00`);
  const move=(delta:number)=>setFocus(dateKey(view==="Месяц"?new Date(cursor.getFullYear(),cursor.getMonth()+delta,1,12):shift(cursor,delta*(view==="Неделя"?7:1))));
  const event=(l:Lesson,compact=false)=>{
    const name=students.find(s=>s.id===l.studentId)?.name;
    const tone=toneFor(l.status);
    const colors=tone==="green"?"border-[#639883] bg-[#eaf4ee] text-[#245744]":tone==="amber"?"border-[#bf8d4e] bg-[#fbf1e3] text-[#714722]":tone==="red"?"border-[#ba7777] bg-[#f9eaea] text-[#803e42]":"border-[#6a89a7] bg-[#eaf3fb] text-[#294a66]";
    return <button key={l.id} onClick={()=>openLesson(l.id)} aria-label={`${l.time}, ${name}, ${l.subject}, ${l.status}`} className={`block min-h-11 w-full min-w-0 rounded-sm border-l-2 text-left hover:brightness-95 ${colors} ${compact?"px-0.5 text-center text-xs sm:px-2 sm:text-left sm:text-sm":"p-2 text-sm"}`}><strong className="block">{l.time}{!compact&&` · ${name}`}</strong>{compact?<span className="hidden truncate sm:block">{name}</span>:<><span className="block">{l.topic}</span><span className="block">{l.status}</span></>}</button>;
  };
  return <><PageHeader title="Календарь" subtitle="Выберите дату или свободное время, чтобы запланировать урок." action={<Button icon="plus" onClick={()=>onCreate(focus)}>Создать урок</Button>}/>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-1"><button className="icon-btn" aria-label="Предыдущий период" onClick={()=>move(-1)}><span className="rotate-180"><Icon name="arrow" size={18}/></span></button><h2 className="min-w-32 text-center text-base font-extrabold first-letter:uppercase" aria-live="polite">{rangeLabel}</h2><button className="icon-btn" aria-label="Следующий период" onClick={()=>move(1)}><Icon name="arrow" size={18}/></button><Button variant="secondary" onClick={()=>setFocus(todayKey)}>Сегодня</Button></div>
      <div className="segmented" role="group" aria-label="Вид календаря">{(["Месяц","Неделя","День"] as const).map(v=><button key={v} aria-pressed={view===v} className={view===v?"active":""} onClick={()=>setView(v)}>{v}</button>)}</div>
    </div>
    <div className="mb-4 flex flex-wrap items-center gap-2"><select aria-label="Фильтр по ученику" value={student} onChange={e=>setStudent(e.target.value)}><option value="">Все ученики</option>{students.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select><select aria-label="Фильтр по статусу" value={status} onChange={e=>setStatus(e.target.value)}><option value="">Все статусы</option>{["Запланирован","Завершён","Перенесён","Отменён"].map(s=><option key={s}>{s}</option>)}</select><span role="status" className="ml-1 text-[var(--sub)]">Уроков: {visible.length}</span></div>
    {view==="Месяц" ? <section aria-label="Календарь на месяц" className="overflow-hidden rounded-lg border border-[var(--border)] bg-white"><div className="grid grid-cols-7 bg-[#edf2f6] text-center font-bold">{["Пн","Вт","Ср","Чт","Пт","Сб","Вс"].map(d=><span key={d} className="py-2">{d}</span>)}</div><div className="grid grid-cols-7">{days.map(d=>{const key=dateKey(d);return <div key={key} className={`min-h-24 min-w-0 space-y-1 border-t border-r border-[var(--border)] p-0.5 sm:p-1.5 ${d.getMonth()!==cursor.getMonth()?"bg-[#f6f8fa]":""}`}><button aria-label={`Создать урок: ${fullDate(d)}`} aria-current={key===todayKey?"date":undefined} onClick={()=>onCreate(key)} className={`min-h-11 w-full rounded text-sm font-bold hover:bg-[#e0edfa] ${key===todayKey?"bg-[#d8eafa]":""}`}>{d.getDate()}</button>{visible.filter(l=>l.key===key).map(l=>event(l,true))}</div>})}</div></section> :
    <section aria-label={view==="День"?"Расписание на день":"Расписание на неделю"} className="max-w-full overflow-x-auto rounded-lg border border-[var(--border)] bg-white"><div className={`grid ${view==="Неделя"?"min-w-[860px] grid-cols-[3.75rem_repeat(7,minmax(0,1fr))]":"grid-cols-[3.75rem_minmax(0,1fr)]"}`}><span className="bg-[#edf2f6]"/>{days.map(d=><button key={dateKey(d)} onClick={()=>{setFocus(dateKey(d));setView("День");}} aria-current={dateKey(d)===todayKey?"date":undefined} className={`min-h-11 border-l border-[var(--border)] px-1.5 py-2 text-center font-bold first-letter:uppercase hover:bg-[#e0edfa] ${dateKey(d)===todayKey?"bg-[#d8eafa]":"bg-[#edf2f6]"}`}>{formatDate(d,{weekday:"short",day:"numeric",month:"short"})}</button>)}{times.map(time=><div key={time} className="contents"><span className="border-t border-[var(--border)] p-2 tabular-nums text-[var(--sub)]">{time}</span>{days.map(d=>{const key=dateKey(d);const entries=visible.filter(l=>l.key===key&&l.time.startsWith(time.slice(0,2)));return <div key={key} className="min-w-0 space-y-1 border-t border-l border-[var(--border)] p-1">{entries.length?entries.map(l=>event(l)):<button aria-label={`Создать урок: ${shortDate(d)}, ${time}`} onClick={()=>onCreate(key,time)} className="group grid min-h-14 w-full place-items-center rounded text-[var(--accent-ink)] hover:bg-[#eff6fc] focus-visible:bg-[#eff6fc]"><span className="opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"><Icon name="plus" size={17}/></span></button>}</div>})}</div>)}</div></section>}
  </>;
}

function StudentsPage({ students, lessons, openStudent, onAdd }: { students: Student[]; lessons:Lesson[]; openStudent: (id: number) => void; onAdd: () => void }) {
  const [query, setQuery] = useState(""); const [subject, setSubject] = useState(""); const [sort,setSort]=useState("name");
  const nextFor=(id:number)=>lessons.filter(l=>l.studentId===id&&l.key>=todayKey&&l.status==="Запланирован").sort(compareLessons)[0];
  const shown=students.filter(s=>s.name.toLowerCase().includes(query.trim().toLowerCase())&&(!subject||s.subject===subject)).map(s=>({...s,nextLesson:nextFor(s.id)})).sort((a,b)=>{
    if(sort==="next"){const order=(`${a.nextLesson?.key??"9999"}${a.nextLesson?.time??""}`).localeCompare(`${b.nextLesson?.key??"9999"}${b.nextLesson?.time??""}`); if(order)return order;}
    return a.name.localeCompare(b.name,"ru");
  });
  return <><PageHeader title="Ученики" subtitle={`${students.length} активных учеников`} action={<Button icon="plus" onClick={onAdd}>Добавить ученика</Button>} />
    <div className="list-toolbar"><div className="search-field"><Icon name="search" size={18}/><input aria-label="Поиск ученика по имени" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Поиск по имени" /></div><select aria-label="Предмет" value={subject} onChange={e=>setSubject(e.target.value)}><option value="">Все предметы</option>{[...new Set(students.map(s=>s.subject))].map(s=><option key={s}>{s}</option>)}</select><select aria-label="Сортировка учеников" value={sort} onChange={e=>setSort(e.target.value)}><option value="name">По имени</option><option value="next">По дате урока</option></select></div>
    <div className="table-card"><div className="student-table table-head-row"><span>Ученик</span><span>Предмет и класс</span><span>Следующий урок</span><span>Всего уроков</span><span>Статус</span><span></span></div>{shown.map(s => <button className="student-table table-row" key={s.id} onClick={() => openStudent(s.id)}><div className="person"><Avatar student={s}/><strong>{s.name}</strong></div><div><strong>{s.subject}</strong><span>{s.grade}</span></div><div><strong>{s.nextLesson?`${shortDate(fromKey(s.nextLesson.key))}, ${s.nextLesson.time}`:"Не запланирован"}</strong></div><div><strong>{s.lessons}</strong></div><Badge tone={s.status.includes("Требует") || s.status.includes("повторение") ? "amber" : "blue"}>{s.status}</Badge><Icon name="arrow"/></button>)}{shown.length === 0 && <><EmptyState title="Ученики не найдены" text="Измените запрос или сбросьте выбранные фильтры."/><div className="flex justify-center pb-5"><Button variant="secondary" onClick={()=>{setQuery("");setSubject("");}}>Сбросить фильтры</Button></div></>}</div>
  </>;
}

function StudentProfile({ student, lessons, homework, openLesson, onCreateLesson, onBack, flash }: { student: Student; lessons: Lesson[]; homework: Homework[]; openLesson: (id:number)=>void; onCreateLesson:()=>void; onBack:()=>void; flash:(s:string)=>void }) {
  const [tab, setTab] = useState("Обзор");
  return <><button className="back-link" onClick={onBack}>‹ Все ученики</button><section className="profile-hero card"><div className="profile-main"><Avatar student={student}/><div><div className="profile-title"><h1>{student.name}</h1><Badge tone="green">Активен</Badge></div><p>{student.subject} · {student.grade}</p><span>{student.phone} · {student.email}</span></div></div><div className="profile-actions"><Button variant="secondary">Редактировать</Button><Button icon="plus" onClick={onCreateLesson}>Создать урок</Button></div></section>
    <div className="tabs">{["Обзор","Прогресс","История уроков","Домашние задания","Материалы","Заметки"].map(t=><button key={t} className={tab===t?"active":""} onClick={()=>setTab(t)}>{t}</button>)}</div>
    {tab==="Обзор" && <StudentOverview student={student} lessons={lessons} homework={homework} openLesson={openLesson}/>}
    {tab==="Прогресс" && <ProgressTab flash={flash}/>}
    {tab==="История уроков" && <HistoryTab lessons={lessons} openLesson={openLesson}/>}
    {tab==="Домашние задания" && <StudentHomework homework={homework}/>}
    {tab==="Материалы" && <StudentMaterials/>}
    {tab==="Заметки" && <NotesTab flash={flash}/>}
  </>;
}

function StudentOverview({ student, lessons, homework, openLesson }: { student:Student; lessons:Lesson[]; homework:Homework[]; openLesson:(id:number)=>void }) {
  const next = [...lessons].sort(compareLessons).find(l=>l.status==="Запланирован"&&l.key>=todayKey);
  const completed=lessons.filter(l=>l.status==="Завершён").sort((a,b)=>compareLessons(b,a));
  const marked=completed.filter(l=>l.attendance);
  const attendance=marked.length?`${Math.round(marked.filter(l=>l.attendance==="Присутствовал").length/marked.length*100)}%`:"—";
  const lastNote=completed.find(l=>l.notes);
  return <div className="profile-grid"><div className="profile-column">
    {next && <section className="card next-lesson"><div className="card-head"><div><p className="eyebrow">СЛЕДУЮЩИЙ УРОК</p><h2>{next.date}, {next.time}</h2></div><Badge>Запланирован</Badge></div><h3>{next.topic}</h3><p>{student.subject} · {next.duration} минут</p><Button variant="secondary" onClick={()=>openLesson(next.id)}>Открыть урок</Button></section>}
    <section className="card"><div className="card-head"><div><h2>Недавние темы</h2><p>Последние обновления прогресса</p></div></div><div className="topic-list"><Topic name="Линейные уравнения" level="Понимает" pct={78}/><Topic name="Системы уравнений" level="Нужно повторить" pct={52}/><Topic name="Графики функций" level="Уверенно владеет" pct={92}/></div></section>
    <section className="card"><div className="card-head"><div><h2>Цели обучения</h2></div></div><label className="goal"><input type="checkbox" defaultChecked/><span><strong>Закрепить решение линейных уравнений</strong><small>До 28 февраля</small></span></label><label className="goal"><input type="checkbox"/><span><strong>Повысить оценку за контрольные до 4</strong><small>До конца четверти</small></span></label></section>
  </div><div className="profile-column">
    <div className="mini-stats"><div><strong>{completed.length}</strong><span>завершено</span></div><div><strong>{attendance}</strong><span>посещение</span></div><div><strong>{homework.filter(h=>h.status==="Выполнено").length}/{homework.length}</strong><span>заданий</span></div></div>
    <DashboardPanel title="Посещаемость" hint={`Завершённых уроков с отметкой: ${marked.length}`}>{["Присутствовал","Предупредил заранее","Отсутствовал"].map(a=><div className="flex justify-between border-t border-[var(--border)] px-5 py-2" key={a}><span>{a}</span><strong>{marked.filter(l=>l.attendance===a).length}</strong></div>)}</DashboardPanel>
    <section className="card"><div className="card-head"><div><h2>Последняя заметка к уроку</h2>{lastNote&&<p>{lastNote.date}</p>}</div></div><p className="note-text">{lastNote?.notes??"Личных заметок к завершённым урокам пока нет."}</p></section>
  </div></div>;
}

function Topic({name,level,pct}:{name:string;level:string;pct:number}) { return <div className="topic"><div><strong>{name}</strong><Badge tone={pct>80?"green":pct>60?"blue":"amber"}>{level}</Badge></div><div className="progress"><span style={{width:`${pct}%`}}/></div></div> }

function ProgressTab({flash}:{flash:(s:string)=>void}) {
  const [levels,setLevels]=useState<Record<string,string>>({"Линейные уравнения":"Понимает","Системы уравнений":"Нужно повторить","Графики функций":"Уверенно владеет","Степени и одночлены":"Изучает"});
  const topics=Object.keys(levels);
  return <div className="progress-layout"><section className="card"><div className="card-head"><div><h2>Карта знаний</h2><p>Алгебра · 7 класс</p></div><Badge tone="blue">68% освоено</Badge></div><div className="progress-topic-list">{topics.map((t,i)=><div className="progress-topic" key={t}><div className="topic-number">{i+1}</div><div><strong>{t}</strong><span>Обновлено {14-i} февраля</span></div><select value={levels[t]} onChange={e=>setLevels({...levels,[t]:e.target.value})}>{["Не изучено","Изучает","Нужно повторить","Понимает","Уверенно владеет"].map(x=><option key={x}>{x}</option>)}</select><input placeholder="Комментарий преподавателя..." defaultValue={i===0?"Решает уверенно, иногда ошибается в знаках":""}/><Button variant="secondary" onClick={()=>flash("Прогресс сохранён")}>Сохранить</Button></div>)}</div></section>
  <section className="card history-card"><h2>История изменений</h2>{[["14 фев.","Линейные уравнения","Нужно повторить → Понимает"],["7 фев.","Системы уравнений","Изучает → Нужно повторить"],["31 янв.","Графики функций","Понимает → Уверенно владеет"]].map(x=><div className="history-entry" key={x[0]}><span>{x[0]}</span><div><strong>{x[1]}</strong><p>{x[2]}</p></div></div>)}</section></div>;
}

function HistoryTab({lessons,openLesson}:{lessons:Lesson[];openLesson:(id:number)=>void}) {
  const past=lessons.filter(l=>l.status==="Завершён"||l.status==="Отменён").sort((a,b)=>compareLessons(b,a));
  return <section className="card history-list"><div className="card-head"><div><h2>История уроков</h2><p>Записей: {past.length}</p></div></div>{past.map(l=><button key={l.id} onClick={()=>openLesson(l.id)}><div className="date-box"><strong>{l.day}</strong><span>{formatDate(fromKey(l.key),{month:"short"}).replace(".","")}</span></div><div><strong>{l.topic}</strong><span>{l.duration} мин · {l.attendance??l.subject}</span>{(l.covered||l.wentWell)&&<p>{[l.covered,l.wentWell].filter(Boolean).join(" · ")}</p>}</div><Badge tone={toneFor(l.status)}>{l.status}</Badge><Icon name="arrow"/></button>)}{!past.length&&<EmptyState title="История пока пуста" text="Завершённые и отменённые уроки появятся здесь."/>}</section>;
}

function StudentHomework({homework}:{homework:Homework[]}) { return <section className="card"><div className="card-head"><div><h2>Домашние задания</h2><p>{homework.length} заданий</p></div></div><div className="assignment-list">{homework.map(h=><div key={h.id}><div><strong>{h.title}</strong><p>{h.description}</p><span>Выдано {h.assigned} · Срок {h.due}</span></div><Badge tone={h.status==="Просрочено"?"red":h.status==="Выполнено"?"green":"amber"}>{h.status}</Badge></div>)}</div></section> }
function StudentMaterials() { return <section className="card"><div className="card-head"><div><h2>Назначенные материалы</h2><p>5 файлов и ссылок</p></div></div><div className="material-grid"><Material type="PDF" title="Линейные уравнения — памятка" meta="PDF · 1.4 МБ"/><Material type="LINK" title="Интерактивный тренажёр" meta="Внешняя ссылка"/><Material type="DOC" title="Задачи для повторения" meta="DOCX · 320 КБ"/></div></section> }
function NotesTab({flash}:{flash:(s:string)=>void}) { const [note,setNote]=useState(""); return <section className="card notes-panel"><h2>Личные заметки</h2><p>Видны только вам и никогда не отправляются ученику.</p><textarea value={note} onChange={e=>setNote(e.target.value)} placeholder="Новая заметка об ученике..." rows={5}/><div><Button onClick={()=>{flash("Заметка сохранена");setNote("")}}>Сохранить заметку</Button></div><article><span>14 февраля · 17:12</span><p>Хорошо разобрался с подстановкой. Проверить знаки при переносе слагаемых.</p></article><article><span>3 февраля · 16:48</span><p>На уроке был немного рассеян. Лучше работают короткие блоки заданий.</p></article></section> }

function LessonsPage({lessons,students,openLesson,onCreate}:{lessons:Lesson[];students:Student[];openLesson:(id:number)=>void;onCreate:()=>void}) {
  return <><PageHeader title="Уроки" subtitle="Планы, результаты и история занятий" action={<Button icon="plus" onClick={onCreate}>Создать урок</Button>}/><div className="tabs"><button className="active">Все уроки</button><button>Запланированные</button><button>Завершённые</button><button>Отменённые</button></div><div className="table-card lesson-list">{lessons.map(l=>{const s=students.find(x=>x.id===l.studentId)!;return <button key={l.id} onClick={()=>openLesson(l.id)}><div className="date-box"><strong>{l.day}</strong><span>ФЕВ</span></div><div className="person"><Avatar student={s} small/><div><strong>{s.name}</strong><span>{l.subject}</span></div></div><div><strong>{l.time} · {l.duration} мин</strong><span>{l.topic}</span></div><Badge tone={l.status==="Завершён"?"green":l.status==="Перенесён"?"amber":"blue"}>{l.status}</Badge><Icon name="arrow"/></button>})}</div></>;
}

const masteryLevels=["Не изучено","Изучает","Нужно повторить","Понимает","Уверенно владеет"];

function LessonDetails({lesson,student,setHomework,setLessons,flash,go,openStudent}:{lesson:Lesson;student:Student;setHomework:React.Dispatch<React.SetStateAction<Homework[]>>;setLessons:React.Dispatch<React.SetStateAction<Lesson[]>>;flash:(s:string)=>void;go:(p:Page)=>void;openStudent:(id:number)=>void}) {
  const done=lesson.status==="Завершён";
  const formId=useId();
  const [attendance,setAttendance]=useState(lesson.attendance??"Присутствовал");
  const [editing,setEditing]=useState(false);
  const choices=["Присутствовал","Отсутствовал","Предупредил заранее","Перенесён"];
  const complete=(e:FormEvent<HTMLFormElement>)=>{
    e.preventDefault();
    const data=new FormData(e.currentTarget);
    const value=(key:string)=>String(data.get(key)??"").trim();
    if(attendance!=="Перенесён"&&value("homework"))setHomework(h=>[...h,{id:Date.now(),studentId:student.id,title:value("homework"),assigned:shortDate(today),due:shortDate(value("due")?fromKey(value("due")):shift(fromKey(lesson.key),7)),status:"В работе",description:value("description")}]);
    setLessons(ls=>ls.map(l=>l.id===lesson.id?{...l,status:attendance==="Перенесён"?"Перенесён":"Завершён",attendance,notes:value("notes"),covered:value("covered"),wentWell:value("wentWell"),revisit:value("revisit"),plan:value("plan"),objective:value("objective"),activities:data.getAll("activity").map(String),material:value("material"),mastery:value("mastery"),progressNote:value("progressNote")}:l));
    flash(attendance==="Перенесён"?"Статус урока обновлён":done?"Изменения сохранены":"Урок завершён");
    openStudent(student.id);
  };
  return <><button className="back-link" onClick={()=>go("lessons")}>‹ Все уроки</button>
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border)] pb-4"><div><div className="mb-2 flex flex-wrap items-center gap-2 text-[var(--sub)]"><Badge tone={toneFor(lesson.status)}>{lesson.status}</Badge><span>{lesson.date} · {lesson.time} · {lesson.duration} мин</span></div><h1 className="text-2xl font-extrabold tracking-tight">{lesson.topic}</h1><button className="mt-2 flex min-h-11 items-center gap-2 text-left font-bold text-[var(--accent-ink)] hover:underline" onClick={()=>openStudent(student.id)}><Avatar student={student} small/>{student.name}<Icon name="arrow" size={15}/></button></div><Button variant="secondary" onClick={()=>setEditing(true)}>Изменить расписание</Button></div>
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_16rem]">
      <form id={formId} onSubmit={complete} className="min-w-0 rounded-lg border border-[var(--border)] bg-white">
        <section className="space-y-4 p-4 sm:p-5"><h2 className="text-base font-extrabold">Итоги урока</h2>
          <fieldset><legend className="mb-2 font-bold">Посещаемость</legend><div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">{choices.map(option=><label key={option} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-2.5 py-2 ${attendance===option?"border-[#6a89a7] bg-[#edf5fc] font-bold":"border-[var(--border)]"}`}><input className="accent-[#384959]" type="radio" name="attendance" value={option} checked={attendance===option} onChange={()=>setAttendance(option)}/>{option}</label>)}</div></fieldset>
          <div className="form-grid"><label className="full">Пройденные темы<input name="covered" defaultValue={lesson.covered??lesson.topic}/></label><label>Что получилось<textarea name="wentWell" defaultValue={lesson.wentWell} rows={2}/></label><label>Что повторить<textarea name="revisit" defaultValue={lesson.revisit} rows={2}/></label></div>
        </section>
        <LessonDisclosure title="Личные заметки" hint="Только для преподавателя"><div className="form-grid"><label className="full">Наблюдения<textarea name="notes" defaultValue={lesson.notes} rows={3}/></label></div></LessonDisclosure>
        <LessonDisclosure title="Домашнее задание" hint="Необязательно · создаётся при сохранении"><div className="form-grid"><label>Название<input name="homework" placeholder="Например, задачи № 140–148"/></label><label>Срок выполнения<input name="due" type="date" defaultValue={dateKey(shift(fromKey(lesson.key),7))} onBlur={e=>{if(!e.target.value)e.target.value=dateKey(shift(fromKey(lesson.key),7));}}/></label><label className="full">Описание и ссылки<textarea name="description" rows={2}/></label></div></LessonDisclosure>
        <LessonDisclosure title="План и материалы" hint="Темы, цели и подготовка"><div className="form-grid"><label>Планируемые темы<input name="plan" defaultValue={lesson.plan??lesson.topic}/></label><label>Цель урока<input name="objective" defaultValue={lesson.objective}/></label><label className="full">Материал из библиотеки<select name="material" defaultValue={lesson.material??""}><option value="">Не выбран</option>{materials.map(m=><option key={m[1]}>{m[1]}</option>)}</select></label></div><div className="checklist">{["Проверить домашнее задание","Повторить теорию","Разобрать задачи"].map(a=><label key={a} className="flex min-h-11 items-center"><input type="checkbox" name="activity" value={a} defaultChecked={lesson.activities?.includes(a)}/>{a}</label>)}</div></LessonDisclosure>
        <LessonDisclosure title="Прогресс по теме" hint={lesson.mastery??lesson.topic}><div className="form-grid"><label>Уровень освоения<select name="mastery" defaultValue={lesson.mastery??""}><option value="">Без обновления</option>{masteryLevels.map(l=><option key={l}>{l}</option>)}</select></label><label>Комментарий<input name="progressNote" defaultValue={lesson.progressNote}/></label></div></LessonDisclosure>
      </form>
      <aside className="sticky bottom-0 z-10 rounded-lg border border-[var(--border)] bg-white p-3 lg:top-22 lg:bottom-auto lg:p-4"><h2 className="hidden text-base font-extrabold lg:block">Сохранение урока</h2><p className="my-3 hidden text-[var(--sub)] lg:block">Результаты будут доступны в истории ученика.</p><button type="submit" form={formId} className="btn primary w-full">{attendance==="Перенесён"||done?"Сохранить изменения":"Завершить урок"}</button></aside>
    </div>
    {editing&&<Modal title="Изменить расписание" onClose={()=>setEditing(false)}><form onSubmit={e=>{e.preventDefault();const data=new FormData(e.currentTarget);const key=String(data.get("date"));setLessons(ls=>ls.map(l=>l.id===lesson.id?{...l,key,day:fromKey(key).getDate(),date:fullDate(fromKey(key)),time:String(data.get("time")),duration:Number(data.get("duration")),status:String(data.get("status"))}:l));setEditing(false);flash("Расписание обновлено");}}><div className="form-grid"><label>Дата<input type="date" required name="date" defaultValue={lesson.key}/></label><label>Время<input type="time" required name="time" defaultValue={lesson.time}/></label><label>Длительность, мин<input type="number" min="15" max="240" step="5" required name="duration" defaultValue={lesson.duration}/></label><label>Статус<select name="status" defaultValue={lesson.status}>{["Запланирован","Перенесён","Отменён","Завершён"].map(s=><option key={s}>{s}</option>)}</select></label></div><div className="modal-actions"><Button variant="secondary" onClick={()=>setEditing(false)}>Отмена</Button><Button type="submit">Сохранить</Button></div></form></Modal>}
  </>;
}

function LessonDisclosure({title,hint,children}:{title:string;hint:string;children:ReactNode}) {
  return <details className="group border-t border-[var(--border)]"><summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-2 hover:bg-[#f6f9fc] sm:px-5"><div className="flex-1"><strong className="block">{title}</strong><span className="text-[var(--sub)]">{hint}</span></div><span className="group-open:rotate-90"><Icon name="arrow" size={16}/></span></summary><div className="px-4 pt-2 pb-4 sm:px-5">{children}</div></details>;
}

function HomeworkPage({homework,students,setHomework,openStudent,onCreate,flash,editing,setEditing}:{homework:Homework[];students:Student[];setHomework:React.Dispatch<React.SetStateAction<Homework[]>>;openStudent:(id:number)=>void;onCreate:()=>void;flash:(s:string)=>void;editing:number|null;setEditing:(id:number|null)=>void}) {
  const [tab,setTab]=useState("Все"); const selected=homework.find(h=>h.id===editing);
  const shown=tab==="Все"?homework:homework.filter(h=>tab==="Ожидают проверки"?h.status==="На проверке":h.status===tab);
  return <><PageHeader title="Домашние задания" subtitle="Проверяйте работы и отслеживайте сроки" action={<Button icon="plus" onClick={onCreate}>Создать задание</Button>}/><div className="tabs">{["Все","В работе","Ожидают проверки","Выполнено","Просрочено"].map(t=><button className={tab===t?"active":""} onClick={()=>setTab(t)} key={t}>{t}<span>{t==="Все"?homework.length:""}</span></button>)}</div><div className="homework-grid">{shown.map(h=>{const s=students.find(x=>x.id===h.studentId)!;return <article className="homework-card" key={h.id}><div className="homework-top"><Badge tone={h.status==="Просрочено"?"red":h.status==="Выполнено"?"green":h.status==="На проверке"?"amber":"blue"}>{h.status}</Badge><button className="icon-btn"><Icon name="more"/></button></div><h3>{h.title}</h3><p>{h.description}</p><button className="person-line" onClick={()=>openStudent(s.id)}><Avatar student={s} small/><strong>{s.name}</strong></button><div className="deadline"><span>Выдано <b>{h.assigned}</b></span><span>Срок <b>{h.due}</b></span></div><Button variant="secondary" onClick={()=>setEditing(h.id)}>Открыть задание</Button></article>})}</div>
  {!shown.length&&<div className="card"><EmptyState title="Нет заданий с этим статусом" text="Выберите другой фильтр, чтобы увидеть остальные задания."/></div>}
  {selected&&<Modal title={selected.title} onClose={()=>setEditing(null)}><form className="assignment-modal" onSubmit={e=>{e.preventDefault();const data=new FormData(e.currentTarget);setHomework(h=>h.map(x=>x.id===selected.id?{...x,title:String(data.get("title")).trim(),description:String(data.get("description")).trim(),status:String(data.get("status")),comment:String(data.get("comment")).trim()}:x));setEditing(null);flash("Изменения сохранены");}}><div className="person-line"><Avatar student={students.find(s=>s.id===selected.studentId)!}/><div><strong>{students.find(s=>s.id===selected.studentId)?.name}</strong><span>Срок: {selected.due}</span></div></div><div className="form-grid"><label className="full">Название<input name="title" defaultValue={selected.title} required/></label><label className="full">Описание<textarea name="description" defaultValue={selected.description} rows={2}/></label><label className="full">Статус<select name="status" defaultValue={selected.status}><option>В работе</option><option>На проверке</option><option>Выполнено</option><option>Просрочено</option></select></label><label className="full">Комментарий к проверке<textarea name="comment" rows={3} defaultValue={selected.comment}/></label></div><div className="modal-actions"><Button variant="secondary" onClick={()=>setEditing(null)}>Отмена</Button><Button type="submit">Сохранить</Button></div></form></Modal>}</>;
}

const materials=[["PDF","Линейные уравнения — памятка","Алгебра","12 фев.","Максим Иванов"],["LINK","Интерактивный тренажёр по дробям","Математика","10 фев.","София Петрова"],["VIDEO","Законы Ньютона: объяснение","Физика","8 фев.","Артём Соколов"],["DOC","Пробный вариант ОГЭ №4","Подготовка к ОГЭ","6 фев.","Даниил Морозов"],["IMG","Формулы сокращённого умножения","Алгебра","3 фев.","3 ученика"],["PDF","Квадратные уравнения: задачи","Алгебра","29 янв.","Елизавета Кузнецова"]];
function MaterialsPage({onAdd}:{onAdd:()=>void}) { const [q,setQ]=useState(""); const shown=materials.filter(m=>m[1].toLowerCase().includes(q.toLowerCase())); return <><PageHeader title="Материалы" subtitle="Все учебные ресурсы в одном месте" action={<Button icon="plus" onClick={onAdd}>Добавить материал</Button>}/><div className="list-toolbar"><div className="search-field"><Icon name="search"/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Найти материал..."/></div><select><option>Все категории</option><option>Алгебра</option><option>Физика</option></select><select><option>Все типы</option><option>PDF</option><option>Ссылка</option><option>Видео</option></select></div>{shown.length > 0 ? <div className="material-grid large">{shown.map(m=><Material key={m[1]} type={m[0]} title={m[1]} meta={`${m[2]} · Добавлен ${m[3]}`} student={m[4]}/>)}</div> : <div className="card"><EmptyState title="Материалы не найдены" text="Попробуйте изменить поисковый запрос." /></div>}</> }
function Material({type,title,meta,student}:{type:string;title:string;meta:string;student?:string}) { return <article className="material-card"><div className={`material-icon ${type.toLowerCase()}`}>{type}</div><button className="icon-btn"><Icon name="more"/></button><h3>{title}</h3><p>{meta}</p>{student&&<span className="assigned-to">{student}</span>}</article> }

function AnalyticsPage({lessons,homework,students}:{lessons:Lesson[];homework:Homework[];students:Student[]}) {
  const [weeks,setWeeks]=useState(4);
  const completed=lessons.filter(l=>l.status==="Завершён"&&l.key>=dateKey(shift(today,1-weeks*7))&&l.key<=todayKey);
  const known=completed.filter(l=>l.attendance);
  const present=known.filter(l=>l.attendance==="Присутствовал").length;
  const reviewed=homework.filter(h=>h.status==="Выполнено").length;
  const bands=Array.from({length:weeks},(_,i)=>{
    const start=shift(today,1-(weeks-i)*7);
    return {label:shortDate(start),count:completed.filter(l=>l.key>=dateKey(start)&&l.key<dateKey(shift(start,7))).length};
  });
  const max=Math.max(1,...bands.map(b=>b.count));
  const topics=Object.entries(completed.reduce<Record<string,number>>((acc,l)=>{const t=l.covered||l.topic;acc[t]=(acc[t]??0)+1;return acc;},Object.create(null))).sort((a,b)=>b[1]-a[1]);
  const progress=completed.filter(l=>l.mastery).sort((a,b)=>compareLessons(b,a));
  return <><PageHeader title="Статистика" subtitle="Сводка по записям в рабочем пространстве" action={<select aria-label="Период статистики" value={weeks} onChange={e=>setWeeks(Number(e.target.value))}><option value={4}>Последние 4 недели</option><option value={8}>Последние 8 недель</option></select>}/>
    <div className="mb-5 grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--border)] sm:grid-cols-3">{[["Завершено уроков",completed.length,"За выбранный период"],["Посещаемость",known.length?`${Math.round(present/known.length*100)}%`:"—",`${present} из ${known.length} с отметкой`],["Домашние задания",homework.length?`${Math.round(reviewed/homework.length*100)}%`:"—",`Выполнено ${reviewed} из ${homework.length} за всё время`]].map(([label,value,note])=><div className="bg-white p-4" key={label}><strong>{label}</strong><span className="my-2 block text-3xl font-extrabold tabular-nums">{value}</span><span className="text-[var(--sub)]">{note}</span></div>)}</div>
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]"><DashboardPanel title="Проведённые уроки" hint="Число завершённых занятий за каждые 7 дней"><figure className="overflow-x-auto px-4 pb-5"><div className="flex min-w-max items-end gap-2 border-b border-[var(--border)]">{bands.map(b=><div key={b.label} className="flex min-w-14 flex-1 flex-col items-center justify-end gap-1"><strong className="tabular-nums">{b.count}</strong><div aria-hidden="true" className="w-6 rounded-t-sm bg-[#88bdf2]" style={{height:`${b.count/max*110+2}px`}}/><span className="py-1 text-xs text-[var(--sub)]">{b.label}</span></div>)}</div></figure></DashboardPanel>
    <DashboardPanel title="Темы занятий" hint="По завершённым урокам">{topics.length?topics.map(([topic,count])=><div key={topic} className="flex justify-between gap-3 border-t border-[var(--border)] px-5 py-3"><span>{topic}</span><strong>{count}</strong></div>):<p className="px-5 pb-5 text-[var(--sub)]">Нет завершённых занятий за этот период.</p>}</DashboardPanel>
    <DashboardPanel title="Прогресс учеников" hint="Отметки уровня из завершённых уроков">{progress.length?progress.map(l=><div key={l.id} className="flex flex-wrap justify-between gap-2 border-t border-[var(--border)] px-5 py-3"><span><strong className="block">{students.find(s=>s.id===l.studentId)?.name}</strong>{l.topic}</span><Badge>{l.mastery}</Badge></div>):<p className="px-5 pb-5 text-[var(--sub)]">Новые отметки появятся после сохранения уровня в уроке.</p>}</DashboardPanel></div>
  </>;
}

function SettingsPage({flash}:{flash:(s:string)=>void}) {
  const [section,setSection]=useState("Профиль");
  return <><PageHeader title="Настройки" subtitle="Персонализация рабочего пространства"/><div className="settings-layout"><aside className="settings-nav">{["Профиль","Расписание","Уведомления","Календарь","Интеграции"].map(x=><button className={section===x?"active":""} onClick={()=>setSection(x)} key={x}>{x}</button>)}</aside><section className="card settings-panel"><h2>{section}</h2>{section==="Профиль"&&<><div className="edit-avatar"><div className="teacher-avatar large">АС</div><Button variant="secondary">Изменить фото</Button></div><div className="form-grid"><label>Имя<input defaultValue="Анна"/></label><label>Фамилия<input defaultValue="Смирнова"/></label><label>Email<input defaultValue="anna.smirnova@mail.ru"/></label><label>Телефон<input defaultValue="+7 999 120-45-80"/></label><label className="full">О себе<textarea rows={4} defaultValue="Преподаватель математики и физики. Опыт работы — 8 лет."/></label></div></>}{section==="Расписание"&&<div className="form-grid"><label>Длительность урока<select defaultValue="60 минут"><option>45 минут</option><option>60 минут</option><option>90 минут</option></select></label><label>Начало рабочего дня<input type="time" defaultValue="10:00"/></label><label>Конец рабочего дня<input type="time" defaultValue="20:00"/></label><label>Первый день недели<select><option>Понедельник</option></select></label></div>}{section==="Уведомления"&&<ToggleList items={["Напоминание за 30 минут до урока","Новые домашние задания на проверке","Просроченные задания","Еженедельный отчёт"]}/>} {section==="Календарь"&&<ToggleList items={["Показывать выходные","Выделять свободные окна","Синхронизация с Google Календарём"]}/>} {section==="Интеграции"&&<div className="integration"><div className="telegram">T</div><div><h3>Telegram</h3><p>Отправляйте ученикам напоминания об уроках и домашних заданиях.</p><Badge tone="amber">Скоро</Badge></div><Button variant="secondary">Настроить</Button></div>}<div className="settings-save"><Button onClick={()=>flash("Настройки сохранены")}>Сохранить изменения</Button></div></section></div></>;
}
function ToggleList({items}:{items:string[]}) { return <div className="toggle-list">{items.map((x,i)=><label key={x}><div><strong>{x}</strong><span>{i===0?"Уведомление появится в приложении": "Можно изменить в любое время"}</span></div><input type="checkbox" defaultChecked={i<2}/><i/></label>)}</div> }

function StudentForm({onSubmit,onCancel}:{onSubmit:(e:FormEvent<HTMLFormElement>)=>void;onCancel:()=>void}) { return <form onSubmit={onSubmit}><div className="form-grid"><label>Имя<input name="first" required placeholder="Иван"/></label><label>Фамилия<input name="last" required placeholder="Петров"/></label><label>Предмет<select name="subject"><option>Математика</option><option>Физика</option><option>Подготовка к ОГЭ</option></select></label><label>Класс<select name="grade"><option>5 класс</option><option>6 класс</option><option>7 класс</option><option>8 класс</option><option>9 класс</option></select></label><label>Телефон<input name="phone" placeholder="+7 999 000-00-00"/></label><label>Email<input name="email" type="email" placeholder="student@mail.ru"/></label><label className="full">Заметки<textarea rows={3} placeholder="Цели, особенности обучения..."/></label></div><div className="modal-actions"><Button variant="secondary" onClick={onCancel}>Отмена</Button><Button type="submit">Добавить ученика</Button></div></form> }
function LessonForm({students,defaultStudent,draft,onSubmit,onCancel}:{students:Student[];defaultStudent?:number;draft:{key:string;time:string};onSubmit:(e:FormEvent<HTMLFormElement>)=>void;onCancel:()=>void}) { return <form onSubmit={onSubmit}><div className="form-grid"><label className="full">Ученик<select name="student" required defaultValue={defaultStudent??""}><option value="" disabled>Выберите ученика</option>{students.map(s=><option value={s.id} key={s.id}>{s.name} · {s.subject}</option>)}</select></label><label className="full">Тема урока<input name="topic" required pattern=".*\S.*" placeholder="Например, квадратные уравнения"/></label><label>Дата<input name="date" type="date" defaultValue={draft.key} required/></label><label>Время<input name="time" type="time" defaultValue={draft.time} required/></label><label>Длительность<select name="duration"><option value="60">60 минут</option><option value="90">90 минут</option><option value="45">45 минут</option></select></label></div><div className="modal-actions"><Button variant="secondary" onClick={onCancel}>Отмена</Button><Button type="submit">Запланировать</Button></div></form> }
function EmptyState({title,text}:{title:string;text:string}) { return <div className="empty-state"><div><Icon name="search" size={22}/></div><strong>{title}</strong><p>{text}</p></div> }
function HomeworkForm({students,onCancel,onSave}:{students:Student[];onCancel:()=>void;onSave:(h:Omit<Homework,"id">)=>void}) { const submit=(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();const d=new FormData(e.currentTarget);onSave({studentId:Number(d.get("student")),title:String(d.get("title")).trim(),assigned:shortDate(today),due:shortDate(fromKey(String(d.get("due")))),status:"В работе",description:String(d.get("description")).trim()})};return <form onSubmit={submit}><div className="form-grid"><label className="full">Ученик<select name="student" required defaultValue=""><option value="" disabled>Выберите ученика</option>{students.map(s=><option value={s.id} key={s.id}>{s.name}</option>)}</select></label><label className="full">Название<input name="title" required pattern=".*\S.*"/></label><label className="full">Описание<textarea name="description" rows={3}/></label><label>Срок выполнения<input name="due" type="date" required defaultValue={dateKey(shift(today,7))}/></label></div><div className="modal-actions"><Button variant="secondary" onClick={onCancel}>Отмена</Button><Button type="submit">Создать</Button></div></form> }
function MaterialForm({onCancel,onSave}:{onCancel:()=>void;onSave:()=>void}) { return <form onSubmit={e=>{e.preventDefault();onSave()}}><div className="upload-zone"><Icon name="upload" size={28}/><strong>Перетащите файл или выберите на компьютере</strong><span>PDF, DOCX, PNG, JPG до 20 МБ</span></div><div className="form-grid"><label className="full">Название<input required placeholder="Название материала"/></label><label>Категория<select><option>Алгебра</option><option>Геометрия</option><option>Физика</option></select></label><label>Тип<select><option>Документ</option><option>Ссылка</option><option>Видео</option></select></label><label className="full">Ссылка<input placeholder="https://"/></label></div><div className="modal-actions"><Button variant="secondary" onClick={onCancel}>Отмена</Button><Button type="submit">Добавить</Button></div></form> }

export default App;
