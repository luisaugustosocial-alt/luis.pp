import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

const BLUE = [23, 70, 184];
const DARK = [16, 35, 74];
const INK = [18, 24, 36];
const dateLabel = value => value ? new Date(value + "T12:00:00").toLocaleDateString("pt-BR") : "—";

function makeDoc(title, subtitle) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  doc.setFillColor(...BLUE); doc.rect(0, 0, 210, 8, "F");
  doc.setFont("helvetica", "bold"); doc.setFontSize(19); doc.setTextColor(...DARK);
  doc.text(title, 16, 23);
  doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(65, 75, 95);
  doc.text(subtitle, 16, 30);
  doc.setDrawColor(...BLUE); doc.setLineWidth(.6); doc.line(16, 35, 194, 35);
  return doc;
}
function table(doc, head, body, opts = {}) {
  autoTable(doc, {
    head, body, theme: "grid", margin: { left: 16, right: 16, top: 42, bottom: 18 },
    styles: { font: "helvetica", fontSize: 8.5, textColor: INK, cellPadding: 3, lineColor: [205, 215, 232], lineWidth: .2, overflow: "linebreak", valign: "middle" },
    headStyles: { fillColor: BLUE, textColor: [255, 255, 255], fontStyle: "bold" },
    alternateRowStyles: { fillColor: [242, 246, 255] }, ...opts
  });
}

