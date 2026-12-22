import React, { useEffect, useRef, useState } from "react";
import { BookOpen, CalendarCheck, Clock3, FileText, GraduationCap, Search, StickyNote, ArrowRight, Printer, HelpCircle, Save, Plus, X, Pencil, Download } from "lucide-react";
const downloadAcademicReport = async (...args) => (await import("./pdfReports")).downloadAcademicReport(...args);
const downloadTranscript = async (...args) => (await import("./pdfReports")).downloadTranscript(...args);
const downloadTimetable = async (...args) => (await import("./pdfReports")).downloadTimetable(...args);
const downloadElementAsImage = async (...args) => (await import("./imageExports")).downloadElementAsImage(...args);

const dateKey = (date=new Date()) => [date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");
const dateLabel = value => value ? new Date(value+"T12:00:00").toLocaleDateString("pt-BR",{day:"2-digit",month:"short"}) : "";

export function AcademicHome({semester,subjects,docs,plannerItems,notices,onNavigate,onOpenPlanner}) {
  const today=dateKey();
  const active=plannerItems.filter(x=>!(x.notification_config||{}).__app_archived);
  const pending=active.filter(x=>!x.completed);
  const upcoming=pending.filter(x=>x.due_date>=today).sort((a,b)=>(a.due_date+(a.due_time||"")).localeCompare(b.due_date+(b.due_time||""))).slice(0,5);
  const late=pending.filter(x=>x.due_date<today);
  const recent=notices.slice().sort((a,b)=>(b.updated_at||b.created_at||"").localeCompare(a.updated_at||a.created_at||"")).slice(0,3);
  const tiles=[
    {label:"Matérias",value:subjects.length,icon:<GraduationCap/>,action:()=>onNavigate("Notas")},
    {label:"Arquivos",value:docs.filter(x=>x.semester===semester).length,icon:<FileText/>,action:()=>onNavigate("Todas")},
    {label:"Pendências",value:pending.length,icon:<Clock3/>,action:()=>onNavigate("Planejamento")},
    {label:"Avisos no mural",value:notices.length,icon:<StickyNote/>,action:()=>onNavigate("Mural")},
    {label:"Meu horário",value:"Abrir",icon:<Clock3/>,action:()=>onNavigate("Horário")}
  ];
  return <section className="academic-home">
    <div className="planner-heading"><span className="eyebrow">SEU ESPAÇO ACADÊMICO · {semester}</span><h1>Visão geral</h1><p>Um resumo do que está acontecendo na sua vida acadêmica.</p></div>
    <div className="home-stat-grid">{tiles.map(t=><button type="button" className="home-stat-card" key={t.label} onClick={t.action}><span>{t.icon}</span><b>{t.value}</b><small>{t.label}</small><ArrowRight size={15}/></button>)}</div>
    <div className="home-columns">
      <section className="panel home-panel"><div className="home-panel-heading"><div><span className="eyebrow">ACOMPANHAMENTO</span><h2>Próximos compromissos</h2></div><button type="button" onClick={()=>onNavigate("Planejamento")}>Abrir calendário <ArrowRight size={14}/></button></div>
        {late.length>0&&<div className="home-alert">{late.length} atividade(s) pendente(s) com data anterior a hoje. <button type="button" onClick={()=>onNavigate("Planejamento")}>Ver pendências</button></div>}
        {upcoming.length===0?<p className="home-empty">Nenhum compromisso futuro cadastrado. Seu calendário está livre por enquanto.</p>:<div className="home-upcoming-list">{upcoming.map(item=><button type="button" key={item.id} className="home-upcoming-item" onClick={()=>onOpenPlanner(item)}><span className="home-date-chip">{dateLabel(item.due_date)}</span><span className="home-upcoming-copy"><b>{item.title}</b><small>{item.category} · {item.subject||"Geral"}{item.due_time?" · "+item.due_time.slice(0,5):""}</small></span><ArrowRight size={15}/></button>)}</div>}
      </section>
      <section className="panel home-panel"><div className="home-panel-heading"><div><span className="eyebrow">CENTRAL DE AVISOS</span><h2>Últimos registros</h2></div><button type="button" onClick={()=>onNavigate("Mural")}>Abrir mural <ArrowRight size={14}/></button></div>
        {recent.length===0?<p className="home-empty">Seu mural ainda não tem avisos ou anotações.</p>:<div className="home-notice-list">{recent.map(item=><button type="button" key={item.id} onClick={()=>onNavigate("Mural")}><span className={"home-notice-dot "+(item.kind==="Aviso urgente"?"urgent":"")}></span><span><b>{item.title}</b><small>{item.kind} · {item.subject||"Geral"}{item.due_date?" · "+dateLabel(item.due_date):""}</small></span><ArrowRight size={15}/></button>)}</div>}
      </section>
    </div>
    <section className="home-quick-links"><button onClick={()=>onNavigate("Notas")}><GraduationCap/><span><b>Matérias</b><small>Acesse suas disciplinas, notas e frequência</small></span><ArrowRight/></button><button onClick={()=>onNavigate("Planejamento")}><CalendarCheck/><span><b>Calendário acadêmico</b><small>Organize provas e prazos</small></span><ArrowRight/></button><button onClick={()=>onNavigate("Guia")}><HelpCircle/><span><b>Guia do Luis.pp</b><small>Veja como usar cada área</small></span><ArrowRight/></button></section>
  </section>;
}

export function GlobalSearchResults({query,semester,docs,subjects,subjectDetails=[],plannerItems,notices,onNavigate,onOpenPlanner,onOpenDocument}) {
  const q=query.trim().toLocaleLowerCase("pt-BR");
  const matches=[];
  if(q.length>=2){
    docs.filter(d=>[d.title,d.name,d.subject,d.description,d.semester].join(" ").toLocaleLowerCase("pt-BR").includes(q)).forEach(d=>matches.push({kind:"Arquivo",title:d.name,detail:(d.subject||"Biblioteca")+" · "+(d.semester||"Semestre não informado"),action:()=>onOpenDocument(d)}));
    subjects.filter(s=>(s+" "+(subjectDetails.find(x=>x.name===s)?.teacher_name||"")).toLocaleLowerCase("pt-BR").includes(q)).forEach(s=>matches.push({kind:"Matéria",title:s,detail:subjectDetails.find(x=>x.name===s)?.teacher_name||"Disciplina do semestre",action:()=>onNavigate(s)}));
    plannerItems.filter(x=>[x.title,x.category,x.subject,x.description].join(" ").toLocaleLowerCase("pt-BR").includes(q)).forEach(x=>matches.push({kind:"Planejamento",title:x.title,detail:x.subject||"Geral",action:()=>{onNavigate("Planejamento");onOpenPlanner(x);}}));
    notices.filter(x=>[x.title,x.body,x.kind,x.subject].join(" ").toLocaleLowerCase("pt-BR").includes(q)).forEach(x=>matches.push({kind:"Mural",title:x.title,detail:x.subject||"Geral",action:()=>onNavigate("Mural")}));
  }
  return <section className="global-search-page"><div className="planner-heading"><span className="eyebrow">PESQUISA GLOBAL</span><h1>Resultados da busca</h1><p>Pesquise arquivos, matérias, atividades do planejamento e registros do mural.</p></div>
    {q.length<2?<div className="panel home-empty">Digite pelo menos duas letras no campo de busca acima.</div>:matches.length===0?<div className="panel home-empty">Nenhum resultado encontrado para “{query}”. Tente outro termo.</div>:<><p className="search-result-count">{matches.length} resultado(s) encontrado(s)</p><div className="global-result-list">{matches.map((x,i)=><button key={x.kind+"-"+x.title+"-"+i} onClick={x.action}><span className="search-result-icon"><Search size={17}/></span><span><small>{x.kind}</small><b>{x.title}</b><em>{x.detail}</em></span><ArrowRight size={16}/></button>)}</div></>}
  </section>;
}

export function AcademicReport({semester,subjects,subjectDetails=[],docs,plannerItems,notices,}) {
  const pending=plannerItems.filter(x=>!x.completed&&!(x.notification_config||{}).__app_archived);
  const completed=plannerItems.filter(x=>x.completed);
  return <section className="academic-report"><div className="report-toolbar"><div><span className="eyebrow">DOCUMENTO ACADÊMICO</span><h1>Relatório do semestre {semester}</h1><p>Resumo dos registros atualmente salvos no Luis.pp.</p></div><button type="button" className="primary" onClick={()=>downloadAcademicReport({semester,subjects,subjectDetails,docs,plannerItems,notices})}><Download size={16}/> Gerar PDF</button></div>
    <div className="report-summary-grid"><div><b>{subjects.length}</b><span>Matérias</span></div><div><b>{docs.filter(x=>x.semester===semester).length}</b><span>Arquivos</span></div><div><b>{pending.length}</b><span>Atividades pendentes</span></div><div><b>{completed.length}</b><span>Atividades concluídas</span></div><div><b>{notices.length}</b><span>Registros no mural</span></div></div>
    <section className="report-section"><h2>Matérias cadastradas</h2>{subjects.length?<ul>{subjects.map(s=>{const d=subjectDetails.find(x=>x.name===s);const grades=d?.grade_data?.columns||[];const entered=grades.filter(x=>x.score!==""&&x.score!==null&&x.score!==undefined).length;const absences=(d?.attendance_data?.records||[]).filter(x=>x.status==="Falta").reduce((n,x)=>n+Math.max(1,Number(x.units)||1),0);return <li key={s}><b>{s}</b>{d?.teacher_name?" — Professor(a): "+d.teacher_name:""} — {entered}/{grades.length} notas lançadas — {absences} falta(s)</li>;})}</ul>:<p>Nenhuma matéria cadastrada.</p>}</section>
    <section className="report-section"><h2>Próximas atividades</h2>{pending.length?<ul>{pending.slice().sort((a,b)=>a.due_date.localeCompare(b.due_date)).map(x=><li key={x.id}><b>{x.title}</b> — {dateLabel(x.due_date)} · {x.subject||"Geral"} ({x.category})</li>)}</ul>:<p>Nenhuma atividade pendente.</p>}</section>
    <section className="report-section"><h2>Arquivos da biblioteca</h2>{docs.filter(x=>x.semester===semester).length?<ul>{docs.filter(x=>x.semester===semester).map(x=><li key={x.id}>{x.name} — {x.subject}</li>)}</ul>:<p>Nenhum arquivo neste semestre.</p>}</section>
    <section className="report-section"><h2>Mural acadêmico</h2>{notices.length?<ul>{notices.map(x=><li key={x.id}><b>{x.title}</b> — {x.kind} · {x.subject||"Geral"}</li>)}</ul>:<p>Nenhum registro no mural.</p>}</section>
    <p className="report-footnote">Gerado em {new Date().toLocaleString("pt-BR")}. Este relatório resume os dados disponíveis no momento da geração.</p>
  </section>;
}

export function UserGuide({onNavigate}) {
  const items=[
    ["Biblioteca de arquivos","Envie materiais para a nuvem, organize por matéria e semestre, pesquise, abra, baixe, renomeie ou exclua arquivos.","Todas"],
    ["Matérias e professores","Abra uma disciplina para cadastrar o professor, consultar os materiais e acompanhar notas e frequência.","Notas"],
    ["Matérias","Entre em Matérias, escolha uma disciplina e consulte materiais, avaliações, notas e frequência.","Notas"],
    ["Frequência","Dentro da matéria, configure dias e horários de aula, quantidade de aulas por dia e limite de faltas. Registre presenças e ausências.","Notas"],
    ["Planejamento e calendário","Cadastre provas, trabalhos, tarefas, estudos e prazos. Selecione uma data no calendário para ver os compromissos daquele dia.","Planejamento"],
    ["Mural acadêmico","Guarde avisos urgentes, lembretes e anotações gerais ou vinculadas a uma matéria. Use os filtros e a pesquisa do mural.","Mural"],
    ["Notificações","Ative as notificações no dispositivo e configure lembretes nos registros. A permissão precisa ser concedida pelo navegador em cada dispositivo.","Configurações"],
    ["Backup e recuperação","Em Configurações, exporte um backup antes de mudanças importantes. O arquivo inclui registros e documentos para recuperação posterior.","Configurações"]
  ];
  return <section className="user-guide-page"><div className="planner-heading"><span className="eyebrow">CENTRAL DE AJUDA</span><h1>Guia de uso do Luis.pp</h1><p>Um passo a passo das principais áreas e de como encontrar cada recurso.</p></div><div className="guide-grid">{items.map(([title,body,target],i)=><article className="guide-card" key={title}><span className="guide-number">{String(i+1).padStart(2,"0")}</span><div><h2>{title}</h2><p>{body}</p><button type="button" onClick={()=>onNavigate(target)}>Abrir área <ArrowRight size={14}/></button></div></article>)}</div></section>;
}

export function NotificationCenter({plannerItems,notices,pushStatus,onNavigate}) {
  const reminders=[
    ...plannerItems.filter(x=>x.notification_config?.enabled&&!(x.notification_config||{}).__app_archived).map(x=>({id:"p-"+x.id,title:x.title,kind:"Planejamento",date:x.due_date,subject:x.subject||"Geral",config:x.notification_config,action:()=>onNavigate("Planejamento")})),
    ...notices.filter(x=>x.notification_config?.enabled).map(x=>({id:"n-"+x.id,title:x.title,kind:"Mural",date:x.due_date,subject:x.subject||"Geral",config:x.notification_config,action:()=>onNavigate("Mural")}))
  ].sort((a,b)=>(a.date||"9999-12-31").localeCompare(b.date||"9999-12-31"));
  const modeLabel=x=>x.mode==="daily"?"Diariamente":x.mode==="weekly"?"Dias selecionados":"Uma vez";
  return <section className="notification-center"><div className="planner-heading"><span className="eyebrow">LEMBRETES E ALERTAS</span><h1>Central de notificações</h1><p>Veja quais registros têm lembretes configurados e confira o estado das notificações neste dispositivo.</p></div>
    <div className={"notification-device-status "+(pushStatus==="on"?"enabled":"") }><span className="notification-device-dot"></span><div><b>{pushStatus==="on"?"Notificações ativadas neste dispositivo":"Notificações não ativadas neste dispositivo"}</b><small>A permissão é individual para cada navegador ou aparelho.</small></div><button type="button" onClick={()=>onNavigate("Configurações")}>{pushStatus==="on"?"Gerenciar":"Ativar nas configurações"}</button></div>
    <div className="home-panel"><div className="home-panel-heading"><div><span className="eyebrow">LEMBRETES CADASTRADOS</span><h2>{reminders.length} registro(s) com lembrete</h2></div></div>
      {reminders.length===0?<p className="home-empty">Nenhum lembrete configurado. Você pode ativar notificações ao criar ou editar uma atividade do planejamento ou um registro do mural.</p>:<div className="home-upcoming-list">{reminders.map(x=><button className="home-upcoming-item" type="button" key={x.id} onClick={x.action}><span className="home-date-chip">{dateLabel(x.date)||"—"}</span><span className="home-upcoming-copy"><b>{x.title}</b><small>{x.kind} · {x.subject} · {modeLabel(x.config)}</small></span><ArrowRight size={15}/></button>)}</div>}
    </div>
  </section>;
}


export function TimetablePage({semester,timetable=[],subjectDetails=[],loaded,onNavigate}) {
  const days=["Domingo","Segunda-feira","Terça-feira","Quarta-feira","Quinta-feira","Sexta-feira","Sábado"];
  const imageRef=useRef(null);
  const sorted=days.map(day=>({day,items:(timetable||[]).filter(x=>x.day===day&&x.subject).sort((a,b)=>(a.start||"").localeCompare(b.start||""))}));
  const count=sorted.reduce((sum,col)=>sum+col.items.length,0);
  const subjectsWithTeachers=[...new Map((timetable||[]).filter(x=>x.subject).map(x=>[x.subject,{name:x.subject,teacher:x.teacher||subjectDetails.find(d=>d.name===x.subject)?.teacher_name||"",room:x.room||subjectDetails.find(d=>d.name===x.subject)?.attendance_data?.config?.room||""}])).values()];
  const exportDisabled=!loaded||count===0;
  return <section className="timetable-page print-timetable">
    <div className="planner-heading"><span className="eyebrow">ROTINA ACADÊMICA · {semester}</span><h1>Meu horário</h1><p>Este quadro é atualizado automaticamente com os dias e horários cadastrados dentro de cada matéria.</p></div>
    <div className="timetable-actions" data-html2canvas-ignore="true"><button type="button" className="primary" disabled={exportDisabled} onClick={()=>downloadTimetable({semester,timetable,days})}><Download size={16}/> Gerar PDF</button><button type="button" className="secondary" disabled={exportDisabled} onClick={()=>downloadElementAsImage(imageRef.current,`horario-${semester}.png`,{captureWidth:1400})}><Download size={16}/> Baixar imagem</button></div>
    {!loaded?<div className="panel timetable-empty-state">Carregando os horários das matérias…</div>:count===0?<div className="panel timetable-empty-state"><div className="empty-icon"><Clock3 size={25}/></div><h2>Nenhum horário cadastrado</h2><p>Abra <b>Matérias</b>, escolha uma disciplina e use <b>Configurar matéria</b> para adicionar os dias e horários das aulas. O quadro será atualizado automaticamente.</p><button type="button" className="primary" onClick={()=>onNavigate?.("Notas")}>Ir para Matérias</button></div>:<>
      <div ref={imageRef} className="timetable-export-content">
        <div className="timetable-summary"><b>{count} {count===1?"aula cadastrada":"aulas cadastradas"}</b><span>{semester}</span></div>
        <div className="timetable-grid-wrap"><table className="timetable-grid"><thead><tr><th>Horário</th>{days.map(day=><th key={day}>{day}</th>)}</tr></thead><tbody>{Array.from({length:Math.max(1,...sorted.map(x=>x.items.length))},(_,i)=><tr key={i}><th>{i+1}ª aula</th>{sorted.map(col=>{const row=col.items[i];return <td key={col.day}>{row?<><b>{row.subject}</b><span>{row.start} – {row.end}</span><small>Professor(a): {row.teacher||subjectDetails.find(d=>d.name===row.subject)?.teacher_name||"Não informado"}</small>{(row.room||subjectDetails.find(d=>d.name===row.subject)?.attendance_data?.config?.room)&&<small>{row.room||subjectDetails.find(d=>d.name===row.subject)?.attendance_data?.config?.room}</small>}</>:"—"}</td>})}</tr>)}</tbody></table></div>
        <section className="timetable-teacher-list"><h2>Matérias e professores</h2><ul>{subjectsWithTeachers.map(item=><li key={item.name}><b>{item.name}</b><span>Professor(a): {item.teacher||"Não informado"}</span>{item.room&&<span>{item.room}</span>}</li>)}</ul></section>
        <div className="timetable-mobile-days">{sorted.filter(col=>col.items.length).map(col=><article className="timetable-mobile-day" key={col.day}><h3>{col.day}</h3>{col.items.map((row,index)=><div className="timetable-mobile-slot" key={row.id||row.subject+"-"+index}><b>{row.subject}</b><span>{row.start} – {row.end}</span><small>Professor(a): {row.teacher||subjectDetails.find(d=>d.name===row.subject)?.teacher_name||"Não informado"}</small>{(row.room||subjectDetails.find(d=>d.name===row.subject)?.attendance_data?.config?.room)&&<small>{row.room||subjectDetails.find(d=>d.name===row.subject)?.attendance_data?.config?.room}</small>}</div>)}</article>)}</div>
      </div>
    </>}
  </section>;
}

export function AcademicTranscript({semester,subjects,subjectDetails,onDownloadComplete}) {
  const rows=subjects.map(name=>{const detail=subjectDetails.find(x=>x.name===name);const cols=detail?.grade_data?.columns||[];const entered=cols.filter(c=>c.score!==""&&c.score!==null&&c.score!==undefined&&Number.isFinite(Number(c.score)));const total=entered.reduce((sum,c)=>sum+Number(c.score),0);const calculation=detail?.grade_data?.calculation||{method:"divisor",divisor:2};const average=calculation.method==="sum"?total:calculation.method==="divisor"?total/Math.max(.01,Number(calculation.divisor)||2):(entered.length?total/entered.length:0);return {name,teacher:detail?.teacher_name||"",cols,entered,average,passed:entered.length>0&&average>=5};});
  return <section className="academic-transcript print-transcript">
    <div className="report-toolbar"><div><span className="eyebrow">DOCUMENTO ACADÊMICO</span><h1>Boletim · {semester}</h1><p>Baixe o boletim deste semestre ou o boletim completo, com todos os semestres em uma página.</p></div><div className="transcript-download-actions"><button type="button" className="primary" onClick={()=>downloadTranscript({semester,subjects,subjectDetails})}><Download size={16}/> Baixar boletim deste semestre</button><button type="button" className="secondary" onClick={onDownloadComplete}><Download size={16}/> Baixar boletim completo</button></div></div>
    {rows.length===0?<p className="home-empty">Não há matérias cadastradas neste semestre.</p>:rows.map(row=><section className="transcript-subject report-section" key={row.name}><h2>{row.name}</h2>{row.teacher&&<p>Professor(a): {row.teacher}</p>}
      {row.cols.length===0?<p>Nenhuma avaliação cadastrada.</p>:<table className="transcript-table"><thead><tr><th>Avaliação</th><th>Tipo</th><th>Valor</th><th>Nota</th></tr></thead><tbody>{row.cols.map(col=><tr key={col.id}><td>{col.name}</td><td>{col.type}</td><td>{Number(col.maxScore||0).toLocaleString("pt-BR")}</td><td>{col.score===""||col.score==null?"—":Number(col.score).toLocaleString("pt-BR")}</td></tr>)}</tbody></table>}
      <p className="transcript-average"><b>Nota final:</b> {row.entered.length?row.average.toFixed(2).replace(".",","):"—"} · <b>Situação:</b> {row.entered.length?(row.passed?"Aprovado":"Abaixo da média"):"Aguardando notas"}</p>
    </section>)}
    <p className="report-footnote">Gerado em {new Date().toLocaleString("pt-BR")}. Critério de cálculo configurado em cada matéria; média mínima 5,0.</p>
  </section>;
}
