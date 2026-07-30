const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const DATA_DIR = path.join(__dirname, 'data');

function ensureDataDir(){ if(!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR); }

function readJson(file){ try{ const p = path.join(DATA_DIR, file); if(!fs.existsSync(p)) return null; return JSON.parse(fs.readFileSync(p,'utf8')); }catch(e){return null} }
function writeJson(file, data){ ensureDataDir(); fs.writeFileSync(path.join(DATA_DIR, file), JSON.stringify(data,null,2),'utf8'); }

function createWindow(){
  const win = new BrowserWindow({
    width: 1000, height: 700,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js')
    }
  });
  win.loadFile('index.html');
  // Abrir DevTools automáticamente para ayudar a depurar generación de certificados
  try{ win.webContents.openDevTools({ mode: 'detach' }); }catch(e){ console.error('No se pudo abrir DevTools:', e); }
}

app.whenReady().then(()=>{
  ensureDataDir();
  if(!readJson('students.json')) writeJson('students.json',[]);
  if(!readJson('questions.json')) writeJson('questions.json',[]);
  createWindow();
  app.on('activate', ()=>{ if(BrowserWindow.getAllWindows().length===0) createWindow(); });
});

app.on('window-all-closed', ()=>{ if(process.platform!=='darwin') app.quit(); });

// IPC handlers
ipcMain.handle('get-students', ()=> readJson('students.json'));
ipcMain.handle('save-students', (e, students)=>{ writeJson('students.json', students); return true; });
ipcMain.handle('get-questions', ()=> readJson('questions.json'));
ipcMain.handle('save-questions', (e, q)=>{ writeJson('questions.json', q); return true; });
ipcMain.handle('get-users', ()=> readJson('users.json'));
ipcMain.handle('save-users', (e, u)=>{ writeJson('users.json', u); return true; });

ipcMain.handle('grade-exam', (e, answers, questionSet)=>{
  // questionSet: array of {id, type, correct}
  let correct = 0;
  for(const q of questionSet){ const a = answers[q.id]; if(a===undefined) continue; if(a==q.correct) correct++; }
  const score = Math.round((correct / questionSet.length) * 100);
  return {score, correct, total: questionSet.length};
});

ipcMain.handle('generate-certificate', (e, student, score, validityDays=365)=>{
  const issued = new Date();
  const expires = new Date(issued.getTime() + validityDays*24*3600*1000);
  const certHtml = `<!doctype html><html><head><meta charset="utf-8"><title>Certificado</title></head><body style="font-family:Arial; text-align:center; padding:40px;">
  <h1>Certificado de Aprobación</h1>
  <p><strong>${student.name}</strong></p>
  <p>Puntaje: ${score}%</p>
  <p>Emitido: ${issued.toLocaleDateString()}</p>
  <p>Válido hasta: ${expires.toLocaleDateString()}</p>
  </body></html>`;
  const outDir = path.join(__dirname,'certificados'); if(!fs.existsSync(outDir)) fs.mkdirSync(outDir);
  const filename = path.join(outDir, `${student.id || student.name.replace(/\s+/g,'_')}_${Date.now()}.html`);
  fs.writeFileSync(filename, certHtml,'utf8');
  return {path: filename, issued: issued.toISOString(), expires: expires.toISOString()};
});

ipcMain.handle('generate-certificate-pdf', async (e, student, score, validityDays=365)=>{
  try{
    const issued = new Date();
    const expires = new Date(issued.getTime() + validityDays*24*3600*1000);
    const certHtml = `<!doctype html><html><head><meta charset="utf-8"><title>Certificado</title></head><body style="font-family:Arial; text-align:center; padding:40px;">
    <h1>Certificado de Aprobación</h1>
    <p><strong>${student.name}</strong></p>
    <p>Puntaje: ${score}%</p>
    <p>Emitido: ${issued.toLocaleDateString()}</p>
    <p>Válido hasta: ${expires.toLocaleDateString()}</p>
    </body></html>`;
    const outDir = path.join(__dirname,'certificados'); if(!fs.existsSync(outDir)) fs.mkdirSync(outDir);
    const filename = path.join(outDir, `${student.id || student.name.replace(/\s+/g,'_')}_${Date.now()}.pdf`);
    const win = new BrowserWindow({ show: false, webPreferences: { offscreen: true } });
    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(certHtml));
    const pdfData = await win.webContents.printToPDF({});
    require('fs').writeFileSync(filename, pdfData);
    win.close();
    return {path: filename, issued: issued.toISOString(), expires: expires.toISOString()};
  }catch(err){
    console.error('Error generando PDF del certificado:', err);
    throw err;
  }
});