function savePdf(doc, filename) {
  const blob = doc.output("blob");
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Fallback: se o download nao disparar (PWA/mobile), abre o PDF em nova aba.
  setTimeout(() => {
    if (document.visibilityState === "visible" && window.matchMedia("(display-mode: standalone)").matches) {
      window.open(url, "_blank", "noopener");
    }
  }, 800);
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function finish(doc, filename) {
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i); doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(80, 88, 102);
    doc.text("Luis.pp · Espaço acadêmico", 16, 287);
    doc.text("Página " + i + " de " + pages, 194, 287, { align: "right" });
  }
  savePdf(doc, filename);
}
export function downloadAcademicReport({ semester, subjects, subjectDetails = [], docs, plannerItems, notices }) {
  const pending = plannerItems.filter(x => !x.completed && !(x.notification_config || {}).__app_archived);
  const completed = plannerItems.filter(x => x.completed);
  const doc = makeDoc("Relatório acadêmico", "Semestre " + semester + " · Resumo dos registros do Luis.pp");
  let y = 43;
  const section = (title, headers, rows) => {
    if (y > 245) { doc.addPage(); y = 20; }
    doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.setTextColor(...DARK); doc.text(title, 16, y); y += 5;
    autoTable(doc, { startY: y, head: [headers], body: rows.length ? rows : [["Nenhum registro", ...headers.slice(1).map(() => "")]], theme: "grid", margin: { left: 16, right: 16, bottom: 18 }, styles: { font: "helvetica", fontSize: 8, textColor: INK, cellPadding: 3, lineColor: [205,215,232], lineWidth: .2, overflow: "linebreak" }, headStyles: { fillColor: BLUE, textColor: [255,255,255], fontStyle: "bold" }, alternateRowStyles: { fillColor: [242,246,255] } });
    y = doc.lastAutoTable.finalY + 9;
  };
  section("Resumo", ["Indicador", "Quantidade"], [["Matérias", subjects.length], ["Arquivos", docs.filter(x => x.semester === semester).length], ["Atividades pendentes", pending.length], ["Atividades concluídas", completed.length], ["Registros no mural", notices.length]]);
  const subjectRows = subjects.map(name => { const d = subjectDetails.find(x => x.name === name); const grades = d?.grade_data?.columns || []; const entered = grades.filter(x => x.score !== "" && x.score != null).length; const absences = (d?.attendance_data?.records || []).filter(x => x.status === "Falta").reduce((n,x) => n + Math.max(1, Number(x.units) || 1), 0); return [name, d?.teacher_name || "—", entered + "/" + grades.length, String(absences)]; });
  section("Matérias cadastradas", ["Matéria", "Professor(a)", "Notas lançadas", "Faltas"], subjectRows);
  section("Atividades pendentes", ["Atividade", "Data", "Matéria", "Categoria"], pending.slice().sort((a,b) => (a.due_date || "").localeCompare(b.due_date || "")).map(x => [x.title, dateLabel(x.due_date), x.subject || "Geral", x.category]));
  section("Arquivos da biblioteca", ["Arquivo", "Matéria"], docs.filter(x => x.semester === semester).map(x => [x.name, x.subject || "Geral"]));
  section("Mural acadêmico", ["Registro", "Tipo", "Matéria"], notices.map(x => [x.title, x.kind, x.subject || "Geral"]));
  finish(doc, "relatorio-luis-pp-" + semester + ".pdf");
}
export function downloadTranscript({ semester, subjects, subjectDetails }) {
  const doc = makeDoc("Boletim do semestre", "Luís Augusto · Semestre " + semester + " · Notas e situação acadêmica");
  let y = 43;
  subjects.forEach(name => {
    const detail = subjectDetails.find(x => x.name === name);
    const cols = detail?.grade_data?.columns || [];
    const entered = cols.filter(c => c.score !== "" && c.score != null && Number.isFinite(Number(c.score)));
    const total = entered.reduce((sum,c) => sum + Number(c.score), 0);
    const calculation = detail?.grade_data?.calculation || { method: "divisor", divisor: 2 };
    const average = calculation.method === "sum" ? total : calculation.method === "divisor" ? total / Math.max(0.01, Number(calculation.divisor) || 2) : (entered.length ? total / entered.length : 0);
    if (y > 245) { doc.addPage(); y = 20; }
    doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.setTextColor(...DARK); doc.text(name, 16, y); y += 6;
    if (detail?.teacher_name) { doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(...INK); doc.text("Professor(a): " + detail.teacher_name, 16, y); y += 5; }
    autoTable(doc, { startY: y, head: [["Avaliação", "Tipo", "Valor", "Nota"]], body: cols.map(c => [c.name, c.type, Number(c.maxScore || 0).toLocaleString("pt-BR"), c.score === "" || c.score == null ? "—" : Number(c.score).toLocaleString("pt-BR")]), theme: "grid", margin: { left: 16, right: 16, bottom: 18 }, styles: { font: "helvetica", fontSize: 8.5, textColor: INK, cellPadding: 3, lineColor: [205,215,232], lineWidth: .2 }, headStyles: { fillColor: BLUE, textColor: [255,255,255], fontStyle: "bold" }, alternateRowStyles: { fillColor: [242,246,255] } });
    y = doc.lastAutoTable.finalY + 6;
    doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(...DARK);
    doc.text("Nota final: " + (entered.length ? average.toFixed(2).replace(".", ",") : "—") + " · Situação: " + (entered.length ? (average >= 5 ? "Aprovado" : "Abaixo da média") : "Aguardando notas"), 16, y); y += 12;
  });
  if (!subjects.length) { doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.text("Não há matérias cadastradas neste semestre.", 16, y); }
  finish(doc, "boletim-geral-luis-pp-" + semester + ".pdf");
}
export function downloadTimetable({ semester, timetable, days }) {
  const sorted=days.map(day=>({day,items:timetable.filter(x=>x.day===day&&x.subject).sort((a,b)=>(a.start||"").localeCompare(b.start||""))}));
  const subjects=[...new Map(timetable.filter(x=>x.subject).map(x=>[x.subject,{name:x.subject,teacher:x.teacher||"Não informado",room:x.room||""}])).values()];
  const count=Math.max(1,...sorted.map(x=>x.items.length));
  const body=Array.from({length:count},(_,i)=>[(i+1)+"ª aula",...sorted.map(col=>{const item=col.items[i];return item?item.subject+"\n"+item.start+" – "+item.end+"\nProfessor(a): "+(item.teacher||"Não informado")+(item.room?"\n"+item.room:""):"—";})]);
  const doc=new jsPDF({orientation:"landscape",unit:"mm",format:"a3"});
  const pageW=doc.internal.pageSize.getWidth();
  doc.setFillColor(...BLUE);doc.rect(0,0,pageW,8,"F");
  doc.setFont("helvetica","bold");doc.setFontSize(20);doc.setTextColor(...DARK);doc.text("Meu horário",16,23);
  doc.setFont("helvetica","normal");doc.setFontSize(11);doc.setTextColor(65,75,95);doc.text("Quadro semanal de aulas · Semestre "+semester,16,31);
  doc.setDrawColor(...BLUE);doc.setLineWidth(.6);doc.line(16,36,pageW-16,36);
  autoTable(doc,{startY:43,head:[["Aula",...days]],body,theme:"grid",margin:{left:12,right:12,bottom:18},styles:{font:"helvetica",fontSize:9,textColor:INK,cellPadding:4,lineColor:[200,210,230],lineWidth:.25,overflow:"linebreak",valign:"middle",halign:"center"},headStyles:{fillColor:BLUE,textColor:[255,255,255],fontStyle:"bold",halign:"center"},columnStyles:{0:{fillColor:[232,239,255],fontStyle:"bold",cellWidth:22}},alternateRowStyles:{fillColor:[247,249,255]}});
  let y=doc.lastAutoTable.finalY+12;
  if(y>doc.internal.pageSize.getHeight()-55){doc.addPage();y=20;}
  doc.setFont("helvetica","bold");doc.setFontSize(13);doc.setTextColor(...DARK);doc.text("Matérias e professores",16,y);
  autoTable(doc,{startY:y+5,head:[["Matéria","Professor(a)","Sala / laboratório"]],body:subjects.map(x=>[x.name,x.teacher,x.room]),theme:"grid",margin:{left:16,right:16,bottom:18},styles:{font:"helvetica",fontSize:10,textColor:INK,cellPadding:3,lineColor:[205,215,232],lineWidth:.2},headStyles:{fillColor:BLUE,textColor:[255,255,255],fontStyle:"bold"}});
  const pages=doc.getNumberOfPages();
  for(let i=1;i<=pages;i++){doc.setPage(i);doc.setFont("helvetica","normal");doc.setFontSize(8);doc.setTextColor(80,88,102);doc.text("Luis.pp · Espaço acadêmico",16,doc.internal.pageSize.getHeight()-7);doc.text("Página "+i+" de "+pages,pageW-16,doc.internal.pageSize.getHeight()-7,{align:"right"});}
  savePdf(doc,"meu-horario-luis-pp-"+semester+".pdf");
}

