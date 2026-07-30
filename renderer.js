// Manejo UI básico y llamadas a API expuesta por preload
const $ = (id)=> document.getElementById(id);
let currentStudent = null;
let questionSet = [];
let timerInterval = null;
let remainingSec = 0;

async function init(){
  $('btnLogin').addEventListener('click', login);
  $('manageStudentsBtn').addEventListener('click', ()=>{ showSection('studentEditor'); loadStudentsEditor(); });
  $('manageQuestionsBtn').addEventListener('click', ()=>{ showSection('questionEditor'); loadQuestionsEditor(); });
  $('startExamBtn').addEventListener('click', startExam);
  $('submitExamBtn').addEventListener('click', submitExam);
  $('genCertBtn').addEventListener('click', generateCertHtml);
  $('genPdfBtn').addEventListener('click', generateCertPdf);
  $('addStudentBtn').addEventListener('click', addStudent);
  $('saveStudentsBtn').addEventListener('click', saveStudents);
  $('addQuestionBtn').addEventListener('click', addQuestion);
  $('saveQuestionsBtn').addEventListener('click', saveQuestions);
  $('roleSelect').addEventListener('change', ()=>{
    const r = $('roleSelect').value; if(r==='admin') $('adminPassword').classList.remove('hidden'); else $('adminPassword').classList.add('hidden');
  });
}

function showStatus(msg, isError=false){
  const s = $('status'); if(!s) return; s.innerText = msg; s.classList.remove('hidden'); if(isError) s.classList.add('error'); else s.classList.remove('error');
  // auto hide
  setTimeout(()=>{ s.classList.add('hidden'); }, 7000);
}

function showSection(id){
  const secs = ['login','dashboard','examSection','resultSection','studentEditor','questionEditor'];
  for(const s of secs){ const el = document.getElementById(s); if(!el) continue; if(s===id) el.classList.remove('hidden'); else el.classList.add('hidden'); }
}

async function login(){
  try{
    const name = $('studentName').value.trim(); if(!name) return showStatus('Escribe un nombre', true);
    const role = $('roleSelect').value;
    const users = (await window.api.getUsers()) || [];
    const students = (await window.api.getStudents()) || [];

    if(role==='admin'){
      const pwd = $('adminPassword').value || '';
      const u = users.find(x=>x.name===name && x.role==='admin');
      if(!u) return showStatus('Admin no encontrado', true);
      if(u.password !== pwd) return showStatus('Contraseña incorrecta', true);
      currentStudent = { id: u.id, name: u.name, role: 'admin' };
    } else {
      let s = students.find(x=>x.name===name);
      if(!s){ s = { id: 's_'+Date.now(), name }; students.push(s); await window.api.saveStudents(students); }
      currentStudent = { id: s.id, name: s.name, role: 'student' };
    }

    showSection('dashboard');
    $('studentInfo').innerText = `Usuario: ${currentStudent.name} (${currentStudent.role})`;
    if(currentStudent.role==='admin'){ document.getElementById('manageStudentsBtn').style.display='inline-block'; document.getElementById('manageQuestionsBtn').style.display='inline-block'; }
    else { document.getElementById('manageStudentsBtn').style.display='none'; document.getElementById('manageQuestionsBtn').style.display='none'; }
    showStatus('Sesión iniciada: ' + currentStudent.name);
  }catch(err){ console.error(err); showStatus('Error en login: '+ (err.message||err), true); }
}

// Students editor
async function loadStudentsEditor(){
  try{
    const students = (await window.api.getStudents()) || [];
    const list = $('studentsList'); list.innerHTML='';
    for(const s of students){ const div = document.createElement('div'); div.className='student-item'; div.innerHTML = `<span>${s.name}</span> <button data-id="${s.id}" class="del-st">Eliminar</button>`; list.appendChild(div); }
    list.querySelectorAll('.del-st').forEach(b=> b.addEventListener('click', async (e)=>{ const id=e.target.getAttribute('data-id'); const st = (await window.api.getStudents()) || []; const rem = st.filter(x=>x.id!==id); await window.api.saveStudents(rem); loadStudentsEditor(); }));
  }catch(err){ console.error(err); showStatus('Error cargando alumnos', true); }
}
async function addStudent(){ try{ const name = $('newStudentName').value.trim(); if(!name) return showStatus('Nombre requerido', true); const students = (await window.api.getStudents())||[]; students.push({id:'s_'+Date.now(), name}); await window.api.saveStudents(students); $('newStudentName').value=''; loadStudentsEditor(); showStatus('Alumno agregado'); }catch(err){ console.error(err); showStatus('Error agregando alumno', true); } }
async function saveStudents(){ showStatus('Los cambios se guardan automáticamente al agregar/eliminar.'); }

