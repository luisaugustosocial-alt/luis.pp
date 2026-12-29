import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { createClient } from "@supabase/supabase-js";
import { BookOpen, Search, Plus, Upload, FileText, Presentation, Image as ImageIcon, Download, Trash2, LogOut, LockKeyhole, FolderOpen, Clock3, X, ExternalLink, Layers3, CalendarDays, Check, Pencil, GraduationCap, ChevronRight, ChevronLeft, CalendarCheck, ListTodo, Circle, CheckCircle2, StickyNote, Settings, Archive, Bell, BellOff, RefreshCw, Printer, HelpCircle } from "lucide-react";
import "./styles.css";
import GlassNav from "./GlassNav";
import DeleteAccountCard from "./DeleteAccount";
import PlannerDetails from "./PlannerDetails";
import { AcademicHome, GlobalSearchResults, AcademicReport, AcademicTranscript, TimetablePage, UserGuide, NotificationCenter } from "./AcademicTools";
const downloadSubjectGrades = async (...args) => (await import("./pdfReports")).downloadSubjectGrades(...args);

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = url && key ? createClient(url, key) : null;

const starter = [];
const defaultTimetable = [];

function localDateKey(date = new Date()) { return [date.getFullYear(), String(date.getMonth()+1).padStart(2,"0"), String(date.getDate()).padStart(2,"0")].join("-"); }

function readPageState() {
  const params = new URLSearchParams(window.location.search);
  return {
    active: params.get("pagina") || "Início",
    semester: params.get("semestre") || "2026.1",
    query: params.get("busca") || ""
  };
}

function semesterGuessRange(name) {
  const m = String(name).match(/^(\d{4})\.(\d)$/);
  if (!m) return null;
  const year = Number(m[1]);
  return m[2] === "1" ? { start: year + "-01-01", end: year + "-07-31" } : { start: year + "-08-01", end: year + "-12-31" };
}
function pickCurrentSemester(list, configs) {
  const today = localDateKey();
  const ranges = list.map(name => ({ name, ...(configs[name]?.start && configs[name]?.end ? configs[name] : semesterGuessRange(name) || {}) }));
  const containing = ranges.filter(r => r.start && r.end && today >= r.start && today <= r.end);
  if (containing.length) return containing[containing.length - 1].name;
  const started = ranges.filter(r => r.start && today >= r.start);
  if (started.length) return started[started.length - 1].name;
  return list[0];
}

