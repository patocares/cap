const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getStudents: ()=> ipcRenderer.invoke('get-students'),
  saveStudents: (s)=> ipcRenderer.invoke('save-students', s),
  getQuestions: ()=> ipcRenderer.invoke('get-questions'),
  saveQuestions: (q)=> ipcRenderer.invoke('save-questions', q),
  getUsers: ()=> ipcRenderer.invoke('get-users'),
  saveUsers: (u)=> ipcRenderer.invoke('save-users', u),
  gradeExam: (answers, questionSet)=> ipcRenderer.invoke('grade-exam', answers, questionSet),
  generateCertificate: (student, score, days)=> ipcRenderer.invoke('generate-certificate', student, score, days),
  generateCertificatePdf: (student, score, days)=> ipcRenderer.invoke('generate-certificate-pdf', student, score, days)
});