// Questions editor
async function loadQuestionsEditor(){
  try{
    const qs = (await window.api.getQuestions()) || [];
    const list = $('questionsList'); list.innerHTML='';
    for(const q of qs){ const div = document.createElement('div'); div.className='question-item'; div.innerHTML = `<strong>[${q.id}]</strong> ${q.text} <button data-id="${q.id}" class="del-q">Eliminar</button>`; list.appendChild(div); }
    list.querySelectorAll('.del-q').forEach(b=> b.addEventListener('click', async (e)=>{ const id=e.target.getAttribute('data-id'); const qlist = (await window.api.getQuestions()) || []; const rem = qlist.filter(x=>x.id!==id); await window.api.saveQuestions(rem); loadQuestionsEditor(); }));
  }catch(err){ console.error(err); showStatus('Error cargando preguntas', true); }
}
async function addQuestion(){ try{ const id = $('qId').value.trim(); const text = $('qText').value.trim(); const choices = $('qChoices').value.trim(); const correct = $('qCorrect').value.trim(); if(!id||!text) return showStatus('ID y texto son requeridos', true); const qlist = (await window.api.getQuestions()) || []; const existing = qlist.find(x=>x.id===id); const obj = { id, text };
  if(choices) obj.choices = choices.split(',').map(s=>s.trim()); if(correct) obj.correct = correct;
  if(existing){ const idx = qlist.findIndex(x=>x.id===id); qlist[idx]=obj; } else qlist.push(obj);
  await window.api.saveQuestions(qlist); $('qId').value=''; $('qText').value=''; $('qChoices').value=''; $('qCorrect').value=''; loadQuestionsEditor(); showStatus('Pregunta agregada/actualizada'); }catch(err){ console.error(err); showStatus('Error agregando pregunta', true); } }
async function saveQuestions(){ showStatus('Los cambios se guardan al agregar/eliminar.'); }

// Exam flow
async function startExam(){
  try{
    const allQ = await window.api.getQuestions();
    if(!allQ || allQ.length===0) return showStatus('No hay preguntas en el banco', true);
    questionSet = allQ.sort(()=>0.5-Math.random()).slice(0, Math.min(5, allQ.length));
    const form = $('examForm'); form.innerHTML = '';
    for(const q of questionSet){
      const div = document.createElement('div'); div.className='question';
      div.innerHTML = `<p>${q.text}</p>` + (q.choices? q.choices.map((c,i)=>`<label><input type="radio" name="q_${q.id}" value="${c}"> ${c}</label>`).join('') : `<input name="q_${q.id}" placeholder="Respuesta">`);
      form.appendChild(div);
    }
    remainingSec = 10*60; updateTimer(); if(timerInterval) clearInterval(timerInterval); timerInterval = setInterval(()=>{ remainingSec--; if(remainingSec<=0){ clearInterval(timerInterval); submitExam(); } updateTimer(); },1000);
    showSection('examSection');
  }catch(err){ console.error(err); showStatus('Error iniciando examen', true); }
}

function updateTimer(){ const m = String(Math.floor(remainingSec/60)).padStart(2,'0'); const s = String(remainingSec%60).padStart(2,'0'); $('timer').innerText = `${m}:${s}`; }

async function submitExam(){ try{ if(timerInterval) clearInterval(timerInterval); const answers = {}; for(const q of questionSet){ const radios = document.getElementsByName(`q_${q.id}`); if(radios && radios.length>1){ for(const r of radios) if(r.checked) answers[q.id]=r.value; } else { const inp = document.querySelector(`[name='q_${q.id}']`); if(inp) answers[q.id]=inp.value; } }
  const res = await window.api.gradeExam(answers, questionSet.map(q=>({id:q.id, correct:q.correct})) );
  showSection('resultSection'); $('resultBox').innerText = `Puntaje: ${res.score}% (${res.correct}/${res.total})`; showStatus('Examen calificado: ' + res.score + '%'); }catch(err){ console.error(err); showStatus('Error al enviar examen', true); } }

async function generateCertHtml(){
  try{
    if(!currentStudent) return showStatus('Sin alumno', true);
    const text = $('resultBox').innerText; const scoreMatch = text.match(/Puntaje:\s*(\d+)%/);
    const score = scoreMatch? Number(scoreMatch[1]) : 0;
    const r = await window.api.generateCertificate(currentStudent, score, 365);
    showStatus('Certificado HTML generado: ' + r.path);
    alert('Certificado generado en: ' + r.path + '\nVálido hasta: ' + new Date(r.expires).toLocaleDateString());
  }catch(err){ console.error(err); showStatus('Error generando certificado HTML: ' + (err.message||err), true); }
}

async function generateCertPdf(){
  try{
    if(!currentStudent) return showStatus('Sin alumno', true);
    const text = $('resultBox').innerText; const scoreMatch = text.match(/Puntaje:\s*(\d+)%/);
    const score = scoreMatch? Number(scoreMatch[1]) : 0;
    showStatus('Generando PDF del certificado...');
    const r = await window.api.generateCertificatePdf(currentStudent, score, 365);
    showStatus('PDF generado: ' + r.path);
    alert('Certificado PDF generado en: ' + r.path + '\nVálido hasta: ' + new Date(r.expires).toLocaleDateString());
  }catch(err){ console.error(err); showStatus('Error generando PDF: ' + (err.message||err), true); }
}

window.addEventListener('DOMContentLoaded', init);