export function downloadSubjectGrades({ semester, subject, teacher, columns, finalGrade }) {
  const doc = makeDoc("Boletim da matéria", subject + " · Semestre " + semester);
  doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(...INK);
  doc.text("Professor(a): " + (teacher || "Não informado"), 16, 42);
  autoTable(doc, { startY: 49, head: [["Avaliação", "Tipo", "Valor", "Nota", "Pontos restantes"]], body: columns.map(c => { const max = Number(c.maxScore) || 0; const score = c.score !== "" && Number.isFinite(Number(c.score)) ? Number(c.score) : null; return [c.name, c.type, max ? max.toLocaleString("pt-BR") : "—", score === null ? "Aguardando" : score.toLocaleString("pt-BR"), score === null ? "Aguardando" : Math.max(0, max - score).toLocaleString("pt-BR")]; }), theme: "grid", margin: { left: 16, right: 16, bottom: 18 }, styles: { font: "helvetica", fontSize: 8.5, textColor: INK, cellPadding: 3, lineColor: [205,215,232], lineWidth: .2 }, headStyles: { fillColor: BLUE, textColor: [255,255,255], fontStyle: "bold" }, alternateRowStyles: { fillColor: [242,246,255] } });
  const y = doc.lastAutoTable.finalY + 10;
  doc.setFillColor(232,239,255); doc.setDrawColor(...BLUE); doc.roundedRect(16, y, 178, 19, 2, 2, "FD");
  doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.setTextColor(...DARK);
  doc.text("NOTA FINAL", 22, y + 8); doc.setFontSize(14); doc.text(Number(finalGrade).toFixed(2).replace(".", ","), 188, y + 12, { align: "right" });
  doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.text("Média mínima para aprovação: 5,0", 16, y + 27);
  finish(doc, "boletim-" + subject.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + semester + ".pdf");
}

export function downloadCompleteTranscript({ semestersData }) {
  const doc = makeDoc("Boletim completo", "Luís Augusto · Todos os semestres · Notas registradas no Luis.pp");
  let y = 43;
  const fmt = v => Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  semestersData.forEach(({ semester, subjects }) => {
    if (y > 255) { doc.addPage(); y = 20; }
    doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.setTextColor(...DARK);
    doc.text("Semestre " + semester, 16, y); y += 4;
    const body = subjects.length ? subjects.map(detail => {
      const cols = detail?.grade_data?.columns || [];
      const entered = cols.filter(c => c.score !== "" && c.score != null && Number.isFinite(Number(c.score)));
      const total = entered.reduce((sum, c) => sum + Number(c.score), 0);
      const calculation = detail?.grade_data?.calculation || { method: "divisor", divisor: 2 };
      const average = calculation.method === "sum" ? total : calculation.method === "divisor" ? total / Math.max(0.01, Number(calculation.divisor) || 2) : (entered.length ? total / entered.length : 0);
      const grades = cols.length ? cols.map(c => c.name + ": " + (c.score === "" || c.score == null ? "—" : Number(c.score).toLocaleString("pt-BR"))).join(" · ") : "Sem avaliações cadastradas";
      return [detail.name, detail.teacher_name || "—", grades, entered.length ? fmt(average) : "—", entered.length ? (average >= 5 ? "Aprovado" : "Abaixo da média") : "Pendente"];
    }) : [["Nenhuma matéria cadastrada", "—", "—", "—", "Pendente"]];
    autoTable(doc, { startY: y, head: [["Matéria", "Professor(a)", "Avaliações e notas", "Nota final", "Situação"]], body, theme: "grid", margin: { left: 14, right: 14, bottom: 16 }, styles: { font: "helvetica", fontSize: 7.8, textColor: INK, cellPadding: 1.8, lineColor: [205,215,232], lineWidth: .2, overflow: "linebreak", valign: "middle" }, headStyles: { fillColor: BLUE, textColor: [255,255,255], fontStyle: "bold" }, alternateRowStyles: { fillColor: [242,246,255] }, columnStyles: { 0: { cellWidth: 42 }, 1: { cellWidth: 32 }, 3: { cellWidth: 20, halign: "center" }, 4: { cellWidth: 26, halign: "center" } } });
    y = doc.lastAutoTable.finalY + 9;
  });
  finish(doc, "boletim-completo-luis-pp.pdf");
}