function App() {
  const [session, setSession] = useState(null);
  
// Trava local contra tentativas repetidas de login: após 5 falhas,
// espera crescente (30s, 60s, 120s... até 15 min). É só uma camada no
// navegador; a trava de verdade fica no servidor (join_workspace/Supabase).
function loginCooldownLeft(key){try{const s=JSON.parse(localStorage.getItem(key)||"{}");return Math.max(0,Math.ceil(((s.until||0)-Date.now())/1000));}catch{return 0;}}
function registerLoginFailure(key){try{const s=JSON.parse(localStorage.getItem(key)||"{}");const fails=(s.fails||0)+1;const wait=fails>=5?Math.min(900,30*2**(fails-5)):0;localStorage.setItem(key,JSON.stringify({fails,until:Date.now()+wait*1000}));return wait;}catch{return 0;}}
function clearLoginFailures(key){try{localStorage.removeItem(key);}catch{}}

const WORKSPACE_OWNER_ID = session?.user?.id;
  const [email, setEmail] = useState("");
  const [profileName, setProfileName] = useState("");
  const [profileCourse, setProfileCourse] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);
  const [accountDeleting, setAccountDeleting] = useState(false);
  const [legalDocument, setLegalDocument] = useState("");
  const [course, setCourse] = useState("");
  const [courseSetupRequired, setCourseSetupRequired] = useState(false);
  const [courseSaving, setCourseSaving] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [workspaceReady, setWorkspaceReady] = useState(false);
  const [subjectDetails,setSubjectDetails]=useState([]);
  const [isOnline,setIsOnline]=useState(()=>navigator.onLine);
  const [password, setPassword] = useState("");
  const [semesters, setSemesters] = useState(["2026.1"]);
  const [activeSemester, setActiveSemester] = useState(() => readPageState().semester);
  const [reportSemester,setReportSemester]=useState(()=>readPageState().semester);
  const timetable = useMemo(() => {
    const dayNames = ["Domingo","Segunda-feira","Terça-feira","Quarta-feira","Quinta-feira","Sexta-feira","Sábado"];
    return subjectDetails.flatMap(subject => (subject.attendance_data?.config?.schedule || []).map((slot,index) => ({
      id: slot.id || subject.id + "-" + index,
      day: dayNames[Number(slot.day)] || "Dia não definido",
      subject: subject.name,
      room: subject.attendance_data?.config?.room || "",
      start: slot.start || "",
      end: slot.end || ""
    }))).filter(slot => slot.start && slot.end);
  }, [subjectDetails]);
  const timetableLoaded = workspaceReady;
  const [addingSemester, setAddingSemester] = useState(false);
  const [semesterConfigs, setSemesterConfigs] = useState({});
  const [semesterFormName, setSemesterFormName] = useState("");
  const [semesterFormStart, setSemesterFormStart] = useState("");
  const [semesterFormEnd, setSemesterFormEnd] = useState("");
  const [initialSemesterPicked, setInitialSemesterPicked] = useState(false);
  const [subjectFullView, setSubjectFullView] = useState(false);
  const [semesterMenuOpen, setSemesterMenuOpen] = useState(false);
  const [editingSemester, setEditingSemester] = useState("");
  const [newSemester, setNewSemester] = useState("");
  const [subjects, setSubjects] = useState(starter);
  const [teacherName, setTeacherName] = useState("");
  const [teacherDraft, setTeacherDraft] = useState("");
  const [teacherSaving, setTeacherSaving] = useState(false);
  const [teacherEditing, setTeacherEditing] = useState(false);
  const [docs, setDocs] = useState([]);
  const [active, setActive] = useState(() => ["/","/index.html"].includes(window.location.pathname) ? readPageState().active : "404");
  const [backupBusy,setBackupBusy]=useState(false);
  const backupInputRef=React.useRef(null);
  const [query, setQuery] = useState(() => readPageState().query);
  const [adding, setAdding] = useState(false);
  const [newSubject, setNewSubject] = useState("");
  const [editingSubject,setEditingSubject]=useState("");
  const [editedSubjectName,setEditedSubjectName]=useState("");
  const [subjectRenameSaving,setSubjectRenameSaving]=useState(false);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [gradeData, setGradeData] = useState({ columns: [] });
  const [gradeLoading, setGradeLoading] = useState(false);
  const [attendanceData,setAttendanceData]=useState({records:[]});
  const [attendanceEditingDate,setAttendanceEditingDate]=useState(null);
  const [attendanceDate,setAttendanceDate]=useState(()=>localDateKey());
  const [attendanceStatus,setAttendanceStatus]=useState("Presente");
  const [attendanceNote,setAttendanceNote]=useState("");
  const [attendanceSaving,setAttendanceSaving]=useState(false);
  const [attendanceDay,setAttendanceDay]=useState("1");
  const [attendanceStart,setAttendanceStart]=useState("19:00");
  const [attendanceEnd,setAttendanceEnd]=useState("20:40");
  const [attendanceUnits,setAttendanceUnits]=useState("1");
  const [attendanceMax,setAttendanceMax]=useState("16");
  const [attendanceRecordUnits,setAttendanceRecordUnits]=useState("1");
  const [attendanceSettingsOpen,setAttendanceSettingsOpen]=useState(false);
  const [configSubjectName,setConfigSubjectName]=useState("");
  const [roomDraft,setRoomDraft]=useState("");
  const [scheduleDraft,setScheduleDraft]=useState([]);
  const [attendanceExpanded,setAttendanceExpanded]=useState(false);
  const [attendanceFilter,setAttendanceFilter]=useState("Todas");
  const [activityName, setActivityName] = useState("");
  const [activityType, setActivityType] = useState("Prova");
  const [plannerItems,setPlannerItems]=useState([]);
  const [plannerTitle,setPlannerTitle]=useState("");
  const [plannerCategory,setPlannerCategory]=useState("Prova");
  const [plannerDate,setPlannerDate]=useState(()=>localDateKey());
  const [plannerTime,setPlannerTime]=useState("");
  const [plannerSubject,setPlannerSubject]=useState("");
  const [plannerDescription,setPlannerDescription]=useState("");
  const [plannerLoading,setPlannerLoading]=useState(false);
  const [plannerMonth,setPlannerMonth]=useState(()=>new Date(new Date().getFullYear(),new Date().getMonth(),1));
  const [plannerSelectedDay,setPlannerSelectedDay]=useState(()=>{try{return localStorage.getItem("studyhall-planner-day")||localDateKey();}catch{return localDateKey();}});
  const [plannerDayWasSaved]=useState(()=>{try{return Boolean(localStorage.getItem("studyhall-planner-day"));}catch{return false;}});
  const [selectedPlannerItem,setSelectedPlannerItem]=useState(null);
  const [noticeItems,setNoticeItems]=useState([]);
  const [noticeTitle,setNoticeTitle]=useState("");
  const [noticeBody,setNoticeBody]=useState("");
  const [noticeKind,setNoticeKind]=useState("Anotação");
  const [noticeSubject,setNoticeSubject]=useState("");
  const [noticeDate,setNoticeDate]=useState("");
  const [noticeSearch,setNoticeSearch]=useState("");
  const [noticeFilter,setNoticeFilter]=useState("Todas");
  const [noticeLoading,setNoticeLoading]=useState(false);
  const [activityMaxScore,setActivityMaxScore]=useState("10");
  const [editRecord,setEditRecord]=useState(null);
  const [editForm,setEditForm]=useState({});
  const [editSaving,setEditSaving]=useState(false);
  const [plannerNotify,setPlannerNotify]=useState({enabled:false,mode:"once",offset_minutes:1440,days:[],times:["08:00"]});
  const [noticeNotify,setNoticeNotify]=useState({enabled:false,mode:"once",offset_minutes:1440,days:[],times:["08:00"]});
  const [pushStatus,setPushStatus]=useState("off");
  const [pushBusy,setPushBusy]=useState(false);
  const [installPrompt,setInstallPrompt]=useState(null);
  const [isInstalled,setIsInstalled]=useState(()=>window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true);
  useEffect(()=>{
    const onBeforeInstall=(event)=>{event.preventDefault();setInstallPrompt(event);};
    const onInstalled=()=>{setIsInstalled(true);setInstallPrompt(null);setNotice("Estudo Hall instalado no seu celular.");};
    window.addEventListener("beforeinstallprompt",onBeforeInstall);
    window.addEventListener("appinstalled",onInstalled);
    return()=>{window.removeEventListener("beforeinstallprompt",onBeforeInstall);window.removeEventListener("appinstalled",onInstalled);};
  },[]);
  const installApp=async()=>{
    if(installPrompt){await installPrompt.prompt();const choice=await installPrompt.userChoice;if(choice?.outcome==="accepted")setNotice("Instalação do Estudo Hall iniciada.");setInstallPrompt(null);return;}
    setNotice("Para instalar: abra este endereço no Google Chrome, toque nos três pontinhos e escolha Instalar aplicativo ou Adicionar à tela inicial. Se estiver no WhatsApp, abra primeiro no Chrome.");
  };
  const enablePush = async () => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !supabase) { setError("Este navegador não oferece suporte a notificações push."); return; }
    setPushBusy(true); setError("");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") throw new Error("Permissão de notificações não concedida.");
      const registration = await navigator.serviceWorker.register("/sw.js");
      let subscription = await registration.pushManager.getSubscription();
      const vapidPublicKey = "BPpVsfvvXpE8a5Q9Xgy5BqRSVD6Q-QtWj0X7W-ZSFMKO4m3Q8l2ztDFcPtkzjKPw3dFUgxeamgzk7W5uEwGneSE";
      const applicationServerKey = Uint8Array.from(atob(vapidPublicKey.replace(/-/g,"+").replace(/_/g,"/") + "=".repeat((4-vapidPublicKey.length%4)%4)), ch => ch.charCodeAt(0));
      if (!subscription) subscription = await registration.pushManager.subscribe({ userVisibleOnly:true, applicationServerKey });
      const json = subscription.toJSON();
      const { error } = await supabase.from("study_hall_push_subscriptions").upsert({ user_id:session.user.id, endpoint:json.endpoint, p256dh:json.keys.p256dh, auth:json.keys.auth, expiration_time:json.expirationTime }, { onConflict:"endpoint" });
      if (error) throw error;
      setPushStatus("on"); setNotice("Notificações ativadas neste dispositivo.");
    } catch (e) { setError(e.message || "Não foi possível ativar as notificações."); }
    finally { setPushBusy(false); }
  };
  const disablePush = async () => {
    setPushBusy(true); setError("");
    try {
      const registration = await navigator.serviceWorker?.getRegistration();
      const subscription = await registration?.pushManager?.getSubscription();
      if (subscription) await subscription.unsubscribe();
      if (supabase && session?.user?.id) {
        const { error } = await supabase.from("study_hall_push_subscriptions").delete().eq("user_id", session.user.id);
        if (error) throw error;
      }
      setPushStatus("off"); setNotice("Notificações desativadas neste dispositivo.");
    } catch (e) { setError(e.message || "Não foi possível desativar as notificações."); }
    finally { setPushBusy(false); }
  };
  useEffect(() => {
    if (!session?.user?.id || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.getRegistration().then(registration => registration?.pushManager?.getSubscription()).then(subscription => setPushStatus(subscription ? "on" : "off")).catch(() => setPushStatus("off"));
  }, [session?.user?.id]);

  // Mantém a página, o semestre e a busca na URL para continuar de onde parou após atualizar.
  useEffect(() => {
    const syncUrl = () => {
      const params = new URLSearchParams(window.location.search);
      params.set("pagina", active);
      if (activeSemester === "2026.1") params.delete("semestre");
      else params.set("semestre", activeSemester);
      if (query) params.set("busca", query);
      else params.delete("busca");
      const next = window.location.pathname + (params.toString() ? "?" + params.toString() : "") + window.location.hash;
      window.history.replaceState({ ...window.history.state, studyhall: true }, "", next);
    };
    syncUrl();
  }, [active, activeSemester, query]);

  useEffect(() => {
    const restoreFromUrl = () => {
      const page = readPageState();
      setActive(["/","/index.html"].includes(window.location.pathname) ? page.active : "404");
      setActiveSemester(page.semester);
      setQuery(page.query);
    };
    window.addEventListener("popstate", restoreFromUrl);
    return () => window.removeEventListener("popstate", restoreFromUrl);
  }, []);

useEffect(() => {
    const onOnline=()=>setIsOnline(true);const onOffline=()=>setIsOnline(false);
    window.addEventListener("online",onOnline);window.addEventListener("offline",onOffline);
    return()=>{window.removeEventListener("online",onOnline);window.removeEventListener("offline",onOffline);};
  }, []);

    useEffect(() => {
    if (!supabase) { setAuthReady(true); return; }
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) setError(error.message);
      setSession(data?.session ?? null);
      setAuthReady(true);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (!nextSession) setWorkspaceReady(false);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  // Anima os elementos conforme entram na área visível durante a rolagem.
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || window.matchMedia?.("(pointer: coarse)").matches || !("IntersectionObserver" in window)) return;
    const selector = ".content > header, .toolbar, .section-title, .file-card, .discipline-heading, .grade-summary, .attendance-panel, .grade-panel, .discipline-files, .notes-home-heading, .notes-intro, .notes-subject-card, .planner-heading, .planner-overview > div, .planner-layout > .panel, .planner-list-heading, .planner-item";
    const elements = document.querySelectorAll(selector);
    elements.forEach((element) => element.classList.add("scroll-reveal"));
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: "0px 0px -42px 0px" });
    elements.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [active, activeSemester, docs.length, subjects.length, plannerItems.length, gradeData.columns.length, attendanceData.records.length]);

  // Cada conta autenticada acessa somente os próprios registros do Estudo Hall.
  useEffect(() => {
    setWorkspaceReady(!!session?.user?.id);
  }, [session?.user?.id]);

  useEffect(() => {
    if (!session?.user?.id || !supabase) { setCourseSetupRequired(false); return; }
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase.from("study_hall_profiles").select("course").eq("user_id", session.user.id).maybeSingle();
      if (cancelled) return;
      if (error) { setError("Não foi possível verificar seu perfil: " + error.message); return; }
      setCourse(data?.course?.trim() ? "" : "");
      setCourseSetupRequired(!data?.course?.trim());
    })();
    return () => { cancelled = true; };
  }, [session?.user?.id]);

  const saveFirstCourse = async (event) => {
    event.preventDefault();
    if (!session?.user?.id || !course.trim()) return;
    setCourseSaving(true); setError("");
    const { error } = await supabase.from("study_hall_profiles").upsert({ user_id: session.user.id, course: course.trim() }, { onConflict: "user_id" });
    setCourseSaving(false);
    if (error) { setError("Não foi possível salvar seu curso: " + error.message); return; }
    setCourseSetupRequired(false);
    setNotice("Curso salvo. Bem-vindo ao Estudo Hall!");
  };

  useEffect(() => {
    if (!session?.user?.id || !supabase) { setProfileName(""); setProfileCourse(""); return; }
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase.from("study_hall_profiles").select("full_name,course").eq("user_id", session.user.id).maybeSingle();
      if (cancelled) return;
      if (error) { setError("Não foi possível carregar seu perfil: " + error.message); return; }
      setProfileName(data?.full_name || session.user.user_metadata?.full_name || session.user.user_metadata?.name || "");
      setProfileCourse(data?.course || "");
    })();
    return () => { cancelled = true; };
  }, [session?.user?.id]);

  const saveProfile = async (event) => {
    event.preventDefault();
    if (!session?.user?.id || !profileCourse.trim()) { setError("Informe seu curso para salvar o perfil."); return; }
    setProfileSaving(true); setError(""); setNotice("");
    const fullName = profileName.trim();
    const { error: metadataError } = await supabase.auth.updateUser({ data: { full_name: fullName, name: fullName } });
    if (metadataError) { setProfileSaving(false); setError("Não foi possível atualizar o nome da conta: " + metadataError.message); return; }
    const { error } = await supabase.from("study_hall_profiles").upsert({ user_id: session.user.id, full_name: fullName || null, course: profileCourse.trim() }, { onConflict: "user_id" });
    setProfileSaving(false);
    if (error) { setError("Não foi possível salvar o perfil: " + error.message); return; }
    setNotice("Perfil atualizado com sucesso.");
  };

  const deleteOwnAccount = async () => {
    if (!session?.user?.id || accountDeleting) return;
    const accepted = window.confirm("Tem certeza de que deseja excluir sua conta do Estudo Hall? Seus arquivos, matérias, notas, planejamentos e demais dados serão apagados permanentemente. Esta ação não pode ser desfeita.");
    if (!accepted) return;
    setAccountDeleting(true); setError(""); setNotice("");
    const { error } = await supabase.functions.invoke("study-hall-delete-account", { method: "POST" });
    if (error) { setAccountDeleting(false); setError("Não foi possível excluir a conta: " + error.message); return; }
    await supabase.auth.signOut();
    setAccountDeleting(false);
    setSession(null);
    setWorkspaceReady(false);
    setActive("Todas");
    setNotice("Sua conta e os dados associados foram excluídos.");
  };

  useEffect(() => {
    if (!session?.user?.id || !workspaceReady || !supabase) { setDocs([]); setSubjects(activeSemester === "2026.1" ? starter : []); return; }
    let cancelled = false;

    const refreshWorkspace = async () => {
      const [subjectResult, docResult, semesterResult] = await Promise.all([
        supabase.from("study_hall_subjects").select("id,name,semester,grade_data,attendance_data,teacher_name").eq("semester", activeSemester).order("name"),
        supabase.from("study_hall_documents").select("id,title,name,subject,semester,description,storage_path,mime_type,size_bytes,created_at").order("created_at", { ascending: false }),
        supabase.from("study_hall_semesters").select("id,name").order("name")
      ]);
      if (cancelled) return;
      if (subjectResult.error) setError("Não consegui carregar as matérias: " + subjectResult.error.message);
      else { const rows=subjectResult.data || []; setSubjectDetails(rows.filter(row=>!row.name.startsWith("__"))); const removed=new Set(rows.filter(row=>row.name.startsWith("__")).map(row=>row.name.slice("__deleted__:".length))); setSubjects([...new Set([...(activeSemester === "2026.1" ? starter.filter(name=>!removed.has(name)) : []), ...rows.filter(row=>!row.name.startsWith("__")).map(row=>row.name)])]); }
      if (docResult.error) setError("Não consegui carregar os arquivos: " + docResult.error.message);
      else setDocs((docResult.data || []).map(d => ({ id:d.id, title:d.title, name:d.name, subject:d.subject, semester:d.semester || "2026.1", description:d.description, path:d.storage_path, mime:d.mime_type, size:Number(d.size_bytes), createdAt:new Date(d.created_at).getTime() })));
      if (semesterResult.error) setError("Não consegui carregar os semestres: " + semesterResult.error.message);
      else { const list = [...new Set(["2026.1", ...(semesterResult.data || []).map(s => s.name)])].sort((a,b)=>a.localeCompare(b,"pt-BR",{numeric:true})); setSemesters(list);
        const { data: configRows } = await supabase.from("study_hall_subjects").select("semester,attendance_data").eq("name", "__semester_config__").eq("user_id", WORKSPACE_OWNER_ID);
        const configs = {}; (configRows || []).forEach(row => { if (row.attendance_data?.config) configs[row.semester] = row.attendance_data.config; });
        setSemesterConfigs(configs);
        if (!initialSemesterPicked) { setInitialSemesterPicked(true); if (!new URLSearchParams(window.location.search).get("semestre")) setActiveSemester(pickCurrentSemester(list, configs)); else setActiveSemester(current => list.includes(current) ? current : pickCurrentSemester(list, configs)); }
        else setActiveSemester(current => list.includes(current) ? current : list[0]); }
    };

    setError("");
    refreshWorkspace();
    const channel = supabase
      .channel("studyhall-workspace-sync-" + session.user.id + "-" + activeSemester)
      .on("postgres_changes", { event: "*", schema: "public", table: "study_hall_documents" }, refreshWorkspace)
      .on("postgres_changes", { event: "*", schema: "public", table: "study_hall_subjects" }, refreshWorkspace)
      .on("postgres_changes", { event: "*", schema: "public", table: "study_hall_semesters" }, refreshWorkspace)
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [session?.user?.id, workspaceReady, activeSemester]);


  useEffect(()=>{try{localStorage.setItem("studyhall-planner-day",plannerSelectedDay||"");}catch{}},[plannerSelectedDay]);

  useEffect(()=>{if(!notice)return;const timer=window.setTimeout(()=>setNotice(""),3000);return()=>window.clearTimeout(timer);},[notice]);

  // Mural acadêmico: avisos e anotações sincronizados no Supabase.
  useEffect(() => {
    if (!workspaceReady || !supabase) { setNoticeItems([]); return; }
    let cancelled=false;
    const loadNotices=async()=>{
      setNoticeLoading(true);
      const {data,error}=await supabase.from("study_hall_academic_notices").select("id,title,body,kind,subject,due_date,pinned,created_at,updated_at,notification_config").eq("user_id",WORKSPACE_OWNER_ID).eq("semester",activeSemester).order("pinned",{ascending:false}).order("due_date",{ascending:true,nullsFirst:false}).order("created_at",{ascending:false});
      if(cancelled)return;
      if(error)setError("Não foi possível carregar o mural: "+error.message); else setNoticeItems(data||[]);
      setNoticeLoading(false);
    };
    loadNotices();
    const channel=supabase.channel("studyhall-notices-"+session?.user?.id+"-"+activeSemester).on("postgres_changes",{event:"*",schema:"public",table:"study_hall_academic_notices",filter:"user_id=eq."+WORKSPACE_OWNER_ID},loadNotices).subscribe();
    return()=>{cancelled=true;supabase.removeChannel(channel);};
  },[workspaceReady,session?.user?.id,activeSemester]);

  // Planejamento geral: os dados ficam no Supabase e aparecem em qualquer dispositivo.
  useEffect(() => {
    if (!workspaceReady || !supabase) { setPlannerItems([]); return; }
    let cancelled = false;
    const loadPlanner = async () => {
      setPlannerLoading(true);
      const { data, error } = await supabase
        .from("study_hall_academic_planner")
        .select("id,title,category,due_date,due_time,subject,description,completed,created_at,notification_config,semester")
        .eq("user_id", WORKSPACE_OWNER_ID)
        .eq("semester", activeSemester)
        .order("due_date", { ascending: true })
        .order("due_time", { ascending: true });
      if (cancelled) return;
      if (error) setError("Não foi possível carregar o planejamento: " + error.message);
      else {
        let remaining=data||[];
        const legacyCompleted=remaining.filter(item=>item.completed && !(item.notification_config||{}).__app_archived);
        if(legacyCompleted.length){
          const archivedAt=new Date().toISOString();
          const results=await Promise.all(legacyCompleted.map(item=>{
            const meta={...(item.notification_config||{}),__app_archived:true,__app_archived_at:archivedAt};
            return supabase.from("study_hall_academic_planner").update({notification_config:meta}).eq("id",item.id).eq("user_id",WORKSPACE_OWNER_ID);
          }));
          const failed=results.some(result=>result.error);
          if(failed)setError("Algumas atividades concluídas não puderam ser movidas para Arquivadas.");
          remaining=remaining.map(item=>legacyCompleted.some(old=>old.id===item.id)?{...item,notification_config:{...(item.notification_config||{}),__app_archived:true,__app_archived_at:archivedAt}}:item);
        }
        setPlannerItems(remaining);
        if(!plannerDayWasSaved && remaining.length){
          const activeRows=remaining.filter(item=>!(item.notification_config||{}).__app_archived);
          const today=localDateKey(); const nearest=activeRows.find(item=>item.due_date>=today)||activeRows[activeRows.length-1];
          if(nearest){setPlannerSelectedDay(nearest.due_date);const d=new Date(nearest.due_date+"T12:00:00");setPlannerMonth(new Date(d.getFullYear(),d.getMonth(),1));}
        }
      }
      setPlannerLoading(false);
    };
    loadPlanner();
    const channel = supabase.channel("studyhall-planner-" + session?.user?.id + "-" + activeSemester)
      .on("postgres_changes", { event: "*", schema: "public", table: "study_hall_academic_planner", filter: "user_id=eq." + WORKSPACE_OWNER_ID }, loadPlanner)
      .subscribe();
    return () => { cancelled = true; supabase.removeChannel(channel); };
  }, [workspaceReady, session?.user?.id, activeSemester]);

  const addPlannerItem = async (e) => {
    e.preventDefault();
    if (!plannerTitle.trim() || !plannerDate || !supabase) return;
    setPlannerLoading(true); setError(""); setNotice("");
    const { data, error } = await supabase.from("study_hall_academic_planner").insert({
      user_id: WORKSPACE_OWNER_ID, semester: activeSemester, title: plannerTitle.trim(), category: plannerCategory,
      due_date: plannerDate, due_time: plannerTime || null, subject: plannerSubject || null,
      description: plannerDescription.trim(), notification_config: plannerNotify
    }).select("id,title,category,due_date,due_time,subject,description,completed,created_at,notification_config,semester").single();
    setPlannerLoading(false);
    if (error) { setError("Não consegui salvar a atividade: " + error.message); return; }
    setPlannerItems(prev => [...prev, data].sort((a,b) => (a.due_date + (a.due_time || "")).localeCompare(b.due_date + (b.due_time || ""))));
    setPlannerSelectedDay(plannerDate);
    setPlannerMonth(new Date(new Date(plannerDate + "T12:00:00").getFullYear(), new Date(plannerDate + "T12:00:00").getMonth(), 1));
    setPlannerTitle(""); setPlannerTime(""); setPlannerDescription(""); setPlannerSubject(""); setPlannerNotify({enabled:false,mode:"once",offset_minutes:1440,days:[],times:["08:00"]});
    setNotice("Atividade salva no planejamento geral.");
  };

  const togglePlannerItem = async (item) => {
    const nextCompleted=!item.completed;
    const meta={...(item.notification_config||{}),__app_completed_at:nextCompleted?new Date().toISOString():null};
    if(nextCompleted){meta.__app_archived=true;meta.__app_archived_at=new Date().toISOString();}
    else {delete meta.__app_archived;delete meta.__app_archived_at;}
    const { error } = await supabase.from("study_hall_academic_planner").update({ completed: nextCompleted, notification_config:meta }).eq("id", item.id).eq("user_id", WORKSPACE_OWNER_ID);
    if (error) { setError("Não consegui atualizar a atividade: " + error.message); return; }
    setPlannerItems(prev => prev.map(x => x.id === item.id ? { ...x, completed: nextCompleted, notification_config:meta } : x));
    setNotice(nextCompleted ? "Atividade concluída e arquivada. Você pode desarquivá-la em Configurações." : "Atividade reaberta e retirada do arquivo.");
  };
  const isPlannerArchived = item => !!(item.notification_config||{}).__app_archived;
  const plannerVisibleItems = plannerItems.filter(item=>!isPlannerArchived(item));
  const archivedPlannerItems = plannerItems.filter(isPlannerArchived);
  const archivePlannerItem = async item => {
    const meta={...(item.notification_config||{}),__app_archived:true,__app_archived_at:new Date().toISOString()};
    const {error}=await supabase.from("study_hall_academic_planner").update({notification_config:meta}).eq("id",item.id).eq("user_id",WORKSPACE_OWNER_ID);
    if(error){setError("Não foi possível arquivar: "+error.message);return;}
    setPlannerItems(prev=>prev.map(x=>x.id===item.id?{...x,notification_config:meta}:x));
    setNotice("Planejamento arquivado. Você pode recuperá-lo em Configurações.");
  };
  const restorePlannerItem = async item => {
    const meta={...(item.notification_config||{})}; delete meta.__app_archived; delete meta.__app_archived_at;
    const {error}=await supabase.from("study_hall_academic_planner").update({notification_config:meta}).eq("id",item.id).eq("user_id",WORKSPACE_OWNER_ID);
    if(error){setError("Não foi possível desarquivar: "+error.message);return;}
    setPlannerItems(prev=>prev.map(x=>x.id===item.id?{...x,notification_config:meta}:x));
    setNotice("Planejamento devolvido ao planejamento geral.");
  };
  const permanentlyDeletePlannerItem = async item => {
    if(!window.confirm("Excluir este planejamento arquivado para sempre? Esta ação não pode ser desfeita."))return;
    const {error}=await supabase.from("study_hall_academic_planner").delete().eq("id",item.id).eq("user_id",WORKSPACE_OWNER_ID);
    if(error){setError("Não foi possível excluir definitivamente: "+error.message);return;}
    setPlannerItems(prev=>prev.filter(x=>x.id!==item.id));
    setNotice("Planejamento excluído definitivamente.");
  };

  const editPlannerItem = (item) => { setEditRecord({kind:"planner",id:item.id}); setEditForm({title:item.title||"",category:item.category||"Prova",due_date:item.due_date||localDateKey(),due_time:item.due_time||"",subject:item.subject||"",description:item.description||"",completed:!!item.completed,notification_config:item.notification_config||{enabled:false,mode:"once",offset_minutes:1440,days:[],times:["08:00"]}}); };
  const deletePlannerItem = async (item) => {
    if (!window.confirm("Excluir esta atividade do planejamento?")) return;
    const { error } = await supabase.from("study_hall_academic_planner").delete().eq("id", item.id).eq("user_id", WORKSPACE_OWNER_ID);
    if (error) { setError("Não consegui excluir a atividade: " + error.message); return; }
    setPlannerItems(prev => prev.filter(x => x.id !== item.id));
  };

  const plannerMonthDays = (() => {
    const first = new Date(plannerMonth.getFullYear(), plannerMonth.getMonth(), 1);
    const offset = (first.getDay() + 6) % 7;
    const count = new Date(plannerMonth.getFullYear(), plannerMonth.getMonth() + 1, 0).getDate();
    return [...Array(offset).fill(null), ...Array.from({ length: count }, (_, i) => i + 1)];
  })();
  const plannerDayKey = day => day ? [plannerMonth.getFullYear(), String(plannerMonth.getMonth()+1).padStart(2,"0"), String(day).padStart(2,"0")].join("-") : "";
  const formatPlannerDate = value => value ? new Date(value+"T12:00:00").toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long",year:"numeric"}) : "";
  const plannerDayItems = plannerVisibleItems.filter(item => item.due_date === plannerSelectedDay);
  const toggleSelectedPlannerItem = async () => { if(!selectedPlannerItem) return; await togglePlannerItem(selectedPlannerItem); setSelectedPlannerItem(current=>current?{...current,completed:!current.completed}:null); };
  const plannerMonthLabel = plannerMonth.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });

  const login = async (e) => {
    e.preventDefault(); setError(""); setNotice("");
    if (!supabase) { setError("A conexão com o Supabase não está configurada."); return; }
    if (!email.trim() || !password) { setError("Informe seu e-mail e sua senha."); return; }
    const wait=loginCooldownLeft("studyhall-login-guard");
    if (wait>0) { setError("Muitas tentativas. Aguarde "+wait+" segundos e tente de novo."); return; }
    setBusy(true);
    try {
      // Cadastro público fechado no front: o Estudo Hall é pessoal.
      // Novas contas só pelo painel do Supabase (Authentication > Users).
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      clearLoginFailures("studyhall-login-guard");
      setNotice("Entrando no seu Estudo Hall…");
      setPassword("");
    } catch (e) {
      registerLoginFailure("studyhall-login-guard");
      setError("E-mail ou senha inválidos.");
    } finally { setBusy(false); }
  };

  const signInWithGoogle = async () => {
    setError(""); setNotice("");
    if (!supabase) { setError("A conexão com o Supabase não está configurada."); return; }
    const { error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.origin } });
    if (error) setError("Não foi possível entrar com o Google. Tente de novo.");
  };

  const addNotice = async (e) => {
    e.preventDefault();
    if(!noticeTitle.trim()||!supabase)return;
    setNoticeLoading(true);setError("");setNotice("");
    const {data,error}=await supabase.from("study_hall_academic_notices").insert({user_id:WORKSPACE_OWNER_ID,semester:activeSemester,title:noticeTitle.trim(),body:noticeBody.trim(),kind:noticeKind,subject:noticeSubject||null,due_date:noticeDate||null,notification_config:noticeNotify}).select("id,title,body,kind,subject,due_date,pinned,created_at,updated_at,notification_config").single();
    setNoticeLoading(false);
    if(error){setError("Não consegui salvar no mural: "+error.message);return;}
    setNoticeItems(prev=>[data,...prev]);setNoticeTitle("");setNoticeBody("");setNoticeKind("Anotação");setNoticeSubject("");setNoticeDate("");setNoticeNotify({enabled:false,mode:"once",offset_minutes:1440,days:[],times:["08:00"]});setNotice("Anotação adicionada ao mural.");
  };
  const editNotice = (item) => { setEditRecord({kind:"notice",id:item.id}); setEditForm({title:item.title||"",body:item.body||"",kind:item.kind||"Anotação",subject:item.subject||"",due_date:item.due_date||"",pinned:!!item.pinned,notification_config:item.notification_config||{enabled:false,mode:"once",offset_minutes:1440,days:[],times:["08:00"]}}); };
  const saveEditRecord = async (e) => {
    e.preventDefault(); if(!editRecord)return; setEditSaving(true);setError("");setNotice("");
    try {
      if(editRecord.kind==="planner"){
        const v=editForm;if(!v.title?.trim()||!/^\d{4}-\d{2}-\d{2}$/.test(v.due_date||""))throw new Error("Informe o nome e uma data válida.");
        const currentPlanner=plannerItems.find(x=>x.id===editRecord.id);const currentMeta=currentPlanner?.notification_config||v.notification_config||{enabled:false};const nextMeta={...currentMeta,__app_completed_at:v.completed?(currentPlanner?.completed?(currentMeta.__app_completed_at||new Date().toISOString()):new Date().toISOString()):null};const {data,error}=await supabase.from("study_hall_academic_planner").update({title:v.title.trim(),category:v.category,due_date:v.due_date,due_time:v.due_time||null,subject:v.subject||null,description:v.description||"",completed:!!v.completed,notification_config:nextMeta}).eq("id",editRecord.id).eq("user_id",WORKSPACE_OWNER_ID).select("id,title,category,due_date,due_time,subject,description,completed,created_at,notification_config,semester").single();if(error)throw error;
        setPlannerItems(prev=>prev.map(x=>x.id===data.id?data:x).sort((a,b)=>(a.due_date+(a.due_time||"")).localeCompare(b.due_date+(b.due_time||""))));if(selectedPlannerItem?.id===data.id)setSelectedPlannerItem(data);setNotice("Atividade atualizada.");
      } else if(editRecord.kind==="grade"){
        const v=editForm,max=Number(v.maxScore),score=v.score===""?"":Number(v.score);if(!v.name?.trim()||!Number.isFinite(max)||max<=0)throw new Error("Informe nome e valor máximo válido.");if(v.score!==""&&(!Number.isFinite(score)||score<0||score>max))throw new Error("A nota deve estar entre zero e o valor máximo.");
        await persistGradeData({...gradeData,columns:gradeData.columns.map(c=>c.id===editRecord.id?{...c,name:v.name.trim(),type:v.type,maxScore:max,score:v.score}:c)});
      } else {
        const v=editForm;if(!v.title?.trim()||!["Aviso urgente","Lembrete","Anotação"].includes(v.kind)||(v.due_date&&!/^\d{4}-\d{2}-\d{2}$/.test(v.due_date)))throw new Error("Confira título, tipo e data.");
        const {data,error}=await supabase.from("study_hall_academic_notices").update({title:v.title.trim(),body:v.body||"",kind:v.kind,subject:v.subject||null,due_date:v.due_date||null,pinned:!!v.pinned,notification_config:v.notification_config||{enabled:false},updated_at:new Date().toISOString()}).eq("id",editRecord.id).eq("user_id",WORKSPACE_OWNER_ID).select("id,title,body,kind,subject,due_date,pinned,created_at,updated_at").single();if(error)throw error;
        setNoticeItems(prev=>prev.map(x=>x.id===data.id?data:x));setNotice("Registro do mural atualizado.");
      }
      setEditRecord(null);setEditForm({});
    }catch(err){setError("Não consegui salvar as alterações: "+(err.message||"Tente novamente."));}finally{setEditSaving(false);}
  };

  const deleteNotice = async (item) => {
    if(!window.confirm("Excluir este registro do mural?"))return;
    const {error}=await supabase.from("study_hall_academic_notices").delete().eq("id",item.id).eq("user_id",WORKSPACE_OWNER_ID);
    if(error){setError("Não consegui excluir o registro: "+error.message);return;}
    setNoticeItems(prev=>prev.filter(x=>x.id!==item.id));
  };
  const toggleNoticePin = async (item) => {
    const {error}=await supabase.from("study_hall_academic_notices").update({pinned:!item.pinned}).eq("id",item.id).eq("user_id",WORKSPACE_OWNER_ID);
    if(error){setError("Não consegui atualizar o aviso: "+error.message);return;}
    setNoticeItems(prev=>prev.map(x=>x.id===item.id?{...x,pinned:!x.pinned}:x));
  };

  const saveSemesterConfig = async (name, start, end) => {
    const { error } = await supabase.from("study_hall_subjects").upsert({ name: "__semester_config__", semester: name, user_id: WORKSPACE_OWNER_ID, attendance_data: { records: [], config: { start: start || "", end: end || "" } } }, { onConflict: "user_id,semester,name" });
    if (error) { setError("Não consegui salvar as datas do semestre: " + error.message); return false; }
    setSemesterConfigs(prev => ({ ...prev, [name]: { start: start || "", end: end || "" } }));
    return true;
  };

  const addSemester = async (e) => {
    e.preventDefault();
    const name = newSemester.trim();
    if (!name) { setAddingSemester(false); return; }
    if (!semesters.includes(name)) {
      const { error } = await supabase.from("study_hall_semesters").insert({ name, user_id: WORKSPACE_OWNER_ID });
      if (error) { setError("Não consegui salvar o semestre: " + error.message); return; }
      setSemesters(prev => [...prev, name].sort((a,b)=>a.localeCompare(b,"pt-BR",{numeric:true})));
    }
    if (semesterFormStart || semesterFormEnd) await saveSemesterConfig(name, semesterFormStart, semesterFormEnd);
    setActiveSemester(name); setNewSemester(""); setSemesterFormStart(""); setSemesterFormEnd(""); setAddingSemester(false); setNotice("Semestre " + name + " salvo.");
  };

  const configureSemester = async (e) => {
    e.preventDefault();
    const name = semesterFormName.trim();
    if (!name) return;
    if (!semesters.includes(name)) {
      const { error } = await supabase.from("study_hall_semesters").insert({ name, user_id: WORKSPACE_OWNER_ID });
      if (error) { setError("Não consegui salvar o semestre: " + error.message); return; }
      setSemesters(prev => [...prev, name].sort((a,b)=>a.localeCompare(b,"pt-BR",{numeric:true})));
    }
    if (await saveSemesterConfig(name, semesterFormStart, semesterFormEnd)) setNotice("Semestre " + name + " configurado.");
  };

  const toggleSubjectClosed = async () => {
    const next = { ...attendanceData, closed: !attendanceData.closed };
    const { error } = await supabase.from("study_hall_subjects").upsert({ name: active, semester: activeSemester, user_id: WORKSPACE_OWNER_ID, attendance_data: next }, { onConflict: "user_id,semester,name" });
    if (error) { setError("Não consegui atualizar a matéria: " + error.message); return; }
    setAttendanceData(next); setSubjectFullView(false);
    setNotice(next.closed ? "Matéria encerrada." : "Matéria reaberta para edição.");
  };

  const addSubject = async (e) => {
    e.preventDefault();
    const name = newSubject.trim();
    if (!name || subjects.includes(name)) { setNewSubject(""); setAdding(false); return; }
    const { error } = await supabase.from("study_hall_subjects").upsert(
      { name, semester: activeSemester, user_id: WORKSPACE_OWNER_ID },
      { onConflict: "user_id,semester,name", ignoreDuplicates: true }
    );
    if (error) { setError("Não consegui salvar a matéria: " + error.message); return; }
    setSubjects(prev => [...new Set([...prev, name])].sort((a,b)=>a.localeCompare(b,"pt-BR")));
    setNotice("Matéria adicionada à lista.");
    await supabase.from("study_hall_subjects").delete().eq("name", "__deleted__:" + name).eq("semester", activeSemester).eq("user_id", WORKSPACE_OWNER_ID);
    setNewSubject(""); setAdding(false);
  };

  const renameSubject = async (oldName, requestedName) => {
    const nextName=(requestedName ?? editedSubjectName).trim().replace(/\s+/g," ");
    if(!nextName||nextName===oldName){setEditingSubject("");setEditedSubjectName("");return;}
    if(subjects.includes(nextName)){setError("Já existe uma matéria com esse nome neste semestre.");return;}
    setSubjectRenameSaving(true);setError("");setNotice("");
    const {data:duplicate,error:duplicateError}=await supabase.from("study_hall_subjects").select("id").eq("name",nextName).eq("semester",activeSemester).eq("user_id",WORKSPACE_OWNER_ID).maybeSingle();
    if(duplicateError){setError("Não consegui verificar o novo nome: "+duplicateError.message);setSubjectRenameSaving(false);return;}
    if(duplicate){setError("Já existe uma matéria com esse nome neste semestre.");setSubjectRenameSaving(false);return;}
    const updates=[
      ["study_hall_documents",q=>q.update({subject:nextName}).eq("subject",oldName).eq("semester",activeSemester).eq("user_id",WORKSPACE_OWNER_ID)],
      ["study_hall_academic_planner",q=>q.update({subject:nextName}).eq("subject",oldName).eq("user_id",WORKSPACE_OWNER_ID)],
      ["study_hall_academic_notices",q=>q.update({subject:nextName}).eq("subject",oldName).eq("semester",activeSemester).eq("user_id",WORKSPACE_OWNER_ID)]
    ];
    const completed=[];
    for(const [table,build] of updates){
      const {error:updateError}=await build(supabase.from(table));
      if(updateError){
        for(const done of completed.reverse()){
          let rollback=supabase.from(done).update({subject:oldName}).eq("subject",nextName).eq("user_id",WORKSPACE_OWNER_ID);
          if(done==="study_hall_documents"||done==="study_hall_academic_notices")rollback=rollback.eq("semester",activeSemester);
          await rollback;
        }
        setError("Não foi possível atualizar os vínculos em "+table+": "+updateError.message+". O nome da matéria não foi alterado.");
        setSubjectRenameSaving(false);return;
      }
      completed.push(table);
    }
    const {error:renameError}=await supabase.from("study_hall_subjects").update({name:nextName}).eq("name",oldName).eq("semester",activeSemester).eq("user_id",WORKSPACE_OWNER_ID);
    if(renameError){
      for(const done of completed.reverse()){
        let rollback=supabase.from(done).update({subject:oldName}).eq("subject",nextName).eq("user_id",WORKSPACE_OWNER_ID);
        if(done==="study_hall_documents"||done==="study_hall_academic_notices")rollback=rollback.eq("semester",activeSemester);
        await rollback;
      }
      setError("Não consegui renomear a matéria: "+renameError.message);
      setSubjectRenameSaving(false);return;
    }
    setSubjects(prev=>prev.map(x=>x===oldName?nextName:x).sort((a,b)=>a.localeCompare(b,"pt-BR")));
    setSubjectDetails(prev=>prev.map(x=>x.name===oldName?{...x,name:nextName}:x));
    setDocs(prev=>prev.map(x=>x.subject===oldName&&x.semester===activeSemester?{...x,subject:nextName}:x));
    setPlannerItems(prev=>prev.map(x=>x.subject===oldName?{...x,subject:nextName}:x));
    setNoticeItems(prev=>prev.map(x=>x.subject===oldName?{...x,subject:nextName}:x));
    if(active===oldName)setActive(nextName);
    setEditingSubject("");setEditedSubjectName("");setSubjectRenameSaving(false);
    setNotice("Matéria renomeada. Os vínculos com arquivos, calendário e mural foram atualizados.");
  };

  const deleteSubject = async (name) => {
    if (!window.confirm(`Remover a matéria “${name}” de ${activeSemester}? As notas e a frequência dessa matéria também serão apagadas. Os arquivos e atividades já vinculados permanecerão na biblioteca e no planejamento.`)) return;
    setError(""); setNotice("");
    const markerName = "__deleted__:" + name;
    const { error: markerError } = await supabase.from("study_hall_subjects").upsert({ name: markerName, semester: activeSemester, user_id: WORKSPACE_OWNER_ID }, { onConflict: "user_id,semester,name" });
    if (markerError) { setError("Não consegui remover a matéria: " + markerError.message); return; }
    const { error: deleteError } = await supabase.from("study_hall_subjects").delete().eq("name", name).eq("semester", activeSemester).eq("user_id", WORKSPACE_OWNER_ID);
    if (deleteError) { setError("A matéria foi marcada para remoção, mas não consegui apagar seus dados: " + deleteError.message); return; }
    setSubjects(prev => prev.filter(item => item !== name));
    if (active === name) setActive("Todas");
    setGradeData({ columns: [] }); setAttendanceData({ records: [] });
    setNotice(`Matéria “${name}” removida de ${activeSemester}.`);
  };

  const emptyGradeData = { columns: [] };
  useEffect(() => {
    if (["Todas","Início","Busca","Notificações","Relatório","Guia","Notas","Planejamento","Mural","Configurações","Horário","Boletim geral"].includes(active) || !workspaceReady || !supabase) { setGradeData(emptyGradeData); setAttendanceData({records:[]}); setSubjectFullView(false); return; }
    let cancelled = false; setGradeLoading(true);
    (async () => {
      const { data, error } = await supabase.from("study_hall_subjects").select("grade_data,attendance_data,teacher_name").eq("name", active).eq("semester", activeSemester).eq("user_id", WORKSPACE_OWNER_ID).maybeSingle();
      if (cancelled) return;
      if (error) setError("Não consegui carregar as notas: " + error.message);
      setGradeData(data?.grade_data && Array.isArray(data.grade_data.columns) ? data.grade_data : emptyGradeData);
      setTeacherName(data?.teacher_name || "");
      setTeacherDraft(data?.teacher_name || "");
      setTeacherEditing(false);
      const nextAttendance = data?.attendance_data && Array.isArray(data.attendance_data.records) ? data.attendance_data : {records:[]};
      setAttendanceData(nextAttendance);
      setAttendanceUnits(String(nextAttendance.config?.unitsPerDay || 1));
      setAttendanceRecordUnits(String(nextAttendance.config?.unitsPerDay || 1));
      setAttendanceMax(String(nextAttendance.config?.maxAbsences || 16));
      setGradeLoading(false);
    })();
    return () => { cancelled = true; };
  }, [active, activeSemester, workspaceReady]);

  const attendanceConfig = {
    schedule: Array.isArray(attendanceData.config?.schedule) ? attendanceData.config.schedule : [],
    unitsPerDay: Math.max(1, Number(attendanceData.config?.unitsPerDay) || 1),
    maxAbsences: Math.max(1, Number(attendanceData.config?.maxAbsences) || 16)
  };
  const absenceCount = attendanceData.records.filter(r => r.status === "Falta").reduce((sum, r) => sum + Math.max(1, Number(r.units) || 1), 0);
  const presenceCount = attendanceData.records.filter(r => String(r.status || "").trim().toLowerCase() === "presente").reduce((sum, r) => sum + Math.max(1, Number(r.units) || 1), 0);
  const attendanceRemaining = Math.max(0, attendanceConfig.maxAbsences - absenceCount);
  const attendanceFailed = absenceCount >= attendanceConfig.maxAbsences;
  const saveTeacherName = async () => {
    const value = teacherDraft.trim();
    setTeacherSaving(true);
    const { error } = await supabase.from("study_hall_subjects").upsert({ name: active, semester: activeSemester, user_id: WORKSPACE_OWNER_ID, teacher_name: value || null }, { onConflict: "user_id,semester,name" });
    setTeacherSaving(false);
    if (error) setError("Não consegui salvar o nome do professor: " + error.message);
    else { setTeacherName(value); setTeacherDraft(value); setTeacherEditing(false); setSubjectDetails(prev=>prev.map(row=>row.name===active&&row.semester===activeSemester?{...row,teacher_name:value}:row)); setNotice("Nome do professor salvo nesta matéria."); }
  };

  const persistAttendanceData = async (next) => {
    if (attendanceData.closed) { setError("Matéria encerrada: desmarque \u201cMatéria encerrada\u201d para editar."); return; }
    setAttendanceSaving(true);
    const { error } = await supabase.from("study_hall_subjects").upsert({ name: active, semester: activeSemester, user_id: WORKSPACE_OWNER_ID, attendance_data: next }, { onConflict: "user_id,semester,name" });
    setAttendanceSaving(false);
    if (error) setError("Não consegui salvar as frequências: " + error.message);
    else {
      setAttendanceData(next);
      setSubjectDetails(prev => {
        const index=prev.findIndex(row=>row.name===active && row.semester===activeSemester);
        if(index>=0)return prev.map((row,i)=>i===index?{...row,attendance_data:next}:row);
        return [...prev,{id:activeSemester+"-"+active,name:active,semester:activeSemester,attendance_data:next}];
      });
      setNotice("Frequência salva automaticamente.");
    }
  };
  const saveAttendanceSettings = async () => {
    const config = { ...attendanceConfig, unitsPerDay: Math.max(1, Number(attendanceUnits) || 1), maxAbsences: Math.max(1, Number(attendanceMax) || 16) };
    await persistAttendanceData({ ...attendanceData, config });
    setAttendanceRecordUnits(String(config.unitsPerDay));
  };
  const addAttendanceSchedule = async () => {
    const schedule = [...attendanceConfig.schedule, { id: crypto.randomUUID(), day: Number(attendanceDay), start: attendanceStart, end: attendanceEnd }]
      .sort((a,b) => Number(a.day)-Number(b.day) || String(a.start).localeCompare(String(b.start)));
    await persistAttendanceData({ ...attendanceData, config: { ...attendanceConfig, schedule } });
  };
  const removeAttendanceSchedule = async (idOrIndex) => {
    const schedule = attendanceConfig.schedule.filter((item,index) => typeof idOrIndex === "number" ? index !== idOrIndex : item.id !== idOrIndex);
    await persistAttendanceData({ ...attendanceData, config: { ...attendanceConfig, schedule } });
  };
  const addAttendanceRecord = async (e) => {
    e.preventDefault();
    const units = Math.max(1, Math.min(attendanceConfig.unitsPerDay, Number(attendanceRecordUnits) || 1));
    const record = { date: attendanceDate, status: attendanceStatus, units, note: attendanceNote.trim() };
    const records = [...attendanceData.records.filter(r => r.date !== attendanceEditingDate && r.date !== attendanceDate), record].sort((a,b) => a.date.localeCompare(b.date));
    await persistAttendanceData({ ...attendanceData, records });
    setAttendanceNote("");
    setAttendanceEditingDate(null);
    setAttendanceDate(localDateKey());
    setAttendanceStatus("Presente");
    setAttendanceRecordUnits(String(attendanceConfig.unitsPerDay));
  };
  const editAttendanceRecord = (record) => {
    setAttendanceEditingDate(record.date);
    setAttendanceDate(record.date);
    setAttendanceStatus(record.status || "Não registrada");
    setAttendanceRecordUnits(String(record.units || 1));
    setAttendanceNote(record.note || "");
  };
  const cancelAttendanceEdit = () => {
    setAttendanceEditingDate(null);
    setAttendanceDate(localDateKey());
    setAttendanceStatus("Presente");
    setAttendanceRecordUnits(String(attendanceConfig.unitsPerDay));
    setAttendanceNote("");
  };
  const removeAttendanceRecord = async (date) => {
    await persistAttendanceData({ ...attendanceData, records: attendanceData.records.filter(r => r.date !== date) });
    if (attendanceEditingDate === date) cancelAttendanceEdit();
  };
  const persistGradeData = async (next) => {
    if (attendanceData.closed) { setError("Matéria encerrada: desmarque \u201cMatéria encerrada\u201d para editar."); return; }
    setGradeData(next);
    const { error } = await supabase.from("study_hall_subjects").upsert({ name: active, semester: activeSemester, user_id: WORKSPACE_OWNER_ID, grade_data: next }, { onConflict: "user_id,semester,name" });
    if (error) setError("Não consegui salvar as notas: " + error.message);
    else setNotice("Notas salvas automaticamente.");
  };
  const addActivity = async (e) => {
    e.preventDefault(); const name = activityName.trim(); if (!name) return;
    const maxScore=Number(activityMaxScore);
    if(!Number.isFinite(maxScore)||maxScore<=0){setError("Informe quanto vale a avaliação.");return;}
    await persistGradeData({ ...gradeData, columns: [...gradeData.columns, { id: crypto.randomUUID(), name, type: activityType, maxScore, score: "" }] });
    setActivityName(""); setActivityType("Prova"); setActivityMaxScore("10");
  };
  const changeActivityScore = async (id, score) => persistGradeData({ ...gradeData, columns: gradeData.columns.map(c => c.id === id ? { ...c, score } : c) });
  const editActivity = (item) => { setEditRecord({kind:"grade",id:item.id}); setEditForm({name:item.name||"",type:item.type||"Prova",maxScore:String(item.maxScore??10),score:item.score??""}); };
  const removeActivity = async (id) => persistGradeData({ ...gradeData, columns: gradeData.columns.filter(c => c.id !== id) });
  const gradeSum = gradeData.columns.reduce((sum, c) => sum + (c.score !== "" && Number.isFinite(Number(c.score)) ? Number(c.score) : 0), 0);
  const gradeCount = gradeData.columns.filter(c => c.score !== "" && Number.isFinite(Number(c.score))).length;
  const gradeCalculation = gradeData.calculation || { method: "divisor", divisor: 2 };
  const gradeDivisor = Math.max(0.01, Number(gradeCalculation.divisor) || 2);
  const gradeFinal = gradeCount ? (gradeCalculation.method === "sum" ? gradeSum : gradeCalculation.method === "divisor" ? gradeSum / gradeDivisor : gradeSum / gradeCount) : 0;
  const passingGrade = 5.0;
  const hasGrades = gradeCount > 0;
  const passed = hasGrades && gradeFinal >= passingGrade;

  const addFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length || !session?.user) return;
    setUploading(true); setError(""); setNotice("");
    const added = [];
    try {
      for (const file of files) {
        const id = crypto.randomUUID();
        const path = WORKSPACE_OWNER_ID + "/" + id + "-" + file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const { error: uploadError } = await supabase.storage.from("study-hall-files").upload(path, file, { contentType: file.type || "application/octet-stream", upsert: false });
        if (uploadError) throw uploadError;
        const subject = active === "Todas" ? "Sem matéria" : active;
        const row = { id, user_id: WORKSPACE_OWNER_ID, semester: activeSemester, title: file.name.replace(/\.[^.]+$/, ""), name: file.name, subject, description: "", storage_path: path, mime_type: file.type || "application/octet-stream", size_bytes: file.size };
        const { data, error: insertError } = await supabase.from("study_hall_documents").insert(row).select("id,title,name,subject,description,storage_path,mime_type,size_bytes,created_at").single();
        if (insertError) {
          await supabase.storage.from("study-hall-files").remove([path]);
          throw insertError;
        }
        added.push({ id:data.id, title:data.title, name:data.name, subject:data.subject, description:data.description, path:data.storage_path, mime:data.mime_type, size:Number(data.size_bytes), createdAt:new Date(data.created_at).getTime() });
      }
      setDocs(prev => [...added, ...prev].sort((a,b)=>b.createdAt-a.createdAt));
      if (added.length) setNotice(added.length + (added.length === 1 ? " arquivo enviado para sua biblioteca." : " arquivos enviados para sua biblioteca."));
    } catch (e) { setError("Falha ao enviar arquivo. " + (e.message || "Verifique o bucket e as permissões do Supabase.")); }
    finally { setUploading(false); e.target.value = ""; }
  };

  const removeDoc = async (doc) => {
    if (!confirm("Excluir este arquivo da biblioteca? Esta ação não pode ser desfeita.")) return;
    setError(""); setNotice("");
    const { error: storageError } = await supabase.storage.from("study-hall-files").remove([doc.path]);
    if (storageError) { setError("Não consegui excluir o arquivo: " + storageError.message); return; }
    const { error: rowError } = await supabase.from("study_hall_documents").delete().eq("id", doc.id);
    if (rowError) { setError("Arquivo removido do armazenamento, mas o registro não pôde ser apagado: " + rowError.message); return; }
    setDocs(prev => prev.filter(d => d.id !== doc.id));
  };

  const renameDoc = async (doc) => {
    const suggested = doc.name || doc.title;
    const entered = window.prompt("Digite o novo nome do arquivo:", suggested);
    if (entered === null) return;
    const name = entered.trim();
    if (!name) { setError("O nome do arquivo não pode ficar vazio."); return; }
    if (name === doc.name) return;
    setError(""); setNotice("");
    const title = name.replace(/\.[^.]+$/, "");
    const { error } = await supabase.from("study_hall_documents").update({ name, title }).eq("id", doc.id);
    if (error) { setError("Não consegui renomear o arquivo: " + error.message); return; }
    setDocs(prev => prev.map(d => d.id === doc.id ? { ...d, name, title } : d));
    setNotice("Arquivo renomeado.");
  };

  const getUrl = async (doc) => {
    const ext = (doc.name || "").split(".").pop().toLowerCase();
    const officeTypes = ["doc", "docx", "xls", "xlsx", "ppt", "pptx"];
    const adobeProjectTypes = ["ai", "psd", "psb", "indd", "indt", "indb", "idml", "eps", "aep", "aepx", "prproj", "prprojx", "prfpset", "mogrt", "xd", "abr", "ase", "asl", "atn", "pat", "grd", "acb", "aco", "act", "dng"];
    const forceDownload = adobeProjectTypes.includes(ext);
    const { data, error } = await supabase.storage.from("study-hall-files").createSignedUrl(doc.path, 3600, { download: forceDownload ? (doc.name || true) : false });
    if (error) { setError("Não consegui abrir o arquivo: " + error.message); return; }
    const target = officeTypes.includes(ext)
      ? "https://view.officeapps.live.com/op/view.aspx?src=" + encodeURIComponent(data.signedUrl)
      : data.signedUrl;
    const tab = window.open(target, "_blank", "noopener,noreferrer");
    if (!tab) setError("O navegador bloqueou a nova guia. Permita pop-ups para abrir arquivos.");
  };
  const downloadDoc = async (doc) => {
    setError(""); setNotice("");
    const { data, error } = await supabase.storage.from("study-hall-files").createSignedUrl(doc.path, 3600, { download: doc.name || true });
    if (error) { setError("Não consegui preparar o download: " + error.message); return; }
    window.location.assign(data.signedUrl);
  };
  const visible = useMemo(() => docs.filter(d => d.semester === activeSemester && (active === "Todas" || d.subject === active) && [d.title,d.name,d.subject,d.description].join(" ").toLowerCase().includes(query.toLowerCase())).sort((a,b)=>b.createdAt-a.createdAt), [docs,active,activeSemester,query]);
  const globalSearchNavigate = (page) => { setQuery(""); setActive(page); };
  const globalSearchOpenDocument = (doc) => { setActiveSemester(doc.semester||"2026.1"); setActive("Todas"); setQuery(doc.name||doc.title||""); };
  const globalSearchOpenPlanner = (item) => { setPlannerSelectedDay(item.due_date); setPlannerMonth(new Date(new Date(item.due_date+"T12:00:00").getFullYear(),new Date(item.due_date+"T12:00:00").getMonth(),1)); setSelectedPlannerItem(item); };
  const exportBackup = async () => {
    if(!supabase||backupBusy)return; setBackupBusy(true);setError("");setNotice("");
    try {
      const tables=["study_hall_subjects","study_hall_documents","study_hall_semesters","study_hall_academic_planner","study_hall_academic_notices","study_hall_academic_timetables"];
      const rows={};
      for(const table of tables){const {data,error}=await supabase.from(table).select("*");if(error)throw new Error("Falha ao ler "+table+": "+error.message);rows[table]=data||[];}
      const files=[];
      for(const doc of rows.documents){const {data,error}=await supabase.storage.from("study-hall-files").download(doc.storage_path);if(error)throw new Error("Não foi possível incluir o arquivo "+doc.name+": "+error.message);const bytes=new Uint8Array(await data.arrayBuffer());let binary="";for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));files.push({id:doc.id,storage_path:doc.storage_path,name:doc.name,mime_type:doc.mime_type,base64:btoa(binary)});}
      const backup={format:"studyhall-backup",version:1,created_at:new Date().toISOString(),tables:rows,files};
      const blob=new Blob([JSON.stringify(backup)],{type:"application/json"});const href=URL.createObjectURL(blob);const a=document.createElement("a");a.href=href;a.download="EstudoHall-backup-"+new Date().toISOString().slice(0,10)+".json";document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(href);setNotice("Backup concluído. Guarde o arquivo JSON em um local seguro.");
    }catch(e){setError("Não foi possível concluir o backup: "+(e.message||"erro desconhecido"));}finally{setBackupBusy(false);}
  };
  const restoreBackup = async (event) => {
    const file=event.target.files?.[0];if(!file)return;
    setBackupBusy(true);setError("");setNotice("");
    try {
      const backup=JSON.parse(await file.text());
      const isStudyHall=backup?.format==="studyhall-backup"&&backup?.version===1;
      const isLuisPP=backup?.format==="luispp-backup"&&backup?.version===1;
      if((!isStudyHall&&!isLuisPP)||!backup.tables||typeof backup.tables!=="object")throw new Error("Arquivo não reconhecido. Selecione um backup exportado pelo Luis.pp ou pelo Estudo Hall.");
      const t=backup.tables;
      const sourceTables=isLuisPP
        ? {subjects:"subjects",documents:"documents",semesters:"semesters",planner:"academic_planner",notices:"academic_notices",timetables:"academic_timetables"}
        : {subjects:"study_hall_subjects",documents:"study_hall_documents",semesters:"study_hall_semesters",planner:"study_hall_academic_planner",notices:"study_hall_academic_notices",timetables:"study_hall_academic_timetables"};
      const readRows=(key)=>{const value=t[sourceTables[key]];if(value===undefined)return [];if(!Array.isArray(value))throw new Error("O backup contém dados inválidos na seção "+key+".");return value;};
      const subjectsIn=readRows("subjects"),docsIn=readRows("documents"),semestersIn=readRows("semesters"),plannerIn=readRows("planner"),noticesIn=readRows("notices"),timetablesIn=readRows("timetables");
      const files=Array.isArray(backup.files)?backup.files:[];
      if(!window.confirm("Este backup "+(isLuisPP?"do Luis.pp":"do Estudo Hall")+" será importado para sua conta do Estudo Hall. Os dados serão mesclados; nada que já existe será apagado. Os arquivos serão copiados para o seu espaço privado. Deseja continuar?"))return;

      const filePathMap=new Map();
      for(const f of files){
        if(!f?.base64||!f?.storage_path)continue;
        const originalName=f.name||"arquivo";
        const safeName=originalName.replace(/[^a-zA-Z0-9._-]+/g,"-").slice(-100)||"arquivo";
        const targetPath=WORKSPACE_OWNER_ID+"/"+crypto.randomUUID()+"-"+safeName;
        const raw=atob(f.base64);const bytes=new Uint8Array(raw.length);
        for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
        const {error}=await supabase.storage.from("study-hall-files").upload(targetPath,bytes,{upsert:false,contentType:f.mime_type||"application/octet-stream"});
        if(error)throw new Error("Falha ao recuperar "+originalName+": "+error.message);
        filePathMap.set(f.storage_path,targetPath);
      }

      const subjects=subjectsIn.map(({id,...x})=>({...x,user_id:WORKSPACE_OWNER_ID}));
      if(subjects.length){const {error}=await supabase.from("study_hall_subjects").upsert(subjects,{onConflict:"user_id,semester,name"});if(error)throw new Error("Falha ao recuperar matérias: "+error.message);}
      const semesters=semestersIn.map(({id,...x})=>({...x,user_id:WORKSPACE_OWNER_ID}));
      if(semesters.length){const {error}=await supabase.from("study_hall_semesters").upsert(semesters,{onConflict:"user_id,name"});if(error)throw new Error("Falha ao recuperar semestres: "+error.message);}
      const docs=docsIn.map(({id,...x})=>({...x,user_id:WORKSPACE_OWNER_ID,storage_path:filePathMap.get(x.storage_path)||null}));
      const validDocs=docs.filter(x=>x.storage_path);
      if(validDocs.length){const {error}=await supabase.from("study_hall_documents").upsert(validDocs,{onConflict:"id"});if(error)throw new Error("Falha ao recuperar biblioteca: "+error.message);}
      const planner=plannerIn.map(({id,...x})=>({...x,user_id:WORKSPACE_OWNER_ID}));
      if(planner.length){const {error}=await supabase.from("study_hall_academic_planner").upsert(planner,{onConflict:"id"});if(error)throw new Error("Falha ao recuperar planejamento: "+error.message);}
      const notices=noticesIn.map(({id,...x})=>({...x,user_id:WORKSPACE_OWNER_ID}));
      if(notices.length){const {error}=await supabase.from("study_hall_academic_notices").upsert(notices,{onConflict:"id"});if(error)throw new Error("Falha ao recuperar mural: "+error.message);}
      const timetables=timetablesIn.map(({id,...x})=>({...x,user_id:WORKSPACE_OWNER_ID}));
      if(timetables.length){const {error}=await supabase.from("study_hall_academic_timetables").upsert(timetables,{onConflict:"user_id,semester"});if(error)throw new Error("Falha ao recuperar horários: "+error.message);}
      setNotice("Backup importado com sucesso! Atualizando seus dados…");window.location.reload();
    }catch(e){setError("Não foi possível restaurar o backup: "+(e.message||"erro desconhecido"));}
    finally{setBackupBusy(false);event.target.value="";}
  };
  const fmt = n => n < 1024 ? n + " B" : n < 1048576 ? (n/1024).toFixed(0) + " KB" : (n/1048576).toFixed(1) + " MB";
  const fileIcon = d => d.mime.includes("image") ? <ImageIcon/> : d.mime.includes("pdf") || d.mime.includes("presentation") ? <Presentation/> : <FileText/>;

  if (!authReady) return <main className="login auth-login"><div className="auth-loading"><div className="auth-logo"><BookOpen size={24}/></div><strong>Estudo Hall</strong><span>Preparando seu espaço acadêmico…</span></div></main>;
  if (!session) return <main className="login auth-login">
    <div className="auth-shell">
      <section className="auth-showcase">
        <div className="auth-brand"><span className="auth-brand-icon"><BookOpen size={25}/></span><span>study<span>hall</span></span></div>
        <div className="auth-showcase-copy">
          <span className="auth-kicker">SEU ESPAÇO DE APRENDIZAGEM</span>
          <h1>Organize seus estudos.<br/><em>Conquiste seus objetivos.</em></h1>
          <p>Matérias, horários, arquivos e planejamento em um só lugar — com tudo sincronizado na sua conta.</p>
        </div>
        <div className="auth-feature-row">
          <div><CalendarDays size={18}/><span>Planejamento</span></div>
          <div><BookOpen size={18}/><span>Biblioteca</span></div>
          <div><GraduationCap size={18}/><span>Vida acadêmica</span></div>
        </div>
        <span className="auth-showcase-foot">UM PASSO DE CADA VEZ. UMA CONQUISTA DE CADA VEZ.</span>
      </section>
      <section className="login-card auth-form-card">
        <div className="auth-mobile-brand"><span className="auth-brand-icon"><BookOpen size={22}/></span><strong>Estudo Hall</strong></div>
        <div className="auth-form-heading">
          <span className="auth-form-eyebrow">BEM-VINDO DE VOLTA</span>
          <h2>Acesse sua conta</h2>
          <p>Entre para continuar de onde você parou.</p>
        </div>
        <form onSubmit={login}>
          
          <label htmlFor="email">E-mail<input id="email" type="email" autoComplete="email" placeholder="seuemail@exemplo.com" value={email} onChange={e=>setEmail(e.target.value)} required/></label>
          <label htmlFor="password">Senha<input id="password" type="password" autoComplete="current-password" placeholder="Digite sua senha" minLength={6} value={password} onChange={e=>setPassword(e.target.value)} required/></label>
          <button className="primary full auth-submit" type="submit" disabled={busy}>{busy ? "Aguarde…" : "Entrar na plataforma"}<ChevronRight size={18}/></button>
          <div className="auth-divider"><span>ou continue com</span></div>
          <button className="secondary full auth-google" type="button" onClick={signInWithGoogle}><span className="google-g">G</span>Google</button>
          {error&&<p className="error">{error}</p>}{notice&&<p className="success">{notice}</p>}
        </form>
        <small className="auth-privacy"><LockKeyhole size={13}/> Seus dados são privados e sincronizados com segurança.</small>
      </section>
    </div>
  </main>;

  const subjectConfigModal = attendanceSettingsOpen ? <div className="subject-config-overlay" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setAttendanceSettingsOpen(false);}}><section className="subject-config-modal" role="dialog" aria-modal="true" aria-labelledby="subject-config-title"><div className="subject-config-header"><div><span className="eyebrow">CONFIGURAÇÃO DA MATÉRIA</span><h2 id="subject-config-title">Editar matéria</h2></div><button type="button" className="subject-config-close" onClick={()=>setAttendanceSettingsOpen(false)} aria-label="Fechar"><X size={20}/></button></div><label>Nome da matéria<input value={configSubjectName} maxLength={120} onChange={e=>setConfigSubjectName(e.target.value)}/></label><label>Nome do(a) professor(a)<input value={teacherDraft} maxLength={120} placeholder="Nome do(a) professor(a)" onChange={e=>setTeacherDraft(e.target.value)}/></label><label>Sala ou laboratório<input value={roomDraft} maxLength={100} placeholder="Ex.: Sala 1 ou Laboratório 1" onChange={e=>setRoomDraft(e.target.value)}/></label><div className="attendance-settings-grid"><label>Quantidade de aulas por dia<input type="number" min="1" max="12" value={attendanceUnits} onChange={e=>setAttendanceUnits(e.target.value)}/></label><label>Limite de faltas para reprovação<input type="number" min="1" max="100" value={attendanceMax} onChange={e=>setAttendanceMax(e.target.value)}/></label></div><div className="subject-config-schedule"><h3>Dias e horários das aulas</h3>{scheduleDraft.map((slot,index)=><div className="subject-config-slot" key={slot.id||index}><label>Dia<select value={slot.day} onChange={e=>setScheduleDraft(prev=>prev.map((item,i)=>i===index?{...item,day:Number(e.target.value)}:item))}>{["Domingo","Segunda-feira","Terça-feira","Quarta-feira","Quinta-feira","Sexta-feira","Sábado"].map((day,i)=><option value={i} key={i}>{day}</option>)}</select></label><label>Início<input type="time" value={slot.start||""} onChange={e=>setScheduleDraft(prev=>prev.map((item,i)=>i===index?{...item,start:e.target.value}:item))}/></label><label>Término<input type="time" value={slot.end||""} onChange={e=>setScheduleDraft(prev=>prev.map((item,i)=>i===index?{...item,end:e.target.value}:item))}/></label><button type="button" className="subject-config-remove" onClick={()=>setScheduleDraft(prev=>prev.filter((_,i)=>i!==index))} aria-label="Remover horário"><Trash2 size={16}/></button></div>)}{scheduleDraft.length===0&&<p>Nenhum horário cadastrado. Adicione o primeiro abaixo.</p>}<div className="subject-config-add"><label>Adicionar dia<select value={attendanceDay} onChange={e=>setAttendanceDay(e.target.value)}>{["Domingo","Segunda-feira","Terça-feira","Quarta-feira","Quinta-feira","Sexta-feira","Sábado"].map((day,i)=><option value={i} key={i}>{day}</option>)}</select></label><label>Início<input type="time" value={attendanceStart} onChange={e=>setAttendanceStart(e.target.value)}/></label><label>Término<input type="time" value={attendanceEnd} onChange={e=>setAttendanceEnd(e.target.value)}/></label><button type="button" className="secondary" onClick={()=>setScheduleDraft(prev=>[...prev,{id:crypto.randomUUID(),day:Number(attendanceDay),start:attendanceStart,end:attendanceEnd}].sort((a,b)=>Number(a.day)-Number(b.day)||String(a.start).localeCompare(String(b.start))))}><Plus size={15}/> Adicionar horário</button></div></div><div className="grade-calculation-settings"><div><b>Como calcular sua nota final?</b><span>Escolha a regra usada nesta matéria.</span></div><label><span>Forma de cálculo</span><select value={gradeCalculation.method || "divisor"} onChange={e=>persistGradeData({...gradeData,calculation:{...gradeCalculation,method:e.target.value}})}><option value="average">Média aritmética (soma ÷ quantidade de notas)</option><option value="sum">Somar as notas (sem divisão)</option><option value="divisor">Dividir a soma por um número escolhido</option></select></label>{gradeCalculation.method==="divisor"&&<label><span>Dividir a soma por</span><input type="number" min="0.01" step="0.01" value={gradeCalculation.divisor ?? 2} onChange={e=>persistGradeData({...gradeData,calculation:{...gradeCalculation,method:"divisor",divisor:e.target.value}})}/></label>}</div><div className="subject-config-actions"><button type="button" className="secondary" onClick={()=>setAttendanceSettingsOpen(false)}>Cancelar</button><button type="button" className="primary" disabled={attendanceSaving||teacherSaving||subjectRenameSaving} onClick={async()=>{const newName=configSubjectName.trim().replace(/\\s+/g," ");if(!newName){setError("Informe o nome da matéria.");return;}if(scheduleDraft.some(slot=>!slot.start||!slot.end||slot.start>=slot.end)){setError("Confira os horários: o término precisa ser depois do início.");return;}if(teacherDraft.trim()!==teacherName){await saveTeacherName();}await persistAttendanceData({...attendanceData,config:{...attendanceConfig,unitsPerDay:Math.max(1,Number(attendanceUnits)||1),maxAbsences:Math.max(1,Number(attendanceMax)||16),schedule:scheduleDraft,room:roomDraft.trim()}});if(newName!==active){await renameSubject(active,newName);}setAttendanceSettingsOpen(false);}}>{attendanceSaving||teacherSaving||subjectRenameSaving?"Salvando…":"Salvar alterações"}</button></div></section></div> : null;

  const editModal = editRecord ? <div className="edit-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&!editSaving)setEditRecord(null);}}><section className="edit-modal" role="dialog" aria-modal="true"><div className="edit-modal-heading"><div><span className="eyebrow">EDITAR REGISTRO</span><h2>{editRecord.kind==="planner"?"Editar atividade":editRecord.kind==="grade"?"Editar avaliação":"Editar aviso"}</h2><p>Altere todos os campos que foram preenchidos no cadastro.</p></div><button type="button" onClick={()=>setEditRecord(null)} disabled={editSaving}><X/></button></div><form className="edit-record-form" onSubmit={saveEditRecord}>
{editRecord.kind==="planner"&&<><label className="edit-wide">Nome da atividade<input required value={editForm.title||""} onChange={e=>setEditForm(v=>({...v,title:e.target.value}))}/></label><label>Tipo<select value={editForm.category||"Prova"} onChange={e=>setEditForm(v=>({...v,category:e.target.value}))}>{["Prova","Trabalho","Tarefa","Estudo","Prazo de entrega","Evento acadêmico","Leitura","Apresentação","Outro"].map(x=><option key={x}>{x}</option>)}</select></label><label>Data<input type="date" required value={editForm.due_date||""} onChange={e=>setEditForm(v=>({...v,due_date:e.target.value}))}/></label><label>Horário<input type="time" value={editForm.due_time||""} onChange={e=>setEditForm(v=>({...v,due_time:e.target.value}))}/></label><label>Matéria<select value={editForm.subject||""} onChange={e=>setEditForm(v=>({...v,subject:e.target.value}))}><option value="">Geral — sem matéria</option>{subjects.map(x=><option key={x}>{x}</option>)}</select></label><label className="edit-wide">Descrição<textarea rows="4" value={editForm.description||""} onChange={e=>setEditForm(v=>({...v,description:e.target.value}))}/></label><label className="edit-check edit-wide"><input type="checkbox" checked={!!editForm.completed} onChange={e=>setEditForm(v=>({...v,completed:e.target.checked}))}/> Concluída</label></>}
{editRecord.kind==="grade"&&<><label className="edit-wide">Nome da avaliação<input required value={editForm.name||""} onChange={e=>setEditForm(v=>({...v,name:e.target.value}))}/></label><label>Tipo de avaliação<select value={editForm.type||"Prova"} onChange={e=>setEditForm(v=>({...v,type:e.target.value}))}>{["Prova","Trabalho","Seminário","Atividade","Participação","Projeto","Outra"].map(x=><option key={x}>{x}</option>)}</select></label><label>Quanto vale<input type="number" min="0.01" step="0.01" required value={editForm.maxScore??""} onChange={e=>setEditForm(v=>({...v,maxScore:e.target.value}))}/></label><label className="edit-wide">Nota obtida<input type="number" min="0" step="0.01" value={editForm.score??""} onChange={e=>setEditForm(v=>({...v,score:e.target.value}))} placeholder="Deixe vazio se ainda não realizou"/></label></>}
{editRecord.kind==="notice"&&<><label className="edit-wide">Título<input required value={editForm.title||""} onChange={e=>setEditForm(v=>({...v,title:e.target.value}))}/></label><label>Tipo<select value={editForm.kind||"Anotação"} onChange={e=>setEditForm(v=>({...v,kind:e.target.value}))}>{["Aviso urgente","Lembrete","Anotação"].map(x=><option key={x}>{x}</option>)}</select></label><label>Matéria<select value={editForm.subject||""} onChange={e=>setEditForm(v=>({...v,subject:e.target.value}))}><option value="">Geral</option>{subjects.map(x=><option key={x}>{x}</option>)}</select></label><label>Data<input type="date" value={editForm.due_date||""} onChange={e=>setEditForm(v=>({...v,due_date:e.target.value}))}/></label><label className="edit-check"><input type="checkbox" checked={!!editForm.pinned} onChange={e=>setEditForm(v=>({...v,pinned:e.target.checked}))}/> Fixar no topo</label><label className="edit-wide">Descrição<textarea rows="5" value={editForm.body||""} onChange={e=>setEditForm(v=>({...v,body:e.target.value}))}/></label></>}
<div className="edit-modal-actions"><button type="button" className="secondary" onClick={()=>setEditRecord(null)} disabled={editSaving}>Cancelar</button><button type="submit" className="primary" disabled={editSaving}>{editSaving?"Salvando…":"Salvar alterações"}</button></div></form></section></div>:null;

  return <div className="app"><aside className="sidebar"><button className={active==="Início"?"nav active":"nav"} onClick={()=>setActive("Início")}><BookOpen size={18}/> Visão geral</button><button className={active==="Todas"?"nav active":"nav"} onClick={()=>setActive("Todas")}><FolderOpen size={18}/> Biblioteca de arquivos <span>{docs.filter(d=>d.semester===activeSemester).length}</span></button><button className={active==="Notas"?"nav active notes-nav":"nav notes-nav"} onClick={()=>setActive("Notas")}><GraduationCap size={18}/> Matérias <ChevronRight size={15}/></button><button className={active==="Planejamento"?"nav active planner-nav":"nav planner-nav"} onClick={()=>setActive("Planejamento")}><CalendarCheck size={18}/> Planejamento geral <ChevronRight size={15}/></button><button className={active==="Mural"?"nav active":"nav"} onClick={()=>setActive("Mural")}><StickyNote size={18}/> Mural acadêmico <ChevronRight size={15}/></button><button className={active==="Configurações"?"nav active settings-nav":"nav settings-nav"} onClick={()=>setActive("Configurações")}><Settings size={18}/> Configurações <ChevronRight size={15}/></button>{(active==="Notas"||subjects.includes(active))&&<><div className="side-heading"><span>ADICIONAR MATÉRIAS</span><button type="button" onClick={()=>setAdding(!adding)} title="Adicionar matéria" aria-label="Adicionar matéria"><Plus size={18}/></button></div>{adding&&<form className="subject-form" onSubmit={addSubject}><input autoFocus value={newSubject} onChange={e=>setNewSubject(e.target.value)} placeholder="Nome da matéria"/><button aria-label="Salvar matéria"><Plus size={15}/></button></form>}<div className="subject-list">{subjects.map(s=><div className="subject-list-item" key={s}><button className={active===s?"nav active":"nav"} onClick={()=>setActive(s)}><BookOpen size={16}/><span className="subject-name">{s}</span><span>{docs.filter(d=>d.semester===activeSemester && d.subject===s).length}</span></button><button type="button" className="subject-delete-button" title={"Remover matéria " + s} aria-label={"Remover matéria " + s} onClick={()=>deleteSubject(s)}><Trash2 size={14}/></button></div>)}</div></>}<div className="side-bottom"><button className="nav logout" onClick={async()=>{await supabase.auth.signOut();setActive("Todas");}}><LogOut size={17}/> Sair</button></div></aside><main className="content"><div className="topbar"><div className="page-brand"><div className="brand-mark"><BookOpen size={23}/></div><div><b>Estudo Hall</b><small>ESPAÇO ACADÊMICO</small></div></div><div className={"workspace-status "+(workspaceReady&&isOnline?"online":"offline")} title={workspaceReady&&isOnline?"Conectado ao espaço compartilhado":"Verifique sua conexão com a internet"}><span></span>{workspaceReady&&isOnline?"Conectado":isOnline?"Conectando…":"Sem internet"}</div><div className="semester-picker top-semester-picker"><CalendarDays size={17}/><button type="button" className="semester-current-button" aria-haspopup="listbox" aria-expanded={semesterMenuOpen} onClick={()=>setSemesterMenuOpen(v=>!v)}>{activeSemester}<ChevronRight size={14} className={semesterMenuOpen?"semester-chevron open":"semester-chevron"}/></button><button type="button" title="Adicionar semestre" aria-label="Adicionar semestre" onClick={()=>{setSemesterMenuOpen(false);setAddingSemester(true);}}><Plus size={16}/></button>
    {semesterMenuOpen&&<div className="semester-menu" role="listbox" aria-label="Selecionar semestre">
      <span className="semester-menu-title">Trocar de semestre</span>
      {semesters.map(sem=><div key={sem} className={sem===activeSemester?"semester-menu-item active":"semester-menu-item"}>
        <button type="button" role="option" aria-selected={sem===activeSemester} className="semester-menu-pick" onClick={()=>{setActiveSemester(sem);setSemesterMenuOpen(false);if(subjects.includes(active))setActive("Notas");}}><span><b>{sem}</b><small>{semesterConfigs[sem]?.start?new Date(semesterConfigs[sem].start+"T12:00:00").toLocaleDateString("pt-BR")+" a "+new Date(semesterConfigs[sem].end+"T12:00:00").toLocaleDateString("pt-BR"):"Sem datas configuradas"}</small></span>{sem===activeSemester&&<Check size={16}/>}</button>
        <button type="button" className="semester-menu-edit" title={"Editar semestre "+sem} aria-label={"Editar semestre "+sem} onClick={()=>{setEditingSemester(sem);setSemesterFormName(sem);setSemesterFormStart(semesterConfigs[sem]?.start||"");setSemesterFormEnd(semesterConfigs[sem]?.end||"");setSemesterMenuOpen(false);}}><Pencil size={15}/></button>
      </div>)}
      <button type="button" className="semester-menu-add" onClick={()=>{setSemesterMenuOpen(false);setAddingSemester(true);}}><Plus size={15}/> Novo semestre</button>
    </div>}
    </div><button type="button" className="topbar-notification-button" title="Notificações" aria-label="Notificações" onClick={()=>setActive("Notificações")}><Bell size={18}/><span></span></button><form className="global-search-box" onSubmit={e=>{e.preventDefault();setActive("Busca");}}><Search size={17}/><input aria-label="Buscar em todo o Estudo Hall" placeholder="Buscar em tudo..." value={query} onChange={e=>setQuery(e.target.value)}/><button type="submit" aria-label="Pesquisar">Buscar</button></form><button type="button" className="topbar-settings-button" title="Configurações" aria-label="Configurações" onClick={()=>setActive("Configurações")}><Settings size={18}/></button></div>{active === "404" ? <section className="not-found-page"><span className="eyebrow">ERRO 404</span><h1>Esta página não foi encontrada</h1><p>O endereço pode estar incorreto ou a página não existe.</p><button type="button" className="primary" onClick={()=>{setActive("Início");window.history.replaceState({}, "", "/");}}>Voltar à visão geral</button></section> : active === "Início" ? <AcademicHome semester={activeSemester} subjects={subjects} docs={docs} plannerItems={plannerItems} notices={noticeItems} onNavigate={setActive} onOpenPlanner={globalSearchOpenPlanner}/> : active === "Busca" ? <GlobalSearchResults query={query} semester={activeSemester} docs={docs} subjects={subjects} subjectDetails={subjectDetails} plannerItems={plannerItems} notices={noticeItems} onNavigate={globalSearchNavigate} onOpenPlanner={globalSearchOpenPlanner} onOpenDocument={globalSearchOpenDocument}/> : active === "Notificações" ? <NotificationCenter plannerItems={plannerItems} notices={noticeItems} pushStatus={pushStatus} onNavigate={setActive}/> : active === "Relatório" ? <AcademicReport semester={activeSemester} subjects={subjects} subjectDetails={subjectDetails} docs={docs} plannerItems={plannerItems} notices={noticeItems}/> : active === "Horário" ? <TimetablePage semester={activeSemester} timetable={timetable.map(slot=>({...slot,teacher:subjectDetails.find(d=>d.name===slot.subject && d.semester===activeSemester)?.teacher_name||""}))} subjectDetails={subjectDetails.filter(d=>d.semester===activeSemester)} loaded={timetableLoaded} onNavigate={setActive}/> : active === "Boletim geral" ? <AcademicTranscript semester={activeSemester} subjects={subjects} subjectDetails={subjectDetails} onPrint={()=>window.print()}/> : active === "Guia" ? <UserGuide onNavigate={setActive}/> : active === "Configurações" ? <section className="settings-page">
    <div className="planner-heading"><span className="eyebrow">PREFERÊNCIAS DO ESPAÇO</span><h1>Configurações</h1><p>Gerencie o aplicativo, sua conta, as notificações e seus planejamentos arquivados.</p></div>
    {error&&<div className="notice"><span>{error}</span><button type="button" onClick={()=>setError("")}><X size={16}/></button></div>}
    <section className="settings-archive panel">
      <div className="settings-archive-heading"><div><span className="eyebrow">SUA CONTA</span><h2>Perfil</h2><p>Atualize suas informações pessoais. Seus dados acompanham sua conta em todos os dispositivos.</p></div></div>
      <form className="profile-settings-form" onSubmit={saveProfile}>
        <label>Nome completo<input value={profileName} onChange={e=>setProfileName(e.target.value)} placeholder="Como você quer ser identificado"/></label>
        <label>Curso<input value={profileCourse} onChange={e=>setProfileCourse(e.target.value)} placeholder="Ex.: Publicidade e Propaganda" required/></label>
        <label>E-mail da conta<input value={session?.user?.email||""} readOnly disabled/></label>
        <div className="profile-settings-actions"><button className="settings-action-button" type="submit" disabled={profileSaving}>{profileSaving?"Salvando…":"Salvar perfil"}</button><button className="settings-delete-button" type="button" onClick={deleteOwnAccount} disabled={accountDeleting}>{accountDeleting?"Excluindo conta…":"Excluir minha conta"}</button></div>
      </form>
    </section>
    <section className="settings-archive panel">
      <div className="settings-archive-heading"><div><span className="eyebrow">TRANSPARÊNCIA</span><h2>Privacidade e condições de uso</h2><p>Consulte como o Estudo Hall utiliza os dados e as regras de utilização.</p></div></div>
      <div className="settings-actions">
        <article className="settings-action-card"><div><b>Política de Privacidade</b><p>Dados da conta, armazenamento, segurança, sincronização e direitos do titular.</p></div><button type="button" className="settings-action-button" onClick={()=>setLegalDocument(legalDocument==="privacy"?"":"privacy")}>{legalDocument==="privacy"?"Fechar":"Ler política"}</button></article>
        <article className="settings-action-card"><div><b>Termos de Uso</b><p>Responsabilidades, regras de utilização e condições do serviço.</p></div><button type="button" className="settings-action-button" onClick={()=>setLegalDocument(legalDocument==="terms"?"":"terms")}>{legalDocument==="terms"?"Fechar":"Ler termos"}</button></article>
      </div>
      {legalDocument==="privacy"&&<article className="legal-document"><h3>Política de Privacidade — Estudo Hall</h3><p><b>Última atualização:</b> 30 de novembro de 2026.</p><p>O Estudo Hall é um espaço digital de organização acadêmica. Esta política explica quais dados são tratados e como são utilizados.</p><h4>1. Dados tratados</h4><p>Podem ser armazenados nome, endereço de e-mail, curso, matérias, semestres, notas e avaliações informadas pelo usuário, registros de frequência, horários, tarefas, avisos, arquivos enviados e preferências de notificações.</p><h4>2. Finalidades</h4><p>Os dados são utilizados para autenticar a conta, oferecer as funcionalidades acadêmicas, salvar e sincronizar o espaço pessoal entre dispositivos, permitir recuperação e exportação de dados e enviar notificações quando ativadas pelo usuário.</p><h4>3. Armazenamento e serviços</h4><p>O serviço utiliza infraestrutura do Supabase para autenticação, banco de dados e armazenamento de arquivos, e da Vercel para hospedagem do aplicativo. O login Google, quando escolhido, é processado também pelo Google conforme as políticas desse provedor.</p><h4>4. Privacidade e segurança</h4><p>O espaço é individual. As regras de acesso devem limitar cada conta aos próprios registros. Senhas são gerenciadas pelo provedor de autenticação e não ficam visíveis ao operador do aplicativo. Nenhum serviço conectado à internet pode garantir segurança absoluta.</p><h4>5. Compartilhamento</h4><p>Os dados não são disponibilizados publicamente nem vendidos. O compartilhamento técnico com os provedores acima ocorre apenas para operar o serviço, protegê-lo e manter suas funcionalidades, sem prejuízo de obrigações legais.</p><h4>6. Direitos do titular</h4><p>O usuário pode solicitar acesso, correção e esclarecimentos sobre seus dados, atualizar o perfil e excluir a própria conta nas Configurações. A exclusão remove os dados acadêmicos e arquivos associados à conta, ressalvadas cópias técnicas temporárias e retenções exigidas por lei.</p><h4>7. Crianças e adolescentes</h4><p>O serviço não é direcionado a crianças. Menores devem utilizar o serviço com orientação e autorização de seus responsáveis, quando exigido pela legislação aplicável.</p><h4>8. Contato e alterações</h4><p>Para dúvidas ou solicitações relacionadas à privacidade, entre em contato com o responsável pelo Estudo Hall pelo canal de suporte divulgado pelo operador do serviço. Esta política poderá ser atualizada para refletir mudanças no aplicativo ou na legislação.</p></article>}
      {legalDocument==="terms"&&<article className="legal-document"><h3>Termos de Uso — Estudo Hall</h3><p><b>Última atualização:</b> 30 de novembro de 2026.</p><p>Ao criar uma conta ou utilizar o Estudo Hall, o usuário declara que leu e aceita estes termos.</p><h4>1. O serviço</h4><p>O Estudo Hall oferece ferramentas de organização acadêmica, incluindo biblioteca de arquivos, matérias, notas, frequência, horários, planejamento, mural, relatórios e notificações.</p><h4>2. Conta e segurança</h4><p>O usuário deve fornecer informações corretas, manter suas credenciais em segurança e comunicar suspeitas de acesso indevido. A conta é pessoal e não deve ser compartilhada de forma que comprometa a privacidade dos dados.</p><h4>3. Conteúdo do usuário</h4><p>O usuário mantém a responsabilidade pelos arquivos, textos, notas e demais conteúdos que inserir. Deve possuir os direitos ou autorizações necessários e não enviar conteúdo ilegal, malicioso ou que viole direitos de terceiros.</p><h4>4. Uso permitido</h4><p>É proibido tentar acessar contas ou dados de terceiros, contornar mecanismos de segurança, interromper o serviço, distribuir malware ou utilizar o aplicativo para atividades ilícitas.</p><h4>5. Disponibilidade e cópias</h4><p>O serviço é oferecido como ferramenta de apoio e pode passar por manutenção, alterações ou indisponibilidades. O usuário deve manter cópias próprias de documentos importantes, utilizando a função de backup quando disponível. O Estudo Hall não substitui os sistemas oficiais da instituição de ensino.</p><h4>6. Exclusão da conta</h4><p>O usuário pode solicitar a exclusão da conta nas Configurações. A exclusão é permanente e remove os dados e arquivos associados, não podendo ser desfeita.</p><h4>7. Alterações e encerramento</h4><p>Estes termos podem ser atualizados quando necessário. O uso continuado após a publicação de alterações representa ciência dos novos termos. O acesso poderá ser suspenso em caso de uso abusivo ou ilegal.</p><h4>8. Contato</h4><p>Para dúvidas sobre estes termos, utilize o canal de suporte divulgado pelo responsável pelo Estudo Hall.</p></article>}
    </section>
    <div className="settings-actions">
      <article className="settings-action-card"><div className="settings-action-icon"><LogOut size={22}/></div><div><b>Sair</b><p>Encerre a sessão neste dispositivo. Você entra de novo com sua conta.</p></div><button type="button" className="settings-action-button" onClick={async()=>{await supabase.auth.signOut();setActive("Todas");}}>Sair</button></article>
      <DeleteAccountCard supabase={supabase} ownerId={session?.user?.id} sessionUserId={session?.user?.id} tables={["study_hall_documents","study_hall_academic_planner","study_hall_academic_notices","study_hall_academic_timetables","study_hall_subjects","study_hall_semesters","study_hall_profiles"]} documentsTable="study_hall_documents" bucket="study-hall-files" pushTable="study_hall_push_subscriptions" siteName="Study Hall"/>
      <article className="settings-action-card"><div className="settings-action-icon"><Download size={22}/></div><div><b>Backup completo</b><p>Exporte matérias, notas, frequência, mural, planejamento e os arquivos enviados.</p></div><button type="button" className="settings-action-button" onClick={exportBackup} disabled={backupBusy}>{backupBusy?"Processando…":"Exportar"}</button></article>
      <article className="settings-action-card"><div className="settings-action-icon"><RefreshCw size={22}/></div><div><b>Restaurar backup</b><p>Recupere os dados de um arquivo JSON exportado pelo Estudo Hall. A restauração mescla sem apagar os dados atuais.</p></div><label className="settings-action-button restore-file-button">Selecionar arquivo<input ref={backupInputRef} type="file" accept=".json,application/json" aria-label="Arquivo de backup para restaurar" onChange={restoreBackup}/></label></article>
      <article className="settings-action-card"><div className="settings-action-icon"><Printer size={22}/></div><div><b>Relatório acadêmico</b><p>Gere um resumo do semestre e salve como PDF pelo navegador.</p></div><button type="button" className="settings-action-button" onClick={()=>setActive("Relatório")}>Gerar</button></article>
      <article className="settings-action-card transcript-settings-card"><div className="settings-action-icon"><GraduationCap size={22}/></div><div><b>Boletim geral</b><p>Escolha um semestre para gerar um PDF com todas as matérias, avaliações e notas.</p><select aria-label="Semestre do boletim geral" value={reportSemester} onChange={e=>setReportSemester(e.target.value)}>{semesters.map(s=><option key={s} value={s}>{s}</option>)}</select></div><button type="button" className="settings-action-button" onClick={()=>{setActiveSemester(reportSemester);setActive("Boletim geral");}}>Gerar boletim geral</button></article>
      <article className="settings-action-card"><div className="settings-action-icon"><HelpCircle size={22}/></div><div><b>Guia de uso</b><p>Consulte as orientações para cada área do aplicativo.</p></div><button type="button" className="settings-action-button" onClick={()=>setActive("Guia")}>Abrir guia</button></article>
      <article className="settings-action-card"><div className="settings-action-icon"><Download size={22}/></div><div><b>Instalar aplicativo</b><p>{isInstalled?"O aplicativo já está instalado neste dispositivo.":"Adicione o aplicativo à tela inicial do celular ou ao computador."}</p></div><button type="button" className="settings-action-button" onClick={installApp} disabled={isInstalled}>{isInstalled?"Instalado":"Instalar"}</button></article>
      <article className="settings-action-card"><div className="settings-action-icon">{pushStatus==="on"?<Bell size={22}/>:<BellOff size={22}/>}</div><div><b>Notificações</b><p>{pushStatus==="on"?"As notificações estão ativadas neste dispositivo.":"As notificações estão desativadas neste dispositivo."}</p></div><button type="button" className="settings-action-button" onClick={pushStatus==="on"?disablePush:enablePush} disabled={pushBusy}>{pushBusy?"Aguarde…":pushStatus==="on"?"Desativar":"Ativar"}</button></article>
    </div>
    <section className="settings-archive panel"><div className="settings-archive-heading"><div><span className="eyebrow">ARQUIVO</span><h2>Planejamentos arquivados</h2><p>Os itens ficam guardados aqui até você desarquivar ou excluir definitivamente.</p></div><span className="settings-archive-count">{archivedPlannerItems.length}</span></div>
      {archivedPlannerItems.length===0?<div className="empty settings-empty"><div className="empty-icon"><Archive size={25}/></div><h3>Nenhum planejamento arquivado</h3><p>Use o botão Arquivar em uma atividade do planejamento geral para guardá-la aqui.</p></div>:<div className="settings-archive-list">{archivedPlannerItems.slice().sort((a,b)=>String(b?.notification_config?.__app_archived_at??"").localeCompare(String(a?.notification_config?.__app_archived_at??""))).filter(item=>item&&typeof item==="object").map((item,index)=><article className="settings-archive-item" key={`${item.id??item.title??"item"}-${index}`}><div className="settings-archive-copy"><span className="planner-category">{item.category||"Atividade"}</span><h3>{item.title||"Planejamento sem título"}</h3><p>{item.subject||"Planejamento geral"} · {item.due_date?new Date(item.due_date+"T12:00:00").toLocaleDateString("pt-BR"):"Data não informada"}{item.due_time?" · "+String(item.due_time).slice(0,5):""}</p>{item.description&&<small>{item.description}</small>}</div><div className="settings-archive-actions"><button type="button" className="settings-restore-button" onClick={()=>restorePlannerItem(item)}><RefreshCw size={15}/> Desarquivar</button><button type="button" className="settings-delete-button" onClick={()=>permanentlyDeletePlannerItem(item)}><Trash2 size={15}/> Excluir para sempre</button></div></article>)}</div>}
    </section>
  </section> : active === "Mural" ? <section className="noticeboard-page"><div className="planner-heading"><span className="eyebrow">CENTRAL DE AVISOS · {activeSemester}</span><h1>Mural acadêmico</h1><p>Guarde avisos urgentes, lembretes e anotações da faculdade. Pesquise e filtre por matéria.</p></div>{error&&<div className="notice"><span>{error}</span><button type="button" onClick={()=>setError("")}><X size={16}/></button></div>}<section className="noticeboard-compose panel"><div className="planner-panel-title"><div><span className="eyebrow">NOVO REGISTRO</span><h2>O que você precisa lembrar?</h2></div><StickyNote size={25}/></div><form className="noticeboard-form" onSubmit={addNotice}><label>Título<input value={noticeTitle} onChange={e=>setNoticeTitle(e.target.value)} placeholder="Ex.: Aviso urgente sobre a aula de amanhã" required/></label><label>Tipo<select value={noticeKind} onChange={e=>setNoticeKind(e.target.value)}><option>Aviso urgente</option><option>Lembrete</option><option>Anotação</option></select></label><label>Matéria<select value={noticeSubject} onChange={e=>setNoticeSubject(e.target.value)}><option value="">Geral — faculdade inteira</option>{subjects.map(x=><option key={x} value={x}>{x}</option>)}</select></label><label>Data (opcional)<input type="date" value={noticeDate} onChange={e=>setNoticeDate(e.target.value)}/></label><label className="noticeboard-wide">Descrição<textarea value={noticeBody} onChange={e=>setNoticeBody(e.target.value)} placeholder="Escreva os detalhes, orientações ou o que não pode esquecer..."/></label><div className="noticeboard-wide notification-settings"><b>🔔 Quando deseja ser notificado?</b><label className="notification-toggle"><input type="checkbox" checked={noticeNotify.enabled} onChange={e=>setNoticeNotify(v=>({...v,enabled:e.target.checked}))}/> Ativar lembrete deste registro</label>{noticeNotify.enabled&&<div className="notification-fields"><label>Frequência<select value={noticeNotify.mode} onChange={e=>setNoticeNotify(v=>({...v,mode:e.target.value}))}><option value="once">Uma vez</option><option value="daily">Todos os dias até a data</option><option value="weekly">Dias específicos da semana</option></select></label>{noticeNotify.mode==="once"?<label>Antecedência<select value={noticeNotify.offset_minutes} onChange={e=>setNoticeNotify(v=>({...v,offset_minutes:Number(e.target.value)}))}><option value="0">No horário definido</option><option value="30">30 minutos antes</option><option value="60">1 hora antes</option><option value="120">2 horas antes</option><option value="1440">1 dia antes</option><option value="2880">2 dias antes</option></select></label>:<><label>Horário do aviso<input type="time" value={noticeNotify.times[0]||"08:00"} onChange={e=>setNoticeNotify(v=>({...v,times:[e.target.value]}))}/></label>{noticeNotify.mode==="weekly"&&<div className="notification-days">{["D","S","T","Q","Q","S","S"].map((d,i)=><label key={i}><input type="checkbox" checked={noticeNotify.days.includes(i)} onChange={e=>setNoticeNotify(v=>({...v,days:e.target.checked?[...v.days,i]:v.days.filter(x=>x!==i)}))}/>{d}</label>)}</div>}</>}</div>}</div><button className="primary noticeboard-wide" type="submit" disabled={noticeLoading}><Plus size={16}/>{noticeLoading?"Salvando…":"Adicionar ao mural"}</button></form></section><div className="noticeboard-tools"><div className="search"><Search size={18}/><input value={noticeSearch} onChange={e=>setNoticeSearch(e.target.value)} placeholder="Pesquisar avisos e anotações..."/></div><select aria-label="Filtrar mural por matéria" value={noticeFilter} onChange={e=>setNoticeFilter(e.target.value)}><option>Todas</option><option>Geral</option>{subjects.map(x=><option key={x} value={x}>{x}</option>)}</select></div><div className="noticeboard-list">{noticeLoading&&!noticeItems.length?<div className="empty">Carregando mural…</div>:noticeItems.filter(item=>(noticeFilter==="Todas"||(noticeFilter==="Geral"?!item.subject:item.subject===noticeFilter))&&[item.title,item.body,item.subject,item.kind].join(" ").toLowerCase().includes(noticeSearch.toLowerCase())).length===0?<div className="empty"><div className="empty-icon"><StickyNote size={26}/></div><h3>Nenhum registro encontrado</h3><p>Adicione um aviso ou ajuste sua pesquisa.</p></div>:noticeItems.filter(item=>(noticeFilter==="Todas"||(noticeFilter==="Geral"?!item.subject:item.subject===noticeFilter))&&[item.title,item.body,item.subject,item.kind].join(" ").toLowerCase().includes(noticeSearch.toLowerCase())).map(item=><article key={item.id} className={"noticeboard-card "+(item.kind==="Aviso urgente"?"urgent":item.kind==="Lembrete"?"reminder":"note")}><div className="noticeboard-card-top"><span className="noticeboard-kind">{item.kind==="Aviso urgente"?"⚠":item.kind==="Lembrete"?"◷":"✎"} {item.kind}</span><div><button type="button" onClick={()=>toggleNoticePin(item)} title={item.pinned?"Desafixar":"Fixar no topo"}>{item.pinned?"★":"☆"}</button><button type="button" onClick={()=>editNotice(item)} title="Editar aviso"><Pencil size={15}/></button><button type="button" onClick={()=>deleteNotice(item)} title="Excluir"><Trash2 size={15}/></button></div></div><h3>{item.title}</h3>{item.body&&<p>{item.body}</p>}<footer><span>{item.subject||"Geral · Faculdade"}</span>{item.due_date&&<time>{new Date(item.due_date+"T12:00:00").toLocaleDateString("pt-BR")}</time>}</footer></article>)}</div></section> : active === "Planejamento" ? <section className="planner-page">
  <div className="planner-heading"><span className="eyebrow">ORGANIZAÇÃO ACADÊMICA · {activeSemester}</span><h1>Planejamento geral</h1><p>Calendário, provas, trabalhos, tarefas, prazos e horários de estudo em um só lugar — sem ficar preso a uma matéria.</p></div>
  {error&&<div className="notice"><span>{error}</span><button onClick={()=>setError("")}><X size={16}/></button></div>}
  <div className="planner-overview"><div><CalendarCheck/><b>{plannerVisibleItems.length}</b><span>NO CALENDÁRIO</span></div><div><CheckCircle2/><b>{plannerVisibleItems.filter(x=>x.completed).length}</b><span>CONCLUÍDAS</span></div><div><Clock3/><b>{plannerVisibleItems.filter(x=>!x.completed).length}</b><span>PENDENTES</span></div></div>
  <div className="planner-layout">
    <section className="planner-calendar panel"><div className="planner-calendar-head"><div><span className="eyebrow">CALENDÁRIO ACADÊMICO</span><h2>{plannerMonthLabel}</h2></div><div className="planner-month-actions"><button type="button" aria-label="Mês anterior" onClick={()=>setPlannerMonth(new Date(plannerMonth.getFullYear(),plannerMonth.getMonth()-1,1))}><ChevronLeft/></button><button type="button" aria-label="Próximo mês" onClick={()=>setPlannerMonth(new Date(plannerMonth.getFullYear(),plannerMonth.getMonth()+1,1))}><ChevronRight/></button></div></div><div className="planner-weekdays">{["SEG","TER","QUA","QUI","SEX","SÁB","DOM"].map(d=><span key={d}>{d}</span>)}</div><div className="planner-calendar-grid">{plannerMonthDays.map((day,index)=>{const key=plannerDayKey(day);const dayItems=day?plannerVisibleItems.filter(item=>item.due_date===key):[];return <div key={day?"d"+day:"blank"+index} className={"planner-date-cell"+(day&&plannerSelectedDay===key?" selected":"")+(dayItems.length?" has-items":"")}>{day&&<button type="button" className="planner-day-number" aria-label={"Selecionar "+key} onClick={()=>setPlannerSelectedDay(key)}>{day}</button>}{dayItems.slice(0,2).map(item=><button type="button" className={"planner-calendar-event"+(item.completed?" completed":"")} key={item.id} onClick={()=>{setPlannerSelectedDay(key);setSelectedPlannerItem(item);}} title={item.title}>{item.due_time?item.due_time.slice(0,5)+" ":""}{item.title}</button>)}{dayItems.length>2&&<span className="planner-more-events">+{dayItems.length-2} mais</span>}</div>})}</div><button className="planner-today" type="button" onClick={()=>{const now=new Date();setPlannerMonth(new Date(now.getFullYear(),now.getMonth(),1));setPlannerSelectedDay(localDateKey(now));}}>Ir para hoje</button></section>
    <section className="planner-panel panel"><div className="planner-panel-title"><div><span className="eyebrow">NOVA ATIVIDADE</span><h2>Adicionar ao planejamento</h2><p>Escolha uma matéria se fizer sentido. Ela é opcional.</p></div><ListTodo size={25}/></div><form className="planner-form" onSubmit={addPlannerItem}><label className="planner-wide">Atividade<input value={plannerTitle} onChange={e=>setPlannerTitle(e.target.value)} placeholder="Ex.: Prova de sociologia, entregar trabalho..." required/></label><label>Tipo<select value={plannerCategory} onChange={e=>setPlannerCategory(e.target.value)}><option>Prova</option><option>Trabalho</option><option>Tarefa</option><option>Estudo</option><option>Prazo de entrega</option><option>Evento acadêmico</option><option>Leitura</option><option>Apresentação</option><option>Outro</option></select></label><label>Data<input type="date" value={plannerDate} onChange={e=>setPlannerDate(e.target.value)} required/></label><label>Horário<input type="time" value={plannerTime} onChange={e=>setPlannerTime(e.target.value)}/></label><label>Matéria (opcional)<select value={plannerSubject} onChange={e=>setPlannerSubject(e.target.value)}><option value="">Geral — sem matéria específica</option>{subjects.map(subject=><option key={subject} value={subject}>{subject}</option>)}</select></label><label className="planner-wide">Detalhes<textarea value={plannerDescription} onChange={e=>setPlannerDescription(e.target.value)} placeholder="Conteúdo para estudar, instruções ou observações..."/></label><div className="planner-wide notification-settings"><b>🔔 Quando deseja ser notificado?</b><label className="notification-toggle"><input type="checkbox" checked={plannerNotify.enabled} onChange={e=>setPlannerNotify(v=>({...v,enabled:e.target.checked}))}/> Ativar lembrete desta atividade</label>{plannerNotify.enabled&&<div className="notification-fields"><label>Frequência<select value={plannerNotify.mode} onChange={e=>setPlannerNotify(v=>({...v,mode:e.target.value}))}><option value="once">Uma vez</option><option value="daily">Todos os dias até a data</option><option value="weekly">Dias específicos da semana</option></select></label>{plannerNotify.mode==="once"?<label>Antecedência<select value={plannerNotify.offset_minutes} onChange={e=>setPlannerNotify(v=>({...v,offset_minutes:Number(e.target.value)}))}><option value="0">No horário da atividade</option><option value="30">30 minutos antes</option><option value="60">1 hora antes</option><option value="120">2 horas antes</option><option value="1440">1 dia antes</option><option value="2880">2 dias antes</option></select></label>:<><label>Horário do aviso<input type="time" value={plannerNotify.times[0]||"08:00"} onChange={e=>setPlannerNotify(v=>({...v,times:[e.target.value]}))}/></label>{plannerNotify.mode==="weekly"&&<div className="notification-days">{["D","S","T","Q","Q","S","S"].map((d,i)=><label key={i}><input type="checkbox" checked={plannerNotify.days.includes(i)} onChange={e=>setPlannerNotify(v=>({...v,days:e.target.checked?[...v.days,i]:v.days.filter(x=>x!==i)}))}/>{d}</label>)}</div>}</>}</div>}</div><button className="primary planner-wide" type="submit" disabled={plannerLoading}><Plus size={16}/>{plannerLoading?"Salvando…":"Adicionar ao calendário"}</button></form></section>
  </div>
  <div className="planner-list-heading"><div><span className="eyebrow">AGENDA DO DIA</span><h2>{plannerSelectedDay ? new Date(plannerSelectedDay+"T12:00:00").toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long"}) : "Todas as atividades"}</h2></div><button type="button" onClick={()=>setPlannerSelectedDay("")}>Ver todas</button></div>
  {plannerLoading&&!plannerItems.length?<div className="empty"><p>Carregando seu planejamento…</p></div>:<div className="planner-list">{(plannerSelectedDay?plannerDayItems:plannerVisibleItems).length===0?<div className="empty planner-empty"><div className="empty-icon"><CalendarCheck size={27}/></div><h3>Nenhuma atividade nesta data</h3><p>Cadastre uma prova, trabalho, prazo ou horário de estudo. Seus compromissos aparecerão aqui e no calendário.</p></div>:(plannerSelectedDay?plannerDayItems:plannerVisibleItems).map(item=><article className={item.completed?"planner-item completed":"planner-item"} key={item.id}><button className="planner-check" type="button" onClick={()=>togglePlannerItem(item)} aria-label="Marcar como concluída">{item.completed?<CheckCircle2/>:<Circle/>}</button><button className="planner-edit-button" type="button" title="Editar atividade" onClick={()=>editPlannerItem(item)}><Pencil size={15}/></button><button className="planner-archive-button" type="button" title="Arquivar planejamento" onClick={()=>archivePlannerItem(item)}><Archive size={15}/></button><div className="planner-date"><b>{new Date(item.due_date+"T12:00:00").getDate()}</b><span>{new Date(item.due_date+"T12:00:00").toLocaleDateString("pt-BR",{month:"short"})}</span></div><div className="planner-item-copy"><span className="planner-category">{item.category}</span><h3>{item.title}</h3>{item.description&&<p>{item.description}</p>}<small>{item.subject||"Planejamento geral"}{item.due_time?" · "+item.due_time.slice(0,5):""}</small></div><button className="planner-delete" type="button" onClick={()=>deletePlannerItem(item)} aria-label="Excluir atividade"><Trash2 size={16}/></button></article>)}</div>}
<PlannerDetails item={selectedPlannerItem} onClose={()=>setSelectedPlannerItem(null)} onToggle={toggleSelectedPlannerItem} onEdit={()=>editPlannerItem(selectedPlannerItem)}/>
</section> : active === "Notas" ? <section className="notes-home"><div className="notes-home-heading"><span className="eyebrow">ACOMPANHAMENTO ACADÊMICO · {activeSemester}</span><h1>Matérias</h1><p>Escolha uma matéria para consultar seus materiais, notas e frequência.</p></div><div className="notes-add-subject"><button type="button" className="notes-back-library" onClick={()=>setAdding(!adding)}><Plus size={16}/> Adicionar matéria</button>{adding&&<form className="subject-form" onSubmit={addSubject} style={{display:"flex",gap:6,marginTop:10}}><input autoFocus value={newSubject} onChange={e=>setNewSubject(e.target.value)} placeholder="Nome da matéria"/><button aria-label="Salvar matéria"><Plus size={15}/></button></form>}</div><div className="notes-intro"><div className="notes-intro-icon"><GraduationCap size={25}/></div><div><b>Seu desempenho, em um só lugar</b><span>A média mínima para aprovação é 5,0. As notas são salvas automaticamente.</span></div></div><div className="notes-subject-grid">{subjects.map((subject,index)=><div className="notes-subject-manage" key={subject}><button type="button" className="notes-subject-card" onClick={()=>setActive(subject)}><span className="notes-card-icon"><BookOpen size={19}/></span><span className="notes-card-copy"><small>DISCIPLINA {String(index+1).padStart(2,"0")}</small><b>{subject}</b><em>Abrir boletim e lançar notas</em></span><span className="notes-card-arrow"><ChevronRight size={18}/></span></button><button type="button" className="notes-subject-remove" title={"Remover matéria " + subject} aria-label={"Remover matéria " + subject} onClick={()=>deleteSubject(subject)}><Trash2 size={15}/></button></div>)}</div>{subjects.length===0&&<div className="empty"><h3>Nenhuma matéria cadastrada</h3><p>Adicione uma matéria para começar a acompanhar suas notas.</p></div>}<button className="notes-back-library" onClick={()=>setActive("Todas")}><FolderOpen size={16}/> Voltar à biblioteca de arquivos</button></section> : active !== "Todas" ? <section className={"discipline-page" + (attendanceData.closed && !subjectFullView ? " subject-summary-only" : "") + (attendanceData.closed && subjectFullView ? " subject-locked" : "")}>
      <div className="discipline-heading"><button className="back-link" onClick={() => setActive("Todas")}><FolderOpen size={16}/> Voltar à biblioteca</button><span className="eyebrow">DISCIPLINA · {activeSemester}</span><h1>{active}</h1><p>Organize suas avaliações e acompanhe seu desempenho nesta matéria.</p>{!attendanceData.closed&&<div className="teacher-name-editor">{teacherName&&<div className={"teacher-saved"+(teacherName.length>16?" teacher-saved-long":"")}><span><small>PROFESSOR(A)</small><strong style={{"--teacher-chars":teacherName.length}}>{teacherName}</strong></span></div>}</div>}</div>
      <div className="subject-closed-area">
        <label className="subject-closed-toggle"><input type="checkbox" checked={!!attendanceData.closed} onChange={toggleSubjectClosed}/> <span><b>Matéria encerrada</b><small>{attendanceData.closed ? "Encerrada: nada pode ser editado enquanto estiver marcada." : "Marque quando a matéria terminar."}</small></span></label>
      </div>
      {attendanceData.closed && !subjectFullView && <section className="subject-closed-summary">
        <span className="eyebrow">MATÉRIA ENCERRADA · {activeSemester}</span>
        <h2>{active}</h2>{teacherName&&<p className="subject-closed-teacher">Professor(a): <b style={{"--teacher-chars":teacherName.length}}>{teacherName}</b></p>}
        <div className="subject-closed-stats">
          <div><span>SITUAÇÃO</span><strong>{hasGrades ? (passed ? "Aprovado" : "Reprovado") : "Sem notas"}</strong></div>
          <div><span>MÉDIA FINAL</span><strong>{gradeCount ? gradeFinal.toFixed(2).replace(".", ",") : "—"}</strong></div>
          <div><span>PRESENÇAS</span><strong>{presenceCount}</strong></div>
          <div><span>FALTAS</span><strong>{absenceCount}</strong></div>
        </div>
        <button type="button" className="primary" onClick={()=>setSubjectFullView(true)}>Ver matéria completa</button>
      </section>}
            {error&&<div className="notice"><span>{error}</span><button onClick={()=>setError("")}><X size={16}/></button></div>}<div className="grade-summary"><div><span>NOTA FINAL</span><strong>{gradeCount ? gradeFinal.toFixed(2).replace(".", ",") : "—"}</strong><small>{gradeCalculation.method==="sum"?"Soma das notas":gradeCalculation.method==="divisor"?"Soma das notas ÷ "+gradeDivisor:"Soma das notas ÷ quantidade de notas"}</small></div><div><span>SITUAÇÃO</span><strong className={hasGrades ? passed ? "grade-status approved" : "grade-status failed" : "grade-status pending"}>{hasGrades ? passed ? "Aprovado" : "Reprovado" : "Aguardando"}</strong><small>{hasGrades ? passed ? "Você atingiu a média 5,0." : "Faltam " + (passingGrade-gradeFinal).toFixed(2).replace(".", ",") + " pontos para a média." : "Insira suas notas para calcular."}</small></div><div><span>AVALIAÇÕES LANÇADAS</span><strong>{gradeCount}<small> / {gradeData.columns.length}</small></strong><small>Notas preenchidas</small></div></div>
      <section className="attendance-panel glass-surface">
        <div className="attendance-heading"><div><span className="eyebrow">CONTROLE DE FREQUÊNCIA</span><h2>Presenças e faltas</h2><p>Configure os dias de aula e quantas aulas contam por dia. O sistema soma as faltas automaticamente.</p></div><button type="button" className="attendance-settings-toggle" onClick={()=>{setConfigSubjectName(active);setTeacherDraft(teacherName);setAttendanceUnits(String(attendanceConfig.unitsPerDay));setAttendanceMax(String(attendanceConfig.maxAbsences));setScheduleDraft(attendanceConfig.schedule.map((slot,index)=>({...slot,id:slot.id||crypto.randomUUID()})));setRoomDraft(String(attendanceData.config?.room||""));setAttendanceSettingsOpen(true);}}><Pencil size={15}/> Configurar matéria</button></div>
        <div className="attendance-stats">
          <div><span>FALTAS ACUMULADAS</span><strong>{absenceCount}</strong><small>de {attendanceConfig.maxAbsences} permitidas</small></div>
          <div><span>PRESENÇAS REGISTRADAS</span><strong>{presenceCount}</strong><small>Aulas com presença</small></div>
          <div><span>FALTAS RESTANTES</span><strong>{attendanceRemaining}</strong><small>Antes da reprovação</small></div>
          <div><span>SITUAÇÃO</span><strong className={attendanceFailed?"attendance-failed":"attendance-ok"}>{attendanceFailed?"Reprovado":"Dentro do limite"}</strong><small>{attendanceFailed?"Limite de faltas atingido":"Você pode ter mais "+attendanceRemaining+" falta(s)"}</small></div>
        </div>
        <button type="button" className="attendance-expand-button" onClick={()=>setAttendanceExpanded(v=>!v)}>{attendanceExpanded?"Ocultar frequência":"Ver frequência"} <ChevronRight size={19}/></button>
        {attendanceExpanded&&<div className="attendance-details">
        
        <form className="attendance-entry" onSubmit={addAttendanceRecord}>
          <label>Data da aula<input type="date" value={attendanceDate} onChange={e=>setAttendanceDate(e.target.value)} required/></label>
          <label>Registro<select value={attendanceStatus} onChange={e=>setAttendanceStatus(e.target.value)}><option>Presente</option><option>Falta</option><option>Não registrada</option></select></label>
          <label>Quantidade de aulas<input type="number" min="1" max={attendanceConfig.unitsPerDay} value={attendanceRecordUnits} onChange={e=>setAttendanceRecordUnits(e.target.value)}/></label>
          <label className="attendance-note">Observação (opcional)<input value={attendanceNote} onChange={e=>setAttendanceNote(e.target.value)} placeholder="Ex.: atestado, reposição..."/></label>
          <button className="primary" type="submit" disabled={attendanceSaving}><Check size={15}/> {attendanceEditingDate ? "Salvar alterações" : "Registrar"}</button>{attendanceEditingDate&&<button className="secondary" type="button" onClick={cancelAttendanceEdit}>Cancelar edição</button>}
        </form>
        <div className="attendance-records"><div className="attendance-records-title"><b>Histórico de frequência</b><div className="attendance-history-controls"><span>{attendanceData.records.length} registro(s)</span><label>Filtrar <select aria-label="Filtrar frequência" value={attendanceFilter} onChange={e=>setAttendanceFilter(e.target.value)}><option value="Todas">Todas</option><option value="Falta">Faltas</option><option value="Presente">Presenças</option><option value="Não registrada">Não registradas</option></select></label></div></div>
          {attendanceData.records.length===0?<p className="attendance-empty">Nenhuma presença ou falta registrada nesta matéria.</p>:attendanceData.records.filter(record=>attendanceFilter==="Todas"||record.status===attendanceFilter).length===0?<p className="attendance-empty">Nenhum registro encontrado neste filtro.</p>:attendanceData.records.filter(record=>attendanceFilter==="Todas"||record.status===attendanceFilter).slice().reverse().map(record=><div className="attendance-record" key={record.date}><span className={record.status==="Falta"?"attendance-dot absent":record.status==="Presente"?"attendance-dot present":"attendance-dot unregistered"}></span><b>{new Date(record.date+"T12:00:00").toLocaleDateString("pt-BR",{day:"2-digit",month:"short",year:"numeric"})}</b><span>{record.status} · {record.units} aula(s)</span>{record.note&&<small>{record.note}</small>}<button type="button" onClick={()=>editAttendanceRecord(record)} aria-label="Editar registro" title="Editar registro"><Pencil size={14}/></button><button type="button" onClick={()=>removeAttendanceRecord(record.date)} aria-label="Excluir registro"><Trash2 size={14}/></button></div>)}
        </div>
        </div>}
      </section>
      <section className="grade-panel"><div className="grade-panel-title"><div><span className="eyebrow">ACOMPANHAMENTO ACADÊMICO</span><h2>Boletim de avaliações — {active}</h2><p>Professor(a): {teacherName||"Não informado"} · {activeSemester}. Adicione provas, trabalhos e outras atividades. O cálculo é atualizado automaticamente.</p></div><div className="grade-panel-actions"><span className="grade-semester">{activeSemester}</span><button type="button" className="secondary grade-pdf-button" onClick={()=>downloadSubjectGrades({semester:activeSemester,subject:active,teacher:teacherName,columns:gradeData.columns,finalGrade:gradeFinal})}><Download size={15}/> Gerar PDF</button></div></div>
      <form className="activity-form" onSubmit={addActivity}><label>Nome da avaliação<input value={activityName} onChange={e=>setActivityName(e.target.value)} placeholder="Ex.: Prova 1, Trabalho em grupo..." required/></label><label>Tipo de avaliação<select value={activityType} onChange={e=>setActivityType(e.target.value)}><option>Prova</option><option>Trabalho</option><option>Seminário</option><option>Atividade</option><option>Participação</option><option>Projeto</option><option>Outra</option></select></label><label>Quanto vale<input type="number" min="0.01" step="0.01" value={activityMaxScore} onChange={e=>setActivityMaxScore(e.target.value)} required/></label><button className="primary" type="submit"><Plus size={16}/> Adicionar avaliação</button></form>
      {gradeLoading ? <div className="grade-empty">Carregando suas notas…</div> : gradeData.columns.length === 0 ? <div className="grade-empty"><div className="empty-icon"><Layers3 size={25}/></div><b>Sua tabela ainda está vazia</b><p>Adicione a primeira avaliação para começar a acompanhar sua nota.</p></div> : <div className="grade-table-wrap"><table className="grade-table"><thead><tr><th>AVALIAÇÃO</th><th>TIPO</th><th>VALOR</th><th>NOTA</th><th>FALTA</th><th></th></tr></thead><tbody>{gradeData.columns.map(c=>{const max=Number(c.maxScore)||0;const score=c.score!==""&&Number.isFinite(Number(c.score))?Number(c.score):null;const missing=max>0&&score!==null?Math.max(0,max-score):max;return <tr key={c.id}><td className="grade-activity-name">{c.name}</td><td><span className="activity-type">{c.type}</span></td><td>{max?max.toLocaleString("pt-BR"):"—"}</td><td><input className="grade-input" type="number" min="0" max={max||undefined} step="0.01" placeholder="—" value={c.score} onChange={e=>setGradeData(prev=>({...prev,columns:prev.columns.map(item=>item.id===c.id?{...item,score:e.target.value}:item)}))} onBlur={e=>changeActivityScore(c.id,e.target.value)}/></td><td>{score===null?"Aguardando":missing===0?<span className="grade-complete">Completa</span>:missing.toLocaleString("pt-BR",{maximumFractionDigits:2})}</td><td><div className="grade-row-actions"><button className="grade-remove" type="button" title="Editar avaliação" onClick={()=>editActivity(c)}><Pencil size={14}/></button><button className="grade-remove" type="button" title="Excluir avaliação" onClick={()=>removeActivity(c.id)}><Trash2 size={15}/></button></div></td></tr>})}</tbody><tfoot><tr><td colSpan="2">NOTA FINAL</td><td className="grade-final-cell">{gradeFinal.toFixed(2).replace(".", ",")}</td><td></td></tr></tfoot></table></div>}
      <div className="grade-rule"><Check size={16}/><span><b>Critério de aprovação:</b> a nota final segue a forma de cálculo escolhida acima para esta matéria. A média mínima para aprovação é <b>5,0</b>. Com notas lançadas, a situação é atualizada automaticamente.</span></div></section>
      {plannerVisibleItems.filter(item=>item.subject===active).length>0&&<section className="subject-planner-panel"><div className="section-title"><div><span className="eyebrow">VINCULADO AO PLANEJAMENTO GERAL</span><h2>Atividades desta matéria</h2><p>Os compromissos cadastrados no calendário para {active}.</p></div></div><div className="planner-list">{plannerVisibleItems.filter(item=>item.subject===active).map(item=><article className={item.completed?"planner-item completed":"planner-item"} key={item.id}><button className="planner-check" type="button" onClick={()=>togglePlannerItem(item)} aria-label={item.completed?"Reabrir atividade":"Marcar como concluída"}>{item.completed?<CheckCircle2/>:<Circle/>}</button><button className="planner-edit-button" type="button" title="Editar atividade" onClick={()=>editPlannerItem(item)}><Pencil size={15}/></button><button className="planner-archive-button" type="button" title="Arquivar planejamento" onClick={()=>archivePlannerItem(item)}><Archive size={15}/></button><div className="planner-date"><b>{new Date(item.due_date+"T12:00:00").getDate()}</b><span>{new Date(item.due_date+"T12:00:00").toLocaleDateString("pt-BR",{month:"short"})}</span></div><div className="planner-item-copy"><span className="planner-category">{item.category}</span><h3>{item.title}</h3>{item.description&&<p>{item.description}</p>}<small>{formatPlannerDate(item.due_date)}{item.due_time?" · "+item.due_time.slice(0,5):""}</small></div></article>)}</div></section>}
      <section className="discipline-files"><div><h2>Materiais desta disciplina</h2><p>{visible.length} {visible.length===1?"arquivo":"arquivos"} armazenados neste semestre</p></div><label className="upload-btn"><Upload size={16}/>{uploading?"Enviando…":"Adicionar material"}<input type="file" accept="*/*" multiple onChange={addFiles} hidden disabled={uploading}/></label></section>
      {visible.length ? <div className="file-grid">{visible.map(d=><article className="file-card" key={d.id}><div className="file-top"><div className="file-icon">{fileIcon(d)}</div><div className="file-tools"><button className="icon-btn rename" title="Renomear arquivo" onClick={()=>renameDoc(d)}><Pencil size={15}/></button><button className="icon-btn delete" title="Excluir arquivo" onClick={()=>removeDoc(d)}><Trash2 size={16}/></button></div></div><h3>{d.title}</h3><p className="filename">{d.name}</p><div className="file-actions"><button className="secondary" onClick={()=>getUrl(d)}><ExternalLink size={15}/> Abrir</button><button className="secondary square" onClick={()=>downloadDoc(d)}><Download size={16}/></button></div></article>)}</div> : <div className="empty"><p>Nenhum material foi adicionado a esta disciplina ainda.</p></div>}
    </section> : <><header><div><span className="eyebrow">BIBLIOTECA PESSOAL</span><h1>{active==="Todas"?"Meus trabalhos":active}</h1><p>Um lugar para guardar tudo o que você aprende.</p></div><label className="upload-btn"><Upload size={17}/>{uploading?"Enviando…":"Adicionar arquivo"}<input type="file" accept="*/*" multiple onChange={addFiles} hidden disabled={uploading}/></label></header>{error&&<div className="notice"><span>{error}</span><button onClick={()=>setError("")}><X size={16}/></button></div>}<section className="toolbar"><div className="search"><Search size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar trabalho, arquivo ou matéria..."/></div><span className="count">{visible.length} {visible.length===1?"arquivo":"arquivos"}</span></section><div className="section-title"><div><h2>Arquivos recentes</h2><p>Os últimos materiais adicionados à sua biblioteca.</p></div><span className="recent"><Clock3 size={15}/> Atualizados recentemente</span></div>{visible.length===0?<div className="empty"><div className="empty-icon"><FolderOpen size={28}/></div><h3>{query?"Nenhum resultado encontrado":"Sua biblioteca começa aqui"}</h3><p>{query?"Tente buscar com outro termo.":"Adicione um arquivo da aula para ele aparecer aqui."}</p><label className="secondary upload-inline"><Plus size={16}/> Adicionar primeiro arquivo<input type="file" accept="*/*" multiple hidden onChange={addFiles}/></label></div>:<div className="file-grid">{visible.map(d=><article className="file-card" key={d.id}><div className="file-top"><div className="file-icon">{fileIcon(d)}</div><div className="file-tools"><button className="icon-btn rename" title="Renomear arquivo" aria-label={"Renomear " + d.name} onClick={()=>renameDoc(d)}><Pencil size={15}/></button><button className="icon-btn delete" title="Excluir arquivo" aria-label={"Excluir " + d.name} onClick={()=>removeDoc(d)}><Trash2 size={16}/></button></div></div><h3 title={d.title}>{d.title}</h3><p className="filename">{d.name}</p><div className="file-meta"><span>{d.subject}</span><span>{d.semester} · {fmt(d.size)}</span></div><div className="file-actions"><button className="secondary" onClick={()=>getUrl(d)}><ExternalLink size={15}/> Abrir</button><button className="secondary square" title="Baixar" onClick={()=>downloadDoc(d)}><Download size={16}/></button></div></article>)}</div>}<footer>Estudo Hall <span>·</span> Feito para acompanhar sua jornada acadêmica.</footer></> }</main>{courseSetupRequired&&<div className="course-setup-backdrop"><section className="course-setup-card"><span className="auth-brand-icon"><GraduationCap size={24}/></span><span className="eyebrow">SÓ MAIS UMA ETAPA</span><h2>Qual curso você faz?</h2><p>Conte pra gente seu curso para personalizar seu espaço acadêmico. Essa informação será solicitada apenas uma vez.</p><form onSubmit={saveFirstCourse}><label htmlFor="first-course">Seu curso<input id="first-course" autoFocus value={course} onChange={e=>setCourse(e.target.value)} placeholder="Ex.: Publicidade e Propaganda" required/></label><button className="primary full" type="submit" disabled={courseSaving}>{courseSaving?"Salvando…":"Continuar"}</button></form>{error&&<p className="error">{error}</p>}</section></div>}{editingSemester&&<div className="subject-config-overlay" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setEditingSemester("");}}>
      <form className="semester-modal" onSubmit={async e=>{await configureSemester(e);setEditingSemester("");}}>
        <span className="eyebrow">SEMESTRE</span><h2>Editar semestre {editingSemester}</h2>
        <p>Altere a data em que o semestre começa e termina.</p>
        <label>Começa em<input type="date" value={semesterFormStart} onChange={e=>setSemesterFormStart(e.target.value)} required/></label>
        <label>Termina em<input type="date" value={semesterFormEnd} onChange={e=>setSemesterFormEnd(e.target.value)} required/></label>
        <div className="semester-modal-actions"><button type="button" className="secondary" onClick={()=>setEditingSemester("")}>Cancelar</button><button className="primary" type="submit"><Check size={15}/> Salvar alterações</button></div>
      </form>
    </div>}
    {addingSemester&&<div className="subject-config-overlay" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setAddingSemester(false);}}>
      <form className="semester-modal" onSubmit={addSemester}>
        <span className="eyebrow">SEMESTRE</span><h2>Novo semestre</h2>
        <p>Crie o semestre já com a data em que ele começa e termina. O site abre direto no semestre atual.</p>
        <label>Nome do semestre<input autoFocus value={newSemester} onChange={e=>setNewSemester(e.target.value)} placeholder="Ex.: 2027.1" required/></label>
        <label>Começa em<input type="date" value={semesterFormStart} onChange={e=>setSemesterFormStart(e.target.value)} required/></label>
        <label>Termina em<input type="date" value={semesterFormEnd} onChange={e=>setSemesterFormEnd(e.target.value)} required/></label>
        <div className="semester-modal-actions"><button type="button" className="secondary" onClick={()=>setAddingSemester(false)}>Cancelar</button><button className="primary" type="submit"><Check size={15}/> Criar semestre</button></div>
      </form>
    </div>}
    <GlassNav active={active} subjects={subjects} onNavigate={setActive}/>{subjectConfigModal}{notice&&<div className="toast-success" role="status" aria-live="polite"><span className="toast-success-dot"></span>{notice}</div>}{editModal}</div>;
}
createRoot(document.getElementById("root")).render(<App/>);